const interviewerService = require("../services/interviewerService");
const { listInterviewersQuerySchema } = require("../validators/interviewerValidator");

/**
 * POST /api/company-admin/interviewers
 * Create a new Interviewer under authenticated company
 */
const createInterviewerController = async (req, res, next) => {
  try {
    const interviewer = await interviewerService.createInterviewer({
      companyId: req.user.companyId,
      interviewerData: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Interviewer created successfully. Setup invitation has been sent.",
      data: {
        interviewer,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/interviewers
 * List interviewers for authenticated company with pagination, search, status filtering, and sorting
 */
const getInterviewersController = async (req, res, next) => {
  try {
    const parsed = listInterviewersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { page, limit, search, status, sortBy, sortOrder } = parsed.data;

    const result = await interviewerService.getInterviewers({
      companyId: req.user.companyId,
      page,
      limit,
      search,
      status,
      sortBy,
      sortOrder,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewers retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/interviewers/:interviewerId
 * Get interviewer details
 */
const getInterviewerByIdController = async (req, res, next) => {
  try {
    const { interviewerId } = req.params;
    const interviewer = await interviewerService.getInterviewerById({
      companyId: req.user.companyId,
      interviewerId,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer details retrieved successfully",
      data: {
        interviewer,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/interviewers/:interviewerId
 * Update permitted profile fields for an interviewer
 */
const updateInterviewerController = async (req, res, next) => {
  try {
    const { interviewerId } = req.params;
    const interviewer = await interviewerService.updateInterviewer({
      companyId: req.user.companyId,
      interviewerId,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Interviewer profile updated successfully",
      data: {
        interviewer,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/interviewers/:interviewerId/status
 * Activate or deactivate an interviewer
 */
const updateInterviewerStatusController = async (req, res, next) => {
  try {
    const { interviewerId } = req.params;
    const { isActive } = req.body;

    const interviewer = await interviewerService.updateInterviewerStatus({
      companyId: req.user.companyId,
      interviewerId,
      isActive,
    });

    return res.status(200).json({
      success: true,
      message: `Interviewer ${isActive ? "activated" : "deactivated"} successfully`,
      data: {
        interviewer,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/company-admin/interviewers/:interviewerId/resend-setup-email
 * Resend setup invitation email with fresh token
 */
const resendInterviewerSetupEmailController = async (req, res, next) => {
  try {
    const { interviewerId } = req.params;
    const result = await interviewerService.resendInterviewerSetupEmail({
      companyId: req.user.companyId,
      interviewerId,
    });

    return res.status(200).json({
      success: true,
      message: result.message,
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createInterviewerController,
  getInterviewersController,
  getInterviewerByIdController,
  updateInterviewerController,
  updateInterviewerStatusController,
  resendInterviewerSetupEmailController,
};
