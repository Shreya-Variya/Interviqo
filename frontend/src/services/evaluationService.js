import api from "./api";

/**
 * Save or update evaluation draft for an interview
 */
export const saveDraftEvaluation = async (interviewId, data) => {
  const response = await api.post(`/evaluations/interviews/${interviewId}`, data);
  return response.data;
};

/**
 * Submit and finalize evaluation
 */
export const submitEvaluation = async (interviewId, data, evaluationId = null) => {
  const url = evaluationId
    ? `/evaluations/${evaluationId}/submit`
    : `/evaluations/interviews/${interviewId}/submit`;
  const response = await api.post(url, data);
  return response.data;
};

/**
 * Get evaluations for an interview (Interviewer gets own, Recruiter/Admin gets all)
 */
export const getInterviewEvaluations = async (interviewId) => {
  const response = await api.get(`/evaluations/interviews/${interviewId}`);
  return response.data;
};

/**
 * Get single evaluation details by ID
 */
export const getEvaluationById = async (evaluationId) => {
  const response = await api.get(`/evaluations/${evaluationId}`);
  return response.data;
};

/**
 * Get aggregated candidate evaluation summary across all interviews for an application
 */
export const getApplicationEvaluationSummary = async (applicationId) => {
  const response = await api.get(`/applications/${applicationId}/evaluation-summary`);
  return response.data;
};
