const mongoose = require("mongoose");
const Company = require("../models/Company");
const Subscription = require("../models/Subscription");
const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const { PLAN_DEFAULTS } = require("../validators/subscriptionValidator");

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
 * Map subscription status to corresponding company status:
 * - ACTIVE    -> ACTIVE
 * - EXPIRED   -> SUSPENDED
 * - CANCELLED -> INACTIVE
 * - PENDING   -> PENDING
 */
const mapSubscriptionStatusToCompanyStatus = (subStatus) => {
  switch (subStatus) {
    case "ACTIVE":
      return "ACTIVE";
    case "EXPIRED":
      return "SUSPENDED";
    case "CANCELLED":
      return "INACTIVE";
    case "PENDING":
      return "PENDING";
    default:
      return null;
  }
};

/**
 * Synchronize all subscriptions whose endDate has passed:
 * Automatically update subscription status from ACTIVE to EXPIRED
 * and company status from ACTIVE to SUSPENDED.
 * Also revokes active refresh tokens for affected company users.
 */
const syncExpiredSubscriptions = async () => {
  try {
    const now = new Date();
    const expiredSubs = await Subscription.find({
      status: "ACTIVE",
      endDate: { $ne: null, $lt: now },
    });

    if (expiredSubs.length > 0) {
      const subIds = expiredSubs.map((s) => s._id);
      const companyIds = expiredSubs.map((s) => s.companyId);

      // 1. Mark subscriptions as EXPIRED
      await Subscription.updateMany(
        { _id: { $in: subIds } },
        { $set: { status: "EXPIRED" } },
      );

      // 2. Automatically update company status from ACTIVE to SUSPENDED
      const activeCompaniesToSuspend = await Company.find({
        _id: { $in: companyIds },
        status: "ACTIVE",
      }).distinct("_id");

      if (activeCompaniesToSuspend.length > 0) {
        await Company.updateMany(
          { _id: { $in: activeCompaniesToSuspend } },
          { $set: { status: "SUSPENDED" } },
        );

        const companyUserIds = await User.find({
          companyId: { $in: activeCompaniesToSuspend },
        }).distinct("_id");

        if (companyUserIds.length > 0) {
          await RefreshToken.updateMany(
            { userId: { $in: companyUserIds }, revokedAt: null },
            { $set: { revokedAt: now } },
          );
        }
      }
    }
  } catch (error) {
    console.error("[SubscriptionService] syncExpiredSubscriptions error:", error.message);
  }
};

/**
 * Helper to run operations within a MongoDB transaction if replica set is supported,
 * or gracefully execute directly if running on a standalone instance.
 */
const runInTransactionIfSupported = async (fn) => {
  let session = null;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    const result = await fn(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    if (session) {
      try {
        await session.abortTransaction();
      } catch (_) {
        // Ignore abort errors
      }
    }
    // If transactions are not supported by the MongoDB deployment (e.g. standalone)
    if (
      error.message &&
      (error.message.includes("Transaction numbers are only allowed on a replica set") ||
        error.message.includes("transactions are not supported"))
    ) {
      return await fn(null);
    }
    throw error;
  } finally {
    if (session) {
      session.endSession();
    }
  }
};

/**
 * Check and apply auto-expiration if active subscription's endDate has passed
 */
