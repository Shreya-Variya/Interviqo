const { z } = require("zod");

const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP"];
const WORKPLACE_TYPES = ["ONSITE", "REMOTE", "HYBRID"];
const JOB_STATUSES = ["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"];

const normalizeSkills = (val) => {
  if (val === undefined) return undefined;
  if (Array.isArray(val)) {
    return val.map((s) => (typeof s === "string" ? s.trim() : "")).filter(Boolean);
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const createJobSchema = z
  .object({
    title: z
      .string({ required_error: "Job title is required" })
      .trim()
      .min(3, "Job title must be at least 3 characters")
      .max(120, "Job title cannot exceed 120 characters"),

    description: z
      .string({ required_error: "Job description is required" })
      .trim()
      .min(10, "Job description must be at least 10 characters"),

    responsibilities: z
      .string()
      .trim()
      .optional()
      .default(""),

    requirements: z
      .string()
      .trim()
      .optional()
      .default(""),

    department: z
      .string()
      .trim()
      .max(60, "Department cannot exceed 60 characters")
      .optional()
      .default("General"),

    categoryId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .default(null),

    employmentType: z
      .enum(EMPLOYMENT_TYPES, {
        errorMap: () => ({
          message: "Employment type must be FULL_TIME, PART_TIME, CONTRACT, or INTERNSHIP",
        }),
      })
      .optional()
      .default("FULL_TIME"),

    workplaceType: z
      .enum(WORKPLACE_TYPES, {
        errorMap: () => ({
          message: "Workplace type must be ONSITE, REMOTE, or HYBRID",
        }),
      })
      .optional()
      .default("ONSITE"),

    location: z
      .string()
      .trim()
      .max(100, "Location cannot exceed 100 characters")
      .optional()
      .default("Remote"),

    experienceMin: z.coerce
      .number({ invalid_type_error: "Minimum experience must be a number" })
      .min(0, "Minimum experience cannot be negative")
      .max(50, "Minimum experience cannot exceed 50 years")
      .optional()
      .default(0),

    experienceMax: z.coerce
      .number({ invalid_type_error: "Maximum experience must be a number" })
      .min(0, "Maximum experience cannot be negative")
      .max(50, "Maximum experience cannot exceed 50 years")
      .optional()
      .nullable()
      .default(null),

    requiredSkills: z
      .union([z.array(z.string()), z.string()])
      .optional()
      .transform(normalizeSkills)
      .default([]),

    preferredSkills: z
      .union([z.array(z.string()), z.string()])
      .optional()
      .transform(normalizeSkills)
      .default([]),

    salaryMin: z.coerce
      .number({ invalid_type_error: "Minimum salary must be a number" })
      .min(0, "Minimum salary cannot be negative")
      .optional()
      .nullable()
      .default(null),

    salaryMax: z.coerce
      .number({ invalid_type_error: "Maximum salary must be a number" })
      .min(0, "Maximum salary cannot be negative")
      .optional()
      .nullable()
      .default(null),

    status: z
      .enum(JOB_STATUSES, {
        errorMap: () => ({
          message: "Status must be DRAFT, PUBLISHED, CLOSED, or ARCHIVED",
        }),
      })
      .optional()
      .default("DRAFT"),
  })
  .strip()
  .refine(
    (data) => {
      if (
        data.experienceMax !== null &&
        data.experienceMax !== undefined &&
        data.experienceMin !== null &&
        data.experienceMin !== undefined
      ) {
        return data.experienceMax >= data.experienceMin;
      }
      return true;
    },
    {
      message: "Maximum experience must be greater than or equal to minimum experience",
      path: ["experienceMax"],
    }
  )
  .refine(
    (data) => {
      if (
        data.salaryMin !== null &&
        data.salaryMin !== undefined &&
        data.salaryMax !== null &&
        data.salaryMax !== undefined
      ) {
        return data.salaryMax >= data.salaryMin;
      }
      return true;
    },
    {
      message: "Maximum salary must be greater than or equal to minimum salary",
      path: ["salaryMax"],
    }
  );

const updateJobSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Job title must be at least 3 characters")
      .max(120, "Job title cannot exceed 120 characters")
      .optional(),

    description: z
      .string()
      .trim()
      .min(10, "Job description must be at least 10 characters")
      .optional(),

    responsibilities: z.string().trim().optional(),
    requirements: z.string().trim().optional(),

    department: z
      .string()
      .trim()
      .max(60, "Department cannot exceed 60 characters")
      .optional(),

    categoryId: z
      .string()
      .trim()
      .optional()
      .nullable(),

    employmentType: z
      .enum(EMPLOYMENT_TYPES, {
        errorMap: () => ({
          message: "Employment type must be FULL_TIME, PART_TIME, CONTRACT, or INTERNSHIP",
        }),
      })
      .optional(),

    workplaceType: z
      .enum(WORKPLACE_TYPES, {
        errorMap: () => ({
          message: "Workplace type must be ONSITE, REMOTE, or HYBRID",
        }),
      })
      .optional(),

    location: z
      .string()
      .trim()
      .max(100, "Location cannot exceed 100 characters")
      .optional(),

    experienceMin: z.coerce
      .number({ invalid_type_error: "Minimum experience must be a number" })
      .min(0, "Minimum experience cannot be negative")
      .max(50, "Minimum experience cannot exceed 50 years")
      .optional(),

    experienceMax: z.coerce
      .number({ invalid_type_error: "Maximum experience must be a number" })
      .min(0, "Maximum experience cannot be negative")
      .max(50, "Maximum experience cannot exceed 50 years")
      .optional()
      .nullable(),

    requiredSkills: z
      .union([z.array(z.string()), z.string()])
      .optional()
      .transform(normalizeSkills),

    preferredSkills: z
      .union([z.array(z.string()), z.string()])
      .optional()
      .transform(normalizeSkills),

    salaryMin: z.coerce
      .number({ invalid_type_error: "Minimum salary must be a number" })
      .min(0, "Minimum salary cannot be negative")
      .optional()
      .nullable(),

    salaryMax: z.coerce
      .number({ invalid_type_error: "Maximum salary must be a number" })
      .min(0, "Maximum salary cannot be negative")
      .optional()
      .nullable(),

    status: z
      .enum(JOB_STATUSES, {
        errorMap: () => ({
          message: "Status must be DRAFT, PUBLISHED, CLOSED, or ARCHIVED",
        }),
      })
      .optional(),
  })
  .strip()
  .refine(
    (data) => {
      if (
        data.experienceMax !== null &&
        data.experienceMax !== undefined &&
        data.experienceMin !== null &&
        data.experienceMin !== undefined
      ) {
        return data.experienceMax >= data.experienceMin;
      }
      return true;
    },
    {
      message: "Maximum experience must be greater than or equal to minimum experience",
      path: ["experienceMax"],
    }
  )
  .refine(
    (data) => {
      if (
        data.salaryMin !== null &&
        data.salaryMin !== undefined &&
        data.salaryMax !== null &&
        data.salaryMax !== undefined
      ) {
        return data.salaryMax >= data.salaryMin;
      }
      return true;
    },
    {
      message: "Maximum salary must be greater than or equal to minimum salary",
      path: ["salaryMax"],
    }
  );

const SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "title",
  "department",
  "status",
  "experienceMin",
  "salaryMin",
  "salaryMax",
  "publishedAt",
];

const jobQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1, "Page must be at least 1").optional().default(1),
    limit: z.coerce.number().int().min(1, "Limit must be at least 1").max(100, "Limit cannot exceed 100").optional().default(10),
    search: z.string().trim().optional(),
    status: z.string().trim().optional(),
    department: z.string().trim().optional(),
    categoryId: z.string().trim().optional(),
    employmentType: z.string().trim().optional(),
    workplaceType: z.string().trim().optional(),
    location: z.string().trim().optional(),
    skills: z.union([z.array(z.string()), z.string()]).optional(),
    experienceMin: z.coerce
      .number({ invalid_type_error: "Minimum experience must be a number" })
      .min(0, "Minimum experience cannot be negative")
      .max(50, "Minimum experience cannot exceed 50")
      .optional(),
    experienceMax: z.coerce
      .number({ invalid_type_error: "Maximum experience must be a number" })
      .min(0, "Maximum experience cannot be negative")
      .max(50, "Maximum experience cannot exceed 50")
      .optional(),
    salaryMin: z.coerce
      .number({ invalid_type_error: "Minimum salary must be a number" })
      .min(0, "Minimum salary cannot be negative")
      .optional(),
    salaryMax: z.coerce
      .number({ invalid_type_error: "Maximum salary must be a number" })
      .min(0, "Maximum salary cannot be negative")
      .optional(),
    sortBy: z
      .enum(SORT_FIELDS, {
        errorMap: () => ({
          message: `Sort by must be one of: ${SORT_FIELDS.join(", ")}`,
        }),
      })
      .optional()
      .default("createdAt"),
    sortOrder: z
      .enum(["asc", "desc"], {
        errorMap: () => ({ message: "Sort order must be 'asc' or 'desc'" }),
      })
      .optional()
      .default("desc"),
  })
  .refine(
    (data) => {
      if (
        data.experienceMin !== undefined &&
        data.experienceMax !== undefined
      ) {
        return data.experienceMax >= data.experienceMin;
      }
      return true;
    },
    {
      message: "Maximum experience must be greater than or equal to minimum experience",
      path: ["experienceMax"],
    }
  )
  .refine(
    (data) => {
      if (
        data.salaryMin !== undefined &&
        data.salaryMax !== undefined
      ) {
        return data.salaryMax >= data.salaryMin;
      }
      return true;
    },
    {
      message: "Maximum salary must be greater than or equal to minimum salary",
      path: ["salaryMax"],
    }
  );

const updateJobStatusSchema = z
  .object({
    status: z.enum(JOB_STATUSES, {
      errorMap: () => ({
        message: "Status must be DRAFT, PUBLISHED, CLOSED, or ARCHIVED",
      }),
    }),
  })
  .strip();

module.exports = {
  createJobSchema,
  updateJobSchema,
  jobQuerySchema,
  updateJobStatusSchema,
  EMPLOYMENT_TYPES,
  WORKPLACE_TYPES,
  JOB_STATUSES,
  SORT_FIELDS,
};
