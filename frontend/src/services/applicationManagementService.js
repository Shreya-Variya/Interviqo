import api from "./api";
import { authStorage } from "../utils/authStorage";

/**
 * Fetch company applications (Recruiter / Company Admin)
 * Supports search, filters (jobId, status, date range), sorting, and pagination
 */
export const getApplications = async (params = {}) => {
  const response = await api.get("/applications", { params });
  return response.data;
};

/**
 * Fetch recruitment pipeline statistics and stage breakdown
 */
export const getPipelineStats = async (params = {}) => {
  const response = await api.get("/applications/pipeline", { params });
  return response.data;
};

/**
 * Fetch full application details for recruiter / admin review
 */
export const getApplicationById = async (applicationId) => {
  const response = await api.get(`/applications/${applicationId}`);
  return response.data;
};

/**
 * Fetch complete status transition history audit trail
 */
export const getApplicationHistory = async (applicationId) => {
  const response = await api.get(`/applications/${applicationId}/history`);
  return response.data;
};

/**
 * Update application status with optional transition note
 */
export const updateApplicationStatus = async (applicationId, { status, note = "" }) => {
  const response = await api.patch(`/applications/${applicationId}/status`, {
    status,
    note,
  });
  return response.data;
};

/**
 * Advance application to next sequential stage in the recruitment pipeline
 * APPLIED -> UNDER_REVIEW -> SHORTLISTED -> INTERVIEW -> SELECTED
 */
export const advanceApplicationStage = async (applicationId, { note = "" } = {}) => {
  const response = await api.post(`/applications/${applicationId}/advance`, {
    note,
  });
  return response.data;
};

/**
 * Reject application with optional reason
 */
export const rejectApplication = async (applicationId, { reason = "", note = "" } = {}) => {
  const response = await api.post(`/applications/${applicationId}/reject`, {
    reason: reason || note,
    note,
  });
  return response.data;
};

/**
 * Add or update internal recruiter notes
 */
export const updateApplicationNotes = async (applicationId, { notes }) => {
  const response = await api.patch(`/applications/${applicationId}/notes`, {
    notes,
  });
  return response.data;
};

/**
 * Download candidate resume for an authorized application (Recruiter / Company Admin)
 */
export const downloadApplicationResume = async (applicationId, options = {}) => {
  const response = await api.get(`/applications/${applicationId}/resume`, {
    params: options.preview ? { preview: true } : {},
    responseType: "blob",
  });
  return response;
};

/**
 * Generate authenticated resume preview URL for opening inline in browser
 */
export const getResumePreviewUrl = (applicationId) => {
  if (!applicationId) return "#";
  const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
  const token = authStorage.getAccessToken();
  return `${baseUrl}/applications/${applicationId}/resume?preview=true&token=${encodeURIComponent(token || "")}`;
};

/**
 * Fetch company-wide application statistics and analytics (Company Admin)
 */
export const getCompanyAdminApplicationsOverview = async (params = {}) => {
  const response = await api.get("/company-admin/applications/overview", { params });
  return response.data;
};

/**
 * Fetch recruiter application statistics and analytics (Recruiter)
 */
export const getRecruiterApplicationsOverview = async (params = {}) => {
  const response = await api.get("/recruiter/applications/overview", { params });
  return response.data;
};

/**
 * Fetch most recent applications for company workspace
 */
export const getRecentApplications = async (params = {}) => {
  const response = await api.get("/applications/recent", { params });
  return response.data;
};

/**
 * Trigger AI resume analysis for an application (Recruiter / Company Admin)
 */
export const analyzeApplicationResume = async (applicationId) => {
  const response = await api.post(
    `/applications/${applicationId}/resume/analyze`,
    {},
    { timeout: 60000 }
  );
  return response.data;
};

/**
 * Fetch stored AI resume analysis for an application (Recruiter / Company Admin)
 */
export const getApplicationResumeAnalysis = async (applicationId) => {
  const response = await api.get(`/applications/${applicationId}/resume/analysis`);
  return response.data;
};

/**
 * Trigger batch AI resume analysis for multiple applications concurrently
 */
export const analyzeMultipleResumesBatch = async (applicationIds = []) => {
  const response = await api.post(
    "/applications/resume/analyze-batch",
    { applicationIds },
    { timeout: 120000 }
  );
  return response.data;
};

/**
 * Trigger AI resume scoring for an application (Recruiter / Company Admin)
 */
export const scoreApplicationResume = async (applicationId, params = {}) => {
  const response = await api.post(
    `/applications/${applicationId}/resume/score`,
    params,
    { timeout: 60000 }
  );
  return response.data;
};

/**
 * Fetch stored AI resume score and weighted criteria breakdown (Recruiter / Company Admin)
 */
export const getApplicationResumeScore = async (applicationId) => {
  const response = await api.get(`/applications/${applicationId}/resume/score`);
  return response.data;
};
