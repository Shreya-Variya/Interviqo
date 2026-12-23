const mongoose = require("mongoose");
const crypto = require("crypto");
const User = require("../models/User");
const Company = require("../models/Company");
const AccountSetup = require("../models/AccountSetup");
const RefreshToken = require("../models/RefreshToken");
const { hashPassword } = require("../utils/password");
const { generateResetToken, hashResetToken } = require("../utils/otp");
const { sendInterviewerSetupEmail } = require("./emailService");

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
 * Create a new Interviewer for the authenticated company
 */
const createInterviewer = async ({ companyId, interviewerData }) => {
  validateObjectId(companyId, "company ID");

  // Verify company exists
  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Validate company status is eligible for adding interviewers
  if (company.status === "SUSPENDED" || company.status === "INACTIVE") {
    const error = new Error(
      `Cannot register an interviewer for a ${company.status.toLowerCase()} company`,
    );
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = interviewerData.email.toLowerCase().trim();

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

  const interviewer = await User.create({
    firstName: interviewerData.firstName.trim(),
    lastName: interviewerData.lastName.trim(),
    email: normalizedEmail,
    phone: interviewerData.phone ? interviewerData.phone.trim() : null,
    password: hashedPassword,
    role: "INTERVIEWER", // Strictly enforced server-side
    companyId: company._id, // Strictly scoped to authenticated company
    isActive: true,
    isEmailVerified: false,
  });

  // Generate secure time-limited account setup token (valid for 24 hours)
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: interviewer._id,
    email: interviewer.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  // Send invitation email with setup link
  try {
    await sendInterviewerSetupEmail(
      interviewer.email,
      interviewer.firstName,
      company.name,
      rawToken,
    );
  } catch (emailError) {
    console.error("Failed to send interviewer setup email:", emailError.message);
  }

  return {
    _id: interviewer._id,
    firstName: interviewer.firstName,
    lastName: interviewer.lastName,
    email: interviewer.email,
    phone: interviewer.phone,
    role: interviewer.role,
    companyId: interviewer.companyId,
    isActive: interviewer.isActive,
    isEmailVerified: interviewer.isEmailVerified,
    createdAt: interviewer.createdAt,
    updatedAt: interviewer.updatedAt,
  };
};

/**
 * List interviewers for the authenticated company with pagination, search, status filtering, and sorting
 */
const getInterviewers = async ({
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
    role: "INTERVIEWER",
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

  const interviewers = await User.find(query)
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
    interviewers,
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
 * Get details for a specific interviewer (enforces tenant isolation)
 */
const getInterviewerById = async ({ companyId, interviewerId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(interviewerId, "interviewer ID");

  const interviewer = await User.findOne({
    _id: interviewerId,
    companyId,
    role: "INTERVIEWER",
  }).select("-password");

  if (!interviewer) {
    const error = new Error("Interviewer not found for this company");
    error.statusCode = 404;
    throw error;
  }

  return interviewer;
};

/**
 * Update permitted profile fields for an interviewer (enforces tenant isolation)
 */
const updateInterviewer = async ({ companyId, interviewerId, updateData }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(interviewerId, "interviewer ID");

  const interviewer = await User.findOne({
    _id: interviewerId,
    companyId,
    role: "INTERVIEWER",
  });

  if (!interviewer) {
    const error = new Error("Interviewer not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.firstName !== undefined) {
    interviewer.firstName = updateData.firstName.trim();
  }
  if (updateData.lastName !== undefined) {
    interviewer.lastName = updateData.lastName.trim();
  }
  if (updateData.phone !== undefined) {
    interviewer.phone = updateData.phone ? updateData.phone.trim() : null;
  }

  await interviewer.save();

  return {
    _id: interviewer._id,
    firstName: interviewer.firstName,
    lastName: interviewer.lastName,
    email: interviewer.email,
    phone: interviewer.phone,
    role: interviewer.role,
    companyId: interviewer.companyId,
    isActive: interviewer.isActive,
    isEmailVerified: interviewer.isEmailVerified,
    createdAt: interviewer.createdAt,
    updatedAt: interviewer.updatedAt,
  };
};

/**
 * Activate or deactivate an interviewer (enforces tenant isolation)
 */
const updateInterviewerStatus = async ({ companyId, interviewerId, isActive }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(interviewerId, "interviewer ID");

  const interviewer = await User.findOne({
    _id: interviewerId,
    companyId,
    role: "INTERVIEWER",
  });

  if (!interviewer) {
    const error = new Error("Interviewer not found for this company");
    error.statusCode = 404;
    throw error;
  }

  interviewer.isActive = isActive;

  // If deactivating, immediately revoke active refresh tokens
  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: interviewer._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  await interviewer.save();

  return {
    _id: interviewer._id,
    firstName: interviewer.firstName,
    lastName: interviewer.lastName,
    email: interviewer.email,
    phone: interviewer.phone,
    role: interviewer.role,
    companyId: interviewer.companyId,
    isActive: interviewer.isActive,
    isEmailVerified: interviewer.isEmailVerified,
    updatedAt: interviewer.updatedAt,
  };
};

/**
 * Resend account setup email to an interviewer with a fresh token
 */
const resendInterviewerSetupEmail = async ({ companyId, interviewerId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(interviewerId, "interviewer ID");

  const interviewer = await User.findOne({
    _id: interviewerId,
    companyId,
    role: "INTERVIEWER",
  });

  if (!interviewer) {
    const error = new Error("Interviewer not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (interviewer.isEmailVerified) {
    const error = new Error("This interviewer has already completed account setup");
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(companyId);

  // Invalidate any existing unconsumed setup tokens
  await AccountSetup.updateMany(
    { userId: interviewer._id, isConsumed: false },
    { $set: { isConsumed: true } },
  );

  // Generate new token
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: interviewer._id,
    email: interviewer.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  await sendInterviewerSetupEmail(
    interviewer.email,
    interviewer.firstName,
    company?.name || "Company",
    rawToken,
  );

  return {
    message: "Setup invitation email resent successfully",
  };
};

module.exports = {
  createInterviewer,
  getInterviewers,
  getInterviewerById,
  updateInterviewer,
  updateInterviewerStatus,
  resendInterviewerSetupEmail,
};
