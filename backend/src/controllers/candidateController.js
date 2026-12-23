const candidateService = require("../services/candidateService");
const { listCandidatesQuerySchema } = require("../validators/candidateValidator");

/**
 * POST /api/company-admin/candidates
 * Create a new Candidate under authenticated company
 */
const createCandidateController = async (req, res, next) => {
  try {
    const candidate = await candidateService.createCandidate({
      companyId: req.user.companyId,
      candidateData: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Candidate created successfully. Setup invitation has been sent.",
      data: {
        candidate,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/candidates
 * List candidates for authenticated company with pagination, search, status filtering, and sorting
 */
const getCandidatesController = async (req, res, next) => {
  try {
    const parsed = listCandidatesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { page, limit, search, status, sortBy, sortOrder } = parsed.data;

    const result = await candidateService.getCandidates({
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
      message: "Candidates retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/candidates/:candidateId
 * Get candidate details
 */
const getCandidateByIdController = async (req, res, next) => {
  try {
    const { candidateId } = req.params;
    const candidate = await candidateService.getCandidateById({
      companyId: req.user.companyId,
      candidateId,
    });

    return res.status(200).json({
      success: true,
      message: "Candidate details retrieved successfully",
      data: {
        candidate,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/candidates/:candidateId
 * Update permitted profile fields for a candidate
 */
const updateCandidateController = async (req, res, next) => {
  try {
    const { candidateId } = req.params;
    const candidate = await candidateService.updateCandidate({
      companyId: req.user.companyId,
      candidateId,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Candidate profile updated successfully",
      data: {
        candidate,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/company-admin/candidates/:candidateId/status
 * Activate or deactivate a candidate
 */
const updateCandidateStatusController = async (req, res, next) => {
  try {
    const { candidateId } = req.params;
    const { isActive } = req.body;

    const candidate = await candidateService.updateCandidateStatus({
      companyId: req.user.companyId,
      candidateId,
      isActive,
    });

    return res.status(200).json({
      success: true,
      message: `Candidate ${isActive ? "activated" : "deactivated"} successfully`,
      data: {
        candidate,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/company-admin/candidates/:candidateId/resend-setup-email
 * Resend setup invitation email with fresh token
 */
const resendCandidateSetupEmailController = async (req, res, next) => {
  try {
    const { candidateId } = req.params;
    const result = await candidateService.resendCandidateSetupEmail({
      companyId: req.user.companyId,
      candidateId,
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
  createCandidateController,
  getCandidatesController,
  getCandidateByIdController,
  updateCandidateController,
  updateCandidateStatusController,
  resendCandidateSetupEmailController,
};
