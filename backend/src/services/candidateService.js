const mongoose = require("mongoose");
const crypto = require("crypto");
const User = require("../models/User");
const Company = require("../models/Company");
const AccountSetup = require("../models/AccountSetup");
const RefreshToken = require("../models/RefreshToken");
const { hashPassword } = require("../utils/password");
const { generateResetToken, hashResetToken } = require("../utils/otp");
const { sendCandidateSetupEmail } = require("./emailService");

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
 * Create a new Candidate for the authenticated company
 */
const createCandidate = async ({ companyId, candidateData }) => {
  validateObjectId(companyId, "company ID");

  // Verify company exists
  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Validate company status is eligible for adding candidates
  if (company.status === "SUSPENDED" || company.status === "INACTIVE") {
    const error = new Error(
      `Cannot register a candidate for a ${company.status.toLowerCase()} company`,
    );
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = candidateData.email.toLowerCase().trim();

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

  const candidate = await User.create({
    firstName: candidateData.firstName.trim(),
    lastName: candidateData.lastName.trim(),
    email: normalizedEmail,
    phone: candidateData.phone ? candidateData.phone.trim() : null,
    password: hashedPassword,
    role: "CANDIDATE", // Strictly enforced server-side
    companyId: company._id, // Strictly scoped to authenticated company
    isActive: true,
    isEmailVerified: false,
  });

  // Generate secure time-limited account setup token (valid for 24 hours)
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: candidate._id,
    email: candidate.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  // Send invitation email with setup link
  try {
    await sendCandidateSetupEmail(
      candidate.email,
      candidate.firstName,
      company.name,
      rawToken,
    );
  } catch (emailError) {
    console.error("Failed to send candidate setup email:", emailError.message);
  }

  return {
    _id: candidate._id,
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    email: candidate.email,
    phone: candidate.phone,
    role: candidate.role,
    companyId: candidate.companyId,
    isActive: candidate.isActive,
    isEmailVerified: candidate.isEmailVerified,
    createdAt: candidate.createdAt,
    updatedAt: candidate.updatedAt,
  };
};

/**
 * List candidates for the authenticated company with pagination, search, status filtering, and sorting
 */
const getCandidates = async ({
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
    role: "CANDIDATE",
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

  const candidates = await User.find(query)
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
    candidates,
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
 * Get details for a specific candidate (enforces tenant isolation)
 */
const getCandidateById = async ({ companyId, candidateId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(candidateId, "candidate ID");

  const candidate = await User.findOne({
    _id: candidateId,
    companyId,
    role: "CANDIDATE",
  }).select("-password");

  if (!candidate) {
    const error = new Error("Candidate not found for this company");
    error.statusCode = 404;
    throw error;
  }

  return candidate;
};

/**
 * Update permitted profile fields for a candidate (enforces tenant isolation)
 */
const updateCandidate = async ({ companyId, candidateId, updateData }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(candidateId, "candidate ID");

  const candidate = await User.findOne({
    _id: candidateId,
    companyId,
    role: "CANDIDATE",
  });

  if (!candidate) {
    const error = new Error("Candidate not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.firstName !== undefined) {
    candidate.firstName = updateData.firstName.trim();
  }
  if (updateData.lastName !== undefined) {
    candidate.lastName = updateData.lastName.trim();
  }
  if (updateData.phone !== undefined) {
    candidate.phone = updateData.phone ? updateData.phone.trim() : null;
  }

  await candidate.save();

  return {
    _id: candidate._id,
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    email: candidate.email,
    phone: candidate.phone,
    role: candidate.role,
    companyId: candidate.companyId,
    isActive: candidate.isActive,
    isEmailVerified: candidate.isEmailVerified,
    createdAt: candidate.createdAt,
    updatedAt: candidate.updatedAt,
  };
};

/**
 * Activate or deactivate a candidate (enforces tenant isolation)
 */
const updateCandidateStatus = async ({ companyId, candidateId, isActive }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(candidateId, "candidate ID");

  const candidate = await User.findOne({
    _id: candidateId,
    companyId,
    role: "CANDIDATE",
  });

  if (!candidate) {
    const error = new Error("Candidate not found for this company");
    error.statusCode = 404;
    throw error;
  }

  candidate.isActive = isActive;

  // If deactivating, immediately revoke active refresh tokens
  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: candidate._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  await candidate.save();

  return {
    _id: candidate._id,
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    email: candidate.email,
    phone: candidate.phone,
    role: candidate.role,
    companyId: candidate.companyId,
    isActive: candidate.isActive,
    isEmailVerified: candidate.isEmailVerified,
    updatedAt: candidate.updatedAt,
  };
};

/**
 * Resend account setup email to a candidate with a fresh token
 */
const resendCandidateSetupEmail = async ({ companyId, candidateId }) => {
  validateObjectId(companyId, "company ID");
  validateObjectId(candidateId, "candidate ID");

  const candidate = await User.findOne({
    _id: candidateId,
    companyId,
    role: "CANDIDATE",
  });

  if (!candidate) {
    const error = new Error("Candidate not found for this company");
    error.statusCode = 404;
    throw error;
  }

  if (candidate.isEmailVerified) {
    const error = new Error("This candidate has already completed account setup");
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(companyId);

  // Invalidate any existing unconsumed setup tokens
  await AccountSetup.updateMany(
    { userId: candidate._id, isConsumed: false },
    { $set: { isConsumed: true } },
  );

  // Generate new token
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await AccountSetup.create({
    userId: candidate._id,
    email: candidate.email,
    tokenHash,
    expiresAt,
    isConsumed: false,
  });

  await sendCandidateSetupEmail(
    candidate.email,
    candidate.firstName,
    company?.name || "Company",
    rawToken,
  );

  return {
    message: "Setup invitation email resent successfully",
  };
};

module.exports = {
  createCandidate,
  getCandidates,
  getCandidateById,
  updateCandidate,
  updateCandidateStatus,
  resendCandidateSetupEmail,
};
