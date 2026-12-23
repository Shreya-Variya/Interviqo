const aiQuestionGeneratorService = require("../services/aiQuestionGeneratorService");

/**
 * POST /api/interview-questions/generate
 * Generate interview questions based on job and optional candidate profile
 */
const generateQuestionsController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const user = req.user;
    const {
      jobId,
      applicationId,
      title,
      interviewType,
      difficulty,
      categories,
      questionCount,
      customNotes,
    } = req.body;

    if (!jobId) {
      return res.status(400).json({
        success: false,
        message: "Job ID is required for generating interview questions",
      });
    }

    const questionSet = await aiQuestionGeneratorService.generateQuestionSet({
      companyId,
      user,
      jobId,
      applicationId,
      title,
      interviewType,
      difficulty,
      categories,
      questionCount,
      customNotes,
    });

    res.status(201).json({
      success: true,
      message: "Interview question set generated successfully",
      data: questionSet,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interview-questions
 * List generated question sets with filters and pagination
 */
const listQuestionSetsController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { jobId, applicationId, interviewType, search, page, limit } = req.query;

    const result = await aiQuestionGeneratorService.listQuestionSets({
      companyId,
      jobId,
      applicationId,
      interviewType,
      search,
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      message: "Interview question sets retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/interview-questions/:id
 * Retrieve a specific question set by ID
 */
const getQuestionSetController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { id } = req.params;

    const questionSet = await aiQuestionGeneratorService.getQuestionSetById({
      companyId,
      id,
    });

    res.status(200).json({
      success: true,
      message: "Interview question set retrieved successfully",
      data: questionSet,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/interview-questions/:id
 * Edit generated questions or metadata
 */
const updateQuestionSetController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const user = req.user;
    const { id } = req.params;
    const updateData = req.body;

    const updated = await aiQuestionGeneratorService.updateQuestionSet({
      companyId,
      id,
      updateData,
      user,
    });

    res.status(200).json({
      success: true,
      message: "Interview question set updated successfully",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/interview-questions/:id
 * Delete a question set
 */
const deleteQuestionSetController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const { id } = req.params;

    const result = await aiQuestionGeneratorService.deleteQuestionSet({
      companyId,
      id,
    });

    res.status(200).json({
      success: true,
      message: "Interview question set deleted successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/interview-questions/:id/regenerate
 * Regenerate questions for an existing set
 */
const regenerateQuestionsController = async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    const user = req.user;
    const { id } = req.params;
    const overrideOptions = req.body || {};

    const regenerated = await aiQuestionGeneratorService.regenerateQuestionSet({
      companyId,
      id,
      user,
      overrideOptions,
    });

    res.status(200).json({
      success: true,
      message: "Interview questions regenerated successfully",
      data: regenerated,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  generateQuestionsController,
  listQuestionSetsController,
  getQuestionSetController,
  updateQuestionSetController,
  deleteQuestionSetController,
  regenerateQuestionsController,
};
