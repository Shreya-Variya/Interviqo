const User = require("../models/User");
const jwt = require("jsonwebtoken");
const RefreshToken = require("../models/RefreshToken");
const PasswordReset = require("../models/PasswordReset");
const AccountSetup = require("../models/AccountSetup");
const Company = require("../models/Company");
const { syncCompanySubscriptionStatus } = require("../utils/tenantSecurity");
const config = require("../config/env");

const { hashRefreshToken } = require("../utils/refreshToken");
const { hashPassword, comparePassword } = require("../utils/password");
const {
  generateOTP,
  hashOTP,
  verifyOTP,
  generateResetToken,
  hashResetToken,
} = require("../utils/otp");
const { sendPasswordResetOTP } = require("./emailService");

const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} = require("../utils/token");

// Register User Service
const registerUser = async ({
  firstName,
  lastName,
  email,
  password,
  rememberMe = false,
}) => {
  // Check if user already exists
  const existingUser = await User.findOne({
    email,
  });

  if (existingUser) {
    const error = new Error("Email is already registered");
    error.statusCode = 409;
    throw error;
  }

  // Hash password
  const hashedPassword = await hashPassword(password);

  // Create user
  const user = await User.create({
    firstName,
    lastName,
    email,
    password: hashedPassword,
    role: "CANDIDATE",
    isActive: true,
    isEmailVerified: false,
  });

  // Generate token payload
  const tokenPayload = {
    userId: user._id.toString(),
    role: user.role,
    companyId: user.companyId ? user.companyId.toString() : null,
    rememberMe: Boolean(rememberMe),
  };

  // Generate tokens (extended 30d refresh token if rememberMe requested)
  const accessToken = generateAccessToken(tokenPayload);
  const refreshToken = generateRefreshToken(
    tokenPayload,
    rememberMe ? "30d" : (config.jwtRefreshExpiresIn || "7d")
  );

  await storeRefreshToken(user._id, refreshToken, Boolean(rememberMe));

  return {
    user,
    accessToken,
    refreshToken,
    rememberMe: Boolean(rememberMe),
  };
};

// Login User Service
const loginUser = async ({ email, password, rememberMe = false }) => {
  // Find user and explicitly include password
  const user = await User.findOne({
    email,
  }).select("+password");

  // Do not reveal whether email exists
  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  // Check password
  const isPasswordValid = await comparePassword(password, user.password);

  if (!isPasswordValid) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  // Check account status
  if (!user.isActive) {
    const error = new Error("Your account is inactive");
    error.statusCode = 403;
    throw error;
  }

  // Tenant Security: Check company status if user belongs to a company and is not SUPER_ADMIN
  if (user.companyId && user.role !== "SUPER_ADMIN") {
    let company = await Company.findById(user.companyId);
    if (!company) {
      const error = new Error("Associated company account not found");
      error.statusCode = 404;
      throw error;
    }
    company = await syncCompanySubscriptionStatus(company);
    if (company.status === "SUSPENDED") {
      const error = new Error("Your company account is suspended. Access is restricted.");
      error.statusCode = 403;
      throw error;
    }
    if (company.status === "INACTIVE") {
      const error = new Error("Your company account is inactive. Please contact platform support.");
      error.statusCode = 403;
      throw error;
    }
  }

  // Improvement 13: Update last login timestamp
  user.lastLogin = new Date();
  await user.save();

  // Create token payload
  const tokenPayload = {
    userId: user._id.toString(),
    role: user.role,
    companyId: user.companyId ? user.companyId.toString() : null,
  };

  // Generate tokens
  const accessToken = generateAccessToken(tokenPayload);
  const refreshToken = generateRefreshToken(tokenPayload);

  await storeRefreshToken(user._id, refreshToken);

  return {
    user,
    accessToken,
    refreshToken,
  };
};

// Refresh token
const storeRefreshToken = async (userId, refreshToken, rememberMe = false) => {
  const tokenHash = hashRefreshToken(refreshToken);

  const decoded = jwt.decode(refreshToken);

  if (!decoded || !decoded.exp) {
    const error = new Error("Invalid refresh token");
    error.statusCode = 500;
    throw error;
  }

  const refreshTokenRecord = await RefreshToken.create({
    userId,
    tokenHash,
    expiresAt: new Date(decoded.exp * 1000),
    rememberMe: Boolean(rememberMe),
  });

  return refreshTokenRecord;
};

