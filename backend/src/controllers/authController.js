const {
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
} = require("../services/authService");

const config = require("../config/env");

// Improvement 11: Cookie settings for the httpOnly refresh token
const getRefreshCookieOptions = (rememberMe = false) => ({
  httpOnly: true, // Not accessible by JavaScript
  secure: config.nodeEnv === "production", // HTTPS-only in production
  sameSite: config.nodeEnv === "production" ? "none" : "lax", // CSRF protection
  maxAge: rememberMe
    ? 30 * 24 * 60 * 60 * 1000 // 30 days if remember me
    : 7 * 24 * 60 * 60 * 1000, // 7 days default (matches JWT_REFRESH_EXPIRES_IN=7d)
});

//User Register Controller
const register = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const result = await registerUser({
      firstName,
      lastName,
      email,
      password,
    });

    const user = result.user;

    // Improvement 11: Set refresh token as httpOnly cookie — not in response body
    res.cookie("refreshToken", result.refreshToken, getRefreshCookieOptions());

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: {
        user: {
          id: user._id,
          _id: user._id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
          companyId: user.companyId || null,
          isActive: user.isActive,
          isEmailVerified: user.isEmailVerified,
          phone: user.phone || null,
          profileImage: user.profileImage || null,
        },
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

//User Login Controller
const login = async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;

    const result = await loginUser({
      email,
      password,
      rememberMe: Boolean(rememberMe),
    });

    const user = result.user;

    // Set refresh token as httpOnly cookie with duration matching rememberMe
    res.cookie(
      "refreshToken",
      result.refreshToken,
      getRefreshCookieOptions(result.rememberMe),
    );

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user._id,
          _id: user._id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
          companyId: user.companyId || null,
          isActive: user.isActive,
          isEmailVerified: user.isEmailVerified,
          phone: user.phone || null,
          profileImage: user.profileImage || null,
        },
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Refresh Access Token Controller
const refreshTokenController = async (req, res, next) => {
  try {
    // Read refresh token from httpOnly cookie or request body (for API clients)
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!refreshToken) {
      const error = new Error("Refresh token is required");
      error.statusCode = 400;
      throw error;
    }

    const result = await refreshAccessToken(refreshToken);

    // Set the rotated refresh token as a new httpOnly cookie with duration matching rememberMe
    res.cookie(
      "refreshToken",
      result.refreshToken,
      getRefreshCookieOptions(result.rememberMe),
    );

    res.status(200).json({
      success: true,
      message: "Access token refreshed successfully",
      data: {
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Logout Controller
const logoutController = async (req, res, next) => {
  try {
    // Read refresh token from httpOnly cookie or request body (for API clients)
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!refreshToken) {
      const error = new Error("Refresh token is required");
      error.statusCode = 400;
      throw error;
    }

    await logoutUser(refreshToken);

    // Improvement 11: Clear the refresh token cookie
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: config.nodeEnv === "production",
      sameSite: config.nodeEnv === "production" ? "none" : "lax",
    });

    res.status(200).json({
      success: true,
      message: "Logout successful",
    });
  } catch (error) {
    next(error);
  }
};

// Improvement 14: Get Current Authenticated User
// req.user is attached by the protect middleware — always fresh from DB
const getMe = async (req, res, next) => {
  try {
    const user = req.user;

    return res.status(200).json({
      success: true,
      message: "User profile retrieved successfully",
      data: {
        user: {
          id: user._id,
          _id: user._id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
          companyId: user.companyId || null,
          isActive: user.isActive,
          isEmailVerified: user.isEmailVerified,
          phone: user.phone || null,
          profileImage: user.profileImage || null,
          lastLogin: user.lastLogin,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// Forgot Password Controller
const forgotPasswordController = async (req, res, next) => {
  try {
    const { email } = req.body;
    await forgotPassword({ email });

    res.status(200).json({
      success: true,
      message: "If the email is registered, an OTP has been sent.",
    });
  } catch (error) {
    next(error);
  }
};

// Verify OTP Controller
const verifyOtpController = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const data = await verifyOtp({ email, otp });

    res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

// Reset Password Controller
const resetPasswordController = async (req, res, next) => {
  try {
    const { email, resetToken, newPassword } = req.body;
    await resetPassword({ email, resetToken, newPassword });

    // Also clear the existing refresh token cookie if present,
    // to ensure they log in fresh with the new password.
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: config.nodeEnv === "production",
      sameSite: "lax",
    });

    res.status(200).json({
      success: true,
      message: "Password has been successfully reset",
    });
  } catch (error) {
    next(error);
  }
};

// Change Password Controller
const changePasswordController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { currentPassword, newPassword } = req.body;

    await changePassword({ userId, currentPassword, newPassword });

    // Optional: clear cookie to force re-login on the current device too.
    // If we want to keep the current device logged in, we could skip clearing the cookie
    // and generate a new access/refresh token pair. But forcing re-login is safer.
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: config.nodeEnv === "production",
      sameSite: "lax",
    });

    res.status(200).json({
      success: true,
      message: "Password changed successfully. Please log in again.",
    });
  } catch (error) {
    next(error);
  }
};

const verifySetupTokenController = async (req, res, next) => {
  try {
    const { email, token } = req.body;
    const result = await verifySetupToken({ email, token });
    return res.status(200).json({
      success: true,
      message: "Setup token is valid",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const setupAccountController = async (req, res, next) => {
  try {
    const { email, token, password } = req.body;
    const result = await setupAccountPassword({ email, token, password });
    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

const updateProfileController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updatedUser = await updateUserProfile(userId, req.body);
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: {
        user: updatedUser,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  refreshTokenController,
  logoutController,
  getMe,
  forgotPasswordController,
  verifyOtpController,
  resetPasswordController,
  changePasswordController,
  verifySetupTokenController,
  setupAccountController,
  updateProfileController,
  getRefreshCookieOptions,
};
