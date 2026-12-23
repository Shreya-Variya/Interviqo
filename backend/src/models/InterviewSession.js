const mongoose = require("mongoose");

const SESSION_STATUSES = ["SCHEDULED", "WAITING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

const participantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    socketId: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      trim: true,
      default: "Participant",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    micEnabled: {
      type: Boolean,
      default: true,
    },
    videoEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const waitingParticipantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    socketId: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      trim: true,
      default: "Candidate",
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const sessionEventSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "ROOM_CREATED",
        "USER_WAITING",
        "USER_ADMITTED",
        "USER_JOINED",
        "USER_LEFT",
        "USER_DISCONNECTED",
        "USER_RECONNECTED",
        "SESSION_STARTED",
        "SESSION_ENDED",
        "MEDIA_TOGGLED",
        "RECORDING_REQUESTED",
        "RECORDING_CONSENT_GIVEN",
        "RECORDING_CONSENT_REVOKED",
        "RECORDING_CONSENT_DECLINED",
        "RECORDING_STARTED",
        "RECORDING_STOPPED",
        "RECORDING_UPLOADED",
        "RECORDING_FAILED",
      ],
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    role: {
      type: String,
      default: "",
    },
    name: {
      type: String,
      default: "",
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { _id: false }
);

const interviewSessionSchema = new mongoose.Schema(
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
    roomId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: SESSION_STATUSES,
      default: "WAITING",
      index: true,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    startedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    endedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    admittedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    activeParticipants: [participantSchema],
    waitingParticipants: [waitingParticipantSchema],
    eventsLog: [sessionEventSchema],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

interviewSessionSchema.virtual("actualDurationSeconds").get(function () {
  if (this.startedAt && this.endedAt) {
    return Math.max(0, Math.round((new Date(this.endedAt) - new Date(this.startedAt)) / 1000));
  }
  if (this.startedAt && this.status === "IN_PROGRESS") {
    return Math.max(0, Math.round((Date.now() - new Date(this.startedAt)) / 1000));
  }
  return 0;
});

interviewSessionSchema.virtual("actualDurationMinutes").get(function () {
  const seconds = this.actualDurationSeconds;
  return Math.round((seconds / 60) * 10) / 10;
});

interviewSessionSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model("InterviewSession", interviewSessionSchema);
module.exports.SESSION_STATUSES = SESSION_STATUSES;
