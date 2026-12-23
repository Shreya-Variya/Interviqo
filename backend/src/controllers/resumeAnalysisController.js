const resumeAnalysisService = require("../services/resumeAnalysisService");

/**
 * POST /api/applications/:applicationId/resume/analyze
 * Trigger AI resume extraction and job-match analysis
 */
const analyzeApplicationResumeController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const companyId = req.user.companyId;
    const user = req.user;

    const analysis = await resumeAnalysisService.analyzeApplicationResume({
      applicationId,
      companyId,
      user,
    });

    res.status(200).json({
      success: true,
      message: "Resume analysis completed successfully",
      data: analysis,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/:applicationId/resume/analysis
 * Retrieve stored AI resume analysis for an application
 */
const getApplicationResumeAnalysisController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const companyId = req.user.companyId;

    const result = await resumeAnalysisService.getApplicationResumeAnalysis({
      applicationId,
      companyId,
    });

    res.status(200).json({
      success: true,
      message: "Resume analysis retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/applications/resume/analyze-batch
 * Trigger batch AI resume analysis for multiple applications concurrently
 */
const analyzeMultipleResumesBatchController = async (req, res, next) => {
  try {
    const { applicationIds } = req.body;
    const companyId = req.user.companyId;
    const user = req.user;

    const results = await resumeAnalysisService.analyzeMultipleResumesBatch({
      applicationIds,
      companyId,
      user,
    });

    res.status(200).json({
      success: true,
      message: "Batch resume analysis processed",
      data: {
        total: results.length,
        results,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  analyzeApplicationResumeController,
  getApplicationResumeAnalysisController,
  analyzeMultipleResumesBatchController,
};
