const { z } = require("zod");

const createInterviewerSchema = z
  .object({
    firstName: z
      .string({ required_error: "First name is required" })
      .trim()
      .min(2, "First name must be at least 2 characters")
      .max(50, "First name cannot exceed 50 characters"),

    lastName: z
      .string({ required_error: "Last name is required" })
      .trim()
      .min(2, "Last name must be at least 2 characters")
      .max(50, "Last name cannot exceed 50 characters"),

    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .email("Please provide a valid email address")
      .transform((val) => val.toLowerCase()),

    phone: z
      .string()
      .trim()
      .max(25, "Phone cannot exceed 25 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" || val === undefined ? null : val)),
  })
  .strip(); // Strip client-supplied role, companyId, password, or _id

const updateInterviewerSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, "First name must be at least 2 characters")
      .max(50, "First name cannot exceed 50 characters")
      .optional(),

    lastName: z
      .string()
      .trim()
      .min(2, "Last name must be at least 2 characters")
      .max(50, "Last name cannot exceed 50 characters")
      .optional(),

    phone: z
      .string()
      .trim()
      .max(25, "Phone cannot exceed 25 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val)),
  })
  .strip()
  .refine(
    (data) =>
      data.firstName !== undefined ||
      data.lastName !== undefined ||
      data.phone !== undefined,
    { message: "At least one editable field must be provided" },
  );

const updateInterviewerStatusSchema = z
  .object({
    isActive: z.boolean({ required_error: "isActive boolean is required" }),
  })
  .strict();

const listInterviewersQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, parseInt(v, 10) || 1) : 1)),
  limit: z
    .string()
    .optional()
    .transform((v) => (v ? Math.min(100, Math.max(1, parseInt(v, 10) || 10)) : 10)),
  search: z.string().trim().max(100).optional().default(""),
  status: z
    .enum(["ALL", "ACTIVE", "INACTIVE"])
    .optional()
    .default("ALL"),
  sortBy: z
    .enum(["firstName", "lastName", "email", "createdAt", "updatedAt", "isActive"])
    .optional()
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
});

module.exports = {
  createInterviewerSchema,
  updateInterviewerSchema,
  updateInterviewerStatusSchema,
  listInterviewersQuerySchema,
};
