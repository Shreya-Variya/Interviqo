const interviewService = require("../services/interviewService");
const notificationService = require("../services/notificationService");
const { listInterviewsQuerySchema } = require("../validators/interviewValidator");

/**
 * POST /api/interviews
 * Schedule a new interview for a shortlisted application
 */
const scheduleInterviewController = async (req, res, next) => {
  try {
    const interview = await interviewService.scheduleInterview({
      companyId: req.user.companyId,
      createdBy: req.user._id,
      createdByName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      interviewData: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Interview scheduled successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews
 * List interviews for authenticated company with filtering, search, pagination, and sorting
 */
const getCompanyInterviewsController = async (req, res, next) => {
  try {
    const parsed = listInterviewsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const {
      page,
      limit,
      search,
      status,
      interviewType,
      jobId,
      candidateId,
      from,
      to,
      sortBy,
      sortOrder,
    } = parsed.data;

    const result = await interviewService.getCompanyInterviews({
      companyId: req.user.companyId,
      page,
      limit,
      search,
      status,
      interviewType,
      jobId,
      candidateId,
      from,
      to,
      sortBy,
      sortOrder,
    });

    return res.status(200).json({
      success: true,
      message: "Company interviews retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews/eligible-applications
 * Retrieve shortlisted applications eligible for interview scheduling
 */
const getEligibleApplicationsController = async (req, res, next) => {
  try {
    const applications = await interviewService.getEligibleApplicationsForInterview({
      companyId: req.user.companyId,
      jobId: req.query.jobId,
    });

    return res.status(200).json({
      success: true,
      message: "Eligible applications retrieved successfully",
      data: {
        applications,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews/:interviewId
 * Get interview details by ID
 */
const getInterviewByIdController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const interview = await interviewService.getInterviewById({
      companyId: req.user.companyId,
      interviewId,
    });

    return res.status(200).json({
      success: true,
      message: "Interview details retrieved successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/interviews/:interviewId
 * Update scheduled interview details or status
 */
const updateInterviewController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const interview = await interviewService.updateInterview({
      companyId: req.user.companyId,
      interviewId,
      updatedBy: req.user._id,
      updatedByName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Interview details updated successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/interviews/:interviewId/reschedule
 * Reschedule interview with conflict checks and audit history
 */
const rescheduleInterviewController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const interview = await interviewService.rescheduleInterview({
      interviewId,
      companyId: req.user.companyId,
      updatedBy: req.user._id,
      updatedByName:
        `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      rescheduleData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Interview rescheduled successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/interviews/:interviewId/cancel
 * Cancel interview with mandatory reason and slot release
 */
const cancelInterviewController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const interview = await interviewService.cancelInterview({
      interviewId,
      companyId: req.user.companyId,
      cancelledBy: req.user._id,
      cancelledByName:
        `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      cancellationData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Interview cancelled successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews/:interviewId/history
 * Retrieve audit history timeline for interview
 */
const getInterviewHistoryController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const historyData = await interviewService.getInterviewHistory({
      interviewId,
      companyId: req.user.companyId,
    });

    return res.status(200).json({
      success: true,
      message: "Interview audit history retrieved successfully",
      data: historyData,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/interviews/:interviewId/notifications/send
 * Trigger / resend manual interview notification to candidate & assigned interviewers
 */
const sendInterviewNotificationController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const result = await notificationService.sendInterviewNotification({
      interviewId,
      companyId: req.user.companyId,
      triggeredBy: req.user._id,
      triggeredByName:
        `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
    });

    return res.status(200).json({
      success: true,
      message: "Interview notification sent successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/interviews/:interviewId/reminders/send
 * Trigger / resend manual interview reminder to candidate & assigned interviewers
 */
const sendInterviewReminderController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const result = await notificationService.sendInterviewReminder({
      interviewId,
      companyId: req.user.companyId,
      triggeredBy: req.user._id,
      triggeredByName:
        `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      isAutomated: false,
    });

    return res.status(200).json({
      success: true,
      message: "Interview reminder sent successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews/overview
 * Overview metrics, upcoming sessions, and recent interviews for company
 */
const getCompanyInterviewsOverviewController = async (req, res, next) => {
  try {
    const data = await interviewService.getCompanyInterviewsOverview({
      companyId: req.user.companyId,
    });

    return res.status(200).json({
      success: true,
      message: "Company interview overview retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews/calendar
 * Calendar events within a specified month/year or date range
 */
const getCompanyInterviewsCalendarController = async (req, res, next) => {
  try {
    const { month, year, from, to, interviewerId, jobId } = req.query;
    const data = await interviewService.getCompanyInterviewsCalendar({
      companyId: req.user.companyId,
      month,
      year,
      from,
      to,
      interviewerId,
      jobId,
    });

    return res.status(200).json({
      success: true,
      message: "Company interview calendar retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewers/my-schedule or /api/interviewers/my-interviews
 * Assigned interviews for logged-in interviewer
 */
const getInterviewerInterviewsController = async (req, res, next) => {
  try {
    const { timeframe, status, page, limit } = req.query;
    const data = await interviewService.getInterviewerInterviews({
      interviewerId: req.user._id,
      companyId: req.user.companyId,
      timeframe,
      status,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer interviews retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/interviews
 * Scheduled interview rounds for logged-in candidate
 */
const getCandidateInterviewsController = async (req, res, next) => {
  try {
    const { timeframe, status, page, limit } = req.query;
    const data = await interviewService.getCandidateInterviews({
      candidateId: req.user._id,
      timeframe,
      status,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Candidate interviews retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  scheduleInterviewController,
  getCompanyInterviewsController,
  getEligibleApplicationsController,
  getInterviewByIdController,
  updateInterviewController,
  rescheduleInterviewController,
  cancelInterviewController,
  getInterviewHistoryController,
  sendInterviewNotificationController,
  sendInterviewReminderController,
  getCompanyInterviewsOverviewController,
  getCompanyInterviewsCalendarController,
  getInterviewerInterviewsController,
  getCandidateInterviewsController,
};
