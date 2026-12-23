const mongoose = require("mongoose");
const Company = require("../models/Company");
const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const Subscription = require("../models/Subscription");

/**
 * Create a new company
 */
const createCompany = async ({ companyData, userId }) => {
  const normalizedEmail = companyData.email.toLowerCase();

  // Prevent duplicate company email
  const existingCompany = await Company.findOne({ email: normalizedEmail });
  if (existingCompany) {
    const error = new Error("Company with this email already exists");
    error.statusCode = 409;
    throw error;
  }

  // Strip client-supplied protected fields
  delete companyData._id;
  delete companyData.createdBy;
  delete companyData.subscriptionId;

  // Record authenticated Super Admin as creator
  const company = new Company({
    ...companyData,
    email: normalizedEmail,
    createdBy: userId,
  });

  await company.save();

  try {
    const { notifyCompanyRegistered } = require("./notificationService");
    notifyCompanyRegistered({ company, adminUser: null }).catch(() => {});
  } catch (sockErr) {
    console.error("Non-fatal: Failed to dispatch company registration notification:", sockErr.message);
  }

  return await Company.findById(company._id).populate(
    "createdBy",
    "firstName lastName email",
  );
};

/**
 * List companies with server-side pagination, search, status filtering, and sorting
 */
const getCompanies = async ({
  page = 1,
  limit = 10,
  search = "",
  status = "",
  sortBy = "createdAt",
  sortOrder = "desc",
}) => {
  const { syncExpiredSubscriptions } = require("./subscriptionService");
  await syncExpiredSubscriptions();

  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {};

  // Status filtering
  if (status && status.toUpperCase() !== "ALL") {
    const upperStatus = status.toUpperCase();
    if (["ACTIVE", "SUSPENDED", "PENDING", "INACTIVE"].includes(upperStatus)) {
      filter.status = upperStatus;
    }
  }

  // Search by name or email (safe sanitized regex)
  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escapedSearch, $options: "i" } },
      { email: { $regex: escapedSearch, $options: "i" } },
    ];
  }

  // Sorting
  const allowedSortFields = ["name", "email", "status", "createdAt", "updatedAt"];
  const sortField = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
  const sortDirection = String(sortOrder).toLowerCase() === "asc" ? 1 : -1;
  const sortOptions = { [sortField]: sortDirection };

  const skip = (parsedPage - 1) * parsedLimit;

  const [companies, total] = await Promise.all([
    Company.find(filter)
      .sort(sortOptions)
      .skip(skip)
      .limit(parsedLimit)
      .populate("createdBy", "firstName lastName email")
      .lean(),
    Company.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / parsedLimit) || 1;

  return {
    companies,
    pagination: {
      total,
      page: parsedPage,
      limit: parsedLimit,
      totalPages,
      hasNextPage: parsedPage < totalPages,
      hasPrevPage: parsedPage > 1,
    },
  };
};

/**
 * Get company details by ID
 */
const getCompanyById = async (companyId) => {
  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const { syncExpiredSubscriptions } = require("./subscriptionService");
  await syncExpiredSubscriptions();

  const company = await Company.findById(companyId).populate(
    "createdBy",
    "firstName lastName email",
  );

  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  return company;
};

/**
 * Update company general information
 */
const updateCompany = async ({ companyId, updateData }) => {
  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const existingCompany = await Company.findById(companyId);
  if (!existingCompany) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // If email is being changed, check for conflict with other companies
  if (updateData.email) {
    const normalizedEmail = updateData.email.toLowerCase();
    const emailConflict = await Company.findOne({
      email: normalizedEmail,
      _id: { $ne: companyId },
    });

    if (emailConflict) {
      const error = new Error("Company with this email already exists");
      error.statusCode = 409;
      throw error;
    }

    updateData.email = normalizedEmail;
  }

  // Strip protected fields to prevent tampering
  delete updateData._id;
  delete updateData.createdBy;
  delete updateData.subscriptionId;
  delete updateData.status;

  const updatedCompany = await Company.findByIdAndUpdate(
    companyId,
    { $set: updateData },
    { returnDocument: "after", runValidators: true },
  ).populate("createdBy", "firstName lastName email");

  return updatedCompany;
};

/**
 * Map company status to corresponding subscription status:
 * - ACTIVE    -> ACTIVE
 * - SUSPENDED -> EXPIRED
 * - INACTIVE  -> CANCELLED
 * - PENDING   -> PENDING
 */
const mapCompanyStatusToSubscriptionStatus = (companyStatus) => {
  switch (companyStatus) {
    case "ACTIVE":
      return "ACTIVE";
    case "SUSPENDED":
      return "EXPIRED";
    case "INACTIVE":
      return "CANCELLED";
    case "PENDING":
      return "PENDING";
    default:
      return null;
  }
};

/**
 * Update company status (Activate, Suspend, Deactivate)
 */
const updateCompanyStatus = async ({ companyId, status }) => {
  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const allowedStatuses = ["ACTIVE", "SUSPENDED", "PENDING", "INACTIVE"];
  if (!allowedStatuses.includes(status)) {
    const error = new Error("Invalid company status");
    error.statusCode = 400;
    throw error;
  }

  const updatedCompany = await Company.findByIdAndUpdate(
    companyId,
    { $set: { status } },
    { returnDocument: "after", runValidators: true },
  ).populate("createdBy", "firstName lastName email");

  if (!updatedCompany) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Tenant Security: If company is suspended or deactivated, immediately revoke active refresh tokens
  if (status === "SUSPENDED" || status === "INACTIVE") {
    const companyUserIds = await User.find({ companyId: updatedCompany._id }).distinct("_id");
    if (companyUserIds.length > 0) {
      await RefreshToken.updateMany(
        { userId: { $in: companyUserIds }, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    }
  }

  // Synchronize corresponding subscription status
  const targetSubStatus = mapCompanyStatusToSubscriptionStatus(status);
  if (targetSubStatus) {
    const subscription = await Subscription.findOne({ companyId: updatedCompany._id });
    if (subscription) {
      subscription.status = targetSubStatus;

      // If activating company and subscription endDate is in the past, extend endDate to prevent instant re-suspension
      if (
        targetSubStatus === "ACTIVE" &&
        subscription.endDate &&
        new Date(subscription.endDate) <= new Date()
      ) {
        const now = new Date();
        const newEnd = new Date(now);
        if (subscription.billingCycle === "YEARLY") {
          newEnd.setFullYear(newEnd.getFullYear() + 1);
        } else {
          newEnd.setMonth(newEnd.getMonth() + 1);
        }
        subscription.endDate = newEnd;
      }

      await subscription.save();
    }
  }

  return updatedCompany;
};

module.exports = {
  createCompany,
  getCompanies,
  getCompanyById,
  updateCompany,
  updateCompanyStatus,
  mapCompanyStatusToSubscriptionStatus,
};
