const mongoose = require("mongoose");
const Company = require("../models/Company");
const Subscription = require("../models/Subscription");
const User = require("../models/User");
const Job = require("../models/Job");
const { stripProtectedFields, syncCompanySubscriptionStatus } = require("../utils/tenantSecurity");

/**
 * Super Admin Dashboard Overview
 * Aggregates real-time platform statistics across companies, subscriptions, and admins
 */
const getSuperAdminDashboardOverview = async () => {
  const { syncExpiredSubscriptions } = require("./subscriptionService");
  await syncExpiredSubscriptions();

  // 1. Company counts
  const [
    totalCompanies,
    activeCompanies,
    suspendedCompanies,
    pendingCompanies,
    inactiveCompanies,
  ] = await Promise.all([
    Company.countDocuments(),
    Company.countDocuments({ status: "ACTIVE" }),
    Company.countDocuments({ status: "SUSPENDED" }),
    Company.countDocuments({ status: "PENDING" }),
    Company.countDocuments({ status: "INACTIVE" }),
  ]);

  // 2. Company Admin counts
  const [totalAdmins, activeAdmins] = await Promise.all([
    User.countDocuments({ role: "COMPANY_ADMIN" }),
    User.countDocuments({ role: "COMPANY_ADMIN", isActive: true }),
  ]);

  // 3. Subscription counts & Plan Distribution
  const [
    totalSubscriptions,
    activeSubscriptions,
    expiredSubscriptions,
    cancelledSubscriptions,
    activeSubDocs,
  ] = await Promise.all([
    Subscription.countDocuments(),
    Subscription.countDocuments({ status: "ACTIVE" }),
    Subscription.countDocuments({ status: "EXPIRED" }),
    Subscription.countDocuments({ status: "CANCELLED" }),
    Subscription.find({ status: "ACTIVE" }).select("price billingCycle plan"),
  ]);

  // Calculate MRR and Plan Distribution
  const plans = {
    FREE: 0,
    STARTER: 0,
    PROFESSIONAL: 0,
    ENTERPRISE: 0,
  };

  let mrr = 0;
  for (const sub of activeSubDocs) {
    if (plans[sub.plan] !== undefined) {
      plans[sub.plan] += 1;
    }
    if (sub.billingCycle === "YEARLY") {
      mrr += Math.round((sub.price || 0) / 12);
    } else {
      mrr += sub.price || 0;
    }
  }

  // 4. Recent 5 registered companies
  const recentCompanies = await Company.find()
    .sort({ createdAt: -1 })
    .limit(5)
    .populate("subscriptionId", "plan status price billingCycle")
    .populate("createdBy", "firstName lastName email");

  return {
    companies: {
      total: totalCompanies,
      active: activeCompanies,
      suspended: suspendedCompanies,
      pending: pendingCompanies,
      inactive: inactiveCompanies,
    },
    subscriptions: {
      total: totalSubscriptions,
      active: activeSubscriptions,
      expired: expiredSubscriptions,
      cancelled: cancelledSubscriptions,
      mrr,
      plans,
    },
    admins: {
      total: totalAdmins,
      active: activeAdmins,
      pendingSetup: Math.max(0, totalAdmins - activeAdmins),
    },
    recentCompanies,
  };
};

/**
 * Company Admin Dashboard Overview
 * Scoped strictly to authenticated user's company
 */
const getCompanyAdminDashboardOverview = async ({ companyId }) => {
  if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Synchronize auto-expiration if subscription has reached end date
  const updatedCompany = await syncCompanySubscriptionStatus(company);
  let subscription = await Subscription.findOne({ companyId });

  // Calculate days remaining
  let daysRemaining = null;
  if (subscription && subscription.endDate) {
    const diff = new Date(subscription.endDate) - new Date();
    daysRemaining = Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  // Admins in this company
  const admins = await User.find({
    companyId,
    role: "COMPANY_ADMIN",
  })
    .select("firstName lastName email phone isActive isEmailVerified createdAt")
    .sort({ createdAt: -1 });

  // Recruiters count in this company
  const recruitersCount = await User.countDocuments({
    companyId,
    role: "RECRUITER",
  });

  // Interviewers count in this company
  const interviewersCount = await User.countDocuments({
    companyId,
    role: "INTERVIEWER",
  });

  // Candidates count in this company
  const candidatesCount = await User.countDocuments({
    companyId,
    role: "CANDIDATE",
  });

  // Job counts in this company
  const [
    totalJobs,
    publishedJobs,
    draftJobs,
    closedJobs,
    archivedJobs,
  ] = await Promise.all([
    Job.countDocuments({ companyId }),
    Job.countDocuments({ companyId, status: "PUBLISHED" }),
    Job.countDocuments({ companyId, status: "DRAFT" }),
    Job.countDocuments({ companyId, status: "CLOSED" }),
    Job.countDocuments({ companyId, status: "ARCHIVED" }),
  ]);

  return {
    company: updatedCompany || company,
    subscription,
    stats: {
      adminsCount: admins.length,
      recruitersCount,
      interviewersCount,
      candidatesCount,
      jobsCount: totalJobs,
      jobs: {
        total: totalJobs,
        published: publishedJobs,
        draft: draftJobs,
        closed: closedJobs,
        archived: archivedJobs,
      },
      plan: subscription?.plan || "NONE",
      subscriptionStatus: subscription?.status || "NO_SUBSCRIPTION",
      daysRemaining,
      companyStatus: (updatedCompany || company).status,
    },
    admins,
  };
};

/**
 * Update Company Admin Profile (Permitted Company Fields Only)
 * Prevents tampering with status, subscriptionId, createdBy, email, or _id
 */
const updateCompanyAdminProfile = async ({ companyId, updateData }) => {
  if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  if (company.status === "SUSPENDED" || company.status === "INACTIVE") {
    const error = new Error(
      `Cannot update profile for a ${company.status.toLowerCase()} company`,
    );
    error.statusCode = 403;
    throw error;
  }

  // Strip all protected ownership fields
  const safeData = stripProtectedFields(updateData, ["email"]);

  // Permitted fields to update: name, phone, website, industry, companySize, description, address, logo
  const allowedKeys = [
    "name",
    "phone",
    "website",
    "industry",
    "companySize",
    "description",
    "address",
    "logo",
  ];

  const filteredUpdate = {};
  for (const key of allowedKeys) {
    if (safeData[key] !== undefined) {
      filteredUpdate[key] = safeData[key];
    }
  }

  if (Object.keys(filteredUpdate).length === 0) {
    const error = new Error("At least one valid editable field must be provided");
    error.statusCode = 400;
    throw error;
  }

  const updatedCompany = await Company.findByIdAndUpdate(
    companyId,
    { $set: filteredUpdate },
    { returnDocument: "after", runValidators: true },
  );

  return updatedCompany;
};

module.exports = {
  getSuperAdminDashboardOverview,
  getCompanyAdminDashboardOverview,
  updateCompanyAdminProfile,
};
