const mongoose = require("mongoose");

const chatbotMessageSchema = new mongoose.Schema(
  {
    sender: {
      type: String,
      enum: ["USER", "ASSISTANT", "SYSTEM"],
      required: [true, "Message sender is required"],
    },
    content: {
      type: String,
      required: [true, "Message content is required"],
      trim: true,
      maxlength: [8000, "Message content cannot exceed 8000 characters"],
    },
    retrievedContextSummary: {
      type: String,
      trim: true,
      default: "",
    },
    tokensUsed: {
      type: Number,
      default: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const chatbotConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
      index: true,
    },
    userRole: {
      type: String,
      enum: [
        "SUPER_ADMIN",
        "COMPANY_ADMIN",
        "RECRUITER",
        "INTERVIEWER",
        "CANDIDATE",
      ],
      required: [true, "User role is required"],
      index: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: [150, "Conversation title cannot exceed 150 characters"],
      default: "New Conversation",
    },
    status: {
      type: String,
      enum: ["ACTIVE", "ARCHIVED"],
      default: "ACTIVE",
      index: true,
    },
    messages: [chatbotMessageSchema],
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for user conversation listing and company scoping
chatbotConversationSchema.index({ userId: 1, lastMessageAt: -1 });
chatbotConversationSchema.index({ companyId: 1, lastMessageAt: -1 });

module.exports = mongoose.model("ChatbotConversation", chatbotConversationSchema);
