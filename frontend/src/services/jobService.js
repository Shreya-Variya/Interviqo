import api from "./api";

/**
 * List jobs belonging to the authenticated user's company
 * Supports pagination, search, status, and department filters
 */
export const getJobs = async (params = {}) => {
  const response = await api.get("/jobs", { params });
  return response.data;
};

/**
 * Retrieve job details by ID after checking company ownership
 */
export const getJobById = async (jobId) => {
  const response = await api.get(`/jobs/${jobId}`);
  return response.data;
};

/**
 * Create a new job requisition (default status: DRAFT)
 */
export const createJob = async (jobData) => {
  const response = await api.post("/jobs", jobData);
  return response.data;
};

/**
 * Update permitted job fields
 */
export const updateJob = async (jobId, updateData) => {
  const response = await api.patch(`/jobs/${jobId}`, updateData);
  return response.data;
};

/**
 * Delete a job (subject to business reference rules)
 */
export const deleteJob = async (jobId) => {
  const response = await api.delete(`/jobs/${jobId}`);
  return response.data;
};

/**
 * Update job status with validated transitions
 */
export const updateJobStatus = async (jobId, status) => {
  const response = await api.patch(`/jobs/${jobId}/status`, { status });
  return response.data;
};

/**
 * Publish a draft job requisition
 */
export const publishJob = async (jobId) => {
  const response = await api.post(`/jobs/${jobId}/publish`);
  return response.data;
};

/**
 * Close an active published job requisition
 */
export const closeJob = async (jobId) => {
  const response = await api.post(`/jobs/${jobId}/close`);
  return response.data;
};

/**
 * Reopen a closed job requisition (preserves original publishedAt)
 */
export const reopenJob = async (jobId) => {
  const response = await api.post(`/jobs/${jobId}/reopen`);
  return response.data;
};

/**
 * Archive a draft or closed job requisition
 */
export const archiveJob = async (jobId) => {
  const response = await api.post(`/jobs/${jobId}/archive`);
  return response.data;
};

/**
 * Retrieve company-scoped job statistics overview (shared)
 */
export const getJobOverview = async () => {
  const response = await api.get("/jobs/overview");
  return response.data;
};

/**
 * Retrieve company-scoped job statistics overview for Company Admin
 */
export const getCompanyAdminJobsOverview = async () => {
  const response = await api.get("/company-admin/jobs/overview");
  return response.data;
};

/**
 * Retrieve company-scoped job statistics overview for Recruiter
 */
export const getRecruiterJobsOverview = async () => {
  const response = await api.get("/recruiter/jobs/overview");
  return response.data;
};
