const recruiterService = require("../services/recruiterService");
const { listRecruitersQuerySchema } = require("../validators/recruiterValidator");

/**
 * POST /api/company-admin/recruiters
 * Create a new Recruiter under authenticated company
 */
const createRecruiterController = async (req, res, next) => {
  try {
    const recruiter = await recruiterService.createRecruiter({
      companyId: req.user.companyId,
      recruiterData: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Recruiter created successfully. Setup invitation has been sent.",
      data: {
        recruiter,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/recruiters
 * List recruiters for authenticated company with pagination, search, status filtering, and sorting
 */
const getRecruitersController = async (req, res, next) => {
  try {
    const parsed = listRecruitersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { page, limit, search, status, sortBy, sortOrder } = parsed.data;

    const result = await recruiterService.getRecruiters({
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
      message: "Recruiters retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/recruiters/:recruiterId
 * Get recruiter details
 */
const getRecruiterByIdController = async (req, res, next) => {
  try {
    const { recruiterId } = req.params;
    const recruiter = await recruiterService.getRecruiterById({
      companyId: req.user.companyId,
      recruiterId,
    });

    return res.status(200).json({
      success: true,
      message: "Recruiter details retrieved successfully",
      data: {
        recruiter,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/recruiters/:recruiterId
 * Update permitted profile fields for a recruiter
 */
const updateRecruiterController = async (req, res, next) => {
  try {
    const { recruiterId } = req.params;
    const recruiter = await recruiterService.updateRecruiter({
      companyId: req.user.companyId,
      recruiterId,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Recruiter updated successfully",
      data: {
        recruiter,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/recruiters/:recruiterId/status
 * Activate or deactivate a recruiter
 */
const updateRecruiterStatusController = async (req, res, next) => {
  try {
    const { recruiterId } = req.params;
    const { isActive } = req.body;

    const recruiter = await recruiterService.updateRecruiterStatus({
      companyId: req.user.companyId,
      recruiterId,
      isActive,
    });

    return res.status(200).json({
      success: true,
      message: `Recruiter ${isActive ? "activated" : "deactivated"} successfully`,
      data: {
        recruiter,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/company-admin/recruiters/:recruiterId/resend-setup-email
 * Resend setup invitation email to a recruiter
 */
const resendRecruiterSetupEmailController = async (req, res, next) => {
  try {
    const { recruiterId } = req.params;
    const result = await recruiterService.resendRecruiterSetupEmail({
      companyId: req.user.companyId,
      recruiterId,
    });

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createRecruiterController,
  getRecruitersController,
  getRecruiterByIdController,
  updateRecruiterController,
  updateRecruiterStatusController,
  resendRecruiterSetupEmailController,
};
