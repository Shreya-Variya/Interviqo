import api from "./api";

/**
 * AI Candidate Scoring Frontend Service (Day 8 - Module F)
 */

/**
 * Generate or recalculate AI Candidate Score for an application
 * @param {string} applicationId
 * @param {object} payload - { forceRecalculate?: boolean, customWeights?: object }
 */
export const scoreCandidateApplication = async (applicationId, payload = {}) => {
  const response = await api.post(
    `/applications/${applicationId}/candidate-score`,
    payload,
    { timeout: 60000 }
  );
  return response.data;
};

/**
 * Retrieve the latest candidate score for an application
 * @param {string} applicationId
 */
export const getCandidateScore = async (applicationId) => {
  const response = await api.get(`/applications/${applicationId}/candidate-score`);
  return response.data;
};

/**
 * List candidate scores across company applications with filters and pagination
 * @param {object} params - { jobId, candidateId, scoreTier, assessmentCompleteness, page, limit, sortBy, sortOrder }
 */
export const listCandidateScores = async (params = {}) => {
  const response = await api.get("/candidate-scores", { params });
  return response.data;
};

export default {
  scoreCandidateApplication,
  getCandidateScore,
  listCandidateScores,
};