const checkAutoExpiration = async (subscription) => {
  if (
    subscription &&
    subscription.status === "ACTIVE" &&
    subscription.endDate &&
    new Date(subscription.endDate) < new Date()
  ) {
    subscription.status = "EXPIRED";
    await subscription.save();

    // Automatically update company status from ACTIVE to SUSPENDED
    const company = await Company.findById(subscription.companyId);
    if (company && company.status === "ACTIVE") {
      company.status = "SUSPENDED";
      await company.save();

      const companyUserIds = await User.find({
        companyId: subscription.companyId,
      }).distinct("_id");

      if (companyUserIds.length > 0) {
        await RefreshToken.updateMany(
          { userId: { $in: companyUserIds }, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
      }
    }
  }
  return subscription;
};

/**
 * Retrieve subscription details for a specific company (Super Admin)
 */
const getCompanySubscription = async ({ companyId }) => {
  validateObjectId(companyId, "company ID");

  await syncExpiredSubscriptions();

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  let subscription = await Subscription.findOne({ companyId });
  if (subscription) {
    subscription = await checkAutoExpiration(subscription);
  }

  const refreshedCompany = await Company.findById(companyId);

  return {
    subscription,
    company: {
      _id: refreshedCompany._id,
      name: refreshedCompany.name,
      status: refreshedCompany.status,
      email: refreshedCompany.email,
      logo: refreshedCompany.logo,
    },
  };
};

/**
 * Create or update subscription for a specific company (Super Admin)
 */
const createOrUpdateSubscription = async ({ companyId, subscriptionData, adminId }) => {
  validateObjectId(companyId, "company ID");

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Calculate default endDate if not specified
  const startDate = new Date(subscriptionData.startDate);
  let endDate = subscriptionData.endDate ? new Date(subscriptionData.endDate) : null;

  if (!endDate) {
    endDate = new Date(startDate);
    if (subscriptionData.billingCycle === "YEARLY") {
      endDate.setFullYear(endDate.getFullYear() + 1);
    } else {
      endDate.setMonth(endDate.getMonth() + 1);
    }
  }

  if (endDate < startDate) {
    const error = new Error("End date cannot be earlier than start date");
    error.statusCode = 400;
    throw error;
  }

  if (subscriptionData.price < 0) {
    const error = new Error("Price cannot be negative");
    error.statusCode = 400;
    throw error;
  }

  // Default features from PLAN_DEFAULTS if none provided
  let features = subscriptionData.features;
  if (!features || features.length === 0) {
    const planConfig = PLAN_DEFAULTS[subscriptionData.plan];
    if (planConfig && planConfig.features) {
      features = [...planConfig.features];
    } else {
      features = [];
    }
  }

  // Determine initial status based on dates
  let status = subscriptionData.status || "ACTIVE";
  if (status === "ACTIVE" && endDate && endDate < new Date()) {
    status = "EXPIRED";
  }

  const targetCompanyStatus = mapSubscriptionStatusToCompanyStatus(status);

  const result = await runInTransactionIfSupported(async (session) => {
    const opts = session ? { session } : {};

    let subscription = await Subscription.findOne({ companyId }, null, opts);

    if (subscription) {
      subscription.plan = subscriptionData.plan;
      subscription.status = status;
      subscription.price = subscriptionData.price;
      subscription.billingCycle = subscriptionData.billingCycle;
      subscription.startDate = startDate;
      subscription.endDate = endDate;
      subscription.features = features;
      if (subscriptionData.paymentId !== undefined) {
        subscription.paymentId = subscriptionData.paymentId;
      }
      await subscription.save(opts);
    } else {
      const [newSub] = await Subscription.create(
        [
          {
            companyId: company._id,
            plan: subscriptionData.plan,
            status,
            price: subscriptionData.price,
            billingCycle: subscriptionData.billingCycle,
            startDate,
            endDate,
            features,
            paymentId: subscriptionData.paymentId || null,
          },
        ],
        opts,
      );
      subscription = newSub;
    }

    // Ensure company references this subscription and update company status accordingly
    const companyUpdates = {
      subscriptionId: subscription._id,
    };
    if (targetCompanyStatus) {
      companyUpdates.status = targetCompanyStatus;
    }

    const updatedCompany = await Company.findByIdAndUpdate(
      company._id,
      companyUpdates,
      { ...opts, returnDocument: "after" },
    );

    // If company became SUSPENDED or INACTIVE, revoke active refresh tokens
    if (targetCompanyStatus === "SUSPENDED" || targetCompanyStatus === "INACTIVE") {
      const companyUserIds = await User.find(
        { companyId: company._id },
        null,
        opts,
      ).distinct("_id");
      if (companyUserIds.length > 0) {
        await RefreshToken.updateMany(
          { userId: { $in: companyUserIds }, revokedAt: null },
          { $set: { revokedAt: new Date() } },
          opts,
        );
      }
    }

    return { subscription, company: updatedCompany };
  });

  try {
    const { notifySubscriptionEvent } = require("./notificationService");
    notifySubscriptionEvent({
      company: result.company,
      subscription: result.subscription,
      eventType: "SUBSCRIPTION_UPDATED",
    }).catch(() => {});
  } catch (sockErr) {
    console.error("Non-fatal: Failed to dispatch subscription event notification:", sockErr.message);
  }

  return result;
};

/**
 * Update subscription status (Super Admin)
 */
const updateSubscriptionStatus = async ({ companyId, status, reason, adminId }) => {
  validateObjectId(companyId, "company ID");

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  const subscription = await Subscription.findOne({ companyId });
  if (!subscription) {
    const error = new Error("Subscription not found for this company");
    error.statusCode = 404;
    throw error;
  }

  // Business rule: If setting to ACTIVE, verify endDate is in the future
  if (status === "ACTIVE" && subscription.endDate && new Date(subscription.endDate) < new Date()) {
    const error = new Error(
      "Cannot activate an expired subscription with an end date in the past. Please renew or extend the subscription.",
    );
    error.statusCode = 400;
    throw error;
  }

  subscription.status = status;
  await subscription.save();

  // Sync company status according to subscription status
  const targetCompanyStatus = mapSubscriptionStatusToCompanyStatus(status);
  let updatedCompany = company;
  if (targetCompanyStatus) {
    updatedCompany = await Company.findByIdAndUpdate(
      company._id,
      { status: targetCompanyStatus },
      { returnDocument: "after" },
    );

    if (targetCompanyStatus === "SUSPENDED" || targetCompanyStatus === "INACTIVE") {
      const companyUserIds = await User.find({
        companyId: company._id,
      }).distinct("_id");
      if (companyUserIds.length > 0) {
        await RefreshToken.updateMany(
          { userId: { $in: companyUserIds }, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
      }
    }
  }

  try {
    const { notifySubscriptionEvent } = require("./notificationService");
    notifySubscriptionEvent({
      company: updatedCompany,
      subscription,
      eventType: status === "EXPIRED" ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_UPDATED",
    }).catch(() => {});
  } catch (sockErr) {
    console.error("Non-fatal: Failed to dispatch subscription event notification:", sockErr.message);
  }

  return { subscription, company: updatedCompany };
};

/**
 * Renew or extend an existing subscription (Super Admin)
 */
const renewSubscription = async ({ companyId, renewalData, adminId }) => {
  validateObjectId(companyId, "company ID");

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  const subscription = await Subscription.findOne({ companyId });
  if (!subscription) {
    const error = new Error(
      "No subscription found to renew. Please assign a subscription plan first.",
    );
    error.statusCode = 404;
    throw error;
  }

  const billingCycle = renewalData.billingCycle || subscription.billingCycle || "MONTHLY";
  const durationMonths =
    renewalData.extendDurationMonths || (billingCycle === "YEARLY" ? 12 : 1);

  if (renewalData.price !== undefined && renewalData.price < 0) {
    const error = new Error("Price cannot be negative");
    error.statusCode = 400;
    throw error;
  }

  // Calculate new end date:
  // If current endDate is in the future, extend from current endDate
  // Otherwise, start fresh from now
  const now = new Date();
  let baseDate = now;
  if (subscription.endDate && new Date(subscription.endDate) > now) {
    baseDate = new Date(subscription.endDate);
  } else {
    subscription.startDate = now;
  }

  const newEndDate = new Date(baseDate);
  newEndDate.setMonth(newEndDate.getMonth() + durationMonths);

  subscription.endDate = newEndDate;
  subscription.status = "ACTIVE";
  subscription.billingCycle = billingCycle;

  if (renewalData.plan) {
    subscription.plan = renewalData.plan;
    // Auto-update features to new plan if not customized
    const planConfig = PLAN_DEFAULTS[renewalData.plan];
    if (planConfig && planConfig.features) {
      subscription.features = [...planConfig.features];
    }
  }

  if (renewalData.price !== undefined) {
    subscription.price = renewalData.price;
  }

  await subscription.save();

  // Ensure company points to this subscription and status is updated to ACTIVE
  const updatedCompany = await Company.findByIdAndUpdate(
    company._id,
    { subscriptionId: subscription._id, status: "ACTIVE" },
    { returnDocument: "after" },
  );

  try {
    const { notifySubscriptionEvent } = require("./notificationService");
    notifySubscriptionEvent({
      company: updatedCompany,
      subscription,
      eventType: "SUBSCRIPTION_UPDATED",
    }).catch(() => {});
  } catch (sockErr) {
    console.error("Non-fatal: Failed to dispatch subscription event notification:", sockErr.message);
  }

  return { subscription, company: updatedCompany };
};

/**
 * Retrieve authenticated Company Admin's company subscription
 */
const getCompanyAdminSubscription = async ({ user }) => {
  if (!user || user.role !== "COMPANY_ADMIN") {
    const error = new Error("Unauthorized. Only Company Admins can access this resource.");
    error.statusCode = 403;
    throw error;
  }

  if (!user.companyId) {
    const error = new Error("You are not associated with any company");
    error.statusCode = 403;
    throw error;
  }

  await syncExpiredSubscriptions();

  const company = await Company.findById(user.companyId).select(
    "name email phone website industry companySize status logo",
  );

  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  let subscription = await Subscription.findOne({ companyId: user.companyId });
  if (subscription) {
    subscription = await checkAutoExpiration(subscription);
  }

  const refreshedCompany = await Company.findById(user.companyId).select(
    "name email phone website industry companySize status logo",
  );

  return {
    company: refreshedCompany,
    subscription,
  };
};

module.exports = {
  getCompanySubscription,
  createOrUpdateSubscription,
  updateSubscriptionStatus,
  renewSubscription,
  getCompanyAdminSubscription,
  syncExpiredSubscriptions,
  mapSubscriptionStatusToCompanyStatus,
};
