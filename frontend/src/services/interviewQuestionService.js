import api from "./api";

/**
 * Generate interview questions based on job and optional candidate profile
 */
export const generateInterviewQuestions = async (payload) => {
  const response = await api.post("/interview-questions/generate", payload, {
    timeout: 60000,
  });
  return response.data;
};

/**
 * List generated interview question sets with optional filters & pagination
 */
export const getInterviewQuestionSets = async (params = {}) => {
  const response = await api.get("/interview-questions", { params });
  return response.data;
};

/**
 * Retrieve a specific interview question set by ID
 */
export const getInterviewQuestionSetById = async (id) => {
  const response = await api.get(`/interview-questions/${id}`);
  return response.data;
};

/**
 * Update an existing question set or edit questions
 */
export const updateInterviewQuestionSet = async (id, payload) => {
  const response = await api.patch(`/interview-questions/${id}`, payload);
  return response.data;
};

/**
 * Delete a question set
 */
export const deleteInterviewQuestionSet = async (id) => {
  const response = await api.delete(`/interview-questions/${id}`);
  return response.data;
};

/**
 * Regenerate questions for an existing question set
 */
export const regenerateInterviewQuestionSet = async (id, payload = {}) => {
  const response = await api.post(`/interview-questions/${id}/regenerate`, payload, {
    timeout: 60000,
  });
  return response.data;
};
