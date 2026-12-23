const candidateDashboardService = require("../services/candidateDashboardService");

/**
 * GET /api/candidate/dashboard/overview
 * Real-time statistics across candidate applications, upcoming interviews, profile completeness, and resume
 * Strictly scoped to authenticated candidate
 */
const getCandidateDashboardOverviewController = async (req, res, next) => {
  try {
    const overview = await candidateDashboardService.getCandidateOverview({
      candidateId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate dashboard overview retrieved successfully",
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/dashboard/analytics
 * Time-series trends, application status distribution, stage funnel, and interview statistics
 * Strictly scoped to authenticated candidate
 */
const getCandidateDashboardAnalyticsController = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const analytics = await candidateDashboardService.getCandidateAnalytics({
      candidateId: req.user._id,
      range,
      startDate,
      endDate,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/dashboard/applications
 * Paginated application tracking list for the candidate with pipeline stage progression
 */
const getCandidateDashboardApplicationsController = async (req, res, next) => {
  try {
    const { page, limit, status, search } = req.query;
    const result = await candidateDashboardService.getCandidateApplications({
      candidateId: req.user._id,
      page,
      limit,
      status,
      search,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate applications retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/dashboard/upcoming-interviews
 * Upcoming scheduled interviews for the authenticated candidate with join eligibility
 */
const getCandidateDashboardUpcomingInterviewsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await candidateDashboardService.getCandidateUpcomingInterviews({
      candidateId: req.user._id,
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate upcoming interviews retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/dashboard/recent-activities
 * Recent timeline of candidate activities (applications, status changes, interviews, notifications)
 */
const getCandidateDashboardRecentActivitiesController = async (req, res, next) => {
  try {
    const { limit, category } = req.query;
    const activities = await candidateDashboardService.getCandidateRecentActivities({
      candidateId: req.user._id,
      limit,
      category,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate recent activities retrieved successfully",
      data: {
        activities,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/dashboard/profile-completion
 * Profile completion calculation and breakdown of missing fields
 */
const getCandidateDashboardProfileCompletionController = async (req, res, next) => {
  try {
    const completion = await candidateDashboardService.getCandidateProfileCompletion({
      candidateId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate profile completion retrieved successfully",
      data: completion,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCandidateDashboardOverviewController,
  getCandidateDashboardAnalyticsController,
  getCandidateDashboardApplicationsController,
  getCandidateDashboardUpcomingInterviewsController,
  getCandidateDashboardRecentActivitiesController,
  getCandidateDashboardProfileCompletionController,
};
