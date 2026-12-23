const { z } = require("zod");

const createCandidateSchema = z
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

const updateCandidateSchema = z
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

const updateCandidateStatusSchema = z
  .object({
    isActive: z.boolean({ required_error: "isActive boolean is required" }),
  })
  .strict();

const listCandidatesQuerySchema = z.object({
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

const candidateExperienceSchema = z.object({
  title: z.string().trim().min(1, "Job title is required").max(100),
  company: z.string().trim().min(1, "Company name is required").max(100),
  location: z.string().trim().max(100).optional().default(""),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  current: z.boolean().optional().default(false),
  description: z.string().trim().max(2000, "Description cannot exceed 2000 characters").optional().default(""),
});

const candidateEducationSchema = z.object({
  institution: z.string().trim().min(1, "Institution name is required").max(150),
  degree: z.string().trim().max(100).optional().default(""),
  fieldOfStudy: z.string().trim().max(100).optional().default(""),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  grade: z.string().trim().max(50).optional().default(""),
  description: z.string().trim().max(1000, "Description cannot exceed 1000 characters").optional().default(""),
});

const candidateSelfProfileUpdateSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, "First name cannot be empty")
      .max(50, "First name cannot exceed 50 characters")
      .optional(),
    lastName: z
      .string()
      .trim()
      .min(1, "Last name cannot be empty")
      .max(50, "Last name cannot exceed 50 characters")
      .optional(),
    phone: z
      .string()
      .trim()
      .max(25, "Phone cannot exceed 25 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val)),
    location: z
      .string()
      .trim()
      .max(100, "Location cannot exceed 100 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val)),
    headline: z
      .string()
      .trim()
      .max(150, "Headline cannot exceed 150 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val)),
    summary: z
      .string()
      .trim()
      .max(2000, "Summary cannot exceed 2000 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val)),
    profileImage: z
      .string()
      .trim()
      .max(500, "Profile image path/URL cannot exceed 500 characters")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val)),
    skills: z
      .array(z.string().trim().min(1).max(50))
      .max(50, "Cannot have more than 50 skills")
      .optional(),
    experience: z.array(candidateExperienceSchema).optional(),
    education: z.array(candidateEducationSchema).optional(),
    // Explicitly tracked protected fields to reject
    role: z.any().optional(),
    companyId: z.any().optional(),
    isActive: z.any().optional(),
    isEmailVerified: z.any().optional(),
    password: z.any().optional(),
    email: z.any().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["role"],
        message: "Modifying role is not allowed",
      });
    }
    if (data.companyId !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyId"],
        message: "Modifying companyId is not allowed",
      });
    }
    if (data.isActive !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isActive"],
        message: "Modifying account active status is not allowed",
      });
    }
    if (data.isEmailVerified !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isEmailVerified"],
        message: "Modifying email verification status is not allowed",
      });
    }
    if (data.password !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Password cannot be updated via profile endpoint. Use /change-password instead.",
      });
    }
    if (data.email !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Email address cannot be updated via profile endpoint.",
      });
    }
  });

module.exports = {
  createCandidateSchema,
  updateCandidateSchema,
  updateCandidateStatusSchema,
  listCandidatesQuerySchema,
  candidateExperienceSchema,
  candidateEducationSchema,
  candidateSelfProfileUpdateSchema,
};
