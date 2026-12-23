const mongoose = require("mongoose");

const APPLICATION_STATUSES = [
  "APPLIED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW",
  "INTERVIEW_SCHEDULED",
  "SELECTED",
  "OFFERED",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
];

const applicationSchema = new mongoose.Schema(
  {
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
    resume: {
      url: {
        type: String,
        required: [true, "Resume file URL or path is required"],
        trim: true,
      },
      originalName: {
        type: String,
        trim: true,
        default: "",
      },
      mimeType: {
        type: String,
        trim: true,
        default: "application/pdf",
      },
      size: {
        type: Number,
        default: 0,
      },
    },
    coverLetter: {
      type: String,
      trim: true,
      maxlength: [5000, "Cover letter cannot exceed 5000 characters"],
      default: "",
    },
    applicationStatus: {
      type: String,
      enum: {
        values: APPLICATION_STATUSES,
        message: "Invalid application status",
      },
      default: "APPLIED",
      index: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    internalNotes: {
      type: String,
      trim: true,
      maxlength: [10000, "Internal notes cannot exceed 10000 characters"],
      default: "",
    },
    notes: [
      {
        authorId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        authorName: {
          type: String,
          trim: true,
          default: "",
        },
        authorRole: {
          type: String,
          trim: true,
          default: "",
        },
        content: {
          type: String,
          trim: true,
          maxlength: [5000, "Note entry cannot exceed 5000 characters"],
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    statusHistory: [
      {
        fromStatus: {
          type: String,
          default: "",
        },
        toStatus: {
          type: String,
          required: true,
        },
        changedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        changedByName: {
          type: String,
          default: "",
        },
        changedAt: {
          type: Date,
          default: Date.now,
        },
        note: {
          type: String,
          default: "",
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Database-level protection: Enforce one application per candidate per job
applicationSchema.index({ jobId: 1, candidateId: 1 }, { unique: true });

// Scoped lookup indexes
applicationSchema.index({ candidateId: 1, appliedAt: -1 });
applicationSchema.index({ companyId: 1, appliedAt: -1 });
applicationSchema.index({ companyId: 1, applicationStatus: 1 });
applicationSchema.index({ companyId: 1, jobId: 1, applicationStatus: 1 });
applicationSchema.index({ jobId: 1, applicationStatus: 1 });

module.exports = mongoose.model("Application", applicationSchema);
module.exports.APPLICATION_STATUSES = APPLICATION_STATUSES;
