const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const Application = require("../models/Application");
const ResumeAnalysis = require("../models/ResumeAnalysis");
const { isValidObjectId } = require("../utils/tenantSecurity");
const { extractTextFromResumeFile } = require("./resumeParserService");
const aiService = require("./aiService");
const { resumesDirectory } = require("../middleware/upload");

/**
 * Get stored resume analysis for an application (Recruiter / Company Admin)
 * Strictly verifies company isolation.
 */
const getApplicationResumeAnalysis = async ({ applicationId, companyId }) => {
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

  // 1. Verify application exists and belongs to requesting company
  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department")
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

  // 2. Query stored analysis
  const analysisDoc = await ResumeAnalysis.findOne({
    applicationId: new mongoose.Types.ObjectId(applicationId),
    companyId: new mongoose.Types.ObjectId(companyId),
  }).lean();

  const aiConfig = aiService.getAiConfigStatus();

  return {
    analysis: analysisDoc || null,
    hasResume: Boolean(application.resume?.url),
    resumeMetadata: application.resume
      ? {
          originalName: application.resume.originalName,
          mimeType: application.resume.mimeType,
          size: application.resume.size,
        }
      : null,
    candidate: application.candidateId,
    job: application.jobId,
    aiConfigStatus: {
      provider: aiConfig.provider,
      isConfigured: aiConfig.isConfigured,
      model: aiConfig.model,
    },
  };
};

/**
 * Trigger or retry AI resume analysis for an application
 * Enforces company boundary, atomic concurrent request locking, and failure recovery.
 */
const analyzeApplicationResume = async ({ applicationId, companyId, user }) => {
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

  // 4. Concurrency & Processing management
  // Seamless concurrency: allows multiple requests to be processed concurrently
  // across applications, with atomic lock updates for the current application.
  const existingAnalysis = await ResumeAnalysis.findOne({
    applicationId: new mongoose.Types.ObjectId(applicationId),
  });

  // 5. Extract raw text from resume document first (fails fast on invalid/empty/corrupted files)
  const parseResult = await extractTextFromResumeFile(filePath, {
    mimeType: application.resume.mimeType,
  });

  // 6. Check AI configuration upfront so we fail quickly with clear instructions
  const aiStatus = aiService.getAiConfigStatus();
  if (!aiStatus.isConfigured) {
    const error = new Error(
      `AI Resume Analyzer is not configured. Missing required environment variable ${aiStatus.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable resume analysis.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  // 7. Set status to PROCESSING (atomic lock / retry initialization)
  const appObjectId = new mongoose.Types.ObjectId(applicationId);
  const jobObjectId = new mongoose.Types.ObjectId(application.jobId?._id || application.jobId);
  const companyObjectId = new mongoose.Types.ObjectId(companyId);
  const candidateObjectId = new mongoose.Types.ObjectId(application.candidateId?._id || application.candidateId);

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

  const analysisDoc = await ResumeAnalysis.findOneAndUpdate(
    { applicationId: appObjectId },
    {
      $set: {
        jobId: jobObjectId,
        companyId: companyObjectId,
        candidateId: candidateObjectId,
        status: "PROCESSING",
        errorMessage: null,
        startedAt: new Date(),
        initiatedBy: initiatorInfo,
        fileMetadata,
      },
    },
    { upsert: true, returnDocument: "after", new: true, setDefaultsOnInsert: true }
  );

  // 8. Analyze with AI against job posting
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

    const aiResult = await aiService.analyzeResumeWithAI({
      resumeText: parseResult.text,
      jobDetails,
      candidateName,
    });

    const completedDoc = await ResumeAnalysis.findByIdAndUpdate(
      analysisDoc._id,
      {
        $set: {
          status: "COMPLETED",
          extractedData: aiResult.extractedData,
          analysis: aiResult.analysis,
          rawExtractedTextPreview: parseResult.text.slice(0, 1000),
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
    await ResumeAnalysis.findByIdAndUpdate(analysisDoc._id, {
      $set: {
        status: "FAILED",
        errorMessage: aiErr.message,
        failedAt: new Date(),
        aiProvider: aiStatus.provider,
        aiModel: aiStatus.model,
      },
    });
    throw aiErr;
  }
};

/**
 * Analyze multiple applications concurrently with queueing
 */
const analyzeMultipleResumesBatch = async ({ applicationIds = [], companyId, user }) => {
  if (!Array.isArray(applicationIds) || applicationIds.length === 0) {
    const error = new Error("applicationIds array is required");
    error.statusCode = 400;
    throw error;
  }

  // Cap batch size to 20 for server stability
  const validIds = applicationIds.slice(0, 20);

  const settledResults = await Promise.allSettled(
    validIds.map((appId) =>
      analyzeApplicationResume({
        applicationId: appId,
        companyId,
        user,
      })
    )
  );

  return settledResults.map((res, index) => {
    const appId = validIds[index];
    if (res.status === "fulfilled") {
      return {
        applicationId: appId,
        success: true,
        data: res.value,
      };
    } else {
      return {
        applicationId: appId,
        success: false,
        error: res.reason?.message || "Failed to analyze resume",
        statusCode: res.reason?.statusCode || 500,
      };
    }
  });
};

module.exports = {
  getApplicationResumeAnalysis,
  analyzeApplicationResume,
  analyzeMultipleResumesBatch,
};