// Refresh Access Token Service
const refreshAccessToken = async (refreshToken) => {
  // Verify refresh token
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    const error = new Error("Invalid or expired refresh token");
    error.statusCode = 401;
    throw error;
  }

  // Hash refresh token
  const tokenHash = hashRefreshToken(refreshToken);

  // Find refresh token in database
  const storedToken = await RefreshToken.findOne({
    tokenHash,
  });

  if (!storedToken) {
    const error = new Error("Invalid refresh token");
    error.statusCode = 401;
    throw error;
  }

  // Check if token has been revoked (Token Theft / Reuse Attack Detection)
  if (storedToken.revokedAt) {
    // Invalidate all active refresh sessions for this user to protect compromised account
    await RefreshToken.updateMany(
      { userId: storedToken.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    const error = new Error("Refresh token has been revoked");
    error.statusCode = 401;
    throw error;
  }

  // Check if token belongs to the same user
  if (storedToken.userId.toString() !== decoded.userId) {
    const error = new Error("Invalid refresh token");
    error.statusCode = 401;
    throw error;
  }

  // Find user
  const user = await User.findById(decoded.userId);

  if (!user) {
    const error = new Error("User account not found");
    error.statusCode = 401;
    throw error;
  }

  // Check account status
  if (!user.isActive) {
    const error = new Error("Your account is inactive");
    error.statusCode = 403;
    throw error;
  }

  // Tenant Security: Check company status if user belongs to a company and is not SUPER_ADMIN
  if (user.companyId && user.role !== "SUPER_ADMIN") {
    let company = await Company.findById(user.companyId);
    if (!company) {
      const error = new Error("Associated company account not found");
      error.statusCode = 404;
      throw error;
    }
    company = await syncCompanySubscriptionStatus(company);
    if (company.status === "SUSPENDED") {
      const error = new Error("Your company account is suspended. Access is restricted.");
      error.statusCode = 403;
      throw error;
    }
    if (company.status === "INACTIVE") {
      const error = new Error("Your company account is inactive. Please contact platform support.");
      error.statusCode = 403;
      throw error;
    }
  }

  // Inherit rememberMe preference from token payload or stored token
  const isRemembered = Boolean(decoded.rememberMe || storedToken.rememberMe);

  // Generate new token payload
  const tokenPayload = {
    userId: user._id.toString(),
    role: user.role,
    companyId: user.companyId ? user.companyId.toString() : null,
    rememberMe: isRemembered,
  };

  // Generate new access token
  const accessToken = generateAccessToken(tokenPayload);

  // Generate new refresh token inheriting expiration duration
  const newRefreshToken = generateRefreshToken(
    tokenPayload,
    isRemembered ? "30d" : (config.jwtRefreshExpiresIn || "7d")
  );

  // Store new refresh token
  const newRefreshTokenRecord = await storeRefreshToken(
    user._id,
    newRefreshToken,
    isRemembered
  );

  // Revoke old refresh token
  storedToken.revokedAt = new Date();

  // Link old token to new token
  storedToken.replacedByTokenId = newRefreshTokenRecord._id;

  await storedToken.save();

  return {
    accessToken,
    refreshToken: newRefreshToken,
    rememberMe: isRemembered,
  };
};

// Logout User Service
const logoutUser = async (refreshToken) => {
  if (!refreshToken) {
    const error = new Error("Refresh token is required");
    error.statusCode = 400;
    throw error;
  }

  // Hash the raw token to look it up — no JWT verification needed here
  const tokenHash = hashRefreshToken(refreshToken);

  const storedToken = await RefreshToken.findOne({ tokenHash });

  // If token not in DB at all, treat as already logged out (idempotent)
  if (!storedToken) {
    return;
  }

  // If already revoked, logout is effectively a no-op — still a success
  if (storedToken.revokedAt) {
    return;
  }

  // Revoke the token
  storedToken.revokedAt = new Date();
  await storedToken.save();
};

// ------------------------------------------------------------------
// Password Management Services
// ------------------------------------------------------------------

const forgotPassword = async ({ email }) => {
  const user = await User.findOne({ email });

  // Generic success message to prevent email enumeration
  if (!user || !user.isActive) {
    return;
  }

  // Delete any existing OTP request for this email
  await PasswordReset.deleteMany({ email });

  // Generate 6-digit OTP
  const otp = generateOTP();
  const hashedOtp = await hashOTP(otp);

  // Expiration: 10 mins
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + 10);

  // Store in DB
  await PasswordReset.create({
    email,
    otpHash: hashedOtp,
    otpExpiresAt: expiresAt,
    expiresAt, // TTL for the whole doc
  });

  // Send via email
  await sendPasswordResetOTP(email, otp);
};

