const mongoose = require("mongoose");
const crypto = require("crypto");
const User = require("../models/User");
const Company = require("../models/Company");
const AccountSetup = require("../models/AccountSetup");
const RefreshToken = require("../models/RefreshToken");
const { hashPassword } = require("../utils/password");
const { generateResetToken, hashResetToken } = require("../utils/otp");
const { sendAccountSetupEmail } = require("./emailService");

/**
 * Validate MongoDB ObjectId helper
 */
const validateObjectId = (id, fieldName = "ID") => {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error(`Invalid ${fieldName}`);
    error.statusCode = 400;
    throw error;
  }
};

/**
 * Create a new Company Admin for a specific company
 */
const createCompanyAdmin = async ({ companyId, adminData, superAdminId }) => {
  validateObjectId(companyId, "company ID");

  // Verify company exists
  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Validate company status is eligible for adding admins
  if (company.status === "SUSPENDED" || company.status === "INACTIVE") {
    const error = new Error(
      `Cannot register an admin for a ${company.status.toLowerCase()} company`,
    );
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = adminData.email.toLowerCase().trim();

  // Prevent duplicate email across the platform
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    const error = new Error("User with this email already exists");
    error.statusCode = 409;
    throw error;
  }

  // Create user with unusable random hashed dummy password until setup is completed
  const randomDummy = crypto.randomBytes(32).toString("hex");
  const hashedPassword = await hashPassword(randomDummy);

  const admin = await User.create({
    firstName: adminData.firstName.trim(),
    lastName: adminData.lastName.trim(),
    email: normalizedEmail,
    phone: adminData.phone ? adminData.phone.trim() : null,
    password: hashedPassword,
    role: "COMPANY_ADMIN",
    companyId: company._id,
    isActive: true,
    isEmailVerified: false,
  });

  // Generate secure time-limited account setup token (valid for 24 hours)
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: admin._id,
    email: admin.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  // Send invitation email with setup link
  try {
    await sendAccountSetupEmail(
      admin.email,
      admin.firstName,
      company.name,
      rawToken,
    );
  } catch (emailError) {
    console.error("Failed to send account setup email:", emailError.message);
    // User is created; Super Admin can use 'Resend Invite' if delivery failed
  }

  return {
    _id: admin._id,
    firstName: admin.firstName,
    lastName: admin.lastName,
    email: admin.email,
    phone: admin.phone,
    role: admin.role,
    companyId: admin.companyId,
    isActive: admin.isActive,
    isEmailVerified: admin.isEmailVerified,
    createdAt: admin.createdAt,
    updatedAt: admin.updatedAt,
  };
};

/**
 * List all Company Admins for a specific company with pagination, search, and status filtering
 */
const getCompanyAdmins = async ({
  companyId,
  page = 1,
  limit = 10,
  search = "",
  status = "ALL",
  sortBy = "createdAt",
  sortOrder = "desc",
}) => {
  validateObjectId(companyId, "company ID");

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  const query = {
    companyId: company._id,
    role: "COMPANY_ADMIN",
  };

  if (status === "ACTIVE") {
    query.isActive = true;
  } else if (status === "INACTIVE") {
    query.isActive = false;
  }

  if (search && search.trim()) {
    const safeRegex = new RegExp(
      search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    query.$or = [
      { firstName: safeRegex },
      { lastName: safeRegex },
      { email: safeRegex },
    ];
  }

  const total = await User.countDocuments(query);
  const totalPages = Math.ceil(total / limit) || 1;
  const skip = (page - 1) * limit;

  const validSortFields = ["firstName", "lastName", "email", "createdAt", "updatedAt"];
  const sortField = validSortFields.includes(sortBy) ? sortBy : "createdAt";
  const sortDirection = sortOrder === "asc" ? 1 : -1;

  const admins = await User.find(query)
    .select("-password")
    .sort({ [sortField]: sortDirection })
    .skip(skip)
    .limit(limit);

  return {
    company: {
      _id: company._id,
      name: company.name,
      status: company.status,
    },
    admins,
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
};

/**
 * Get details for a specific Company Admin under a company (enforces cross-company ownership)
 */
const getCompanyAdminById = async ({ companyId, adminId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(adminId, "admin ID");

  const admin = await User.findOne({
    _id: adminId,
    companyId,
    role: "COMPANY_ADMIN",
  }).select("-password");

  if (!admin) {
    const error = new Error("Company admin not found for this company");
    error.statusCode = 404;
    throw error;
  }

  return admin;
};

/**
 * Update permitted details for a Company Admin (enforces cross-company ownership)
 */
const updateCompanyAdmin = async ({ companyId, adminId, updateData }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(adminId, "admin ID");

  const admin = await User.findOne({
    _id: adminId,
    companyId,
    role: "COMPANY_ADMIN",
  });

  if (!admin) {
    const error = new Error("Company admin not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.firstName !== undefined) {
    admin.firstName = updateData.firstName.trim();
  }
  if (updateData.lastName !== undefined) {
    admin.lastName = updateData.lastName.trim();
  }
  if (updateData.phone !== undefined) {
    admin.phone = updateData.phone ? updateData.phone.trim() : null;
  }

  await admin.save();

  return {
    _id: admin._id,
    firstName: admin.firstName,
    lastName: admin.lastName,
    email: admin.email,
    phone: admin.phone,
    role: admin.role,
    companyId: admin.companyId,
    isActive: admin.isActive,
    isEmailVerified: admin.isEmailVerified,
    createdAt: admin.createdAt,
    updatedAt: admin.updatedAt,
  };
};

/**
 * Activate or deactivate a Company Admin (enforces cross-company ownership)
 */
const updateCompanyAdminStatus = async ({ companyId, adminId, isActive }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(adminId, "admin ID");

  const admin = await User.findOne({
    _id: adminId,
    companyId,
    role: "COMPANY_ADMIN",
  });

  if (!admin) {
    const error = new Error("Company admin not found for this company");
    error.statusCode = 404;
    throw error;
  }

  admin.isActive = isActive;

  // If deactivating, immediately revoke all active refresh tokens
  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: admin._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  await admin.save();

  return {
    _id: admin._id,
    firstName: admin.firstName,
    lastName: admin.lastName,
    email: admin.email,
    phone: admin.phone,
    role: admin.role,
    companyId: admin.companyId,
    isActive: admin.isActive,
    isEmailVerified: admin.isEmailVerified,
    updatedAt: admin.updatedAt,
  };
};

/**
 * Resend account setup invitation email with a fresh token
 */
const resendSetupInvite = async ({ companyId, adminId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(adminId, "admin ID");

  const admin = await User.findOne({
    _id: adminId,
    companyId,
    role: "COMPANY_ADMIN",
  });

  if (!admin) {
    const error = new Error("Company admin not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (admin.isEmailVerified) {
    const error = new Error("This admin has already completed account setup");
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(companyId);

  // Invalidate any existing unconsumed setup tokens
  await AccountSetup.updateMany(
    { userId: admin._id, isConsumed: false },
    { $set: { isConsumed: true } },
  );

  // Generate new token
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: admin._id,
    email: admin.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  await sendAccountSetupEmail(
    admin.email,
    admin.firstName,
    company?.name || "Company",
    rawToken,
  );

  return {
    message: "Setup invitation resent successfully",
  };
};

module.exports = {
  createCompanyAdmin,
  getCompanyAdmins,
  getCompanyAdminById,
  updateCompanyAdmin,
  updateCompanyAdminStatus,
  resendSetupInvite,
};
