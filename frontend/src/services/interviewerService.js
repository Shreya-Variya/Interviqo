import api from "./api";
import { authStorage } from "../utils/authStorage";

/**
 * Determine dynamic base endpoint according to authenticated user role
 */
const getBasePath = () => {
  const user = authStorage.getUser();
  return user?.role === "RECRUITER"
    ? "/recruiter/interviewers"
    : "/company-admin/interviewers";
};

/**
 * List all Interviewers for the authenticated company
 * Supports pagination, search, status filtering, and sorting
 */
export const getInterviewers = async (params = {}) => {
  const response = await api.get(getBasePath(), {
    params,
  });
  return response.data;
};

/**
 * Get details for a specific Interviewer
 */
export const getInterviewerById = async (interviewerId) => {
  const response = await api.get(`${getBasePath()}/${interviewerId}`);
  return response.data;
};

/**
 * Create a new Interviewer under authenticated company
 */
export const createInterviewer = async (interviewerData) => {
  const response = await api.post(getBasePath(), interviewerData);
  return response.data;
};

/**
 * Update permitted profile fields for an Interviewer (firstName, lastName, phone)
 */
export const updateInterviewer = async (interviewerId, updateData) => {
  const response = await api.patch(
    `${getBasePath()}/${interviewerId}`,
    updateData,
  );
  return response.data;
};

/**
 * Activate or deactivate an Interviewer
 */
export const updateInterviewerStatus = async (interviewerId, isActive) => {
  const response = await api.patch(
    `${getBasePath()}/${interviewerId}/status`,
    { isActive },
  );
  return response.data;
};

/**
 * Resend account setup invitation email to an Interviewer
 */
export const resendInterviewerSetupEmail = async (interviewerId) => {
  const response = await api.post(
    `${getBasePath()}/${interviewerId}/resend-setup-email`,
  );
  return response.data;
};

/**
 * List available interviewers for a given time slot and company
 * Supports scheduledAt, duration, search, excludeInterviewId, and skills
 */
export const getAvailableInterviewers = async (params = {}) => {
  const response = await api.get("/interviewers/available", { params });
  return response.data;
};

/**
 * Check single interviewer availability for a specified time slot
 */
export const checkInterviewerAvailability = async (interviewerId, params = {}) => {
  const response = await api.get(`/interviewers/${interviewerId}/availability`, { params });
  return response.data;
};

/**
 * Get assigned interview schedule for an interviewer
 */
export const getInterviewerSchedule = async (interviewerId, params = {}) => {
  const response = await api.get(`/interviewers/${interviewerId}/schedule`, { params });
  return response.data;
};
