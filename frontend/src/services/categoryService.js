import api from "./api";

/**
 * List active job categories with optional search
 */
export const getJobCategories = async (params = {}) => {
  const response = await api.get("/job-categories", { params });
  return response.data;
};

/**
 * Retrieve single category by ID
 */
export const getJobCategoryById = async (categoryId) => {
  const response = await api.get(`/job-categories/${categoryId}`);
  return response.data;
};

/**
 * Create a new job category (SUPER_ADMIN)
 */
export const createJobCategory = async (categoryData) => {
  const response = await api.post("/job-categories", categoryData);
  return response.data;
};

/**
 * Update a job category (SUPER_ADMIN)
 */
export const updateJobCategory = async (categoryId, updateData) => {
  const response = await api.patch(`/job-categories/${categoryId}`, updateData);
  return response.data;
};

/**
 * Safely deactivate or delete a category (SUPER_ADMIN)
 */
export const deleteJobCategory = async (categoryId) => {
  const response = await api.delete(`/job-categories/${categoryId}`);
  return response.data;
};
