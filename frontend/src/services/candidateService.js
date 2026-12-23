import api from "./api";
import { authStorage } from "../utils/authStorage";

/**
 * Determine dynamic base endpoint according to authenticated user role
 */
const getBasePath = () => {
  const user = authStorage.getUser();
  return user?.role === "RECRUITER"
    ? "/recruiter/candidates"
    : "/company-admin/candidates";
};

/**
 * List all Candidates for the authenticated company
 * Supports pagination, search, status filtering, and sorting
 */
export const getCandidates = async (params = {}) => {
  const response = await api.get(getBasePath(), {
    params,
  });
  return response.data;
};

/**
 * Get details for a specific Candidate
 */
export const getCandidateById = async (candidateId) => {
  const response = await api.get(`${getBasePath()}/${candidateId}`);
  return response.data;
};

/**
 * Create a new Candidate under authenticated company
 */
export const createCandidate = async (candidateData) => {
  const response = await api.post(getBasePath(), candidateData);
  return response.data;
};

/**
 * Update permitted profile fields for a Candidate (firstName, lastName, phone)
 */
export const updateCandidate = async (candidateId, updateData) => {
  const response = await api.patch(
    `${getBasePath()}/${candidateId}`,
    updateData,
  );
  return response.data;
};

/**
 * Activate or deactivate a Candidate
 */
export const updateCandidateStatus = async (candidateId, isActive) => {
  const response = await api.patch(
    `${getBasePath()}/${candidateId}/status`,
    { isActive },
  );
  return response.data;
};

/**
 * Resend account setup invitation email to a Candidate
 */
export const resendCandidateSetupEmail = async (candidateId) => {
  const response = await api.post(
    `${getBasePath()}/${candidateId}/resend-setup-email`,
  );
  return response.data;
};
