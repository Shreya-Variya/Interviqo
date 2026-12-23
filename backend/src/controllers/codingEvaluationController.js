const aiCodingEvaluationService = require("../services/aiCodingEvaluationService");

/**
 * POST /api/coding-evaluations/submissions
 * Create a new code submission and run automated sandbox test cases
 */
const createSubmissionController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId?._id || req.user.companyId || req.user.company;
    const user = req.user;
    const {
      interviewId,
      candidateId,
      language,
      code,
      problemId,
      customProblem,
    } = req.body;

    if (!interviewId) {
      return res.status(400).json({
        success: false,
        message: "Interview ID is required to create a code submission",
      });
    }

    if (!code || typeof code !== "string" || !code.trim()) {
      return res.status(400).json({
        success: false,
        message: "Code cannot be empty",
      });
    }

    const submission = await aiCodingEvaluationService.createSubmission({
      interviewId,
      companyId,
      candidateId,
      language,
      code,
      problemId,
      customProblem,
      user,
    });

    res.status(201).json({
      success: true,
      message: "Code submission created and executed successfully in sandbox",
      data: submission,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/coding-evaluations/:submissionId/evaluate
 * Evaluate a candidate code submission using AI
 */
const evaluateSubmissionController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId?._id || req.user.companyId || req.user.company;
    const user = req.user;
    const { submissionId } = req.params;
    const forceRecalculate = Boolean(req.body?.forceRecalculate || req.query?.forceRecalculate === "true");

    const evaluation = await aiCodingEvaluationService.evaluateSubmission({
      submissionId,
      companyId,
      user,
      forceRecalculate,
    });

    res.status(200).json({
      success: true,
      message: "Coding evaluation completed successfully",
      data: evaluation,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/coding-evaluations/:submissionId
 * Retrieve evaluation results and submission metadata
 */
const getEvaluationBySubmissionIdController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId?._id || req.user.companyId || req.user.company;
    const userRole = req.user.role;
    const { submissionId } = req.params;

    const result = await aiCodingEvaluationService.getEvaluationBySubmissionId({
      submissionId,
      companyId,
      userRole,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/coding-evaluations
 * List coding evaluations with filters and pagination
 */
const listCodingEvaluationsController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId?._id || req.user.companyId || req.user.company;
    const userRole = req.user.role;
    const { interviewId, candidateId, status, page, limit } = req.query;

    const result = await aiCodingEvaluationService.listCodingEvaluations({
      companyId,
      interviewId,
      candidateId,
      status,
      page,
      limit,
      userRole,
    });

    res.status(200).json({
      success: true,
      data: result.evaluations,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/coding-evaluations/interviews/:interviewId/evaluate-current
 * Evaluate the live code session currently present in the interview room
 */
const evaluateCurrentInterviewSessionController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId?._id || req.user.companyId || req.user.company;
    const user = req.user;
    const { interviewId } = req.params;
    const forceRecalculate = Boolean(req.body?.forceRecalculate || req.query?.forceRecalculate === "true");

    const result = await aiCodingEvaluationService.evaluateInterviewSession({
      interviewId,
      companyId,
      user,
      forceRecalculate,
    });

    res.status(200).json({
      success: true,
      message: "Live interview coding session evaluated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSubmissionController,
  evaluateSubmissionController,
  getEvaluationBySubmissionIdController,
  listCodingEvaluationsController,
  evaluateCurrentInterviewSessionController,
};
