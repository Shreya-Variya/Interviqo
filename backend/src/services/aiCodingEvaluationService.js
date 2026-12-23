const mongoose = require("mongoose");
const CodingSubmission = require("../models/CodingSubmission");
const CodingEvaluation = require("../models/CodingEvaluation");
const Interview = require("../models/Interview");
const CodingSession = require("../models/CodingSession");
const codeExecutionService = require("./codeExecutionService");
const aiService = require("./aiService");
const { getQuestionById } = require("../utils/codingQuestionsBank");

/**
 * AI Coding Evaluation Service
 * Handles code submission persistence, isolated sandbox test execution,
 * and deep AI-powered technical evaluation.
 */

/**
 * Validate that an ID is a valid MongoDB ObjectId
 */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Safely extracts a string ID from a MongoDB ObjectId, populated object, or string
 */
const extractIdString = (id) => {
  if (!id) return "";
  if (typeof id === "string") return id;
  if (id._id) return id._id.toString();
  return id.toString();
};

/**
 * Create a new code submission and run automated sandbox test cases
 */
const createSubmission = async ({
  interviewId,
  companyId,
  candidateId,
  language,
  code,
  problemId = "two-sum",
  customProblem = null,
  user,
}) => {
  if (!interviewId || !isValidObjectId(interviewId)) {
    const error = new Error("Valid interview ID is required");
    error.statusCode = 400;
    throw error;
  }

  if (!code || typeof code !== "string" || !code.trim()) {
    const error = new Error("Source code cannot be empty");
    error.statusCode = 400;
    throw error;
  }

  if (code.length > 50000) {
    const error = new Error("Source code exceeds maximum limit of 50,000 characters");
    error.statusCode = 400;
    throw error;
  }

  const validLangs = ["javascript", "python", "java", "cpp"];
  const lang = (language || "javascript").toLowerCase();
  if (!validLangs.includes(lang)) {
    const error = new Error(`Unsupported language: '${language}'. Supported: ${validLangs.join(", ")}`);
    error.statusCode = 400;
    throw error;
  }

  // Validate interview and company tenancy
  const interview = await Interview.findById(interviewId).lean();
  if (!interview) {
    const error = new Error("Interview not found");
    error.statusCode = 404;
    throw error;
  }

  const interviewCompId = extractIdString(interview.companyId);
  const userCompId = extractIdString(companyId);
  if (userCompId && interviewCompId && interviewCompId !== userCompId) {
    const error = new Error("Forbidden: Interview belongs to another company");
    error.statusCode = 403;
    throw error;
  }

  const finalCandidateId = candidateId || interview.candidateId?._id || interview.candidateId;

  // Resolve problem definition
  let resolvedProblem = null;

  if (customProblem && customProblem.title && customProblem.description) {
    resolvedProblem = {
      problemId: customProblem.id || "custom",
      title: customProblem.title.trim(),
      description: customProblem.description.trim(),
      difficulty: ["Easy", "Medium", "Hard"].includes(customProblem.difficulty) ? customProblem.difficulty : "Medium",
      category: customProblem.category || "Algorithms",
      constraints: Array.isArray(customProblem.constraints) ? customProblem.constraints : [],
      testCases: Array.isArray(customProblem.testCases) ? customProblem.testCases : [],
    };
  } else {
    // Check coding session custom questions first
    const session = await CodingSession.findOne({ interviewId }).lean();
    const sessionCustomQ = (session?.customQuestions || []).find(
      (q) => q.id === problemId || q._id?.toString() === problemId
    );

    if (sessionCustomQ) {
      resolvedProblem = {
        problemId: sessionCustomQ.id,
        title: sessionCustomQ.title,
        description: sessionCustomQ.description,
        difficulty: sessionCustomQ.difficulty || "Medium",
        category: sessionCustomQ.category || "Custom",
        constraints: sessionCustomQ.constraints || [],
        testCases: sessionCustomQ.testCases || [],
      };
    } else {
      const bankQ = getQuestionById(problemId);
      resolvedProblem = {
        problemId: bankQ.id,
        title: bankQ.title,
        description: bankQ.description,
        difficulty: bankQ.difficulty || "Medium",
        category: bankQ.category || "Algorithms",
        constraints: bankQ.constraints || [],
        testCases: bankQ.testCases || [],
      };
    }
  }

  // Execute batch test cases in isolated sandbox
  const sandboxResult = await codeExecutionService.executeBatchTestCases({
    code,
    language: lang,
    testCases: resolvedProblem.testCases,
  });

  // Create submission
  const submission = await CodingSubmission.create({
    interviewId: new mongoose.Types.ObjectId(interviewId),
    companyId: new mongoose.Types.ObjectId(extractIdString(companyId) || interviewCompId),
    candidateId: new mongoose.Types.ObjectId(finalCandidateId),
    language: lang,
    code,
    problem: resolvedProblem,
    sandboxResult,
    submittedBy: {
      userId: user?._id ? new mongoose.Types.ObjectId(user._id) : undefined,
      name: user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "User",
      role: user?.role || "INTERVIEWER",
    },
  });

  return submission;
};

