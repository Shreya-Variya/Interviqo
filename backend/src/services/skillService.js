const mongoose = require("mongoose");
const Skill = require("../models/Skill");
const JobCategory = require("../models/JobCategory");
const { isValidObjectId } = require("../utils/tenantSecurity");

/**
 * Escape special regex characters for safe MongoDB regex queries
 */
const escapeRegex = (string) => {
  if (typeof string !== "string") return "";
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * Create a new platform skill with duplicate prevention
 */
const createSkill = async ({
  name,
  category = null,
  description = "",
  isActive = true,
  isSystem = false,
  createdBy = null,
}) => {
  const trimmedName = (name || "").trim();
  if (!trimmedName || trimmedName.length < 1) {
    const error = new Error("Skill name must be at least 1 character");
    error.statusCode = 400;
    throw error;
  }

  // Case-insensitive duplicate check
  const existing = await Skill.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
  });

  if (existing) {
    const error = new Error(`Skill with name '${trimmedName}' already exists`);
    error.statusCode = 409;
    throw error;
  }

  // If category is provided, verify it exists
  let verifiedCategory = null;
  if (category) {
    if (!isValidObjectId(category)) {
      const error = new Error("Invalid category ID format for skill");
      error.statusCode = 400;
      throw error;
    }
    const cat = await JobCategory.findById(category);
    if (!cat) {
      const error = new Error("Referenced job category does not exist");
      error.statusCode = 400;
      throw error;
    }
    verifiedCategory = cat._id;
  }

  const skill = new Skill({
    name: trimmedName,
    category: verifiedCategory,
    description: (description || "").trim(),
    isActive: typeof isActive === "boolean" ? isActive : true,
    isSystem: Boolean(isSystem),
    createdBy,
  });

  await skill.save();
  return Skill.findById(skill._id).populate("category", "name slug").lean();
};

/**
 * List skills with search, category filtering, and pagination
 */
const getSkills = async ({ search, category, isActive, page = 1, limit = 50 } = {}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const filter = {};

  // Status Filter
  if (isActive === "all") {
    // Both active and inactive
  } else if (isActive === "false" || isActive === false) {
    filter.isActive = false;
  } else {
    // Default to active skills
    filter.isActive = true;
  }

  // Category Filter
  if (category && isValidObjectId(category)) {
    filter.category = new mongoose.Types.ObjectId(category);
  }

  // Keyword Search
  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");
    filter.name = searchRegex;
  }

  const [total, skills] = await Promise.all([
    Skill.countDocuments(filter),
    Skill.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limitNum)
      .populate("category", "name slug")
      .lean(),
  ]);

  const totalPages = Math.ceil(total / limitNum) || 1;

  return {
    skills,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  };
};

/**
 * Retrieve single skill by ID
 */
const getSkillById = async (skillId) => {
  if (!isValidObjectId(skillId)) {
    const error = new Error("Invalid skill ID");
    error.statusCode = 400;
    throw error;
  }

  const skill = await Skill.findById(skillId).populate("category", "name slug").lean();
  if (!skill) {
    const error = new Error("Skill not found");
    error.statusCode = 404;
    throw error;
  }

  return skill;
};

/**
 * Update permitted skill fields
 */
const updateSkill = async (skillId, updateData = {}) => {
  if (!isValidObjectId(skillId)) {
    const error = new Error("Invalid skill ID");
    error.statusCode = 400;
    throw error;
  }

  const skill = await Skill.findById(skillId);
  if (!skill) {
    const error = new Error("Skill not found");
    error.statusCode = 404;
    throw error;
  }

  // Check duplicate if name is changing
  if (updateData.name && updateData.name.trim().toLowerCase() !== skill.name.toLowerCase()) {
    const trimmedName = updateData.name.trim();
    const existing = await Skill.findOne({
      _id: { $ne: skillId },
      name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
    });

    if (existing) {
      const error = new Error(`Skill with name '${trimmedName}' already exists`);
      error.statusCode = 409;
      throw error;
    }

    skill.name = trimmedName;
  }

  // If category is changing
  if (updateData.category !== undefined) {
    if (updateData.category === null || updateData.category === "") {
      skill.category = null;
    } else {
      if (!isValidObjectId(updateData.category)) {
        const error = new Error("Invalid category ID format");
        error.statusCode = 400;
        throw error;
      }
      const cat = await JobCategory.findById(updateData.category);
      if (!cat) {
        const error = new Error("Referenced job category does not exist");
        error.statusCode = 400;
        throw error;
      }
      skill.category = cat._id;
    }
  }

  if (updateData.description !== undefined) {
    skill.description = updateData.description.trim();
  }

  if (typeof updateData.isActive === "boolean") {
    skill.isActive = updateData.isActive;
  }

  await skill.save();
  return Skill.findById(skillId).populate("category", "name slug").lean();
};

/**
 * Safely deactivate a skill
 */
const deleteSkill = async (skillId) => {
  if (!isValidObjectId(skillId)) {
    const error = new Error("Invalid skill ID");
    error.statusCode = 400;
    throw error;
  }

  const skill = await Skill.findById(skillId);
  if (!skill) {
    const error = new Error("Skill not found");
    error.statusCode = 404;
    throw error;
  }

  // Soft-deactivate skill so past jobs preserving this skill string remain safe
  skill.isActive = false;
  await skill.save();

  return {
    success: true,
    action: "deactivated",
    message: "Skill deactivated successfully",
    skillId,
    skill,
  };
};

module.exports = {
  createSkill,
  getSkills,
  getSkillById,
  updateSkill,
  deleteSkill,
};
