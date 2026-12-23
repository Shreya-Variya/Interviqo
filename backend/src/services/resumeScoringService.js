const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Application = require("../models/Application");
const ResumeAnalysis = require("../models/ResumeAnalysis");
const ResumeScore = require("../models/ResumeScore");
const { resumesDirectory } = require("../middleware/upload");
const { extractTextFromResumeFile } = require("./resumeParserService");
const aiService = require("./aiService");

/**
 * Validate MongoDB ObjectId format
 */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Trigger or recalculate standardized AI resume scoring for an application
 * Enforces company boundary, atomic concurrent request locking, and failure recovery.
 */
const scoreApplicationResume = async ({ applicationId, companyId, user, forceRecalculate = false }) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // 1. Fetch application with populated job and candidate
  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName email phone headline summary location")
    .populate("jobId")
    .lean();

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // 2. Multi-tenant company isolation
  const appCompanyId = application.companyId?._id
    ? application.companyId._id.toString()
    : application.companyId.toString();

  if (appCompanyId !== companyId.toString()) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // 3. Verify resume attachment
  if (!application.resume || !application.resume.url) {
    const error = new Error("No resume file is attached to this application");
    error.statusCode = 400;
    throw error;
  }

  const fileName = path.basename(application.resume.url);
  const filePath = path.join(resumesDirectory, fileName);

  if (!fs.existsSync(filePath)) {
    const error = new Error("Resume document file not found on server");
    error.statusCode = 404;
    throw error;
  }

  // 4. Pre-check AI configuration upfront
  const aiStatus = aiService.getAiConfigStatus();
  if (!aiStatus.isConfigured) {
    const error = new Error(
      `AI Resume Scoring is not configured. Missing required environment variable ${aiStatus.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable resume scoring.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  // 5. Check existing score document to manage concurrency & versions
  const appObjectId = new mongoose.Types.ObjectId(applicationId);
  const jobObjectId = new mongoose.Types.ObjectId(application.jobId?._id || application.jobId);
  const companyObjectId = new mongoose.Types.ObjectId(companyId);
  const candidateObjectId = new mongoose.Types.ObjectId(application.candidateId?._id || application.candidateId);

  const existingScore = await ResumeScore.findOne({ applicationId: appObjectId });

  // Prevent duplicate concurrent scoring calls while actively processing (within last 45s)
  if (
    existingScore &&
    existingScore.status === "PROCESSING" &&
    existingScore.startedAt &&
    Date.now() - new Date(existingScore.startedAt).getTime() < 45000 &&
    !forceRecalculate
  ) {
    const error = new Error("Resume scoring is already actively in progress for this application");
    error.statusCode = 409;
    error.code = "SCORING_IN_PROGRESS";
    throw error;
  }

  // 6. Reuse Module A's extraction if available to avoid unnecessary duplicate parsing
  const existingAnalysis = await ResumeAnalysis.findOne({ applicationId: appObjectId }).lean();
  let resumeText = "";
  let extractedProfile = null;
  let resumeAnalysisId = null;

  if (existingAnalysis && existingAnalysis.status === "COMPLETED" && existingAnalysis.extractedData) {
    extractedProfile = existingAnalysis.extractedData;
    resumeAnalysisId = existingAnalysis._id;
  }

  // Extract raw text from resume document (validates PDF/DOCX structure)
  const parseResult = await extractTextFromResumeFile(filePath, {
    mimeType: application.resume.mimeType,
  });
  resumeText = parseResult.text;

  // 7. Atomic update status to PROCESSING
  const initiatorInfo = {
    userId: new mongoose.Types.ObjectId(user._id || user.id),
    name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email,
    role: user.role,
  };

  const fileMetadata = {
    originalName: application.resume.originalName || fileName,
    mimeType: application.resume.mimeType || "application/pdf",
    size: application.resume.size || 0,
  };

  const jobSnapshot = {
    title: application.jobId?.title || "Role",
    requiredSkills: application.jobId?.requiredSkills || [],
    preferredSkills: application.jobId?.preferredSkills || [],
    experienceMin: application.jobId?.experienceMin,
    experienceMax: application.jobId?.experienceMax,
  };

  const nextVersion = existingScore ? (existingScore.analysisVersion || 1) + 1 : 1;

  const scoreDoc = await ResumeScore.findOneAndUpdate(
    { applicationId: appObjectId },
    {
      $set: {
        jobId: jobObjectId,
        companyId: companyObjectId,
        candidateId: candidateObjectId,
        resumeAnalysisId,
        status: "PROCESSING",
        analysisVersion: nextVersion,
        jobSnapshot,
        fileMetadata,
        errorMessage: null,
        startedAt: new Date(),
        initiatedBy: initiatorInfo,
      },
    },
    { upsert: true, returnDocument: "after", new: true, setDefaultsOnInsert: true }
  );

  // 8. Generate weighted score via AI service
  try {
    const candidateName = application.candidateId
      ? `${application.candidateId.firstName || ""} ${application.candidateId.lastName || ""}`.trim()
      : "";

    const jobDetails = {
      title: application.jobId?.title || "Role",
      department: application.jobId?.department || "",
      employmentType: application.jobId?.employmentType || "",
      workplaceType: application.jobId?.workplaceType || "",
      experienceMin: application.jobId?.experienceMin,
      experienceMax: application.jobId?.experienceMax,
      requiredSkills: application.jobId?.requiredSkills || [],
      preferredSkills: application.jobId?.preferredSkills || [],
      description: application.jobId?.description || "",
      responsibilities: application.jobId?.responsibilities || "",
      requirements: application.jobId?.requirements || "",
    };

    const aiResult = await aiService.scoreResumeWithAI({
      resumeText,
      extractedData: extractedProfile,
      jobDetails,
      candidateName,
    });

    const completedDoc = await ResumeScore.findByIdAndUpdate(
      scoreDoc._id,
      {
        $set: {
          status: "COMPLETED",
          overallScore: aiResult.overallScore,
          scoreTier: aiResult.scoreTier,
          confidenceLevel: aiResult.confidenceLevel,
          insufficientData: aiResult.insufficientData,
          insufficientDataReason: aiResult.insufficientDataReason,
          summary: aiResult.summary,
          criteriaBreakdown: aiResult.criteriaBreakdown,
          strengths: aiResult.strengths,
          skillGaps: aiResult.skillGaps,
          missingQualifications: aiResult.missingQualifications,
          improvementSuggestions: aiResult.improvementSuggestions,
          aiProvider: aiResult.aiProvider,
          aiModel: aiResult.aiModel,
          errorMessage: null,
          completedAt: new Date(),
        },
      },
      { returnDocument: "after", new: true }
    ).lean();

    return completedDoc;
  } catch (aiErr) {
    await ResumeScore.findByIdAndUpdate(scoreDoc._id, {
      $set: {
        status: "FAILED",
        errorMessage: aiErr.message,
        failedAt: new Date(),
      },
    });

    const error = new Error(aiErr.message || "Failed to generate AI resume score");
    error.statusCode = aiErr.statusCode || 502;
    error.code = aiErr.code || "AI_SCORING_FAILED";
    throw error;
  }
};

/**
 * Retrieve the latest AI resume score for an application
 * Returns score, criteria breakdown, and application context with multi-tenant company isolation.
 */
const getApplicationResumeScore = async ({ applicationId, companyId }) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName email phone headline summary location")
    .populate("jobId", "title department employmentType workplaceType experienceMin experienceMax requiredSkills preferredSkills")
    .lean();

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  const appCompanyId = application.companyId?._id
    ? application.companyId._id.toString()
    : application.companyId.toString();

  if (appCompanyId !== companyId.toString()) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  const scoreDoc = await ResumeScore.findOne({
    applicationId: new mongoose.Types.ObjectId(applicationId),
  }).lean();

  const aiConfig = aiService.getAiConfigStatus();

  return {
    score: scoreDoc || null,
    application: {
      _id: application._id,
      applicationStatus: application.applicationStatus,
      appliedAt: application.appliedAt,
      resumeMetadata: application.resume
        ? {
            originalName: application.resume.originalName,
            mimeType: application.resume.mimeType,
            size: application.resume.size,
            uploadedAt: application.resume.uploadedAt,
          }
        : null,
    },
    candidate: application.candidateId,
    job: application.jobId,
    aiConfigStatus: {
      provider: aiConfig.provider,
      isConfigured: aiConfig.isConfigured,
      model: aiConfig.model,
    },
  };
};

module.exports = {
  scoreApplicationResume,
  getApplicationResumeScore,
};
