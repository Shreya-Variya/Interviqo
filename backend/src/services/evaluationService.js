const mongoose = require("mongoose");
const Evaluation = require("../models/Evaluation");
const Interview = require("../models/Interview");
const Application = require("../models/Application");
const CodingSession = require("../models/CodingSession");
const User = require("../models/User");

/**
 * Validate evaluator authorization for an interview
 */
async function validateEvaluatorAccess({ interviewId, userId, userRole, userCompanyId }) {
  if (userRole === "CANDIDATE") {
    const err = new Error("Forbidden: Candidates are not authorized to evaluate or view internal feedback");
    err.statusCode = 403;
    throw err;
  }

  const interview = await Interview.findById(interviewId);
  if (!interview) {
    const err = new Error("Interview not found");
    err.statusCode = 404;
    throw err;
  }

  const interviewCompId = interview.companyId?.toString();
  if (userRole !== "SUPER_ADMIN" && userCompanyId && interviewCompId !== userCompanyId.toString()) {
    const err = new Error("Forbidden: Multi-tenant access violation");
    err.statusCode = 403;
    throw err;
  }

  // Interviewer assignment check
  if (userRole === "INTERVIEWER") {
    const assignedIds = (interview.interviewers || []).map((id) => id.toString());
    if (!assignedIds.includes(userId.toString())) {
      const err = new Error("Forbidden: You are not assigned to this interview panel");
      err.statusCode = 403;
      throw err;
    }
  }

  return interview;
}

/**
 * Save or update a draft evaluation
 */
async function saveDraftEvaluation({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName,
  ratings = {},
  strengths = "",
  weaknesses = "",
  feedback = "",
  recommendation = null,
}) {
  const interview = await validateEvaluatorAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  // Check if evaluation already exists for this interviewer & interview
  let evaluation = await Evaluation.findOne({
    interviewId: new mongoose.Types.ObjectId(interviewId),
    interviewerId: new mongoose.Types.ObjectId(userId),
  });

  if (evaluation && evaluation.status === "SUBMITTED") {
    const err = new Error("This evaluation has already been finalized and submitted. Submitted evaluations cannot be edited.");
    err.statusCode = 400;
    throw err;
  }

  // Validate ratings if provided (1 to 5)
  const sanitizeRating = (val, defaultVal = 3) => {
    if (val === undefined || val === null || isNaN(val)) return defaultVal;
    const num = Math.round(Number(val));
    if (num < 1 || num > 5) {
      const err = new Error("Ratings must be between 1 and 5");
      err.statusCode = 400;
      throw err;
    }
    return num;
  };

  const tech = sanitizeRating(ratings.technicalSkills, evaluation?.ratings?.technicalSkills || 3);
  const comm = sanitizeRating(ratings.communicationSkills, evaluation?.ratings?.communicationSkills || 3);
  const prob = sanitizeRating(ratings.problemSolving, evaluation?.ratings?.problemSolving || 3);
  const role = sanitizeRating(ratings.roleSpecificSkills, evaluation?.ratings?.roleSpecificSkills || 3);

  let overall = ratings.overallRating !== undefined
    ? sanitizeRating(ratings.overallRating, evaluation?.ratings?.overallRating || 3)
    : Math.round(((tech + comm + prob + role) / 4) * 10) / 10;

  // Validate recommendation enum if provided
  const validRecs = ["SELECT", "REJECT", "FURTHER_ROUND", null, ""];
  if (recommendation !== undefined && !validRecs.includes(recommendation)) {
    const err = new Error("Recommendation must be SELECT, REJECT, or FURTHER_ROUND");
    err.statusCode = 400;
    throw err;
  }

  // Retrieve coding session summary from Module C if available
  let codingSessionId = evaluation?.codingSessionId || null;
  let codingSummary = evaluation?.codingSummary || {
    language: "",
    passedCount: 0,
    totalCount: 0,
    status: "",
    reviewedByInterviewer: false,
  };

  const codingSession = await CodingSession.findOne({
    interviewId: new mongoose.Types.ObjectId(interviewId),
  }).lean();

  if (codingSession) {
    codingSessionId = codingSession._id;
    const latestExec = (codingSession.executionHistory || []).slice(-1)[0];
    codingSummary = {
      language: codingSession.language || "javascript",
      passedCount: latestExec?.passedCount || 0,
      totalCount: latestExec?.totalCount || 0,
      status: latestExec?.status || "NOT_RUN",
      reviewedByInterviewer: true,
    };
  }

  const candidateId = interview.candidateId?._id || interview.candidateId;
  const applicationId = interview.applicationId?._id || interview.applicationId;
  const companyId = interview.companyId?._id || interview.companyId;

  const updatePayload = {
    companyId,
    candidateId,
    applicationId,
    interviewerName: userName || "Interviewer",
    interviewerRole: userRole,
    status: "DRAFT",
    ratings: {
      technicalSkills: tech,
      communicationSkills: comm,
      problemSolving: prob,
      roleSpecificSkills: role,
      overallRating: overall,
    },
    strengths: strengths !== undefined ? String(strengths).trim() : (evaluation?.strengths || ""),
    weaknesses: weaknesses !== undefined ? String(weaknesses).trim() : (evaluation?.weaknesses || ""),
    feedback: feedback !== undefined ? String(feedback).trim() : (evaluation?.feedback || ""),
    recommendation: recommendation !== undefined ? recommendation : (evaluation?.recommendation || null),
    codingSessionId,
    codingSummary,
  };

  if (!evaluation) {
    evaluation = await Evaluation.create({
      interviewId: new mongoose.Types.ObjectId(interviewId),
      interviewerId: new mongoose.Types.ObjectId(userId),
      ...updatePayload,
      history: [
        {
          action: "CREATED_DRAFT",
          changedAt: new Date(),
          note: "Evaluation draft initialized",
        },
      ],
    });
  } else {
    evaluation = await Evaluation.findByIdAndUpdate(
      evaluation._id,
      {
        $set: updatePayload,
        $push: {
          history: {
            action: "UPDATED_DRAFT",
            changedAt: new Date(),
            note: "Evaluation draft updated",
          },
        },
      },
      { returnDocument: "after" }
    );
  }

  try {
    const { notifyEvaluationSubmitted } = require("./notificationService");
    notifyEvaluationSubmitted({
      interview,
      evaluation,
      candidate: interview.candidateId,
      interviewer: { _id: userId, firstName: userName },
      company: { _id: companyId },
    }).catch((err) =>
      console.error("Non-fatal: Failed to send evaluation submitted notification:", err.message)
    );
  } catch (err) {
    console.error("Non-fatal: Notification error:", err.message);
  }

  return evaluation.toObject ? evaluation.toObject() : evaluation;
}

