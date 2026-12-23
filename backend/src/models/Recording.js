const mongoose = require("mongoose");

const RECORDING_STATUSES = [
  "PENDING",
  "RECORDING",
  "PAUSED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "DELETED",
];

const consentEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      trim: true,
      default: "",
    },
    role: {
      type: String,
      enum: ["CANDIDATE", "INTERVIEWER", "RECRUITER", "COMPANY_ADMIN", "SUPER_ADMIN"],
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "GIVEN", "REVOKED", "DECLINED"],
      default: "GIVEN",
      required: true,
    },
    respondedAt: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: false }
);

const recordingSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      index: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InterviewSession",
      required: true,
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
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      default: 0,
      min: 0,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    mimeType: {
      type: String,
      default: "video/webm",
      trim: true,
    },
    status: {
      type: String,
      enum: RECORDING_STATUSES,
      default: "RECORDING",
      index: true,
    },
    consentLog: [consentEntrySchema],
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Formatted duration virtual (e.g., "12m 30s")
recordingSchema.virtual("formattedDuration").get(function () {
  const totalSeconds = Math.max(0, this.durationSeconds || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${seconds}s`;
});

// Human-readable file size virtual (e.g., "14.2 MB")
recordingSchema.virtual("formattedFileSize").get(function () {
  const bytes = this.fileSize || 0;
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
});

// Tenant and interview isolation index
recordingSchema.index({ companyId: 1, interviewId: 1, status: 1 });
recordingSchema.index({ interviewId: 1, createdAt: -1 });

module.exports = mongoose.model("Recording", recordingSchema);
module.exports.RECORDING_STATUSES = RECORDING_STATUSES;
