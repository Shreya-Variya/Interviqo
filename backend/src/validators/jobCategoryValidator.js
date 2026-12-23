const { z } = require("zod");

const createJobCategorySchema = z
  .object({
    name: z
      .string({ required_error: "Category name is required" })
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(60, "Category name cannot exceed 60 characters"),
    description: z
      .string()
      .trim()
      .max(300, "Description cannot exceed 300 characters")
      .optional()
      .default(""),
    isActive: z
      .boolean({ invalid_type_error: "isActive must be a boolean" })
      .optional()
      .default(true),
  })
  .strip();

const updateJobCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(60, "Category name cannot exceed 60 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(300, "Description cannot exceed 300 characters")
      .optional(),
    isActive: z
      .boolean({ invalid_type_error: "isActive must be a boolean" })
      .optional(),
  })
  .strip();

const listJobCategoryQuerySchema = z
  .object({
    search: z.string().trim().optional(),
    isActive: z.string().trim().optional(),
  })
  .strip();

module.exports = {
  createJobCategorySchema,
  updateJobCategorySchema,
  listJobCategoryQuerySchema,
};
