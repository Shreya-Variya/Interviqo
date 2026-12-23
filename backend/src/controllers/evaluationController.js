const evaluationService = require("../services/evaluationService");

const saveDraftEvaluationController = async (req, res, next) => {
  try {
    const interviewId = req.params.interviewId || req.body.interviewId;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const { ratings, strengths, weaknesses, feedback, recommendation } = req.body;

    const evaluation = await evaluationService.saveDraftEvaluation({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      ratings,
      strengths,
      weaknesses,
      feedback,
      recommendation,
    });

    res.status(200).json({
      success: true,
      message: "Evaluation draft saved successfully",
      data: {
        evaluation,
      },
    });
  } catch (error) {
    next(error);
  }
};

const submitEvaluationController = async (req, res, next) => {
  try {
    const { evaluationId, interviewId } = req.params;
    const targetEvaluationId = evaluationId || req.body.evaluationId;
    const targetInterviewId = interviewId || req.body.interviewId;

    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const { ratings, strengths, weaknesses, feedback, recommendation } = req.body;

    const evaluation = await evaluationService.submitEvaluation({
      evaluationId: targetEvaluationId,
      interviewId: targetInterviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      ratings,
      strengths,
      weaknesses,
      feedback,
      recommendation,
    });

    res.status(200).json({
      success: true,
      message: "Evaluation finalized and submitted successfully",
      data: {
        evaluation,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getInterviewEvaluationsController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const result = await evaluationService.getInterviewEvaluations({
      interviewId,
      userId,
      userRole,
      userCompanyId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getEvaluationByIdController = async (req, res, next) => {
  try {
    const { evaluationId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const evaluation = await evaluationService.getEvaluationById({
      evaluationId,
      userId,
      userRole,
      userCompanyId,
    });

    res.status(200).json({
      success: true,
      data: {
        evaluation,
      },
    });
  } catch (error) {
    next(error);
  }
};

const patchEvaluationController = async (req, res, next) => {
  try {
    const { evaluationId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const existing = await evaluationService.getEvaluationById({
      evaluationId,
      userId,
      userRole,
      userCompanyId,
    });

    const { ratings, strengths, weaknesses, feedback, recommendation } = req.body;

    const updated = await evaluationService.saveDraftEvaluation({
      interviewId: existing.interviewId?._id || existing.interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      ratings,
      strengths,
      weaknesses,
      feedback,
      recommendation,
    });

    res.status(200).json({
      success: true,
      message: "Evaluation updated successfully",
      data: {
        evaluation: updated,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getApplicationEvaluationSummaryController = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const summary = await evaluationService.getApplicationEvaluationSummary({
      applicationId,
      userId,
      userRole,
      userCompanyId,
    });

    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  saveDraftEvaluationController,
  submitEvaluationController,
  getInterviewEvaluationsController,
  getEvaluationByIdController,
  patchEvaluationController,
  getApplicationEvaluationSummaryController,
};
