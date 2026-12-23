const mongoose = require("mongoose");

const CodingSubmissionSchema = new mongoose.Schema(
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
    language: {
      type: String,
      enum: {
        values: ["javascript", "python", "java", "cpp"],
        message: "Language must be javascript, python, java, or cpp",
      },
      required: [true, "Programming language is required"],
    },
    code: {
      type: String,
      required: [true, "Submitted code is required"],
      maxlength: [50000, "Code exceeds maximum limit of 50,000 characters"],
    },
    problem: {
      problemId: {
        type: String,
        default: "two-sum",
        trim: true,
      },
      title: {
        type: String,
        required: [true, "Problem title is required"],
        trim: true,
      },
      description: {
        type: String,
        required: [true, "Problem description is required"],
      },
      difficulty: {
        type: String,
        enum: ["Easy", "Medium", "Hard"],
        default: "Medium",
      },
      category: {
        type: String,
        default: "Algorithms",
      },
      constraints: [{ type: String }],
      testCases: [
        {
          input: { type: String, default: "" },
          expectedOutput: { type: String, default: "" },
          isHidden: { type: Boolean, default: false },
        },
      ],
    },
    sandboxResult: {
      status: {
        type: String,
        enum: ["PASSED", "FAILED", "ERROR", "TIMEOUT", "SUCCESS", "SANDBOX_UNAVAILABLE", "COMPILATION_ERROR", "RUNTIME_ERROR"],
        default: "FAILED",
      },
      passedCount: {
        type: Number,
        default: 0,
      },
      totalCount: {
        type: Number,
        default: 0,
      },
      testCaseResults: [
        {
          testCaseIndex: { type: Number },
          passed: { type: Boolean, default: false },
          isHidden: { type: Boolean, default: false },
          input: { type: String, default: "" },
          expectedOutput: { type: String, default: "" },
          actualOutput: { type: String, default: "" },
          error: { type: String, default: "" },
          executionTimeMs: { type: Number, default: 0 },
        },
      ],
      stdout: {
        type: String,
        default: "",
      },
      stderr: {
        type: String,
        default: "",
      },
      executionTimeMs: {
        type: Number,
        default: 0,
      },
      memoryKb: {
        type: Number,
        default: 0,
      },
    },
    submittedBy: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      name: {
        type: String,
        trim: true,
      },
      role: {
        type: String,
        trim: true,
      },
    },
  },
  { timestamps: true }
);

// Indexes
CodingSubmissionSchema.index({ companyId: 1, createdAt: -1 });
CodingSubmissionSchema.index({ interviewId: 1, createdAt: -1 });
CodingSubmissionSchema.index({ candidateId: 1, createdAt: -1 });

module.exports = mongoose.model("CodingSubmission", CodingSubmissionSchema);
