const mongoose = require("mongoose");

const INTERVIEW_QUESTION_TYPES = [
  "TECHNICAL",
  "BEHAVIORAL",
  "SITUATIONAL",
  "ROLE_SPECIFIC",
  "CODING",
  "SYSTEM_DESIGN",
  "HR",
  "MIXED",
];

const QUESTION_CATEGORIES = [
  "TECHNICAL",
  "CODING",
  "BEHAVIORAL",
  "SITUATIONAL",
  "ROLE_SPECIFIC",
];

const QUESTION_DIFFICULTIES = ["ALL", "EASY", "MEDIUM", "HARD"];
const SET_STATUSES = ["PENDING", "GENERATING", "COMPLETED", "FAILED"];

const singleQuestionSchema = new mongoose.Schema(
  {
    questionId: {
      type: String,
      required: true,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    question: {
      type: String,
      required: [true, "Question text is required"],
      trim: true,
    },
    category: {
      type: String,
      enum: {
        values: QUESTION_CATEGORIES,
        message: "Invalid question category",
      },
      default: "TECHNICAL",
    },
    difficulty: {
      type: String,
      enum: {
        values: ["EASY", "MEDIUM", "HARD"],
        message: "Difficulty must be EASY, MEDIUM, or HARD",
      },
      default: "MEDIUM",
    },
    expectedSkills: {
      type: [String],
      default: [],
    },
    suggestedAnswerPoints: {
      type: [String],
      default: [],
    },
    evaluationCriteria: {
      type: String,
      default: "",
      trim: true,
    },
    context: {
      type: String,
      default: "",
      trim: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: true }
);

const interviewQuestionSetSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company reference is required"],
      index: true,
    },
    createdBy: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      name: { type: String, default: "" },
      role: { type: String, default: "" },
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
      default: null,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Question set title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    interviewType: {
      type: String,
      enum: {
        values: INTERVIEW_QUESTION_TYPES,
        message: "Invalid interview type",
      },
      default: "MIXED",
    },
    difficulty: {
      type: String,
      enum: {
        values: QUESTION_DIFFICULTIES,
        message: "Invalid difficulty level",
      },
      default: "MEDIUM",
    },
    categories: {
      type: [String],
      enum: QUESTION_CATEGORIES,
      default: ["TECHNICAL", "BEHAVIORAL", "ROLE_SPECIFIC"],
    },
    targetQuestionCount: {
      type: Number,
      min: [1, "Target question count must be at least 1"],
      max: [25, "Target question count cannot exceed 25"],
      default: 5,
    },
    customNotes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Custom notes cannot exceed 1000 characters"],
    },
    jobSnapshot: {
      title: { type: String, default: "" },
      department: { type: String, default: "" },
      experienceMin: { type: Number, default: 0 },
      experienceMax: { type: Number, default: null },
      requiredSkills: [{ type: String }],
      preferredSkills: [{ type: String }],
    },
    candidateSnapshot: {
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      headline: { type: String, default: "" },
      resumeAnalysisAvailable: { type: Boolean, default: false },
    },
    questions: [singleQuestionSchema],
    status: {
      type: String,
      enum: {
        values: SET_STATUSES,
        message: "Invalid status",
      },
      default: "COMPLETED",
      index: true,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    aiProvider: {
      type: String,
      default: "gemini",
    },
    aiModel: {
      type: String,
      default: "gemini-3.5-flash",
    },
    generationVersion: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

interviewQuestionSetSchema.index({ companyId: 1, createdAt: -1 });
interviewQuestionSetSchema.index({ companyId: 1, jobId: 1 });
interviewQuestionSetSchema.index({ companyId: 1, applicationId: 1 });

module.exports = mongoose.model("InterviewQuestionSet", interviewQuestionSetSchema);
module.exports.INTERVIEW_QUESTION_TYPES = INTERVIEW_QUESTION_TYPES;
module.exports.QUESTION_CATEGORIES = QUESTION_CATEGORIES;
module.exports.QUESTION_DIFFICULTIES = QUESTION_DIFFICULTIES;
module.exports.SET_STATUSES = SET_STATUSES;