/**
 * Submit and finalize evaluation
 */
async function submitEvaluation({
  evaluationId,
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName,
  ratings = {},
  strengths = "",
  weaknesses = "",
  feedback = "",
  recommendation,
}) {
  if (userRole === "CANDIDATE") {
    const err = new Error("Forbidden: Candidates are not authorized to submit evaluations");
    err.statusCode = 403;
    throw err;
  }

  let evaluation;
  if (evaluationId) {
    evaluation = await Evaluation.findById(evaluationId);
  } else if (interviewId) {
    evaluation = await Evaluation.findOne({
      interviewId: new mongoose.Types.ObjectId(interviewId),
      interviewerId: new mongoose.Types.ObjectId(userId),
    });
  }

  if (evaluation && evaluation.status === "SUBMITTED") {
    const err = new Error("This evaluation has already been submitted and cannot be modified.");
    err.statusCode = 400;
    throw err;
  }

  const targetInterviewId = evaluation?.interviewId || interviewId;
  const interview = await validateEvaluatorAccess({
    interviewId: targetInterviewId,
    userId,
    userRole,
    userCompanyId,
  });

  // Validation rules for submission
  const validRecs = ["SELECT", "REJECT", "FURTHER_ROUND"];
  const finalRecommendation = recommendation !== undefined ? recommendation : evaluation?.recommendation;
  if (!finalRecommendation || !validRecs.includes(finalRecommendation)) {
    const err = new Error("A valid final recommendation (SELECT, REJECT, or FURTHER_ROUND) is required to submit the evaluation");
    err.statusCode = 400;
    throw err;
  }

  const tech = ratings.technicalSkills !== undefined ? Number(ratings.technicalSkills) : (evaluation?.ratings?.technicalSkills || 3);
  const comm = ratings.communicationSkills !== undefined ? Number(ratings.communicationSkills) : (evaluation?.ratings?.communicationSkills || 3);
  const prob = ratings.problemSolving !== undefined ? Number(ratings.problemSolving) : (evaluation?.ratings?.problemSolving || 3);
  const role = ratings.roleSpecificSkills !== undefined ? Number(ratings.roleSpecificSkills) : (evaluation?.ratings?.roleSpecificSkills || 3);

  for (const [name, score] of Object.entries({ tech, comm, prob, role })) {
    if (isNaN(score) || score < 1 || score > 5) {
      const err = new Error(`Each skill rating must be a valid number between 1 and 5 (invalid: ${name})`);
      err.statusCode = 400;
      throw err;
    }
  }

  const overall = ratings.overallRating !== undefined
    ? Number(ratings.overallRating)
    : Math.round(((tech + comm + prob + role) / 4) * 10) / 10;

  const finalFeedback = (feedback !== undefined ? feedback : (evaluation?.feedback || "")).trim();
  if (!finalFeedback || finalFeedback.length < 5) {
    const err = new Error("Detailed interviewer comments/feedback must be at least 5 characters long");
    err.statusCode = 400;
    throw err;
  }

  const finalStrengths = (strengths !== undefined ? strengths : (evaluation?.strengths || "")).trim();
  const finalWeaknesses = (weaknesses !== undefined ? weaknesses : (evaluation?.weaknesses || "")).trim();

  // Retrieve coding session summary if available
  let codingSessionId = evaluation?.codingSessionId || null;
  let codingSummary = evaluation?.codingSummary || {};
  const codingSession = await CodingSession.findOne({
    interviewId: new mongoose.Types.ObjectId(targetInterviewId),
  }).lean();

  if (codingSession) {
    codingSessionId = codingSession._id;
    const latestExec = (codingSession.executionHistory || []).slice(-1)[0];
    codingSummary = {
      language: codingSession.language || "javascript",
      passedCount: latestExec?.passedCount || 0,
      totalCount: latestExec?.totalCount || 0,
      status: latestExec?.status || "NOT_RUN",
      reviewedByInterviewer: true,
    };
  }

  const candidateId = interview.candidateId?._id || interview.candidateId;
  const applicationId = interview.applicationId?._id || interview.applicationId;
  const companyId = interview.companyId?._id || interview.companyId;

  const submissionPayload = {
    companyId,
    candidateId,
    applicationId,
    interviewerName: userName || "Interviewer",
    interviewerRole: userRole,
    status: "SUBMITTED",
    submittedAt: new Date(),
    ratings: {
      technicalSkills: tech,
      communicationSkills: comm,
      problemSolving: prob,
      roleSpecificSkills: role,
      overallRating: overall,
    },
    strengths: finalStrengths,
    weaknesses: finalWeaknesses,
    feedback: finalFeedback,
    recommendation: finalRecommendation,
    codingSessionId,
    codingSummary,
  };

  if (!evaluation) {
    evaluation = await Evaluation.create({
      interviewId: new mongoose.Types.ObjectId(targetInterviewId),
      interviewerId: new mongoose.Types.ObjectId(userId),
      ...submissionPayload,
      history: [
        {
          action: "SUBMITTED",
          changedAt: new Date(),
          note: `Evaluation submitted with recommendation: ${finalRecommendation}`,
        },
      ],
    });
  } else {
    evaluation = await Evaluation.findByIdAndUpdate(
      evaluation._id,
      {
        $set: submissionPayload,
        $push: {
          history: {
            action: "SUBMITTED",
            changedAt: new Date(),
            note: `Evaluation submitted with recommendation: ${finalRecommendation}`,
          },
        },
      },
      { returnDocument: "after" }
    );
  }

  try {
    const { notifyEvaluationSubmitted } = require("./notificationService");
    notifyEvaluationSubmitted({
      interview,
      evaluation,
      candidate: interview.candidateId,
      interviewer: { _id: userId, firstName: userName },
      company: { _id: companyId },
    }).catch((err) =>
      console.error("Non-fatal: Failed to send evaluation submitted notification:", err.message)
    );
  } catch (err) {
    console.error("Non-fatal: Notification error:", err.message);
  }

  return evaluation.toObject ? evaluation.toObject() : evaluation;
}

