const mongoose = require("mongoose");
const CandidateScore = require("../models/CandidateScore");
const Application = require("../models/Application");
const ResumeAnalysis = require("../models/ResumeAnalysis");
const ResumeScore = require("../models/ResumeScore");
const Interview = require("../models/Interview");
const Evaluation = require("../models/Evaluation");
const CodingEvaluation = require("../models/CodingEvaluation");
const InterviewSummary = require("../models/InterviewSummary");
const { scoreCandidateWithAI } = require("./aiService");

/**
 * Generate or recalculate AI Candidate Score for an application
 */
const scoreCandidateApplication = async ({
  applicationId,
  companyId,
  user,
  forceRecalculate = false,
  customWeights = null,
}) => {
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    const error = new Error("Invalid application ID format");
    error.statusCode = 400;
    error.status = 400;
    throw error;
  }

  // Find Application with populated Job and Candidate
  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName email phone skills workExperience education")
    .populate("jobId", "title department description requiredSkills preferredSkills experienceMin experienceMax experienceLevel jobType skills");

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    error.status = 404;
    throw error;
  }

  // Multi-tenant check: Company Admin / Recruiter can only score within their company
  if (application.companyId.toString() !== companyId.toString()) {
    const error = new Error("You do not have permission to score applications for this company");
    error.statusCode = 403;
    error.status = 403;
    throw error;
  }

  // Check existing CandidateScore record
  let existingScore = await CandidateScore.findOne({ applicationId });

  // Concurrency locking check: If already PROCESSING and not stale (< 2 minutes)
  if (existingScore && existingScore.status === "PROCESSING") {
    const timeSinceUpdate = Date.now() - new Date(existingScore.updatedAt).getTime();
    if (timeSinceUpdate < 120000) {
      const error = new Error(
        "Candidate scoring is currently in progress. Please wait for completion."
      );
      error.statusCode = 409;
      error.status = 409;
      throw error;
    }
  }

  // Idempotency check: If already COMPLETED and recalculation not forced, return cached result
  if (existingScore && existingScore.status === "COMPLETED" && !forceRecalculate) {
    return existingScore;
  }

  const triggeredBy = {
    userId: user?._id || user?.userId,
    name:
      user?.name ||
      `${user?.firstName || ""} ${user?.lastName || ""}`.trim() ||
      "Recruitment Team",
    role: user?.role || "RECRUITER",
  };

  // Set or update CandidateScore record to PROCESSING
  if (!existingScore) {
    existingScore = await CandidateScore.create({
      applicationId: application._id,
      candidateId: application.candidateId._id,
      jobId: application.jobId._id,
      companyId: application.companyId,
      status: "PROCESSING",
      scoringVersion: 1,
      initiatedBy: triggeredBy,
    });
  } else {
    existingScore.status = "PROCESSING";
    existingScore.errorMessage = null;
    existingScore.initiatedBy = triggeredBy;
    await existingScore.save();
  }

  try {
    // 1. Gather Resume Analysis & Score
    const [resumeAnalysis, resumeScore] = await Promise.all([
      ResumeAnalysis.findOne({ applicationId }),
      ResumeScore.findOne({ applicationId, status: "COMPLETED" }),
    ]);

    // 2. Gather Interviews for this application
    const interviews = await Interview.find({
      applicationId,
      companyId,
    }).select("_id title interviewType status scheduledAt conductedAt durationMinutes");

    const interviewIds = interviews.map((i) => i._id);

    // 3. Gather Interviewer Evaluations
    const evaluations = await Evaluation.find({
      $or: [
        { applicationId, companyId },
        { interviewId: { $in: interviewIds }, companyId },
      ],
      status: "SUBMITTED",
    }).select("interviewerName interviewerRole ratings strengths weaknesses feedback recommendation");

    // 4. Gather Coding Evaluations for this candidate/interviews
    const codingEvaluations = await CodingEvaluation.find({
      $or: [
        { interviewId: { $in: interviewIds }, companyId },
        { candidateId: application.candidateId._id, companyId },
      ],
      status: "COMPLETED",
    }).select("score scoreTier language testResults criteriaBreakdown strengths improvementSuggestions");

    // 5. Gather AI Interview Summaries
    const interviewSummaries = await InterviewSummary.find({
      $or: [
        { applicationId, companyId },
        { interviewId: { $in: interviewIds }, companyId },
      ],
      status: "COMPLETED",
    }).select("overview topicsDiscussed technicalSkillsAssessed strengths areasOfImprovement overallAssessment");

    // Build context data for AI engine
    const contextData = {
      applicationId: application._id.toString(),
      candidate: application.candidateId.toObject ? application.candidateId.toObject() : application.candidateId,
      job: application.jobId.toObject ? application.jobId.toObject() : application.jobId,
      resumeAnalysis: resumeAnalysis ? (resumeAnalysis.toObject ? resumeAnalysis.toObject() : resumeAnalysis) : null,
      resumeScore: resumeScore ? (resumeScore.toObject ? resumeScore.toObject() : resumeScore) : null,
      interviews: interviews.map((i) => (i.toObject ? i.toObject() : i)),
      evaluations: evaluations.map((e) => (e.toObject ? e.toObject() : e)),
      codingEvaluations: codingEvaluations.map((c) => (c.toObject ? c.toObject() : c)),
      interviewSummaries: interviewSummaries.map((s) => (s.toObject ? s.toObject() : s)),
      customWeights,
    };

    // Execute AI Scoring Engine
    const aiResult = await scoreCandidateWithAI(contextData);

    // Prepare History Snapshot if this is a recalculation of an existing completed score
    if (existingScore.status === "COMPLETED" || (existingScore.overallScore > 0 && forceRecalculate)) {
      existingScore.history.push({
        scoringVersion: existingScore.scoringVersion || 1,
        overallScore: existingScore.overallScore || 0,
        scoreTier: existingScore.scoreTier || "MODERATE",
        assessmentCompleteness: existingScore.assessmentCompleteness || "PRELIMINARY",
        confidenceLevel: existingScore.confidenceLevel || "MEDIUM",
        scoredAt: existingScore.lastScoredAt || existingScore.updatedAt || new Date(),
        triggeredBy: existingScore.initiatedBy || triggeredBy,
      });
      existingScore.scoringVersion = (existingScore.scoringVersion || 1) + 1;
    }

    // Update with AI results
    existingScore.status = "COMPLETED";
    existingScore.overallScore = aiResult.overallScore;
    existingScore.scoreTier = aiResult.scoreTier;
    existingScore.assessmentCompleteness = aiResult.assessmentCompleteness;
    existingScore.confidenceLevel = aiResult.confidenceLevel;
    existingScore.summary = aiResult.summary;
    existingScore.criteriaBreakdown = aiResult.criteriaBreakdown;
    existingScore.strengths = aiResult.strengths;
    existingScore.skillGaps = aiResult.skillGaps;
    existingScore.improvementAreas = aiResult.improvementAreas;
    existingScore.experienceEvaluation = aiResult.experienceEvaluation;
    existingScore.missingAssessments = aiResult.missingAssessments;
    existingScore.sourceReferences = {
      resumeAnalysisId: resumeAnalysis?._id || null,
      resumeScoreId: resumeScore?._id || null,
      interviewIds: interviewIds,
      evaluationIds: evaluations.map((e) => e._id),
      codingEvaluationIds: codingEvaluations.map((c) => c._id),
      interviewSummaryIds: interviewSummaries.map((s) => s._id),
    };
    existingScore.customWeights = customWeights || null;
    existingScore.aiProvider = aiResult.aiProvider;
    existingScore.aiModel = aiResult.aiModel;
    existingScore.errorMessage = null;
    existingScore.lastScoredAt = new Date();

    await existingScore.save();

    return existingScore;
  } catch (err) {
    // Record failure in CandidateScore
    existingScore.status = "FAILED";
    existingScore.errorMessage = err.message || "Candidate scoring generation failed";
    await existingScore.save();
    throw err;
  }
};

