import api from "./api";

/**
 * Supported Plans, Statuses, and Billing Cycles
 */
export const PLAN_ENUM = ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"];
export const STATUS_ENUM = ["PENDING", "ACTIVE", "EXPIRED", "CANCELLED"];
export const BILLING_CYCLE_ENUM = ["MONTHLY", "YEARLY"];

export const PLAN_DETAILS = {
  FREE: {
    name: "Free Tier",
    price: 0,
    badgeClass: "bg-secondary-subtle text-secondary border border-secondary-subtle",
    features: [
      "1 company workspace",
      "Basic candidate management",
      "Core interview workflow",
    ],
  },
  STARTER: {
    name: "Starter Plan",
    price: 999,
    badgeClass: "bg-info-subtle text-info-emphasis border border-info-subtle",
    features: [
      "Everything in Free",
      "Job management",
      "Team collaboration",
      "Interview scheduling",
    ],
  },
  PROFESSIONAL: {
    name: "Professional Plan",
    price: 2499,
    badgeClass: "bg-primary-subtle text-primary border border-primary-subtle",
    features: [
      "Everything in Starter",
      "Advanced interview workflow",
      "AI-assisted features",
      "Hiring analytics",
    ],
  },
  ENTERPRISE: {
    name: "Enterprise Plan",
    price: 7999,
    badgeClass: "bg-success-subtle text-success border border-success-subtle",
    features: [
      "Everything in Professional",
      "Custom configuration",
      "Platform support",
      "Flexible subscription",
    ],
  },
};

/**
 * Super Admin: Get subscription details for a company
 */
export const getCompanySubscription = async (companyId) => {
  const response = await api.get(`/super-admin/companies/${companyId}/subscription`);
  return response.data;
};

/**
 * Super Admin: Create or update subscription plan for a company
 */
export const saveCompanySubscription = async (companyId, subscriptionData) => {
  const response = await api.put(
    `/super-admin/companies/${companyId}/subscription`,
    subscriptionData,
  );
  return response.data;
};

/**
 * Super Admin: Update subscription status
 */
export const updateSubscriptionStatus = async (companyId, { status, reason }) => {
  const response = await api.patch(
    `/super-admin/companies/${companyId}/subscription/status`,
    { status, reason },
  );
  return response.data;
};

/**
 * Super Admin: Renew or extend subscription
 */
export const renewSubscription = async (companyId, renewalData = {}) => {
  const response = await api.post(
    `/super-admin/companies/${companyId}/subscription/renew`,
    renewalData,
  );
  return response.data;
};

/**
 * Company Admin: Get own company's subscription (Read-Only)
 */
export const getMySubscription = async () => {
  const response = await api.get("/company-admin/subscription");
  return response.data;
};