const verifyOtp = async ({ email, otp }) => {
  // Find the active OTP request
  const resetRequest = await PasswordReset.findOne({
    email,
    isConsumed: false,
  });

  if (!resetRequest) {
    const error = new Error("No active password reset request found for this email");
    error.statusCode = 400;
    throw error;
  }

  if (resetRequest.isVerified) {
    const error = new Error("OTP has already been verified");
    error.statusCode = 400;
    throw error;
  }

  // Check attempt limit
  if (resetRequest.attempts >= 5) {
    await PasswordReset.deleteOne({ _id: resetRequest._id });
    const error = new Error("Too many failed attempts. Please request a new OTP.");
    error.statusCode = 429;
    throw error;
  }

  // Check expiry
  if (resetRequest.otpExpiresAt < new Date()) {
    const error = new Error("OTP has expired. Please request a new one.");
    error.statusCode = 400;
    throw error;
  }

  // Verify OTP
  const isValid = await verifyOTP(otp, resetRequest.otpHash);

  if (!isValid) {
    resetRequest.attempts += 1;
    await resetRequest.save();

    const error = new Error("Invalid OTP");
    error.statusCode = 400;
    throw error;
  }

  // Generate a secure reset token
  const resetToken = generateResetToken();
  const resetTokenHash = hashResetToken(resetToken);

  // Mark as verified and store resetTokenHash
  resetRequest.isVerified = true;
  resetRequest.resetTokenHash = resetTokenHash;
  const extendedExpiry = new Date();
  extendedExpiry.setMinutes(extendedExpiry.getMinutes() + 15);
  resetRequest.expiresAt = extendedExpiry;
  await resetRequest.save();

  return { resetToken };
};

