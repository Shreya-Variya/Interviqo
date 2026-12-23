import api from "./api";

/**
 * AI Chatbot Frontend Service (Day 8 – Module G)
 */

/**
 * Create a new chatbot conversation
 * @param {object} payload - { initialTitle?: string }
 */
export const createConversation = async (payload = {}) => {
  const response = await api.post("/chatbot/conversations", payload);
  return response.data;
};

/**
 * Send a message and receive a grounded AI response
 * @param {string} conversationId
 * @param {string} message
 */
export const sendMessage = async (conversationId, message) => {
  const response = await api.post(
    `/chatbot/conversations/${conversationId}/messages`,
    { message },
    { timeout: 45000 }
  );
  return response.data;
};

/**
 * List the authenticated user's conversations
 * @param {object} params - { page?: number, limit?: number }
 */
export const listConversations = async (params = {}) => {
  const response = await api.get("/chatbot/conversations", { params });
  return response.data;
};

/**
 * Retrieve a single conversation with full message history
 * @param {string} conversationId
 */
export const getConversation = async (conversationId) => {
  const response = await api.get(`/chatbot/conversations/${conversationId}`);
  return response.data;
};

/**
 * Delete an owned conversation
 * @param {string} conversationId
 */
export const deleteConversation = async (conversationId) => {
  const response = await api.delete(`/chatbot/conversations/${conversationId}`);
  return response.data;
};

export default {
  createConversation,
  sendMessage,
  listConversations,
  getConversation,
  deleteConversation,
};
