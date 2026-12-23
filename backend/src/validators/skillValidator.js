const { z } = require("zod");

const createSkillSchema = z
  .object({
    name: z
      .string({ required_error: "Skill name is required" })
      .trim()
      .min(1, "Skill name must be at least 1 character")
      .max(60, "Skill name cannot exceed 60 characters"),
    category: z
      .string()
      .trim()
      .optional()
      .nullable()
      .default(null),
    description: z
      .string()
      .trim()
      .max(200, "Description cannot exceed 200 characters")
      .optional()
      .default(""),
    isActive: z
      .boolean({ invalid_type_error: "isActive must be a boolean" })
      .optional()
      .default(true),
  })
  .strip();

const updateSkillSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Skill name must be at least 1 character")
      .max(60, "Skill name cannot exceed 60 characters")
      .optional(),
    category: z
      .string()
      .trim()
      .optional()
      .nullable(),
    description: z
      .string()
      .trim()
      .max(200, "Description cannot exceed 200 characters")
      .optional(),
    isActive: z
      .boolean({ invalid_type_error: "isActive must be a boolean" })
      .optional(),
  })
  .strip();

const listSkillQuerySchema = z
  .object({
    search: z.string().trim().optional(),
    category: z.string().trim().optional(),
    isActive: z.string().trim().optional(),
    page: z.coerce.number().int().min(1, "Page must be at least 1").optional().default(1),
    limit: z.coerce.number().int().min(1, "Limit must be at least 1").max(100, "Limit cannot exceed 100").optional().default(50),
  })
  .strip();

module.exports = {
  createSkillSchema,
  updateSkillSchema,
  listSkillQuerySchema,
};