/**
 * Retrieve the latest candidate score for an application
 */
const getCandidateScoreByApplicationId = async ({ applicationId, companyId, userRole }) => {
  if (userRole === "CANDIDATE") {
    const error = new Error("Candidates are not authorized to view internal candidate scores");
    error.statusCode = 403;
    error.status = 403;
    throw error;
  }

  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    const error = new Error("Invalid application ID format");
    error.statusCode = 400;
    error.status = 400;
    throw error;
  }

  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department");

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    error.status = 404;
    throw error;
  }

  if (application.companyId.toString() !== companyId.toString()) {
    const error = new Error("You do not have permission to view scores for this application");
    error.statusCode = 403;
    error.status = 403;
    throw error;
  }

  const score = await CandidateScore.findOne({ applicationId })
    .populate("sourceReferences.resumeAnalysisId", "analysis")
    .populate("sourceReferences.resumeScoreId", "overallScore scoreTier criteriaBreakdown")
    .populate("sourceReferences.codingEvaluationIds", "score scoreTier language testResults")
    .populate("sourceReferences.interviewSummaryIds", "overview topicsDiscussed overallAssessment");

  return {
    score,
    application: {
      _id: application._id,
      candidate: application.candidateId,
      job: application.jobId,
      applicationStatus: application.applicationStatus,
      appliedAt: application.appliedAt,
    },
  };
};

/**
 * List candidate scores for a company with filters and pagination
 */
const listCandidateScores = async ({
  companyId,
  jobId,
  candidateId,
  scoreTier,
  assessmentCompleteness,
  page = 1,
  limit = 10,
  sortBy = "overallScore",
  sortOrder = "desc",
  userRole,
}) => {
  if (userRole === "CANDIDATE") {
    const error = new Error("Candidates are not authorized to list candidate scores");
    error.statusCode = 403;
    error.status = 403;
    throw error;
  }

  const query = { companyId };

  if (jobId && mongoose.Types.ObjectId.isValid(jobId)) {
    query.jobId = jobId;
  }

  if (candidateId && mongoose.Types.ObjectId.isValid(candidateId)) {
    query.candidateId = candidateId;
  }

  if (scoreTier) {
    query.scoreTier = scoreTier.toUpperCase();
  }

  if (assessmentCompleteness) {
    query.assessmentCompleteness = assessmentCompleteness.toUpperCase();
  }

  const numericPage = Math.max(1, parseInt(page, 10) || 1);
  const numericLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (numericPage - 1) * numericLimit;

  const sortOptions = {};
  const allowedSortFields = ["overallScore", "createdAt", "lastScoredAt", "scoreTier"];
  const field = allowedSortFields.includes(sortBy) ? sortBy : "overallScore";
  sortOptions[field] = sortOrder === "asc" ? 1 : -1;

  const [scores, total] = await Promise.all([
    CandidateScore.find(query)
      .populate("candidateId", "firstName lastName email avatar")
      .populate("jobId", "title department")
      .sort(sortOptions)
      .skip(skip)
      .limit(numericLimit),
    CandidateScore.countDocuments(query),
  ]);

  return {
    scores,
    pagination: {
      total,
      page: numericPage,
      limit: numericLimit,
      totalPages: Math.ceil(total / numericLimit) || 1,
    },
  };
};

module.exports = {
  scoreCandidateApplication,
  getCandidateScoreByApplicationId,
  listCandidateScores,
};
