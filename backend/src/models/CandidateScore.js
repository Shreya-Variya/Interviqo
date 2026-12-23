const mongoose = require("mongoose");

const SCORE_STATUSES = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"];
const SCORE_TIERS = ["EXCELLENT", "STRONG", "MODERATE", "NEEDS_REVIEW"];
const ASSESSMENT_COMPLETENESS = ["PRELIMINARY", "PARTIAL", "COMPREHENSIVE"];
const CONFIDENCE_LEVELS = ["HIGH", "MEDIUM", "LOW"];
const SENIORITY_MATCH = [
  "STRONG_MATCH",
  "ADEQUATE",
  "UNDER_QUALIFIED",
  "OVER_QUALIFIED",
  "UNSPECIFIED",
];

const candidateCriterionSchema = new mongoose.Schema(
  {
    criterion: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: [
        "RESUME_FIT",
        "SKILLS_MATCH",
        "EXPERIENCE",
        "CODING_PERFORMANCE",
        "INTERVIEW_FEEDBACK",
      ],
      required: true,
    },
    baseWeight: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    normalizedWeight: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    maxScore: {
      type: Number,
      default: 100,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    explanation: {
      type: String,
      trim: true,
      default: "",
    },
    awardedNotes: {
      type: String,
      trim: true,
      default: "",
    },
    deductedNotes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: false }
);

const candidateScoreHistorySchema = new mongoose.Schema(
  {
    scoringVersion: {
      type: Number,
      required: true,
    },
    overallScore: {
      type: Number,
      required: true,
    },
    scoreTier: {
      type: String,
      enum: SCORE_TIERS,
      default: "MODERATE",
    },
    assessmentCompleteness: {
      type: String,
      enum: ASSESSMENT_COMPLETENESS,
      default: "PRELIMINARY",
    },
    confidenceLevel: {
      type: String,
      enum: CONFIDENCE_LEVELS,
      default: "HIGH",
    },
    scoredAt: {
      type: Date,
      default: Date.now,
    },
    triggeredBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      name: { type: String, default: "" },
      role: { type: String, default: "" },
    },
  },
  { _id: false }
);

const candidateScoreSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: [true, "Application reference is required"],
      unique: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Candidate reference is required"],
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: [true, "Job reference is required"],
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company reference is required"],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: SCORE_STATUSES,
        message: "Invalid candidate score status",
      },
      default: "PENDING",
      index: true,
    },
    overallScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    scoreTier: {
      type: String,
      enum: SCORE_TIERS,
      default: "MODERATE",
      index: true,
    },
    assessmentCompleteness: {
      type: String,
      enum: ASSESSMENT_COMPLETENESS,
      default: "PRELIMINARY",
      index: true,
    },
    confidenceLevel: {
      type: String,
      enum: CONFIDENCE_LEVELS,
      default: "HIGH",
    },
    summary: {
      type: String,
      trim: true,
      default: "",
    },
    criteriaBreakdown: [candidateCriterionSchema],
    strengths: [{ type: String, trim: true }],
    skillGaps: [{ type: String, trim: true }],
    improvementAreas: [{ type: String, trim: true }],
    experienceEvaluation: {
      summary: { type: String, trim: true, default: "" },
      relevantYears: { type: String, trim: true, default: "" },
      seniorityMatch: {
        type: String,
        enum: SENIORITY_MATCH,
        default: "ADEQUATE",
      },
    },
    missingAssessments: [{ type: String, trim: true }],
    sourceReferences: {
      resumeAnalysisId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ResumeAnalysis",
        default: null,
      },
      resumeScoreId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ResumeScore",
        default: null,
      },
      interviewIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Interview",
        },
      ],
      evaluationIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Evaluation",
        },
      ],
      codingEvaluationIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "CodingEvaluation",
        },
      ],
      interviewSummaryIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "InterviewSummary",
        },
      ],
    },
    scoringVersion: {
      type: Number,
      default: 1,
    },
    history: [candidateScoreHistorySchema],
    customWeights: {
      type: Map,
      of: Number,
      default: null,
    },
    aiProvider: {
      type: String,
      default: "gemini",
    },
    aiModel: {
      type: String,
      default: "",
    },
    errorMessage: {
      type: String,
      default: null,
    },
    initiatedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      name: { type: String, default: "" },
      role: { type: String, default: "" },
    },
    lastScoredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

candidateScoreSchema.index({ companyId: 1, overallScore: -1 });
candidateScoreSchema.index({ jobId: 1, overallScore: -1 });
candidateScoreSchema.index({ companyId: 1, assessmentCompleteness: 1 });
candidateScoreSchema.index({ companyId: 1, scoreTier: 1 });

module.exports = mongoose.model("CandidateScore", candidateScoreSchema);
module.exports.SCORE_STATUSES = SCORE_STATUSES;
module.exports.SCORE_TIERS = SCORE_TIERS;
module.exports.ASSESSMENT_COMPLETENESS = ASSESSMENT_COMPLETENESS;
module.exports.CONFIDENCE_LEVELS = CONFIDENCE_LEVELS;
module.exports.SENIORITY_MATCH = SENIORITY_MATCH;