/**
 * Evaluate a code submission using AI
 */
const evaluateSubmission = async ({
  submissionId,
  companyId,
  user,
  forceRecalculate = false,
}) => {
  if (!submissionId || !isValidObjectId(submissionId)) {
    const error = new Error("Invalid submission ID");
    error.statusCode = 400;
    throw error;
  }

  const submission = await CodingSubmission.findById(submissionId);
  if (!submission) {
    const error = new Error("Coding submission not found");
    error.statusCode = 404;
    throw error;
  }

  const submissionCompId = extractIdString(submission.companyId);
  const userCompId = extractIdString(companyId);
  if (userCompId && submissionCompId && submissionCompId !== userCompId) {
    const error = new Error("Forbidden: Submission belongs to another organization");
    error.statusCode = 403;
    throw error;
  }

  // Check existing evaluation
  let evaluation = await CodingEvaluation.findOne({ submissionId: submission._id });

  // Handle idempotency and concurrency
  if (evaluation) {
    if (evaluation.status === "PROCESSING") {
      const processingAgeMs = Date.now() - new Date(evaluation.lastEvaluatedAt || evaluation.updatedAt).getTime();
      // If stuck for less than 45 seconds, prevent duplicate concurrent evaluations
      if (processingAgeMs < 45000) {
        const error = new Error("Evaluation is currently being processed by AI. Please wait a moment.");
        error.statusCode = 409;
        error.code = "EVALUATION_IN_PROGRESS";
        throw error;
      }
    }

    if (evaluation.status === "COMPLETED" && !forceRecalculate) {
      return evaluation;
    }
  }

  // Lock evaluation record atomically to PROCESSING
  const evalUserData = {
    userId: user?._id ? new mongoose.Types.ObjectId(user._id) : undefined,
    name: user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Interviewer",
    role: user?.role || "INTERVIEWER",
  };

  evaluation = await CodingEvaluation.findOneAndUpdate(
    { submissionId: submission._id },
    {
      $set: {
        interviewId: submission.interviewId,
        companyId: submission.companyId,
        candidateId: submission.candidateId,
        evaluatedBy: evalUserData,
        status: "PROCESSING",
        lastEvaluatedAt: new Date(),
        errorMessage: "",
      },
    },
    { new: true, upsert: true }
  );

  try {
    const aiResult = await aiService.evaluateCodingSubmissionWithAI({
      code: submission.code,
      language: submission.language,
      problem: submission.problem,
      sandboxResult: submission.sandboxResult,
    });

    evaluation = await CodingEvaluation.findOneAndUpdate(
      { _id: evaluation._id },
      {
        $set: {
          status: "COMPLETED",
          score: aiResult.score,
          scoreTier: aiResult.scoreTier,
          confidenceLevel: aiResult.confidenceLevel,
          summary: aiResult.summary,
          criteriaBreakdown: aiResult.criteriaBreakdown,
          complexityAnalysis: aiResult.complexityAnalysis,
          testCaseSummary: aiResult.testCaseSummary,
          strengths: aiResult.strengths,
          weaknesses: aiResult.weaknesses,
          actionableSuggestions: aiResult.actionableSuggestions,
          executionEvidence: aiResult.executionEvidence,
          aiProvider: aiResult.aiProvider,
          aiModel: aiResult.aiModel,
          lastEvaluatedAt: new Date(),
          errorMessage: "",
        },
        $inc: { version: 1 },
      },
      { new: true }
    );

    return evaluation;
  } catch (err) {
    await CodingEvaluation.updateOne(
      { _id: evaluation._id },
      {
        $set: {
          status: "FAILED",
          errorMessage: err.message || "AI Coding Evaluation failed",
          lastEvaluatedAt: new Date(),
        },
      }
    );
    throw err;
  }
};

/**
 * Retrieve evaluation results for a given submission
 */
