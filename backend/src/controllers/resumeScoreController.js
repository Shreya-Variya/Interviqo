const resumeScoringService = require("../services/resumeScoringService");

/**
 * POST /api/applications/:applicationId/resume/score
 * Generate or recalculate standardized AI resume scoring against job requirements
 */
const scoreApplicationResumeController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const companyId = req.user.companyId;
    const user = req.user;
    const forceRecalculate = Boolean(req.body?.forceRecalculate);

    const score = await resumeScoringService.scoreApplicationResume({
      applicationId,
      companyId,
      user,
      forceRecalculate,
    });

    res.status(200).json({
      success: true,
      message: "AI resume scoring completed successfully",
      data: score,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/:applicationId/resume/score
 * Retrieve stored AI resume score and weighted criteria breakdown
 */
const getApplicationResumeScoreController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const companyId = req.user.companyId;

    const result = await resumeScoringService.getApplicationResumeScore({
      applicationId,
      companyId,
    });

    res.status(200).json({
      success: true,
      message: "Resume score retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  scoreApplicationResumeController,
  getApplicationResumeScoreController,
};
