import api from "./api";

/**
 * List all Company Admins for a specific company
 */
export const getCompanyAdmins = async (companyId, params = {}) => {
  const response = await api.get(`/super-admin/companies/${companyId}/admins`, {
    params,
  });
  return response.data;
};

/**
 * Get details for a specific Company Admin
 */
export const getCompanyAdminById = async (companyId, adminId) => {
  const response = await api.get(
    `/super-admin/companies/${companyId}/admins/${adminId}`,
  );
  return response.data;
};

/**
 * Create a new Company Admin for a company
 */
export const createCompanyAdmin = async (companyId, adminData) => {
  const response = await api.post(
    `/super-admin/companies/${companyId}/admins`,
    adminData,
  );
  return response.data;
};

/**
 * Update permitted details of a Company Admin
 */
export const updateCompanyAdmin = async (companyId, adminId, updateData) => {
  const response = await api.patch(
    `/super-admin/companies/${companyId}/admins/${adminId}`,
    updateData,
  );
  return response.data;
};

/**
 * Activate or deactivate a Company Admin
 */
export const updateCompanyAdminStatus = async (companyId, adminId, isActive) => {
  const response = await api.patch(
    `/super-admin/companies/${companyId}/admins/${adminId}/status`,
    { isActive },
  );
  return response.data;
};

/**
 * Resend setup invitation email to an admin
 */
export const resendSetupInvite = async (companyId, adminId) => {
  const response = await api.post(
    `/super-admin/companies/${companyId}/admins/${adminId}/resend-invite`,
  );
  return response.data;
};
