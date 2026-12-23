const mongoose = require("mongoose");

const INTERVIEW_TYPES = ["ONLINE", "IN_PERSON", "PHONE"];
const INTERVIEW_STATUSES = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

const interviewHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "CREATED",
        "UPDATED",
        "RESCHEDULED",
        "CANCELLED",
        "INTERVIEWERS_ASSIGNED",
        "INTERVIEWER_REMOVED",
        "SESSION_STARTED",
        "SESSION_ENDED",
      ],
      default: "UPDATED",
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    changedByName: {
      type: String,
      trim: true,
      default: "",
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    previousDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    updatedDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: "",
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    note: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company reference is required"],
      index: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: [true, "Application reference is required"],
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: [true, "Job reference is required"],
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Candidate reference is required"],
      index: true,
    },
    interviewers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    title: {
      type: String,
      required: [true, "Interview title is required"],
      trim: true,
      minlength: [2, "Title must be at least 2 characters"],
      maxlength: [150, "Title cannot exceed 150 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description cannot exceed 2000 characters"],
      default: "",
    },
    interviewType: {
      type: String,
      enum: {
        values: INTERVIEW_TYPES,
        message: "Interview type must be ONLINE, IN_PERSON, or PHONE",
      },
      required: [true, "Interview type is required"],
    },
    scheduledAt: {
      type: Date,
      required: [true, "Interview date and time is required"],
      index: true,
    },
    duration: {
      type: Number,
      required: [true, "Duration in minutes is required"],
      min: [10, "Duration must be at least 10 minutes"],
      max: [480, "Duration cannot exceed 480 minutes (8 hours)"],
      default: 45,
    },
    timezone: {
      type: String,
      trim: true,
      default: "Asia/Kolkata",
    },
    meetingLink: {
      type: String,
      trim: true,
      default: null,
    },
    roomId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    location: {
      type: String,
      trim: true,
      default: null,
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: [3000, "Instructions cannot exceed 3000 characters"],
      default: "",
    },
    status: {
      type: String,
      enum: {
        values: INTERVIEW_STATUSES,
        message: "Status must be SCHEDULED, IN_PROGRESS, COMPLETED, or CANCELLED",
      },
      default: "SCHEDULED",
      index: true,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    reminderSentAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastReminderSentAt: {
      type: Date,
      default: null,
    },
    notificationSentAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Created by user reference is required"],
    },
    history: [interviewHistorySchema],
  },
  {
    timestamps: true,
  }
);

// Scoped and compound indexes for fast lookups
interviewSchema.index({ companyId: 1, scheduledAt: -1 });
interviewSchema.index({ companyId: 1, status: 1 });
interviewSchema.index({ companyId: 1, jobId: 1 });
interviewSchema.index({ candidateId: 1, scheduledAt: -1 });
interviewSchema.index({ interviewers: 1, scheduledAt: -1 });
interviewSchema.index({ interviewers: 1, status: 1, scheduledAt: 1 });
interviewSchema.index({ companyId: 1, status: 1, scheduledAt: 1 });
interviewSchema.index({ candidateId: 1, status: 1, scheduledAt: 1 });

module.exports = mongoose.model("Interview", interviewSchema);
module.exports.INTERVIEW_TYPES = INTERVIEW_TYPES;
module.exports.INTERVIEW_STATUSES = INTERVIEW_STATUSES;
