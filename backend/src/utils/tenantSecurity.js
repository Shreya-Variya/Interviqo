const mongoose = require("mongoose");

/**
 * Tenant Security Utilities
 *
 * Centralized helpers to enforce multi-tenant isolation, prevent
 * parameter tampering, and protect sensitive ownership fields.
 */

const PROTECTED_FIELDS = Object.freeze([
  "companyId",
  "role",
  "createdBy",
  "subscriptionId",
  "status",
  "password",
  "_id",
  "isEmailVerified",
]);

/**
 * Validate that an ID is a valid MongoDB ObjectId
 */
const isValidObjectId = (id) => {
  return !!id && mongoose.Types.ObjectId.isValid(id);
};

/**
 * Verify tenant access:
 * - SUPER_ADMIN has platform-wide authority.
 * - Non-super-admins are strictly confined to their authenticated req.user.companyId.
 *
 * Throws 403 if tenant boundaries are violated.
 */
const validateTenantAccess = (req, targetCompanyId) => {
  if (!req.user) {
    const error = new Error("Authentication required");
    error.statusCode = 401;
    throw error;
  }

  // Super Admin has platform-wide authority
  if (req.user.role === "SUPER_ADMIN") {
    return true;
  }

  if (!req.user.companyId) {
    const error = new Error("You must belong to a company to access this resource");
    error.statusCode = 403;
    throw error;
  }

  if (
    !targetCompanyId ||
    req.user.companyId.toString() !== targetCompanyId.toString()
  ) {
    const error = new Error(
      "Access denied: You do not have permission to access another company's resources",
    );
    error.statusCode = 403;
    throw error;
  }

  return true;
};

/**
 * Verify resource tenant ownership.
 * If resource does not belong to the user's company, throws 404
 * (using 404 prevents leaking existence of other tenants' records).
 */
const verifyResourceTenantOwnership = (
  resource,
  req,
  companyIdField = "companyId",
) => {
  if (!resource) {
    const error = new Error("Resource not found");
    error.statusCode = 404;
    throw error;
  }

  // Super Admin can access any tenant resource
  if (req.user?.role === "SUPER_ADMIN") {
    return true;
  }

  const resourceCompanyId = resource[companyIdField]?.toString();
  const userCompanyId = req.user?.companyId?.toString();

  if (!userCompanyId || resourceCompanyId !== userCompanyId) {
    const error = new Error("Resource not found");
    error.statusCode = 404; // Return 404 to avoid leaking cross-tenant existence
    throw error;
  }

  return true;
};

/**
 * Strip protected fields from update payloads to prevent privilege escalation
 * or tenant hijacking.
 */
const stripProtectedFields = (data, additionalProhibited = []) => {
  if (!data || typeof data !== "object") return data;

  const prohibited = new Set([...PROTECTED_FIELDS, ...additionalProhibited]);
  const cleaned = { ...data };

  for (const field of prohibited) {
    delete cleaned[field];
  }

  return cleaned;
};

/**
 * Build tenant-scoped query filter.
 * Ensures database queries for tenant users always bind to req.user.companyId.
 */
const buildTenantQuery = (req, baseQuery = {}) => {
  if (req.user?.role === "SUPER_ADMIN") {
    return baseQuery;
  }

  if (!req.user?.companyId) {
    const error = new Error("You must belong to a company to access this resource");
    error.statusCode = 403;
    throw error;
  }

  return {
    ...baseQuery,
    companyId: req.user.companyId,
  };
};

/**
 * Synchronize company status with subscription expiration.
 * If company is ACTIVE but its subscription is past endDate:
 * 1. Mark subscription as EXPIRED
 * 2. Mark company as SUSPENDED
 * 3. Revoke all active refresh tokens for the company's users
 * Returns the refreshed/updated company object.
 */
const syncCompanySubscriptionStatus = async (company) => {
  if (!company || company.status !== "ACTIVE") {
    return company;
  }

  const Subscription = require("../models/Subscription");
  const sub = await Subscription.findOne({ companyId: company._id });
  if (
    sub &&
    sub.status === "ACTIVE" &&
    sub.endDate &&
    new Date(sub.endDate) < new Date()
  ) {
    sub.status = "EXPIRED";
    await sub.save();

    company.status = "SUSPENDED";
    await company.save();

    const User = require("../models/User");
    const RefreshToken = require("../models/RefreshToken");

    const userIds = await User.find({ companyId: company._id }).distinct("_id");
    if (userIds.length > 0) {
      await RefreshToken.updateMany(
        { userId: { $in: userIds }, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    }
  }

  return company;
};

module.exports = {
  PROTECTED_FIELDS,
  isValidObjectId,
  validateTenantAccess,
  verifyResourceTenantOwnership,
  stripProtectedFields,
  buildTenantQuery,
  syncCompanySubscriptionStatus,
};
