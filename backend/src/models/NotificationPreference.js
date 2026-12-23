const mongoose = require("mongoose");

const notificationPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      unique: true,
      index: true,
    },
    inAppEnabled: {
      type: Boolean,
      default: true,
    },
    emailEnabled: {
      type: Boolean,
      default: true,
    },
    categories: {
      applicationUpdates: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      interviewSchedules: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      interviewReminders: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      evaluationReminders: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      systemAnnouncements: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
    },
    reminderLeadHours: {
      type: Number,
      enum: [1, 2, 6, 12, 24, 48],
      default: 24,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("NotificationPreference", notificationPreferenceSchema);
