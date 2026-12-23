const {
  createConversation,
  sendMessage,
  listConversations,
  getConversation,
  deleteConversation,
} = require("../services/aiChatbotService");

/**
 * POST /api/chatbot/conversations
 * Create a new chatbot conversation
 */
const createConversationController = async (req, res, next) => {
  try {
    const { initialTitle } = req.body || {};
    const userId = req.user._id || req.user.userId;
    const userRole = req.user.role;
    const companyId = req.user.companyId;

    const conversation = await createConversation({
      userId,
      userRole,
      companyId,
      initialTitle,
      user: req.user,
    });

    return res.status(201).json({
      success: true,
      message: "Conversation created successfully",
      data: conversation,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/chatbot/conversations/:conversationId/messages
 * Send a message to the AI Chatbot and receive a grounded response
 */
const sendMessageController = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { message } = req.body || {};
    const userId = req.user._id || req.user.userId;

    const result = await sendMessage({
      conversationId,
      userId,
      messageText: message,
      user: req.user,
    });

    return res.status(200).json({
      success: true,
      message: "Message processed successfully",
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/chatbot/conversations
 * List conversations owned by the authenticated user
 */
const listConversationsController = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.userId;
    const { page, limit } = req.query;

    const result = await listConversations({
      userId,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/chatbot/conversations/:conversationId
 * Retrieve full message history for a conversation
 */
const getConversationController = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user._id || req.user.userId;

    const conversation = await getConversation({
      conversationId,
      userId,
    });

    return res.status(200).json({
      success: true,
      data: conversation,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/chatbot/conversations/:conversationId
 * Delete an owned conversation
 */
const deleteConversationController = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user._id || req.user.userId;

    const result = await deleteConversation({
      conversationId,
      userId,
    });

    return res.status(200).json({
      success: true,
      message: result.message,
      data: { deletedId: result.deletedId },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createConversationController,
  sendMessageController,
  listConversationsController,
  getConversationController,
  deleteConversationController,
};
