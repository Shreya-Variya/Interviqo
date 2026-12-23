import api from "./api";

/**
 * Validate room access and retrieve room details, session state & STUN/TURN servers
 */
export const getRoomAccess = async (interviewId) => {
  const response = await api.get(`/interview-rooms/${interviewId}/access`);
  return response.data;
};

/**
 * Start interview session (Interviewer or Admin host)
 */
export const startSession = async (interviewId) => {
  const response = await api.post(`/interview-rooms/${interviewId}/start`);
  return response.data;
};

/**
 * End interview session (Interviewer or Admin host)
 */
export const endSession = async (interviewId) => {
  const response = await api.post(`/interview-rooms/${interviewId}/end`);
  return response.data;
};

/**
 * Get current session status & events log
 */
export const getSessionStatus = async (interviewId) => {
  const response = await api.get(`/interview-rooms/${interviewId}/session`);
  return response.data;
};

/**
 * Retrieve chat message history for an authorized interview
 */
export const getInterviewMessages = async (interviewId, limit = 100) => {
  const response = await api.get(`/interview-rooms/${interviewId}/messages`, {
    params: { limit },
  });
  return response.data;
};

/**
 * Send chat message via REST fallback
 */
export const sendInterviewMessage = async (interviewId, message, clientMessageId = null) => {
  const response = await api.post(`/interview-rooms/${interviewId}/messages`, {
    message,
    clientMessageId,
  });
  return response.data;
};

/**
 * Get or initialize coding session for an interview
 */
export const getCodingSession = async (interviewId) => {
  const response = await api.get(`/interview-rooms/${interviewId}/coding-session`);
  return response.data;
};

/**
 * Update coding session workspace (code, language, activeQuestionId, customInput)
 */
export const updateCodingSession = async (interviewId, payload) => {
  const response = await api.put(`/interview-rooms/${interviewId}/coding-session`, payload);
  return response.data;
};

/**
 * Execute code in isolated sandbox against test cases or custom input
 */
export const runCodeSession = async (interviewId, payload) => {
  const response = await api.post(`/interview-rooms/${interviewId}/coding-session/run`, payload);
  return response.data;
};

/**
 * Save code snapshot
 */
export const saveCodeSnapshot = async (interviewId, label = "Manual Snapshot") => {
  const response = await api.post(`/interview-rooms/${interviewId}/coding-session/snapshot`, {
    label,
  });
  return response.data;
};

/**
 * Get all available coding interview questions
 */
export const getCodingQuestions = async (interviewId) => {
  const response = await api.get(`/interview-rooms/${interviewId}/coding-session/questions`);
  return response.data;
};

/**
 * Add custom coding interview question (Interviewer/Host only)
 */
export const addCustomCodingQuestion = async (interviewId, questionData) => {
  const response = await api.post(`/interview-rooms/${interviewId}/coding-session/questions`, questionData);
  return response.data;
};
