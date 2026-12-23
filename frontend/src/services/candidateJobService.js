import api from "./api";

/**
 * Fetch published jobs available for candidate browsing & application
 * Supports search, filters (category, department, workplace, employment, location, exp, salary), sorting, and pagination
 */
export const getCandidateJobs = async (params = {}) => {
  const response = await api.get("/candidate/jobs", { params });
  return response.data;
};

/**
 * Fetch detailed view of a published job requisition
 */
export const getCandidateJobById = async (jobId) => {
  const response = await api.get(`/candidate/jobs/${jobId}`);
  return response.data;
};

/**
 * Submit job application with resume file and optional cover letter
 * @param {string} jobId
 * @param {FormData|object} payload
 */
export const applyToJob = async (jobId, payload) => {
  const isFormData = payload instanceof FormData;
  const config = isFormData
    ? { headers: { "Content-Type": "multipart/form-data" } }
    : {};

  const response = await api.post(`/candidate/jobs/${jobId}/apply`, payload, config);
  return response.data;
};

/**
 * Fetch applications submitted by the authenticated candidate
 * Supports status filtering and pagination
 */
export const getCandidateApplications = async (params = {}) => {
  const response = await api.get("/candidate/applications", { params });
  return response.data;
};

/**
 * Fetch full details of an application owned by the authenticated candidate
 */
export const getCandidateApplicationById = async (applicationId) => {
  const response = await api.get(`/candidate/applications/${applicationId}`);
  return response.data;
};

/**
 * Candidate withdraws their own application
 */
export const withdrawApplication = async (applicationId, { reason = "" } = {}) => {
  const response = await api.post(`/candidate/applications/${applicationId}/withdraw`, {
    reason,
  });
  return response.data;
};

/**
 * Get candidate's own profile
 */
export const getCandidateProfile = async () => {
  const response = await api.get("/candidate/profile");
  return response.data;
};

/**
 * Update candidate's own profile
 */
export const updateCandidateProfile = async (profileData) => {
  const response = await api.patch("/candidate/profile", profileData);
  return response.data;
};

/**
 * Get candidate's current resume metadata
 */
export const getCandidateResume = async () => {
  const response = await api.get("/candidate/resume");
  return response.data;
};

/**
 * Upload or replace candidate's primary resume
 */
export const uploadCandidateResume = async (formData, { onUploadProgress } = {}) => {
  const response = await api.post("/candidate/resume", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });
  return response.data;
};

/**
 * Securely download candidate's own resume
 */
export const downloadCandidateResume = async () => {
  const response = await api.get("/candidate/resume/download", {
    responseType: "blob",
  });
  return response;
};

/**
 * Fetch candidate applications overview & metrics for Candidate Dashboard
 */
export const getCandidateApplicationsOverview = async () => {
  const response = await api.get("/candidate/applications/overview");
  return response.data;
};
