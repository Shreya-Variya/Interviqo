import api from "./api";

/**
 * List and search platform skills with pagination
 */
export const getSkills = async (params = {}) => {
  const response = await api.get("/skills", { params });
  return response.data;
};

/**
 * Retrieve single skill by ID
 */
export const getSkillById = async (skillId) => {
  const response = await api.get(`/skills/${skillId}`);
  return response.data;
};

/**
 * Create a new platform skill (SUPER_ADMIN)
 */
export const createSkill = async (skillData) => {
  const response = await api.post("/skills", skillData);
  return response.data;
};

/**
 * Update a skill (SUPER_ADMIN)
 */
export const updateSkill = async (skillId, updateData) => {
  const response = await api.patch(`/skills/${skillId}`, updateData);
  return response.data;
};

/**
 * Safely deactivate a skill (SUPER_ADMIN)
 */
export const deleteSkill = async (skillId) => {
  const response = await api.delete(`/skills/${skillId}`);
  return response.data;
};
