import api from "./api";

/**
 * List all Recruiters for the authenticated company
 * Supports pagination, search, status filtering, and sorting
 */
export const getRecruiters = async (params = {}) => {
  const response = await api.get("/company-admin/recruiters", {
    params,
  });
  return response.data;
};

/**
 * Get details for a specific Recruiter
 */
export const getRecruiterById = async (recruiterId) => {
  const response = await api.get(`/company-admin/recruiters/${recruiterId}`);
  return response.data;
};

/**
 * Create a new Recruiter under authenticated company
 */
export const createRecruiter = async (recruiterData) => {
  const response = await api.post("/company-admin/recruiters", recruiterData);
  return response.data;
};

/**
 * Update permitted profile fields for a Recruiter (firstName, lastName, phone)
 */
export const updateRecruiter = async (recruiterId, updateData) => {
  const response = await api.patch(
    `/company-admin/recruiters/${recruiterId}`,
    updateData,
  );
  return response.data;
};

/**
 * Activate or deactivate a Recruiter
 */
export const updateRecruiterStatus = async (recruiterId, isActive) => {
  const response = await api.patch(
    `/company-admin/recruiters/${recruiterId}/status`,
    { isActive },
  );
  return response.data;
};

/**
 * Resend account setup invitation email to a Recruiter
 */
export const resendRecruiterSetupEmail = async (recruiterId) => {
  const response = await api.post(
    `/company-admin/recruiters/${recruiterId}/resend-setup-email`,
  );
  return response.data;
};