const resetPassword = async ({ email, resetToken, newPassword }) => {
  const resetRequest = await PasswordReset.findOne({
    email,
    isConsumed: false,
    isVerified: true,
  });

  if (!resetRequest) {
    const error = new Error("Invalid or expired reset session");
    error.statusCode = 400;
    throw error;
  }

  // Validate the reset token
  const tokenHash = hashResetToken(resetToken);
  if (tokenHash !== resetRequest.resetTokenHash) {
    const error = new Error("Invalid reset token");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findOne({ email }).select("+password");
  if (!user || !user.isActive) {
    const error = new Error("User account is inactive or does not exist");
    error.statusCode = 400;
    throw error;
  }

  const isSamePassword = await comparePassword(newPassword, user.password);
  if (isSamePassword) {
    const error = new Error("New password cannot be the same as the current password");
    error.statusCode = 400;
    throw error;
  }

  // Hash new password and update user
  const hashedPassword = await hashPassword(newPassword);
  user.password = hashedPassword;
  await user.save();

  // Invalidate ALL existing refresh sessions for this user for security
  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  // Mark request as consumed
  resetRequest.isConsumed = true;
  await resetRequest.save();
};

const changePassword = async ({ userId, currentPassword, newPassword }) => {
  const user = await User.findById(userId).select("+password");

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  // Verify current password
  const isValid = await comparePassword(currentPassword, user.password);
  if (!isValid) {
    const error = new Error("Incorrect current password");
    error.statusCode = 400;
    throw error;
  }

  // Check if same password
  if (currentPassword === newPassword) {
    const error = new Error("New password must be different from current password");
    error.statusCode = 400;
    throw error;
  }

  // Hash and update
  const hashedPassword = await hashPassword(newPassword);
  user.password = hashedPassword;
  await user.save();

  // Invalidate refresh tokens
  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

// ------------------------------------------------------------------
// Account Setup Services
// ------------------------------------------------------------------

const verifySetupToken = async ({ email, token }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const tokenHash = hashResetToken(token);

  const setupRecord = await AccountSetup.findOne({
    email: normalizedEmail,
    tokenHash,
    isConsumed: false,
  });

  if (!setupRecord) {
    const error = new Error("Invalid setup link or token has already been used");
    error.statusCode = 400;
    throw error;
  }

  if (setupRecord.expiresAt < new Date()) {
    const error = new Error("Setup link has expired. Please ask your administrator to resend the invitation.");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(setupRecord.userId);
  if (!user) {
    const error = new Error("User account not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account is currently inactive. Please contact your administrator.");
    error.statusCode = 403;
    throw error;
  }

  let companyName = "your company";
  if (user.companyId) {
    const company = await Company.findById(user.companyId);
    if (company) {
      if (company.status === "SUSPENDED") {
        const error = new Error("Your company account is suspended. Setup is not available.");
        error.statusCode = 403;
        throw error;
      }
      if (company.status === "INACTIVE") {
        const error = new Error("Your company account is inactive. Setup is not available.");
        error.statusCode = 403;
        throw error;
      }
      companyName = company.name;
    }
  }

  return {
    valid: true,
    user: {
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
    },
    companyName,
  };
};

const setupAccountPassword = async ({ email, token, password }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const tokenHash = hashResetToken(token);

  const setupRecord = await AccountSetup.findOne({
    email: normalizedEmail,
    tokenHash,
    isConsumed: false,
  });

  if (!setupRecord) {
    const error = new Error("Invalid setup link or token has already been used");
    error.statusCode = 400;
    throw error;
  }

  if (setupRecord.expiresAt < new Date()) {
    const error = new Error("Setup link has expired. Please ask your administrator to resend the invitation.");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(setupRecord.userId);
  if (!user) {
    const error = new Error("User account not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("Your account is currently inactive. Please contact your administrator.");
    error.statusCode = 403;
    throw error;
  }

  if (user.companyId) {
    const company = await Company.findById(user.companyId);
    if (company) {
      if (company.status === "SUSPENDED") {
        const error = new Error("Your company account is suspended. Setup cannot be completed.");
        error.statusCode = 403;
        throw error;
      }
      if (company.status === "INACTIVE") {
        const error = new Error("Your company account is inactive. Setup cannot be completed.");
        error.statusCode = 403;
        throw error;
      }
    }
  }

  const hashedPassword = await hashPassword(password);
  user.password = hashedPassword;
  user.isEmailVerified = true;
  user.isActive = true;
  await user.save();

  setupRecord.isConsumed = true;
  await setupRecord.save();

  await AccountSetup.updateMany(
    { email: normalizedEmail, isConsumed: false },
    { $set: { isConsumed: true } }
  );

  return {
    message: "Password set successfully. You can now log in with your credentials.",
  };
};

/**
 * Update authenticated user profile
 */
const updateUserProfile = async (userId, updateData) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error("User account is inactive");
    error.statusCode = 403;
    throw error;
  }

  // Update only permitted fields (prevents elevation of privilege or tenant modification)
  if (updateData.firstName !== undefined) user.firstName = updateData.firstName.trim();
  if (updateData.lastName !== undefined) user.lastName = updateData.lastName.trim();
  if (updateData.phone !== undefined) user.phone = updateData.phone ? updateData.phone.trim() : null;
  if (updateData.profileImage !== undefined) user.profileImage = updateData.profileImage;

  await user.save();

  return {
    id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    companyId: user.companyId || null,
    phone: user.phone || null,
    profileImage: user.profileImage || null,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified,
    lastLogin: user.lastLogin,
  };
};

module.exports = {
  registerUser,
  loginUser,
  refreshAccessToken,
  logoutUser,
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
  verifySetupToken,
  setupAccountPassword,
  updateUserProfile,
};
