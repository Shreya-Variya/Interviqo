const aiInterviewSummaryService = require("../services/aiInterviewSummaryService");

/**
 * POST /api/interviews/:interviewId/summary/generate
 * (or POST /api/interview-summaries/:interviewId/generate)
 * Generate or regenerate interview summary
 */
const generateInterviewSummaryController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId || req.user.company;
    const user = req.user;
    const { interviewId } = req.params;
    const forceRegenerate = Boolean(req.body?.forceRegenerate || req.query?.forceRegenerate === "true");
    const transcriptText = req.body?.transcriptText || null;

    const summary = await aiInterviewSummaryService.generateInterviewSummary({
      interviewId,
      companyId,
      user,
      forceRegenerate,
      transcriptText,
    });

    res.status(200).json({
      success: true,
      message: "Interview summary generated successfully",
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interviews/:interviewId/summary
 * (or GET /api/interview-summaries/:interviewId)
 * Retrieve the latest summary for an interview
 */
const getInterviewSummaryController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId || req.user.company;
    const userRole = req.user.role;
    const userId = req.user._id;
    const { interviewId } = req.params;

    const summary = await aiInterviewSummaryService.getInterviewSummaryByInterviewId({
      interviewId,
      companyId,
      userRole,
      userId,
    });

    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interview-summaries
 * List interview summaries with filters and pagination
 */
const listInterviewSummariesController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId || req.user.company;
    const userRole = req.user.role;
    const { jobId, candidateId, status, page, limit } = req.query;

    const result = await aiInterviewSummaryService.listInterviewSummaries({
      companyId,
      jobId,
      candidateId,
      status,
      page,
      limit,
      userRole,
    });

    res.status(200).json({
      success: true,
      data: result.summaries,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  generateInterviewSummaryController,
  getInterviewSummaryController,
  listInterviewSummariesController,
};
