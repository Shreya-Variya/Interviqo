const dashboardService = require("../services/dashboardService");
const superAdminAnalyticsService = require("../services/superAdminAnalyticsService");
const companyAdminAnalyticsService = require("../services/companyAdminAnalyticsService");

/**
 * GET /api/super-admin/dashboard/overview
 * Real-time statistics across companies, subscriptions, users, jobs, applications, and interviews
 */
const getSuperAdminDashboardOverviewController = async (req, res, next) => {
  try {
    const overview = await superAdminAnalyticsService.getSuperAdminOverview();
    return res.status(200).json({
      success: true,
      message: "Dashboard overview retrieved successfully",
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/super-admin/dashboard/analytics
 * Time-series trends for registrations, subscriptions, jobs, applications, and company usage
 */
const getSuperAdminDashboardAnalyticsController = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const analytics = await superAdminAnalyticsService.getSuperAdminAnalytics({
      range,
      startDate,
      endDate,
    });
    return res.status(200).json({
      success: true,
      message: "Dashboard analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/super-admin/dashboard/recent-companies
 * Paginated recent company registrations with populated subscription and user metrics
 */
const getSuperAdminDashboardRecentCompaniesController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await superAdminAnalyticsService.getRecentCompanies({
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Recent companies retrieved successfully",
      data: result.companies,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/super-admin/dashboard/recent-activities
 * Chronological stream of cross-platform events
 */
const getSuperAdminDashboardRecentActivitiesController = async (req, res, next) => {
  try {
    const { limit } = req.query;
    const result = await superAdminAnalyticsService.getRecentActivities({
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Recent activities retrieved successfully",
      data: result.activities,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/dashboard/overview
 * Real-time statistics across users, jobs, applications, interviews, subscription, and activities
 * Strictly scoped to authenticated Company Admin's company
 */
const getCompanyAdminDashboardOverviewController = async (req, res, next) => {
  try {
    const overview = await companyAdminAnalyticsService.getCompanyOverview({
      companyId: req.user.companyId,
    });
    return res.status(200).json({
      success: true,
      message: "Company dashboard overview retrieved successfully",
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/dashboard/analytics
 * Time-series trends for candidates, jobs, applications, interviews, and team productivity
 * Strictly scoped to authenticated Company Admin's company
 */
const getCompanyAdminDashboardAnalyticsController = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const analytics = await companyAdminAnalyticsService.getCompanyAnalytics({
      companyId: req.user.companyId,
      range,
      startDate,
      endDate,
    });
    return res.status(200).json({
      success: true,
      message: "Company analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/dashboard/upcoming-interviews
 * Upcoming scheduled interviews within the company
 */
const getCompanyAdminUpcomingInterviewsController = async (req, res, next) => {
  try {
    const { limit, page } = req.query;
    const result = await companyAdminAnalyticsService.getCompanyUpcomingInterviews({
      companyId: req.user.companyId,
      limit,
      page,
    });
    return res.status(200).json({
      success: true,
      message: "Upcoming interviews retrieved successfully",
      data: result.interviews,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/dashboard/recent-activities
 * Chronological stream of events within the company
 */
const getCompanyAdminRecentActivitiesController = async (req, res, next) => {
  try {
    const { limit } = req.query;
    const result = await companyAdminAnalyticsService.getCompanyRecentActivities({
      companyId: req.user.companyId,
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Company recent activities retrieved successfully",
      data: result.activities,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/company
 * Update permitted company profile fields (name, phone, website, industry, companySize, description, address, logo)
 * Protected fields (status, subscriptionId, createdBy, email, _id) are strictly stripped
 */
const updateCompanyAdminProfileController = async (req, res, next) => {
  try {
    const updatedCompany = await dashboardService.updateCompanyAdminProfile({
      companyId: req.user.companyId,
      updateData: req.body,
    });
    return res.status(200).json({
      success: true,
      message: "Company profile updated successfully",
      data: {
        company: updatedCompany,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSuperAdminDashboardOverviewController,
  getSuperAdminDashboardAnalyticsController,
  getSuperAdminDashboardRecentCompaniesController,
  getSuperAdminDashboardRecentActivitiesController,
  getCompanyAdminDashboardOverviewController,
  getCompanyAdminDashboardAnalyticsController,
  getCompanyAdminUpcomingInterviewsController,
  getCompanyAdminRecentActivitiesController,
  updateCompanyAdminProfileController,
};
