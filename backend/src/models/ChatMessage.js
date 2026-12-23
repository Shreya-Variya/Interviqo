const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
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
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Sender reference is required"],
      index: true,
    },
    senderName: {
      type: String,
      required: [true, "Sender name is required"],
      trim: true,
    },
    senderRole: {
      type: String,
      required: [true, "Sender role is required"],
      enum: ["SUPER_ADMIN", "COMPANY_ADMIN", "RECRUITER", "INTERVIEWER", "CANDIDATE"],
    },
    message: {
      type: String,
      required: [true, "Message body is required"],
      trim: true,
      minlength: [1, "Message cannot be empty"],
      maxlength: [2000, "Message cannot exceed 2000 characters"],
    },
    clientMessageId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for fast chronological queries and company scoping
chatMessageSchema.index({ interviewId: 1, createdAt: 1 });
chatMessageSchema.index({ companyId: 1, createdAt: -1 });

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
