import api from "./api";

/**
 * Schedule a new interview for a shortlisted application
 */
export const scheduleInterview = async (interviewData) => {
  const response = await api.post("/interviews", interviewData);
  return response.data;
};

/**
 * List interviews for the authenticated company
 * Supports pagination, status/type filters, search, and sorting
 */
export const getCompanyInterviews = async (params = {}) => {
  const response = await api.get("/interviews", { params });
  return response.data;
};

/**
 * Get details for a specific interview
 */
export const getInterviewById = async (interviewId) => {
  const response = await api.get(`/interviews/${interviewId}`);
  return response.data;
};

/**
 * Update interview details, time, interviewers, link/location, or status
 */
export const updateInterview = async (interviewId, updateData) => {
  const response = await api.patch(`/interviews/${interviewId}`, updateData);
  return response.data;
};

/**
 * Fetch candidate applications eligible for interview scheduling (SHORTLISTED, INTERVIEW)
 */
export const getEligibleApplications = async (params = {}) => {
  const response = await api.get("/interviews/eligible-applications", { params });
  return response.data;
};

/**
 * Assign one or multiple interviewers to a scheduled interview
 */
export const assignInterviewers = async (interviewId, data) => {
  const response = await api.post(`/interviews/${interviewId}/interviewers`, data);
  return response.data;
};

/**
 * Remove an assigned interviewer from a scheduled interview
 */
export const removeInterviewer = async (interviewId, interviewerId) => {
  const response = await api.delete(`/interviews/${interviewId}/interviewers/${interviewerId}`);
  return response.data;
};

/**
 * Reschedule interview with conflict checks and audit history tracking
 */
export const rescheduleInterview = async (interviewId, data) => {
  const response = await api.patch(`/interviews/${interviewId}/reschedule`, data);
  return response.data;
};

/**
 * Cancel interview with mandatory reason and slot release
 */
export const cancelInterview = async (interviewId, data) => {
  const response = await api.patch(`/interviews/${interviewId}/cancel`, data);
  return response.data;
};

/**
 * Fetch immutable audit history for an interview
 */
export const getInterviewHistory = async (interviewId) => {
  const response = await api.get(`/interviews/${interviewId}/history`);
  return response.data;
};

/**
 * Trigger / resend interview notification to candidate & assigned interviewers
 */
export const sendInterviewNotification = async (interviewId) => {
  const response = await api.post(`/interviews/${interviewId}/notifications/send`);
  return response.data;
};

/**
 * Trigger / resend interview reminder to candidate & assigned interviewers
 */
export const sendInterviewReminder = async (interviewId) => {
  const response = await api.post(`/interviews/${interviewId}/reminders/send`);
  return response.data;
};

/**
 * Fetch company-wide interview overview statistics and upcoming sessions
 */
export const getInterviewsOverview = async () => {
  const response = await api.get("/interviews/overview");
  return response.data;
};

/**
 * Fetch calendar events for company interviews
 */
export const getInterviewsCalendar = async (params = {}) => {
  const response = await api.get("/interviews/calendar", { params });
  return response.data;
};

/**
 * Fetch assigned interviews for logged-in interviewer
 */
export const getInterviewerInterviews = async (params = {}) => {
  const response = await api.get("/interviewers/my-interviews", { params });
  return response.data;
};

/**
 * Fetch scheduled interview rounds for logged-in candidate
 */
export const getCandidateInterviews = async (params = {}) => {
  const response = await api.get("/candidate/interviews", { params });
  return response.data;
};