/**
 * Retrieve evaluations for an interview
 */
async function getInterviewEvaluations({ interviewId, userId, userRole, userCompanyId }) {
  if (userRole === "CANDIDATE") {
    const err = new Error("Forbidden: Candidates are not authorized to view internal evaluations");
    err.statusCode = 403;
    throw err;
  }

  const interview = await Interview.findById(interviewId)
    .populate("candidateId", "firstName lastName name email")
    .populate("interviewers", "firstName lastName name email role")
    .lean();

  if (!interview) {
    const err = new Error("Interview not found");
    err.statusCode = 404;
    throw err;
  }

  const interviewCompId = interview.companyId?.toString();
  if (userRole !== "SUPER_ADMIN" && userCompanyId && interviewCompId !== userCompanyId.toString()) {
    const err = new Error("Forbidden: Multi-tenant access violation");
    err.statusCode = 403;
    throw err;
  }

  // Interviewer gets their own evaluation (draft or submitted)
  // Recruiters and Company Admins get all submitted evaluations
  let evaluations;
  if (userRole === "INTERVIEWER") {
    evaluations = await Evaluation.find({
      interviewId: new mongoose.Types.ObjectId(interviewId),
      interviewerId: new mongoose.Types.ObjectId(userId),
    })
      .populate("interviewerId", "firstName lastName name email role")
      .lean();
  } else {
    evaluations = await Evaluation.find({
      interviewId: new mongoose.Types.ObjectId(interviewId),
    })
      .populate("interviewerId", "firstName lastName name email role")
      .sort({ createdAt: -1 })
      .lean();
  }

  // Also check if coding session exists
  const codingSession = await CodingSession.findOne({
    interviewId: new mongoose.Types.ObjectId(interviewId),
  }).lean();

  return {
    interview,
    evaluations,
    codingSessionSummary: codingSession
      ? {
          language: codingSession.language,
          snapshotsCount: codingSession.snapshots?.length || 0,
          latestExecution: (codingSession.executionHistory || []).slice(-1)[0] || null,
        }
      : null,
  };
}

