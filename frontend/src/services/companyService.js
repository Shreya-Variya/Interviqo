import api from "./api";

/**
 * Fetch paginated list of companies with search, filter, and sort options
 */
export const getCompanies = async (params = {}) => {
  const response = await api.get("/super-admin/companies", { params });
  return response.data;
};

/**
 * Get company details by company ID
 */
export const getCompanyById = async (companyId) => {
  const response = await api.get(`/super-admin/companies/${companyId}`);
  return response.data;
};

/**
 * Create a new company
 */
export const createCompany = async (companyData) => {
  const response = await api.post("/super-admin/companies", companyData);
  return response.data;
};

/**
 * Update company general details
 */
export const updateCompany = async (companyId, companyData) => {
  const response = await api.patch(`/super-admin/companies/${companyId}`, companyData);
  return response.data;
};

/**
 * Update company status (ACTIVE, SUSPENDED, PENDING, INACTIVE)
 */
export const updateCompanyStatus = async (companyId, status) => {
  const response = await api.patch(`/super-admin/companies/${companyId}/status`, { status });
  return response.data;
};
