const {
  scoreCandidateApplication,
  getCandidateScoreByApplicationId,
  listCandidateScores,
} = require("../services/aiCandidateScoringService");

/**
 * POST /api/applications/:applicationId/candidate-score
 * Generate or recalculate AI Candidate Score for an application
 */
const scoreCandidateApplicationController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const { forceRecalculate, customWeights } = req.body || {};
    const companyId = req.user.companyId;

    const score = await scoreCandidateApplication({
      applicationId,
      companyId,
      user: req.user,
      forceRecalculate: Boolean(forceRecalculate),
      customWeights,
    });

    return res.status(200).json({
      success: true,
      message: forceRecalculate
        ? "Candidate score recalculated successfully"
        : "Candidate score generated successfully",
      data: score,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/applications/:applicationId/candidate-score
 * Retrieve the latest candidate score for an application
 */
const getCandidateScoreController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const companyId = req.user.companyId;

    const result = await getCandidateScoreByApplicationId({
      applicationId,
      companyId,
      userRole: req.user.role,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/candidate-scores
 * List candidate scores across company applications with filtering and pagination
 */
const listCandidateScoresController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const {
      jobId,
      candidateId,
      scoreTier,
      assessmentCompleteness,
      page,
      limit,
      sortBy,
      sortOrder,
    } = req.query;

    const result = await listCandidateScores({
      companyId,
      jobId,
      candidateId,
      scoreTier,
      assessmentCompleteness,
      page,
      limit,
      sortBy,
      sortOrder,
      userRole: req.user.role,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  scoreCandidateApplicationController,
  getCandidateScoreController,
  listCandidateScoresController,
};
