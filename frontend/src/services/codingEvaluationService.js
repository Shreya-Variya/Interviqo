import api from "./api";

/**
 * AI Coding Evaluation Frontend Service
 */

/**
 * Create a new code submission and run automated sandbox test cases
 */
export const createCodingSubmission = async (payload) => {
  const response = await api.post("/coding-evaluations/submissions", payload);
  return response.data;
};

/**
 * Trigger AI evaluation of a code submission
 */
export const evaluateCodingSubmission = async (submissionId, forceRecalculate = false) => {
  const response = await api.post(`/coding-evaluations/${submissionId}/evaluate`, { forceRecalculate });
  return response.data;
};

/**
 * Retrieve evaluation results for a submission
 */
export const getCodingEvaluation = async (submissionId) => {
  const response = await api.get(`/coding-evaluations/${submissionId}`);
  return response.data;
};

/**
 * List coding evaluations with filters & pagination
 */
export const listCodingEvaluations = async (params = {}) => {
  const response = await api.get("/coding-evaluations", { params });
  return response.data;
};

/**
 * Evaluate the live interview room coding session directly
 */
export const evaluateCurrentInterviewSession = async (interviewId, forceRecalculate = false) => {
  const response = await api.post(`/coding-evaluations/interviews/${interviewId}/evaluate-current`, {
    forceRecalculate,
  });
  return response.data;
};

export default {
  createCodingSubmission,
  evaluateCodingSubmission,
  getCodingEvaluation,
  listCodingEvaluations,
  evaluateCurrentInterviewSession,
};
