const interviewerAvailabilityService = require("../services/interviewerAvailabilityService");
const {
  listAvailableInterviewersSchema,
  checkInterviewerAvailabilitySchema,
  getInterviewerScheduleSchema,
  assignInterviewersSchema,
  isValidObjectId,
} = require("../validators/interviewerAvailabilityValidator");

/**
 * GET /api/interviewers/available
 * List available interviewers for the authenticated company
 */
const listAvailableInterviewersController = async (req, res, next) => {
  try {
    const parsed = listAvailableInterviewersSchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { scheduledAt, duration, search, excludeInterviewId, skills } = parsed.data;

    const interviewers = await interviewerAvailabilityService.listAvailableInterviewers({
      companyId: req.user.companyId,
      scheduledAt,
      duration,
      search,
      excludeInterviewId,
      skills,
    });

    return res.status(200).json({
      success: true,
      message: "Available interviewers retrieved successfully",
      data: {
        interviewers,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewers/:interviewerId/availability
 * Check single interviewer availability for a specified time slot
 */
const checkInterviewerAvailabilityController = async (req, res, next) => {
  try {
    const { interviewerId } = req.params;
    if (!isValidObjectId(interviewerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interviewer ID format",
      });
    }

    // Role Guard: Interviewers can only inspect their own availability; admins/recruiters can inspect any in company
    if (req.user.role === "INTERVIEWER" && req.user._id.toString() !== interviewerId) {
      return res.status(403).json({
        success: false,
        message: "You can only check your own availability",
      });
    }

    const parsed = checkInterviewerAvailabilitySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { scheduledAt, duration, excludeInterviewId } = parsed.data;

    const result = await interviewerAvailabilityService.checkInterviewerAvailability({
      companyId: req.user.companyId,
      interviewerId,
      scheduledAt,
      duration,
      excludeInterviewId,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer availability checked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviewers/:interviewerId/schedule
 * Fetch assigned interview schedule for an interviewer
 */
const getInterviewerScheduleController = async (req, res, next) => {
  try {
    const { interviewerId } = req.params;
    if (!isValidObjectId(interviewerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interviewer ID format",
      });
    }

    // Security & Validation Requirement:
    // Interviewers can view only their own assigned schedules.
    // Recruiters and Company Admins can view schedules of company interviewers.
    if (req.user.role === "INTERVIEWER" && req.user._id.toString() !== interviewerId) {
      return res.status(403).json({
        success: false,
        message: "You are only permitted to view your own assigned schedule",
      });
    }

    if (!["COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access interviewer schedules",
      });
    }

    const parsed = getInterviewerScheduleSchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { from, to, status, page, limit } = parsed.data;

    const result = await interviewerAvailabilityService.getInterviewerSchedule({
      companyId: req.user.companyId,
      interviewerId,
      from,
      to,
      status,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer schedule retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/interviews/:interviewId/interviewers
 * Assign one or multiple interviewers to an interview
 */
const assignInterviewersController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    if (!isValidObjectId(interviewId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview ID format",
      });
    }

    const parsed = assignInterviewersSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { interviewerId, interviewerIds, note } = parsed.data;
    const targetIds = interviewerIds || (interviewerId ? [interviewerId] : []);

    const updatedByName =
      `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const interview = await interviewerAvailabilityService.assignInterviewersToInterview({
      companyId: req.user.companyId,
      interviewId,
      interviewerIds: targetIds,
      updatedBy: req.user._id,
      updatedByName,
      note,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer(s) assigned successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/interviews/:interviewId/interviewers/:interviewerId
 * Remove an assigned interviewer from an interview
 */
const removeInterviewerController = async (req, res, next) => {
  try {
    const { interviewId, interviewerId } = req.params;
    if (!isValidObjectId(interviewId) || !isValidObjectId(interviewerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview ID or interviewer ID format",
      });
    }

    const updatedByName =
      `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const interview = await interviewerAvailabilityService.removeInterviewerFromInterview({
      companyId: req.user.companyId,
      interviewId,
      interviewerId,
      updatedBy: req.user._id,
      updatedByName,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer removed successfully",
      data: {
        interview,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listAvailableInterviewersController,
  checkInterviewerAvailabilityController,
  getInterviewerScheduleController,
  assignInterviewersController,
  removeInterviewerController,
};