/**
 * Retrieve a specific evaluation by ID
 */
async function getEvaluationById({ evaluationId, userId, userRole, userCompanyId }) {
  if (userRole === "CANDIDATE") {
    const err = new Error("Forbidden: Candidates are not authorized to view internal evaluations");
    err.statusCode = 403;
    throw err;
  }

  const evaluation = await Evaluation.findById(evaluationId)
    .populate("interviewerId", "firstName lastName name email role")
    .populate("candidateId", "firstName lastName name email")
    .populate("interviewId", "title scheduledAt status interviewType duration")
    .lean();

  if (!evaluation) {
    const err = new Error("Evaluation not found");
    err.statusCode = 404;
    throw err;
  }

  if (userRole !== "SUPER_ADMIN" && userCompanyId && evaluation.companyId.toString() !== userCompanyId.toString()) {
    const err = new Error("Forbidden: Multi-tenant access violation");
    err.statusCode = 403;
    throw err;
  }

  if (userRole === "INTERVIEWER" && evaluation.interviewerId?._id?.toString() !== userId.toString()) {
    const err = new Error("Forbidden: You can only view your own evaluation records");
    err.statusCode = 403;
    throw err;
  }

  return evaluation;
}

/**
 * Aggregated Candidate Evaluation Summary across all interviews for an application
 */
