const mongoose = require("mongoose");

const RECOMMENDATIONS = ["SELECT", "REJECT", "FURTHER_ROUND"];
const EVALUATION_STATUSES = ["DRAFT", "SUBMITTED"];

const evaluationSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: [true, "Interview reference is required"],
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
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: [true, "Application reference is required"],
      index: true,
    },
    interviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Interviewer reference is required"],
      index: true,
    },
    interviewerName: {
      type: String,
      trim: true,
      default: "",
    },
    interviewerRole: {
      type: String,
      trim: true,
      default: "INTERVIEWER",
    },
    status: {
      type: String,
      enum: {
        values: EVALUATION_STATUSES,
        message: "Status must be either DRAFT or SUBMITTED",
      },
      default: "DRAFT",
      index: true,
    },
    ratings: {
      technicalSkills: {
        type: Number,
        min: [1, "Technical skills rating must be at least 1"],
        max: [5, "Technical skills rating cannot exceed 5"],
        default: 3,
      },
      communicationSkills: {
        type: Number,
        min: [1, "Communication skills rating must be at least 1"],
        max: [5, "Communication skills rating cannot exceed 5"],
        default: 3,
      },
      problemSolving: {
        type: Number,
        min: [1, "Problem solving rating must be at least 1"],
        max: [5, "Problem solving rating cannot exceed 5"],
        default: 3,
      },
      roleSpecificSkills: {
        type: Number,
        min: [1, "Role-specific skills rating must be at least 1"],
        max: [5, "Role-specific skills rating cannot exceed 5"],
        default: 3,
      },
      overallRating: {
        type: Number,
        min: [1, "Overall rating must be at least 1"],
        max: [5, "Overall rating cannot exceed 5"],
        default: 3,
      },
    },
    strengths: {
      type: String,
      trim: true,
      maxlength: [2000, "Strengths text cannot exceed 2000 characters"],
      default: "",
    },
    weaknesses: {
      type: String,
      trim: true,
      maxlength: [2000, "Weaknesses text cannot exceed 2000 characters"],
      default: "",
    },
    feedback: {
      type: String,
      trim: true,
      maxlength: [5000, "Feedback cannot exceed 5000 characters"],
      default: "",
    },
    recommendation: {
      type: String,
      enum: {
        values: [...RECOMMENDATIONS, null, ""],
        message: "Recommendation must be SELECT, REJECT, or FURTHER_ROUND",
      },
      default: null,
    },
    codingSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CodingSession",
      default: null,
    },
    codingSummary: {
      language: { type: String, default: "" },
      passedCount: { type: Number, default: 0 },
      totalCount: { type: Number, default: 0 },
      status: { type: String, default: "" },
      reviewedByInterviewer: { type: Boolean, default: false },
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    history: [
      {
        action: {
          type: String,
          enum: ["CREATED_DRAFT", "UPDATED_DRAFT", "SUBMITTED"],
          default: "CREATED_DRAFT",
        },
        changedAt: {
          type: Date,
          default: Date.now,
        },
        note: {
          type: String,
          trim: true,
          default: "",
        },
      },
    ],
  },
  { timestamps: true }
);

// Compound Unique Index: One evaluation per interviewer per interview
evaluationSchema.index({ interviewId: 1, interviewerId: 1 }, { unique: true });
evaluationSchema.index({ companyId: 1, status: 1 });
evaluationSchema.index({ applicationId: 1, status: 1 });
evaluationSchema.index({ interviewerId: 1, status: 1 });

module.exports = mongoose.model("Evaluation", evaluationSchema);
module.exports.RECOMMENDATIONS = RECOMMENDATIONS;
module.exports.EVALUATION_STATUSES = EVALUATION_STATUSES;
