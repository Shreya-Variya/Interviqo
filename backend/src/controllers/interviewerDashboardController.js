const interviewerAnalyticsService = require("../services/interviewerAnalyticsService");

/**
 * GET /api/interviewer/dashboard/overview
 * Real-time statistics across interviewer's assigned interviews, today's sessions, evaluations, and workload
 * Strictly scoped to authenticated interviewer
 */
const getInterviewerDashboardOverviewController = async (req, res, next) => {
  try {
    const overview = await interviewerAnalyticsService.getInterviewerOverview({
      companyId: req.user.companyId,
      interviewerId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: "Interviewer dashboard overview retrieved successfully",
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewer/dashboard/analytics
 * Time-series trends, type distribution, status breakdown, and evaluation metrics
 * Strictly scoped to authenticated interviewer
 */
const getInterviewerDashboardAnalyticsController = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const analytics = await interviewerAnalyticsService.getInterviewerAnalytics({
      companyId: req.user.companyId,
      interviewerId: req.user._id,
      range,
      startDate,
      endDate,
    });
    return res.status(200).json({
      success: true,
      message: "Interviewer analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewer/dashboard/today-interviews
 * Interviews scheduled for today for the authenticated interviewer
 */
const getInterviewerTodayInterviewsController = async (req, res, next) => {
  try {
    const result = await interviewerAnalyticsService.getInterviewerTodayInterviews({
      companyId: req.user.companyId,
      interviewerId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: "Today's interviews retrieved successfully",
      data: result.interviews,
      count: result.count,
      date: result.date,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewer/dashboard/upcoming-interviews
 * Paginated upcoming interviews assigned to the authenticated interviewer
 */
const getInterviewerUpcomingInterviewsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await interviewerAnalyticsService.getInterviewerUpcomingInterviews({
      companyId: req.user.companyId,
      interviewerId: req.user._id,
      page,
      limit,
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
 * GET /api/interviewer/dashboard/pending-evaluations
 * Completed interviews awaiting evaluation submission by this interviewer
 */
const getInterviewerPendingEvaluationsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await interviewerAnalyticsService.getInterviewerPendingEvaluations({
      companyId: req.user.companyId,
      interviewerId: req.user._id,
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Pending interview evaluations retrieved successfully",
      data: result.interviews,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewer/dashboard/recent-activities
 * Chronological stream of activities relevant to the authenticated interviewer
 */
const getInterviewerRecentActivitiesController = async (req, res, next) => {
  try {
    const { limit } = req.query;
    const result = await interviewerAnalyticsService.getInterviewerRecentActivities({
      companyId: req.user.companyId,
      interviewerId: req.user._id,
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Recent interview activities retrieved successfully",
      data: result.activities,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getInterviewerDashboardOverviewController,
  getInterviewerDashboardAnalyticsController,
  getInterviewerTodayInterviewsController,
  getInterviewerUpcomingInterviewsController,
  getInterviewerPendingEvaluationsController,
  getInterviewerRecentActivitiesController,
};