async function getApplicationEvaluationSummary({ applicationId, userId, userRole, userCompanyId }) {
  if (userRole === "CANDIDATE") {
    const err = new Error("Forbidden: Candidates are not authorized to view internal candidate evaluations");
    err.statusCode = 403;
    throw err;
  }

  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName name email phone")
    .populate("jobId", "title department location")
    .lean();

  if (!application) {
    const err = new Error("Application not found");
    err.statusCode = 404;
    throw err;
  }

  if (userRole !== "SUPER_ADMIN" && userCompanyId && application.companyId.toString() !== userCompanyId.toString()) {
    const err = new Error("Forbidden: Multi-tenant access violation");
    err.statusCode = 403;
    throw err;
  }

  // Fetch all interviews and submitted evaluations
  const interviews = await Interview.find({ applicationId: new mongoose.Types.ObjectId(applicationId) })
    .populate("interviewers", "firstName lastName name email role")
    .lean();

  const submittedEvaluations = await Evaluation.find({
    applicationId: new mongoose.Types.ObjectId(applicationId),
    status: "SUBMITTED",
  })
    .populate("interviewerId", "firstName lastName name email role")
    .populate("interviewId", "title scheduledAt interviewType")
    .sort({ submittedAt: -1 })
    .lean();

  const draftEvaluationsCount = await Evaluation.countDocuments({
    applicationId: new mongoose.Types.ObjectId(applicationId),
    status: "DRAFT",
  });

  // Calculate aggregated ratings and recommendation counts
  const count = submittedEvaluations.length;
  let avgTech = 0;
  let avgComm = 0;
  let avgProb = 0;
  let avgRole = 0;
  let avgOverall = 0;

  const recommendationsBreakdown = {
    SELECT: 0,
    REJECT: 0,
    FURTHER_ROUND: 0,
  };

  if (count > 0) {
    let sumTech = 0;
    let sumComm = 0;
    let sumProb = 0;
    let sumRole = 0;
    let sumOverall = 0;

    submittedEvaluations.forEach((ev) => {
      sumTech += ev.ratings?.technicalSkills || 3;
      sumComm += ev.ratings?.communicationSkills || 3;
      sumProb += ev.ratings?.problemSolving || 3;
      sumRole += ev.ratings?.roleSpecificSkills || 3;
      sumOverall += ev.ratings?.overallRating || 3;

      if (ev.recommendation && recommendationsBreakdown[ev.recommendation] !== undefined) {
        recommendationsBreakdown[ev.recommendation]++;
      }
    });

    avgTech = Math.round((sumTech / count) * 10) / 10;
    avgComm = Math.round((sumComm / count) * 10) / 10;
    avgProb = Math.round((sumProb / count) * 10) / 10;
    avgRole = Math.round((sumRole / count) * 10) / 10;
    avgOverall = Math.round((sumOverall / count) * 10) / 10;
  }

  // Consensus recommendation logic
  let consensus = "PENDING";
  if (count > 0) {
    if (recommendationsBreakdown.REJECT > 0 && recommendationsBreakdown.REJECT >= count / 2) {
      consensus = "REJECT";
    } else if (recommendationsBreakdown.SELECT >= count / 2) {
      consensus = "SELECT";
    } else if (recommendationsBreakdown.FURTHER_ROUND > 0) {
      consensus = "FURTHER_ROUND";
    } else {
      consensus = "MIXED";
    }
  }

  // Linked coding sessions
  const interviewIds = interviews.map((i) => i._id);
  const codingSessions = await CodingSession.find({ interviewId: { $in: interviewIds } }).lean();
  const codingSummaryList = codingSessions.map((cs) => {
    const latest = (cs.executionHistory || []).slice(-1)[0];
    return {
      interviewId: cs.interviewId,
      language: cs.language,
      status: latest?.status || "NOT_RUN",
      passedCount: latest?.passedCount || 0,
      totalCount: latest?.totalCount || 0,
      snapshotsCount: cs.snapshots?.length || 0,
    };
  });

  return {
    application: {
      id: application._id,
      candidate: application.candidateId,
      job: application.jobId,
      status: application.applicationStatus || application.status,
    },
    metrics: {
      totalInterviews: interviews.length,
      totalSubmittedEvaluations: count,
      totalDraftEvaluations: draftEvaluationsCount,
      averages: {
        technicalSkills: avgTech,
        communicationSkills: avgComm,
        problemSolving: avgProb,
        roleSpecificSkills: avgRole,
        overallRating: avgOverall,
      },
      recommendationsBreakdown,
      consensusRecommendation: consensus,
    },
    evaluations: submittedEvaluations,
    codingSessions: codingSummaryList,
  };
}

module.exports = {
  saveDraftEvaluation,
  submitEvaluation,
  getInterviewEvaluations,
  getEvaluationById,
  getApplicationEvaluationSummary,
};
