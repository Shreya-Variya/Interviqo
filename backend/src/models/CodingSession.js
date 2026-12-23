const mongoose = require("mongoose");

const CodingSessionSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      unique: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedInterviewers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    language: {
      type: String,
      enum: ["javascript", "python", "java", "cpp"],
      default: "javascript",
    },
    code: {
      type: String,
      default: "",
    },
    version: {
      type: Number,
      default: 1,
    },
    lastEditedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      name: { type: String, trim: true },
      role: { type: String, trim: true },
      editedAt: { type: Date, default: Date.now },
    },
    activeQuestionId: {
      type: String,
      default: "two-sum",
    },
    customQuestions: [
      {
        id: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
        category: { type: String, default: "Custom" },
        description: { type: String, required: true },
        constraints: [{ type: String }],
        examples: [
          {
            input: { type: String },
            output: { type: String },
            explanation: { type: String },
          },
        ],
        starterCode: {
          javascript: { type: String, default: "" },
          python: { type: String, default: "" },
          java: { type: String, default: "" },
          cpp: { type: String, default: "" },
        },
        testCases: [
          {
            input: { type: String },
            expectedOutput: { type: String },
          },
        ],
        createdBy: {
          userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          name: { type: String },
          role: { type: String },
        },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    customInput: {
      type: String,
      default: "",
    },
    executionHistory: [
      {
        executedBy: {
          userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          name: { type: String },
          role: { type: String },
        },
        language: { type: String, required: true },
        status: {
          type: String,
          enum: ["PASSED", "FAILED", "ERROR", "TIMEOUT", "SUCCESS"],
          required: true,
        },
        passedCount: { type: Number, default: 0 },
        totalCount: { type: Number, default: 0 },
        testCaseResults: [
          {
            testCaseIndex: { type: Number },
            passed: { type: Boolean },
            input: { type: String },
            expectedOutput: { type: String },
            actualOutput: { type: String },
            error: { type: String },
            executionTimeMs: { type: Number },
          },
        ],
        stdout: { type: String, default: "" },
        stderr: { type: String, default: "" },
        executionTimeMs: { type: Number, default: 0 },
        memoryKb: { type: Number, default: 0 },
        executedAt: { type: Date, default: Date.now },
      },
    ],
    snapshots: [
      {
        code: { type: String, required: true },
        language: { type: String, required: true },
        label: { type: String, default: "Snapshot" },
        savedBy: {
          userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          name: { type: String },
          role: { type: String },
        },
        savedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// Indexes
CodingSessionSchema.index({ companyId: 1, createdAt: -1 });

module.exports = mongoose.model("CodingSession", CodingSessionSchema);
