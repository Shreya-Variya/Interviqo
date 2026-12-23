const mongoose = require("mongoose");
const crypto = require("crypto");
const User = require("../models/User");
const Company = require("../models/Company");
const AccountSetup = require("../models/AccountSetup");
const RefreshToken = require("../models/RefreshToken");
const { hashPassword } = require("../utils/password");
const { generateResetToken, hashResetToken } = require("../utils/otp");
const { sendRecruiterSetupEmail } = require("./emailService");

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
 * Create a new Recruiter for the authenticated company
 */
const createRecruiter = async ({ companyId, recruiterData }) => {
  validateObjectId(companyId, "company ID");

  // Verify company exists
  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Validate company status is eligible for adding recruiters
  if (company.status === "SUSPENDED" || company.status === "INACTIVE") {
    const error = new Error(
      `Cannot register a recruiter for a ${company.status.toLowerCase()} company`,
    );
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = recruiterData.email.toLowerCase().trim();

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

  const recruiter = await User.create({
    firstName: recruiterData.firstName.trim(),
    lastName: recruiterData.lastName.trim(),
    email: normalizedEmail,
    phone: recruiterData.phone ? recruiterData.phone.trim() : null,
    password: hashedPassword,
    role: "RECRUITER", // Strictly enforced server-side
    companyId: company._id, // Strictly scoped to authenticated company
    isActive: true,
    isEmailVerified: false,
  });

  // Generate secure time-limited account setup token (valid for 24 hours)
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: recruiter._id,
    email: recruiter.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  // Send invitation email with setup link
  try {
    await sendRecruiterSetupEmail(
      recruiter.email,
      recruiter.firstName,
      company.name,
      rawToken,
    );
  } catch (emailError) {
    console.error("Failed to send recruiter setup email:", emailError.message);
  }

  return {
    _id: recruiter._id,
    firstName: recruiter.firstName,
    lastName: recruiter.lastName,
    email: recruiter.email,
    phone: recruiter.phone,
    role: recruiter.role,
    companyId: recruiter.companyId,
    isActive: recruiter.isActive,
    isEmailVerified: recruiter.isEmailVerified,
    createdAt: recruiter.createdAt,
    updatedAt: recruiter.updatedAt,
  };
};

/**
 * List recruiters for the authenticated company with pagination, search, status filtering, and sorting
 */
const getRecruiters = async ({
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
    role: "RECRUITER",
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

  const validSortFields = [
    "firstName",
    "lastName",
    "email",
    "createdAt",
    "updatedAt",
    "isActive",
  ];
  const sortField = validSortFields.includes(sortBy) ? sortBy : "createdAt";
  const sortDirection = sortOrder === "asc" ? 1 : -1;

  const recruiters = await User.find(query)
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
    recruiters,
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
 * Get details for a specific recruiter (enforces tenant isolation)
 */
const getRecruiterById = async ({ companyId, recruiterId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(recruiterId, "recruiter ID");

  const recruiter = await User.findOne({
    _id: recruiterId,
    companyId,
    role: "RECRUITER",
  }).select("-password");

  if (!recruiter) {
    const error = new Error("Recruiter not found for this company");
    error.statusCode = 404;
    throw error;
  }

  return recruiter;
};

/**
 * Update permitted profile fields for a recruiter (enforces tenant isolation)
 */
const updateRecruiter = async ({ companyId, recruiterId, updateData }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(recruiterId, "recruiter ID");

  const recruiter = await User.findOne({
    _id: recruiterId,
    companyId,
    role: "RECRUITER",
  });

  if (!recruiter) {
    const error = new Error("Recruiter not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.firstName !== undefined) {
    recruiter.firstName = updateData.firstName.trim();
  }
  if (updateData.lastName !== undefined) {
    recruiter.lastName = updateData.lastName.trim();
  }
  if (updateData.phone !== undefined) {
    recruiter.phone = updateData.phone ? updateData.phone.trim() : null;
  }

  await recruiter.save();

  return {
    _id: recruiter._id,
    firstName: recruiter.firstName,
    lastName: recruiter.lastName,
    email: recruiter.email,
    phone: recruiter.phone,
    role: recruiter.role,
    companyId: recruiter.companyId,
    isActive: recruiter.isActive,
    isEmailVerified: recruiter.isEmailVerified,
    createdAt: recruiter.createdAt,
    updatedAt: recruiter.updatedAt,
  };
};

/**
 * Activate or deactivate a recruiter (enforces tenant isolation)
 */
const updateRecruiterStatus = async ({ companyId, recruiterId, isActive }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(recruiterId, "recruiter ID");

  const recruiter = await User.findOne({
    _id: recruiterId,
    companyId,
    role: "RECRUITER",
  });

  if (!recruiter) {
    const error = new Error("Recruiter not found for this company");
    error.statusCode = 404;
    throw error;
  }

  recruiter.isActive = isActive;

  // If deactivating, immediately revoke active refresh tokens
  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: recruiter._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  await recruiter.save();

  return {
    _id: recruiter._id,
    firstName: recruiter.firstName,
    lastName: recruiter.lastName,
    email: recruiter.email,
    phone: recruiter.phone,
    role: recruiter.role,
    companyId: recruiter.companyId,
    isActive: recruiter.isActive,
    isEmailVerified: recruiter.isEmailVerified,
    updatedAt: recruiter.updatedAt,
  };
};

/**
 * Resend account setup email to a recruiter with a fresh token
 */
const resendRecruiterSetupEmail = async ({ companyId, recruiterId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(recruiterId, "recruiter ID");

  const recruiter = await User.findOne({
    _id: recruiterId,
    companyId,
    role: "RECRUITER",
  });

  if (!recruiter) {
    const error = new Error("Recruiter not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (recruiter.isEmailVerified) {
    const error = new Error("This recruiter has already completed account setup");
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(companyId);

  // Invalidate any existing unconsumed setup tokens
  await AccountSetup.updateMany(
    { userId: recruiter._id, isConsumed: false },
    { $set: { isConsumed: true } },
  );

  // Generate new token
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: recruiter._id,
    email: recruiter.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  await sendRecruiterSetupEmail(
    recruiter.email,
    recruiter.firstName,
    company?.name || "Company",
    rawToken,
  );

  return {
    message: "Setup invitation email resent successfully",
  };
};

module.exports = {
  createRecruiter,
  getRecruiters,
  getRecruiterById,
  updateRecruiter,
  updateRecruiterStatus,
  resendRecruiterSetupEmail,
};
