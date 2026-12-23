const mongoose = require("mongoose");

const SCORE_STATUSES = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"];
const SCORE_TIERS = ["EXCELLENT", "STRONG", "MODERATE", "NEEDS_IMPROVEMENT", "INSUFFICIENT_DATA"];
const CONFIDENCE_LEVELS = ["HIGH", "MEDIUM", "LOW"];

const criterionBreakdownSchema = new mongoose.Schema(
  {
    criterion: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ["SKILLS", "EXPERIENCE", "PROJECTS", "EDUCATION", "COMPLETENESS", "OTHER"],
      default: "OTHER",
    },
    weight: {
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
      required: true,
      min: 0,
      max: 100,
    },
    explanation: {
      type: String,
      default: "",
      trim: true,
    },
    awardedNotes: {
      type: String,
      default: "",
      trim: true,
    },
    deductedNotes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false }
);

const resumeScoreSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: [true, "Application reference is required"],
      index: true,
      unique: true,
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
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Candidate reference is required"],
      index: true,
    },
    resumeAnalysisId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResumeAnalysis",
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: SCORE_STATUSES,
        message: "Invalid score status",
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
    },
    confidenceLevel: {
      type: String,
      enum: CONFIDENCE_LEVELS,
      default: "HIGH",
    },
    insufficientData: {
      type: Boolean,
      default: false,
    },
    insufficientDataReason: {
      type: String,
      default: "",
    },
    summary: {
      type: String,
      default: "",
    },
    criteriaBreakdown: [criterionBreakdownSchema],
    strengths: [{ type: String }],
    skillGaps: [{ type: String }],
    missingQualifications: [{ type: String }],
    improvementSuggestions: [{ type: String }],
    analysisVersion: {
      type: Number,
      default: 1,
    },
    jobSnapshot: {
      title: { type: String, default: "" },
      requiredSkills: [{ type: String }],
      preferredSkills: [{ type: String }],
      experienceMin: { type: Number },
      experienceMax: { type: Number },
    },
    fileMetadata: {
      originalName: { type: String, default: "" },
      mimeType: { type: String, default: "" },
      size: { type: Number, default: 0 },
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
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    failedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

resumeScoreSchema.index({ companyId: 1, status: 1 });
resumeScoreSchema.index({ jobId: 1, status: 1 });
resumeScoreSchema.index({ candidateId: 1, matchScore: -1 });

module.exports = mongoose.model("ResumeScore", resumeScoreSchema);
module.exports.SCORE_STATUSES = SCORE_STATUSES;
module.exports.SCORE_TIERS = SCORE_TIERS;
module.exports.CONFIDENCE_LEVELS = CONFIDENCE_LEVELS;
