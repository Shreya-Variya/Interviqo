const mongoose = require("mongoose");

const NOTIFICATION_TYPES = [
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_RESCHEDULED",
  "INTERVIEW_CANCELLED",
  "INTERVIEW_REMINDER",
  "INTERVIEW_ASSIGNED",
  "APPLICATION_RECEIVED",
  "APPLICATION_SUBMITTED",
  "APPLICATION_STATUS_UPDATED",
  "APPLICATION_STATUS_CHANGED",
  "EVALUATION_SUBMITTED",
  "EVALUATION_REMINDER",
  "COMPANY_REGISTERED",
  "SUBSCRIPTION_UPDATED",
  "SUBSCRIPTION_EXPIRED",
  "SYSTEM",
  "GENERAL",
];

const NOTIFICATION_CATEGORIES = [
  "APPLICATIONS",
  "INTERVIEWS",
  "EVALUATIONS",
  "SUBSCRIPTIONS",
  "SYSTEM",
  "GENERAL",
];

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Recipient is required"],
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: NOTIFICATION_TYPES,
        message: "Invalid notification type",
      },
      default: "GENERAL",
      index: true,
    },
    category: {
      type: String,
      enum: {
        values: NOTIFICATION_CATEGORIES,
        message: "Invalid notification category",
      },
      default: "GENERAL",
      index: true,
    },
    title: {
      type: String,
      required: [true, "Notification title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      maxlength: [2000, "Message cannot exceed 2000 characters"],
    },
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      default: null,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      default: null,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    actionUrl: {
      type: String,
      default: null,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // Email dispatch & delivery audit tracking
    emailDispatched: {
      type: Boolean,
      default: false,
      index: true,
    },
    emailStatus: {
      type: String,
      enum: ["NOT_APPLICABLE", "PENDING", "SENT", "DELIVERED", "FAILED"],
      default: "NOT_APPLICABLE",
      index: true,
    },
    emailSentAt: {
      type: Date,
      default: null,
    },
    emailRecipient: {
      type: String,
      default: null,
      lowercase: true,
      trim: true,
    },
    emailError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for user inbox queries & unread count lookups
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, category: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, type: 1, createdAt: -1 });
notificationSchema.index({ companyId: 1, createdAt: -1 });
notificationSchema.index({ emailStatus: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
module.exports.NOTIFICATION_CATEGORIES = NOTIFICATION_CATEGORIES;
