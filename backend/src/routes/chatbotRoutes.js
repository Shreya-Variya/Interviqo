const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const {
  createConversationController,
  sendMessageController,
  listConversationsController,
  getConversationController,
  deleteConversationController,
} = require("../controllers/chatbotController");

const router = express.Router();

/**
 * All chatbot routes require:
 * 1. Authenticated session (protect)
 * 2. Any valid platform role (SUPER_ADMIN, COMPANY_ADMIN, RECRUITER, INTERVIEWER, CANDIDATE)
 */
router.use(
  protect,
  authorize("SUPER_ADMIN", "COMPANY_ADMIN", "RECRUITER", "INTERVIEWER", "CANDIDATE")
);

// POST /api/chatbot/conversations - Create a new conversation
router.post("/conversations", createConversationController);

// GET /api/chatbot/conversations - List conversations for authenticated user
router.get("/conversations", listConversationsController);

// GET /api/chatbot/conversations/:conversationId - Get conversation message history
router.get("/conversations/:conversationId", getConversationController);

// POST /api/chatbot/conversations/:conversationId/messages - Send message to AI and receive response
router.post("/conversations/:conversationId/messages", sendMessageController);

// DELETE /api/chatbot/conversations/:conversationId - Delete an owned conversation
router.delete("/conversations/:conversationId", deleteConversationController);

module.exports = router;
