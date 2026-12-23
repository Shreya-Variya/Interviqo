const subscriptionService = require("../services/subscriptionService");

/**
 * GET /api/super-admin/companies/:companyId/subscription
 * Retrieve subscription details for a specific company
 */
const getCompanySubscriptionController = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const result = await subscriptionService.getCompanySubscription({ companyId });

    return res.status(200).json({
      success: true,
      message: "Subscription retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/super-admin/companies/:companyId/subscription
 * Create or update subscription for a specific company
 */
const createOrUpdateSubscriptionController = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const result = await subscriptionService.createOrUpdateSubscription({
      companyId,
      subscriptionData: req.body,
      adminId: req.user._id,
    });

    const subscription = result.subscription || result;
    const company = result.company;

    return res.status(200).json({
      success: true,
      message: "Subscription saved successfully",
      data: {
        subscription,
        ...(company ? { company } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/super-admin/companies/:companyId/subscription/status
 * Update subscription status (PENDING, ACTIVE, EXPIRED, CANCELLED)
 */
const updateSubscriptionStatusController = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const { status, reason } = req.body;

    const result = await subscriptionService.updateSubscriptionStatus({
      companyId,
      status,
      reason,
      adminId: req.user._id,
    });

    const subscription = result.subscription || result;
    const company = result.company;

    return res.status(200).json({
      success: true,
      message: `Subscription status updated to ${status}`,
      data: {
        subscription,
        ...(company ? { company } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/super-admin/companies/:companyId/subscription/renew
 * Renew or extend subscription
 */
const renewSubscriptionController = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const result = await subscriptionService.renewSubscription({
      companyId,
      renewalData: req.body || {},
      adminId: req.user._id,
    });

    const subscription = result.subscription || result;
    const company = result.company;

    return res.status(200).json({
      success: true,
      message: "Subscription renewed successfully",
      data: {
        subscription,
        ...(company ? { company } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/subscription
 * Retrieve the authenticated Company Admin's company subscription (Read-Only)
 */
const getCompanyAdminSubscriptionController = async (req, res, next) => {
  try {
    const result = await subscriptionService.getCompanyAdminSubscription({
      user: req.user,
    });

    return res.status(200).json({
      success: true,
      message: "Company subscription retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCompanySubscriptionController,
  createOrUpdateSubscriptionController,
  updateSubscriptionStatusController,
  renewSubscriptionController,
  getCompanyAdminSubscriptionController,
};
