import api from "./api";

/**
 * AI Interview Summary Frontend Service
 */

/**
 * Generate or regenerate interview summary
 * @param {string} interviewId
 * @param {object} payload - { forceRegenerate?: boolean, transcriptText?: string }
 */
export const generateInterviewSummary = async (interviewId, payload = {}) => {
  const response = await api.post(`/interviews/${interviewId}/summary/generate`, payload);
  return response.data;
};

/**
 * Get the latest interview summary for an interview
 * @param {string} interviewId
 */
export const getInterviewSummary = async (interviewId) => {
  const response = await api.get(`/interviews/${interviewId}/summary`);
  return response.data;
};

/**
 * List interview summaries with filters and pagination
 * @param {object} params
 */
export const listInterviewSummaries = async (params = {}) => {
  const response = await api.get("/interview-summaries", { params });
  return response.data;
};

export default {
  generateInterviewSummary,
  getInterviewSummary,
  listInterviewSummaries,
};
