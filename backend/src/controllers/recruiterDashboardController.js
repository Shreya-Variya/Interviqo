const recruiterAnalyticsService = require("../services/recruiterAnalyticsService");

/**
 * GET /api/recruiter/dashboard/overview
 * Real-time statistics across recruiter's jobs, applications, interviews, pending evaluations, and recent activities
 * Strictly scoped to authenticated recruiter within company
 */
const getRecruiterDashboardOverviewController = async (req, res, next) => {
  try {
    const overview = await recruiterAnalyticsService.getRecruiterOverview({
      companyId: req.user.companyId,
      recruiterId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: "Recruiter dashboard overview retrieved successfully",
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/recruiter/dashboard/analytics
 * Time-series trends for applications, interviews, candidate conversion, and individual recruiter productivity
 * Strictly scoped to authenticated recruiter within company
 */
const getRecruiterDashboardAnalyticsController = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const analytics = await recruiterAnalyticsService.getRecruiterAnalytics({
      companyId: req.user.companyId,
      recruiterId: req.user._id,
      range,
      startDate,
      endDate,
    });
    return res.status(200).json({
      success: true,
      message: "Recruiter analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/recruiter/dashboard/upcoming-interviews
 * Paginated upcoming scheduled interviews within recruiter's scope
 */
const getRecruiterUpcomingInterviewsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const result = await recruiterAnalyticsService.getRecruiterUpcomingInterviews({
      companyId: req.user.companyId,
      recruiterId: req.user._id,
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
 * GET /api/recruiter/dashboard/recent-activities
 * Chronological stream of activities relevant to authenticated recruiter
 */
const getRecruiterRecentActivitiesController = async (req, res, next) => {
  try {
    const { limit } = req.query;
    const result = await recruiterAnalyticsService.getRecruiterRecentActivities({
      companyId: req.user.companyId,
      recruiterId: req.user._id,
      limit,
    });
    return res.status(200).json({
      success: true,
      message: "Recent recruitment activities retrieved successfully",
      data: result.activities,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/recruiter/dashboard/recruitment-pipeline
 * Pipeline stages, applicant counts, and conversion rates for recruiter's jobs
 */
const getRecruiterPipelineController = async (req, res, next) => {
  try {
    const { jobId } = req.query;
    const result = await recruiterAnalyticsService.getRecruiterPipeline({
      companyId: req.user.companyId,
      recruiterId: req.user._id,
      jobId,
    });
    return res.status(200).json({
      success: true,
      message: "Recruitment pipeline retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRecruiterDashboardOverviewController,
  getRecruiterDashboardAnalyticsController,
  getRecruiterUpcomingInterviewsController,
  getRecruiterRecentActivitiesController,
  getRecruiterPipelineController,
};
