const mongoose = require("mongoose");
const Interview = require("../models/Interview");
const Job = require("../models/Job");
const User = require("../models/User");
const Evaluation = require("../models/Evaluation");
const CodingEvaluation = require("../models/CodingEvaluation");
const CodingSession = require("../models/CodingSession");
const ChatMessage = require("../models/ChatMessage");
const Recording = require("../models/Recording");
const InterviewSummary = require("../models/InterviewSummary");
const aiService = require("./aiService");

/**
 * AI Interview Summary Service
 * Aggregates interview data, submitted evaluations, coding assessments,
 * chat logs, and transcripts to produce an objective, structured summary.
 */

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Verify user's authorization to access the specific interview summary
 */
const verifyInterviewAccess = ({ interview, userRole, userId, companyId }) => {
  if (userRole === "CANDIDATE") {
    const error = new Error("Forbidden: Candidates are not permitted to access internal interview summaries");
    error.statusCode = 403;
    throw error;
  }

  const interviewCompId = (interview.companyId?._id || interview.companyId).toString();
  if (interviewCompId !== companyId.toString()) {
    const error = new Error("Forbidden: Interview belongs to another organization");
    error.statusCode = 403;
    throw error;
  }

  if (userRole === "INTERVIEWER") {
    const assignedIds = (interview.interviewers || []).map((i) => (i?._id || i).toString());
    const isAssigned = assignedIds.includes(userId.toString());
    const isCreator = interview.createdBy && interview.createdBy.toString() === userId.toString();

    if (!isAssigned && !isCreator) {
      const error = new Error("Forbidden: You are not assigned to this interview panel");
      error.statusCode = 403;
      throw error;
    }
  }

  return true;
};

/**
 * Generate or regenerate interview summary
 */
