const mongoose = require("mongoose");

const CodingEvaluationSchema = new mongoose.Schema(
  {
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CodingSubmission",
      required: [true, "Submission reference is required"],
      unique: true,
      index: true,
    },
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
    evaluatedBy: {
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
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "COMPLETED", "FAILED"],
      default: "PENDING",
      index: true,
    },
    score: {
      type: Number,
      min: [0, "Score cannot be less than 0"],
      max: [100, "Score cannot exceed 100"],
      default: 0,
    },
    scoreTier: {
      type: String,
      enum: ["EXCELLENT", "STRONG", "MODERATE", "NEEDS_IMPROVEMENT", "EXECUTION_FAILED"],
      default: "MODERATE",
    },
    confidenceLevel: {
      type: String,
      enum: ["HIGH", "MEDIUM", "LOW"],
      default: "HIGH",
    },
    summary: {
      type: String,
      trim: true,
      default: "",
    },
    criteriaBreakdown: [
      {
        criterion: {
          type: String,
          required: true,
          trim: true,
        },
        category: {
          type: String,
          enum: ["CORRECTNESS", "CODE_QUALITY", "COMPLEXITY", "ERROR_HANDLING", "BEST_PRACTICES", "OTHER"],
          default: "OTHER",
        },
        weight: {
          type: Number,
          required: true,
          default: 20,
        },
        score: {
          type: Number,
          required: true,
          default: 0,
        },
        maxScore: {
          type: Number,
          required: true,
          default: 20,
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
    ],
    complexityAnalysis: {
      timeComplexity: {
        type: String,
        default: "Undetermined",
      },
      spaceComplexity: {
        type: String,
        default: "Undetermined",
      },
      explanation: {
        type: String,
        default: "",
      },
      isOptimal: {
        type: Boolean,
        default: false,
      },
    },
    testCaseSummary: {
      totalCount: {
        type: Number,
        default: 0,
      },
      passedCount: {
        type: Number,
        default: 0,
      },
      failedCount: {
        type: Number,
        default: 0,
      },
      passRate: {
        type: Number,
        default: 0,
      },
      sandboxStatus: {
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
    strengths: [
      {
        type: String,
        trim: true,
      },
    ],
    weaknesses: [
      {
        type: String,
        trim: true,
      },
    ],
    actionableSuggestions: [
      {
        type: String,
        trim: true,
      },
    ],
    executionEvidence: {
      stdout: {
        type: String,
        default: "",
      },
      stderr: {
        type: String,
        default: "",
      },
      testCaseVerdict: {
        type: String,
        default: "",
      },
    },
    aiProvider: {
      type: String,
      default: "gemini",
    },
    aiModel: {
      type: String,
      default: "",
    },
    version: {
      type: Number,
      default: 1,
    },
    errorMessage: {
      type: String,
      default: "",
    },
    lastEvaluatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Compound Indexes for fast multitenant lookups
CodingEvaluationSchema.index({ companyId: 1, createdAt: -1 });
CodingEvaluationSchema.index({ companyId: 1, status: 1 });
CodingEvaluationSchema.index({ interviewId: 1, createdAt: -1 });
CodingEvaluationSchema.index({ candidateId: 1, createdAt: -1 });

module.exports = mongoose.model("CodingEvaluation", CodingEvaluationSchema);
