const mongoose = require("mongoose");

const InterviewSummarySchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: [true, "Interview reference is required"],
      unique: true,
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
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: [true, "Job reference is required"],
      index: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      index: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "COMPLETED", "FAILED"],
      default: "PENDING",
      index: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    overview: {
      title: { type: String, trim: true, default: "" },
      interviewType: { type: String, default: "ONLINE" },
      candidateName: { type: String, trim: true, default: "" },
      jobTitle: { type: String, trim: true, default: "" },
      conductedAt: { type: Date, default: null },
      durationMinutes: { type: Number, default: 0 },
      interviewers: [{ type: String, trim: true }],
      summaryText: { type: String, trim: true, default: "" },
    },
    topicsDiscussed: [{ type: String, trim: true }],
    technicalSkillsAssessed: [
      {
        skill: { type: String, trim: true },
        assessment: {
          type: String,
          enum: ["STRONG", "PROFICIENT", "BASIC", "NEEDS_DEVELOPMENT", "NOT_ASSESSED"],
          default: "PROFICIENT",
        },
        notes: { type: String, trim: true, default: "" },
      },
    ],
    strengths: [
      {
        point: { type: String, trim: true, required: true },
        source: {
          type: String,
          enum: ["INTERVIEWER_FEEDBACK", "CODING_EVALUATION", "TRANSCRIPT", "LIVE_CHAT", "AI_SYNTHESIS"],
          default: "AI_SYNTHESIS",
        },
      },
    ],
    areasOfImprovement: [
      {
        point: { type: String, trim: true, required: true },
        source: {
          type: String,
          enum: ["INTERVIEWER_FEEDBACK", "CODING_EVALUATION", "TRANSCRIPT", "LIVE_CHAT", "AI_SYNTHESIS"],
          default: "AI_SYNTHESIS",
        },
      },
    ],
    keyResponsesAndObservations: [
      {
        topic: { type: String, trim: true, default: "" },
        observation: { type: String, trim: true, required: true },
        source: {
          type: String,
          enum: ["TRANSCRIPT", "INTERVIEWER_NOTES", "LIVE_CHAT", "AI_SYNTHESIS"],
          default: "INTERVIEWER_NOTES",
        },
      },
    ],
    interviewerFeedbackSummary: {
      isAvailable: { type: Boolean, default: false },
      overallRating: { type: Number, default: null },
      recommendation: {
        type: String,
        enum: ["SELECT", "REJECT", "FURTHER_ROUND", "PENDING", null],
        default: null,
      },
      evaluatorNotes: { type: String, trim: true, default: "" },
      detailedRatings: {
        technicalSkills: { type: Number, default: null },
        communicationSkills: { type: Number, default: null },
        problemSolving: { type: Number, default: null },
        roleSpecificSkills: { type: Number, default: null },
      },
    },
    codingAssessmentSummary: {
      isAvailable: { type: Boolean, default: false },
      score: { type: Number, default: null },
      scoreTier: { type: String, default: "" },
      timeComplexity: { type: String, default: "" },
      spaceComplexity: { type: String, default: "" },
      testCasesPassed: { type: String, default: "" },
      keyTakeaway: { type: String, default: "" },
    },
    overallAssessment: {
      type: String,
      trim: true,
      default: "",
    },
    recommendedNextSteps: [{ type: String, trim: true }],
    sourcesUsed: {
      transcriptUsed: { type: Boolean, default: false },
      interviewerFeedbackUsed: { type: Boolean, default: false },
      codingEvaluationUsed: { type: Boolean, default: false },
      chatMessagesUsed: { type: Boolean, default: false },
    },
    missingInformationNotices: [{ type: String, trim: true }],
    aiProvider: {
      type: String,
      default: "gemini",
    },
    aiModel: {
      type: String,
      default: "",
    },
    generatedBy: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      name: { type: String, trim: true },
      role: { type: String, trim: true },
    },
    errorMessage: {
      type: String,
      default: "",
    },
    lastGeneratedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Compound multi-tenant indexes
InterviewSummarySchema.index({ companyId: 1, createdAt: -1 });
InterviewSummarySchema.index({ companyId: 1, status: 1 });
InterviewSummarySchema.index({ candidateId: 1, createdAt: -1 });
InterviewSummarySchema.index({ jobId: 1, createdAt: -1 });

module.exports = mongoose.model("InterviewSummary", InterviewSummarySchema);