const generateInterviewSummary = async ({
  interviewId,
  companyId,
  user,
  forceRegenerate = false,
  transcriptText = null,
}) => {
  if (!interviewId || !isValidObjectId(interviewId)) {
    const error = new Error("Valid interview ID is required");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findById(interviewId)
    .populate("candidateId", "name firstName lastName email")
    .populate("jobId", "title description skills experienceLevel")
    .populate("interviewers", "name firstName lastName email role")
    .lean();

  if (!interview) {
    const error = new Error("Interview not found");
    error.statusCode = 404;
    throw error;
  }

  // Verify access permissions
  verifyInterviewAccess({
    interview,
    userRole: user.role,
    userId: user._id,
    companyId,
  });

  // Check existing summary for idempotency and concurrency
  let summary = await InterviewSummary.findOne({ interviewId: interview._id });

  if (summary) {
    if (summary.status === "PROCESSING") {
      const processingAgeMs = Date.now() - new Date(summary.lastGeneratedAt || summary.updatedAt).getTime();
      if (processingAgeMs < 45000) {
        const error = new Error("Interview summary generation is currently in progress. Please wait a moment.");
        error.statusCode = 409;
        error.code = "SUMMARY_IN_PROGRESS";
        throw error;
      }
    }

    if (summary.status === "COMPLETED" && !forceRegenerate) {
      return summary;
    }
  }

  // Atomic lock transition to PROCESSING
  const genUser = {
    userId: user?._id ? new mongoose.Types.ObjectId(user._id) : undefined,
    name: user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Assessor",
    role: user?.role || "INTERVIEWER",
  };

  summary = await InterviewSummary.findOneAndUpdate(
    { interviewId: interview._id },
    {
      $set: {
        companyId: interview.companyId?._id || interview.companyId,
        candidateId: interview.candidateId?._id || interview.candidateId,
        jobId: interview.jobId?._id || interview.jobId,
        applicationId: interview.applicationId?._id || interview.applicationId,
        status: "PROCESSING",
        lastGeneratedAt: new Date(),
        errorMessage: "",
        generatedBy: genUser,
      },
    },
    { new: true, upsert: true }
  );

  try {
    // 1. Gather all available source records concurrently
    const [
      evaluations,
      codingEvaluation,
      chatMessages,
      recording,
    ] = await Promise.all([
      Evaluation.find({ interviewId: interview._id }).sort({ createdAt: -1 }).lean(),
      CodingEvaluation.findOne({ interviewId: interview._id }).lean(),
      ChatMessage.find({ interviewId: interview._id }).sort({ createdAt: 1 }).lean(),
      Recording.findOne({ interviewId: interview._id, isDeleted: false }).lean(),
    ]);

    const candidate = interview.candidateId || {};
    const job = interview.jobId || {};

    // 2. Call AI Generation with structured context
    const aiResult = await aiService.generateInterviewSummaryWithAI({
      interview,
      job,
      candidate,
      evaluations,
      codingEvaluation,
      chatMessages,
      recording,
      transcriptText,
    });

    // 3. Update summary record with generated data
    summary = await InterviewSummary.findOneAndUpdate(
      { _id: summary._id },
      {
        $set: {
          status: "COMPLETED",
          overview: aiResult.overview,
          topicsDiscussed: aiResult.topicsDiscussed,
          technicalSkillsAssessed: aiResult.technicalSkillsAssessed,
          strengths: aiResult.strengths,
          areasOfImprovement: aiResult.areasOfImprovement,
          keyResponsesAndObservations: aiResult.keyResponsesAndObservations,
          interviewerFeedbackSummary: aiResult.interviewerFeedbackSummary,
          codingAssessmentSummary: aiResult.codingAssessmentSummary,
          overallAssessment: aiResult.overallAssessment,
          recommendedNextSteps: aiResult.recommendedNextSteps,
          sourcesUsed: aiResult.sourcesUsed,
          missingInformationNotices: aiResult.missingInformationNotices,
          aiProvider: aiResult.aiProvider,
          aiModel: aiResult.aiModel,
          lastGeneratedAt: new Date(),
          errorMessage: "",
        },
        $inc: { version: 1 },
      },
      { new: true }
    );

    return summary;
  } catch (err) {
    await InterviewSummary.updateOne(
      { _id: summary._id },
      {
        $set: {
          status: "FAILED",
          errorMessage: err.message || "Failed to generate interview summary",
          lastGeneratedAt: new Date(),
        },
      }
    );
    throw err;
  }
};

/**
 * Retrieve latest summary for a specific interview
 */
const getInterviewSummaryByInterviewId = async ({
  interviewId,
  companyId,
  userRole,
  userId,
}) => {
  if (!interviewId || !isValidObjectId(interviewId)) {
    const error = new Error("Valid interview ID is required");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findById(interviewId).lean();
  if (!interview) {
    const error = new Error("Interview not found");
    error.statusCode = 404;
    throw error;
  }

  verifyInterviewAccess({
    interview,
    userRole,
    userId,
    companyId,
  });

  const summary = await InterviewSummary.findOne({ interviewId: interview._id })
    .populate("candidateId", "name firstName lastName email")
    .populate("jobId", "title skills")
    .lean();

  return summary || null;
};

/**
 * List interview summaries with filters and pagination
 */
const listInterviewSummaries = async ({
  companyId,
  jobId,
  candidateId,
  status,
  page = 1,
  limit = 10,
  userRole,
}) => {
  if (userRole === "CANDIDATE") {
    const error = new Error("Forbidden: Candidates cannot list interview summaries");
    error.statusCode = 403;
    throw error;
  }

  const filter = { companyId: new mongoose.Types.ObjectId(companyId) };

  if (jobId && isValidObjectId(jobId)) {
    filter.jobId = new mongoose.Types.ObjectId(jobId);
  }

  if (candidateId && isValidObjectId(candidateId)) {
    filter.candidateId = new mongoose.Types.ObjectId(candidateId);
  }

  if (status && ["PENDING", "PROCESSING", "COMPLETED", "FAILED"].includes(status.toUpperCase())) {
    filter.status = status.toUpperCase();
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [totalCount, summaries] = await Promise.all([
    InterviewSummary.countDocuments(filter),
    InterviewSummary.find(filter)
      .populate("candidateId", "name firstName lastName email")
      .populate("jobId", "title")
      .populate("interviewId", "title scheduledAt status duration")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
  ]);

  return {
    summaries,
    pagination: {
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      limit: limitNum,
    },
  };
};

module.exports = {
  generateInterviewSummary,
  getInterviewSummaryByInterviewId,
  listInterviewSummaries,
};