const getEvaluationBySubmissionId = async ({
  submissionId,
  companyId,
  userRole,
}) => {
  // Ensure candidates cannot inspect internal AI feedback
  if (userRole === "CANDIDATE") {
    const error = new Error("Forbidden: Candidates do not have access to internal AI evaluations");
    error.statusCode = 403;
    throw error;
  }

  if (!submissionId || !isValidObjectId(submissionId)) {
    const error = new Error("Invalid submission ID");
    error.statusCode = 400;
    throw error;
  }

  const submission = await CodingSubmission.findById(submissionId).lean();
  if (!submission) {
    const error = new Error("Coding submission not found");
    error.statusCode = 404;
    throw error;
  }

  const submissionCompId = extractIdString(submission.companyId);
  const userCompId = extractIdString(companyId);
  if (userCompId && submissionCompId && submissionCompId !== userCompId) {
    const error = new Error("Forbidden: Submission belongs to another organization");
    error.statusCode = 403;
    throw error;
  }

  const evaluation = await CodingEvaluation.findOne({ submissionId: submission._id }).lean();

  return {
    submission,
    evaluation: evaluation || null,
  };
};

/**
 * List coding evaluations with company multi-tenancy & filtering
 */
const listCodingEvaluations = async ({
  companyId,
  interviewId,
  candidateId,
  status,
  page = 1,
  limit = 10,
  userRole,
}) => {
  if (userRole === "CANDIDATE") {
    const error = new Error("Forbidden: Candidates cannot list coding evaluations");
    error.statusCode = 403;
    throw error;
  }

  const userCompId = extractIdString(companyId);
  const filter = userCompId ? { companyId: new mongoose.Types.ObjectId(userCompId) } : {};

  if (interviewId && isValidObjectId(interviewId)) {
    filter.interviewId = new mongoose.Types.ObjectId(interviewId);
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

  const [totalCount, evaluations] = await Promise.all([
    CodingEvaluation.countDocuments(filter),
    CodingEvaluation.find(filter)
      .populate("candidateId", "name firstName lastName email")
      .populate("interviewId", "title scheduledAt status")
      .populate("submissionId", "language problem.title sandboxResult.passedCount sandboxResult.totalCount")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
  ]);

  return {
    evaluations,
    pagination: {
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      limit: limitNum,
    },
  };
};

/**
 * Evaluate the live code session from an interview
 */
const evaluateInterviewSession = async ({
  interviewId,
  companyId,
  user,
  forceRecalculate = false,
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

  const interviewCompId = extractIdString(interview.companyId);
  const userCompId = extractIdString(companyId);
  if (userCompId && interviewCompId && interviewCompId !== userCompId) {
    const error = new Error("Forbidden: Interview belongs to another organization");
    error.statusCode = 403;
    throw error;
  }

  // 1. If not forcing recalculate, check for an existing completed evaluation
  if (!forceRecalculate) {
    const existingEvaluation = await CodingEvaluation.findOne({
      interviewId: new mongoose.Types.ObjectId(interviewId),
      status: "COMPLETED",
    })
      .sort({ createdAt: -1 })
      .populate("submissionId")
      .lean();

    if (existingEvaluation) {
      return {
        submission: existingEvaluation.submissionId,
        evaluation: existingEvaluation,
      };
    }
  }

  // 2. Look for active code in current coding session
  const session = await CodingSession.findOne({ interviewId }).lean();
  let codeToEvaluate = session?.code ? session.code.trim() : "";
  let languageToEvaluate = session?.language || "javascript";
  let problemIdToEvaluate = session?.activeQuestionId || "two-sum";

  // 3. Fallback to latest existing submission for this interview if session has no code
  if (!codeToEvaluate) {
    const latestSubmission = await CodingSubmission.findOne({ interviewId })
      .sort({ createdAt: -1 })
      .lean();

    if (latestSubmission && latestSubmission.code && latestSubmission.code.trim()) {
      codeToEvaluate = latestSubmission.code.trim();
      languageToEvaluate = latestSubmission.language || languageToEvaluate;
      problemIdToEvaluate = latestSubmission.problem?.problemId || problemIdToEvaluate;
    }
  }

  // 4. If no code has been written or submitted yet, throw an informative user-friendly error
  if (!codeToEvaluate) {
    const error = new Error("No code has been written or submitted in this interview session yet. Please write code in the editor and click 'Run Code' before evaluating.");
    error.statusCode = 400;
    throw error;
  }

  // Create submission from current session
  const submission = await createSubmission({
    interviewId,
    companyId: userCompId || interviewCompId,
    candidateId: interview.candidateId?._id || interview.candidateId,
    language: languageToEvaluate,
    code: codeToEvaluate,
    problemId: problemIdToEvaluate,
    user,
  });

  // Evaluate submission
  const evaluation = await evaluateSubmission({
    submissionId: submission._id,
    companyId: userCompId || interviewCompId,
    user,
    forceRecalculate,
  });

  return {
    submission,
    evaluation,
  };
};

module.exports = {
  createSubmission,
  evaluateSubmission,
  getEvaluationBySubmissionId,
  listCodingEvaluations,
  evaluateInterviewSession,
};
