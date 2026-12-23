const mongoose = require("mongoose");
const JobCategory = require("../models/JobCategory");
const Job = require("../models/Job");
const { isValidObjectId } = require("../utils/tenantSecurity");

/**
 * Escape special regex characters for safe MongoDB regex queries
 */
const escapeRegex = (string) => {
  if (typeof string !== "string") return "";
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * Create a new job category with duplicate prevention
 */
const createCategory = async ({ name, description = "", isActive = true, isSystem = false, createdBy = null }) => {
  const trimmedName = (name || "").trim();
  if (!trimmedName || trimmedName.length < 2) {
    const error = new Error("Category name must be at least 2 characters");
    error.statusCode = 400;
    throw error;
  }

  // Case-insensitive duplicate check
  const existing = await JobCategory.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
  });

  if (existing) {
    const error = new Error(`Category with name '${trimmedName}' already exists`);
    error.statusCode = 409;
    throw error;
  }

  const category = new JobCategory({
    name: trimmedName,
    description: (description || "").trim(),
    isActive: typeof isActive === "boolean" ? isActive : true,
    isSystem: Boolean(isSystem),
    createdBy,
  });

  await category.save();
  return category;
};

/**
 * List active categories with optional search and status filtering
 */
const getCategories = async ({ search, isActive } = {}) => {
  const filter = {};

  // Status Filter
  if (isActive === "all") {
    // Return both active and inactive
  } else if (isActive === "false" || isActive === false) {
    filter.isActive = false;
  } else {
    // Default to active categories for standard catalog queries
    filter.isActive = true;
  }

  // Keyword Search
  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: searchRegex }, { description: searchRegex }];
  }

  const categories = await JobCategory.find(filter)
    .sort({ name: 1 })
    .lean();

  return categories;
};

/**
 * Retrieve single category by ID
 */
const getCategoryById = async (categoryId) => {
  if (!isValidObjectId(categoryId)) {
    const error = new Error("Invalid category ID");
    error.statusCode = 400;
    throw error;
  }

  const category = await JobCategory.findById(categoryId).lean();
  if (!category) {
    const error = new Error("Job category not found");
    error.statusCode = 404;
    throw error;
  }

  return category;
};

/**
 * Update permitted category fields
 */
const updateCategory = async (categoryId, updateData = {}) => {
  if (!isValidObjectId(categoryId)) {
    const error = new Error("Invalid category ID");
    error.statusCode = 400;
    throw error;
  }

  const category = await JobCategory.findById(categoryId);
  if (!category) {
    const error = new Error("Job category not found");
    error.statusCode = 404;
    throw error;
  }

  // Check duplicate if name is changing
  if (updateData.name && updateData.name.trim().toLowerCase() !== category.name.toLowerCase()) {
    const trimmedName = updateData.name.trim();
    const existing = await JobCategory.findOne({
      _id: { $ne: categoryId },
      name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
    });

    if (existing) {
      const error = new Error(`Category with name '${trimmedName}' already exists`);
      error.statusCode = 409;
      throw error;
    }

    category.name = trimmedName;
  }

  if (updateData.description !== undefined) {
    category.description = updateData.description.trim();
  }

  if (typeof updateData.isActive === "boolean") {
    category.isActive = updateData.isActive;
  }

  await category.save();
  return category;
};

/**
 * Safely deactivate or delete a category
 * Protects existing jobs referencing this category
 */
const deleteCategory = async (categoryId) => {
  if (!isValidObjectId(categoryId)) {
    const error = new Error("Invalid category ID");
    error.statusCode = 400;
    throw error;
  }

  const category = await JobCategory.findById(categoryId);
  if (!category) {
    const error = new Error("Job category not found");
    error.statusCode = 404;
    throw error;
  }

  // Check if any job requisitions reference this category
  const referencedJobCount = await Job.countDocuments({ categoryId });

  if (referencedJobCount > 0) {
    // Soft-deactivate to prevent breaking existing job requisitions
    category.isActive = false;
    await category.save();

    return {
      success: true,
      action: "deactivated",
      message: `Category deactivated successfully. ${referencedJobCount} active job requisition(s) reference this category.`,
      categoryId,
      category,
    };
  }

  // Safe to permanently delete if unreferenced
  await JobCategory.deleteOne({ _id: categoryId });

  return {
    success: true,
    action: "deleted",
    message: "Category deleted successfully",
    categoryId,
  };
};

module.exports = {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
