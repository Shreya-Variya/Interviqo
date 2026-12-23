const mongoose = require("mongoose");
const Job = require("../models/Job");
const Application = require("../models/Application");
const ResumeAnalysis = require("../models/ResumeAnalysis");
const ResumeScore = require("../models/ResumeScore");
const InterviewQuestionSet = require("../models/InterviewQuestionSet");
const aiService = require("./aiService");

/**
 * Validate MongoDB ObjectId format
 */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Generate a new interview question set using AI
 * Grounded in job requirements and optionally personalized via candidate resume analysis
 */
const generateQuestionSet = async ({
  companyId,
  user,
  jobId,
  applicationId = null,
  title = "",
  interviewType = "MIXED",
  difficulty = "MEDIUM",
  categories = ["TECHNICAL", "BEHAVIORAL", "ROLE_SPECIFIC"],
  questionCount = 5,
  customNotes = "",
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  // 1. Verify Job existence & company ownership
  const job = await Job.findById(jobId).lean();
  if (!job) {
    const error = new Error("Job posting not found");
    error.statusCode = 404;
    throw error;
  }

  if (job.companyId.toString() !== companyId.toString()) {
    const error = new Error("Job posting not found");
    error.statusCode = 404;
    throw error;
  }

  // 2. Verify Application / Candidate (if provided) & pull Resume Analysis for personalization
  let application = null;
  let candidateProfile = null;
  let candidateId = null;
  let candidateSnapshot = {
    name: "",
    email: "",
    headline: "",
    resumeAnalysisAvailable: false,
  };

  if (applicationId) {
    if (!isValidObjectId(applicationId)) {
      const error = new Error("Invalid application ID");
      error.statusCode = 400;
      throw error;
    }

    application = await Application.findById(applicationId)
      .populate("candidateId", "firstName lastName email headline summary")
      .lean();

    if (!application) {
      const error = new Error("Application not found");
      error.statusCode = 404;
      throw error;
    }

    if (application.companyId.toString() !== companyId.toString()) {
      const error = new Error("Application not found");
      error.statusCode = 404;
      throw error;
    }

    if (application.jobId.toString() !== jobId.toString()) {
      const error = new Error("The selected application does not match the target job posting");
      error.statusCode = 400;
      throw error;
    }

    candidateId = application.candidateId?._id || application.candidateId;
    const candidateName = application.candidateId
      ? `${application.candidateId.firstName || ""} ${application.candidateId.lastName || ""}`.trim()
      : "Candidate";

    candidateSnapshot.name = candidateName;
    candidateSnapshot.email = application.candidateId?.email || "";
    candidateSnapshot.headline = application.candidateId?.headline || "";

    // Check for Module A ResumeAnalysis or Module B ResumeScore
    const existingAnalysis = await ResumeAnalysis.findOne({
      applicationId: application._id,
      status: "COMPLETED",
    }).lean();

    const existingScore = await ResumeScore.findOne({
      applicationId: application._id,
      status: "COMPLETED",
    }).lean();

    if (existingAnalysis && existingAnalysis.extractedData) {
      candidateSnapshot.resumeAnalysisAvailable = true;
      candidateProfile = {
        candidateName,
        headline: candidateSnapshot.headline,
        summary: existingAnalysis.extractedData.summary || "",
        skills: existingAnalysis.extractedData.skills || [],
        workExperience: existingAnalysis.extractedData.workExperience || [],
        projects: existingAnalysis.extractedData.projects || [],
        strengths: existingAnalysis.analysis?.strengths || existingScore?.strengths || [],
        skillGaps: existingAnalysis.analysis?.missingSkills || existingScore?.skillGaps || [],
      };
    } else if (existingScore) {
      candidateSnapshot.resumeAnalysisAvailable = true;
      candidateProfile = {
        candidateName,
        headline: candidateSnapshot.headline,
        summary: existingScore.summary || "",
        strengths: existingScore.strengths || [],
        skillGaps: existingScore.skillGaps || [],
      };
    }
  }

  // 3. Check AI configuration upfront
  const aiStatus = aiService.getAiConfigStatus();
  if (!aiStatus.isConfigured) {
    const error = new Error(
      `AI Question Generator is not configured. Missing required environment variable ${aiStatus.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable question generation.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  // 4. Normalize parameters
  const count = Math.min(25, Math.max(1, parseInt(questionCount, 10) || 5));
  const normalizedCategories = Array.isArray(categories) && categories.length > 0
    ? categories
    : ["TECHNICAL", "BEHAVIORAL", "ROLE_SPECIFIC"];

  const effectiveTitle = String(title || "").trim() ||
    `${job.title} - ${interviewType.replace(/_/g, " ")} Round Questions`;

  const jobSnapshot = {
    title: job.title || "Target Role",
    department: job.department || "General",
    experienceMin: job.experienceMin || 0,
    experienceMax: job.experienceMax || null,
    requiredSkills: job.requiredSkills || [],
    preferredSkills: job.preferredSkills || [],
  };

  const jobDetailsForAI = {
    title: job.title,
    department: job.department,
    employmentType: job.employmentType,
    workplaceType: job.workplaceType,
    experienceMin: job.experienceMin,
    experienceMax: job.experienceMax,
    requiredSkills: job.requiredSkills,
    preferredSkills: job.preferredSkills,
    description: job.description,
    responsibilities: job.responsibilities,
    requirements: job.requirements,
  };

  // 5. Generate questions via AI service
  const aiResult = await aiService.generateInterviewQuestionsWithAI({
    jobDetails: jobDetailsForAI,
    candidateProfile,
    interviewType,
    difficulty,
    categories: normalizedCategories,
    questionCount: count,
    customNotes,
  });

  // 6. Persist Question Set in MongoDB
  const questionSetDoc = await InterviewQuestionSet.create({
    companyId: new mongoose.Types.ObjectId(companyId),
    createdBy: {
      userId: new mongoose.Types.ObjectId(user._id || user.id),
      name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email,
      role: user.role,
    },
    jobId: job._id,
    applicationId: application ? application._id : null,
    candidateId: candidateId ? new mongoose.Types.ObjectId(candidateId) : null,
    title: effectiveTitle,
    interviewType,
    difficulty,
    categories: normalizedCategories,
    targetQuestionCount: count,
    customNotes: String(customNotes || "").trim(),
    jobSnapshot,
    candidateSnapshot,
    questions: aiResult.questions,
    status: "COMPLETED",
    aiProvider: aiResult.aiProvider,
    aiModel: aiResult.aiModel,
    generationVersion: 1,
  });

  return await InterviewQuestionSet.findById(questionSetDoc._id)
    .populate("jobId", "title department employmentType requiredSkills")
    .populate("candidateId", "firstName lastName email headline")
    .lean();
};

/**
 * List question sets with filters, search, and pagination
 */
const listQuestionSets = async ({
  companyId,
  jobId = null,
  applicationId = null,
  interviewType = null,
  search = "",
  page = 1,
  limit = 10,
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const query = { companyId: new mongoose.Types.ObjectId(companyId) };

  if (jobId && isValidObjectId(jobId)) {
    query.jobId = new mongoose.Types.ObjectId(jobId);
  }

  if (applicationId && isValidObjectId(applicationId)) {
    query.applicationId = new mongoose.Types.ObjectId(applicationId);
  }

  if (interviewType && interviewType !== "ALL") {
    query.interviewType = interviewType;
  }

  if (search && search.trim()) {
    const searchRegex = new RegExp(search.trim(), "i");
    query.$or = [
      { title: searchRegex },
      { "jobSnapshot.title": searchRegex },
      { "candidateSnapshot.name": searchRegex },
      { "questions.question": searchRegex },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [total, questionSets] = await Promise.all([
    InterviewQuestionSet.countDocuments(query),
    InterviewQuestionSet.find(query)
      .populate("jobId", "title department employmentType requiredSkills")
      .populate("candidateId", "firstName lastName email headline")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
  ]);

  const totalPages = Math.ceil(total / limitNum) || 1;

  return {
    questionSets,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  };
};

/**
 * Retrieve a single question set by ID with company boundary check
 */
const getQuestionSetById = async ({ companyId, id }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(id)) {
    const error = new Error("Invalid question set ID");
    error.statusCode = 400;
    throw error;
  }

  const questionSet = await InterviewQuestionSet.findOne({
    _id: new mongoose.Types.ObjectId(id),
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("jobId", "title department employmentType requiredSkills preferredSkills description")
    .populate("candidateId", "firstName lastName email headline")
    .lean();

  if (!questionSet) {
    const error = new Error("Interview question set not found");
    error.statusCode = 404;
    throw error;
  }

  return questionSet;
};

/**
 * Update an existing question set (e.g. edit questions, update title, add/remove questions)
 */
const updateQuestionSet = async ({ companyId, id, updateData, user }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(id)) {
    const error = new Error("Invalid question set ID");
    error.statusCode = 400;
    throw error;
  }

  const questionSet = await InterviewQuestionSet.findOne({
    _id: new mongoose.Types.ObjectId(id),
    companyId: new mongoose.Types.ObjectId(companyId),
  });

  if (!questionSet) {
    const error = new Error("Interview question set not found");
    error.statusCode = 404;
    throw error;
  }

  if (updateData.title && typeof updateData.title === "string") {
    questionSet.title = updateData.title.trim();
  }

  if (updateData.interviewType && typeof updateData.interviewType === "string") {
    questionSet.interviewType = updateData.interviewType;
  }

  if (updateData.difficulty && typeof updateData.difficulty === "string") {
    questionSet.difficulty = updateData.difficulty;
  }

  if (Array.isArray(updateData.categories)) {
    questionSet.categories = updateData.categories;
  }

  if (Array.isArray(updateData.questions)) {
    questionSet.questions = updateData.questions.map((q, idx) => ({
      questionId: q.questionId || `q-${idx + 1}`,
      question: String(q.question || "").trim(),
      category: q.category || "TECHNICAL",
      difficulty: q.difficulty || "MEDIUM",
      expectedSkills: Array.isArray(q.expectedSkills) ? q.expectedSkills : [],
      suggestedAnswerPoints: Array.isArray(q.suggestedAnswerPoints) ? q.suggestedAnswerPoints : [],
      evaluationCriteria: String(q.evaluationCriteria || "").trim(),
      context: String(q.context || "").trim(),
      order: q.order !== undefined ? q.order : idx + 1,
    }));
  }

  await questionSet.save();

  return await InterviewQuestionSet.findById(questionSet._id)
    .populate("jobId", "title department employmentType requiredSkills")
    .populate("candidateId", "firstName lastName email headline")
    .lean();
};

/**
 * Delete a question set
 */
const deleteQuestionSet = async ({ companyId, id }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(id)) {
    const error = new Error("Invalid question set ID");
    error.statusCode = 400;
    throw error;
  }

  const result = await InterviewQuestionSet.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(id),
    companyId: new mongoose.Types.ObjectId(companyId),
  });

  if (!result) {
    const error = new Error("Interview question set not found");
    error.statusCode = 404;
    throw error;
  }

  return { deleted: true, id };
};

/**
 * Regenerate questions for an existing question set
 */
const regenerateQuestionSet = async ({ companyId, id, user, overrideOptions = {} }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(id)) {
    const error = new Error("Invalid question set ID");
    error.statusCode = 400;
    throw error;
  }

  const existingSet = await InterviewQuestionSet.findOne({
    _id: new mongoose.Types.ObjectId(id),
    companyId: new mongoose.Types.ObjectId(companyId),
  });

  if (!existingSet) {
    const error = new Error("Interview question set not found");
    error.statusCode = 404;
    throw error;
  }

  // Trigger fresh generation with existing job & application references
  const jobId = existingSet.jobId;
  const applicationId = existingSet.applicationId;
  const interviewType = overrideOptions.interviewType || existingSet.interviewType;
  const difficulty = overrideOptions.difficulty || existingSet.difficulty;
  const categories = overrideOptions.categories || existingSet.categories;
  const questionCount = overrideOptions.questionCount || existingSet.targetQuestionCount;
  const customNotes = overrideOptions.customNotes !== undefined ? overrideOptions.customNotes : existingSet.customNotes;

  // Pull job details
  const job = await Job.findById(jobId).lean();
  if (!job) {
    const error = new Error("Job posting not found");
    error.statusCode = 404;
    throw error;
  }

  // Pull candidate details if application exists
  let candidateProfile = null;
  if (applicationId) {
    const existingAnalysis = await ResumeAnalysis.findOne({
      applicationId,
      status: "COMPLETED",
    }).lean();

    if (existingAnalysis && existingAnalysis.extractedData) {
      candidateProfile = {
        candidateName: existingSet.candidateSnapshot?.name || "Candidate",
        headline: existingSet.candidateSnapshot?.headline || "",
        summary: existingAnalysis.extractedData.summary || "",
        skills: existingAnalysis.extractedData.skills || [],
        workExperience: existingAnalysis.extractedData.workExperience || [],
        projects: existingAnalysis.extractedData.projects || [],
        strengths: existingAnalysis.analysis?.strengths || [],
        skillGaps: existingAnalysis.analysis?.missingSkills || [],
      };
    }
  }

  const aiResult = await aiService.generateInterviewQuestionsWithAI({
    jobDetails: {
      title: job.title,
      department: job.department,
      employmentType: job.employmentType,
      workplaceType: job.workplaceType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      requiredSkills: job.requiredSkills,
      preferredSkills: job.preferredSkills,
      description: job.description,
      responsibilities: job.responsibilities,
      requirements: job.requirements,
    },
    candidateProfile,
    interviewType,
    difficulty,
    categories,
    questionCount,
    customNotes,
  });

  existingSet.questions = aiResult.questions;
  existingSet.interviewType = interviewType;
  existingSet.difficulty = difficulty;
  existingSet.categories = categories;
  existingSet.targetQuestionCount = questionCount;
  existingSet.customNotes = customNotes;
  existingSet.generationVersion = (existingSet.generationVersion || 1) + 1;
  existingSet.status = "COMPLETED";
  existingSet.aiProvider = aiResult.aiProvider;
  existingSet.aiModel = aiResult.aiModel;

  await existingSet.save();

  return await InterviewQuestionSet.findById(existingSet._id)
    .populate("jobId", "title department employmentType requiredSkills")
    .populate("candidateId", "firstName lastName email headline")
    .lean();
};

module.exports = {
  generateQuestionSet,
  listQuestionSets,
  getQuestionSetById,
  updateQuestionSet,
  deleteQuestionSet,
  regenerateQuestionSet,
};
