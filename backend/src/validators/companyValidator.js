const { z } = require("zod");

const companySizeEnum = z.enum([
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
]);

const companyStatusEnum = z.enum(["ACTIVE", "SUSPENDED", "PENDING", "INACTIVE"]);

const emptyToNullString = (maxLen) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .nullable()
    .transform((val) => (val === "" || val === undefined ? null : val));

const createCompanySchema = z
  .object({
    name: z
      .string({ required_error: "Company name is required" })
      .trim()
      .min(2, "Company name must be at least 2 characters")
      .max(100, "Company name cannot exceed 100 characters"),

    email: z
      .string({ required_error: "Company email is required" })
      .trim()
      .email("Please provide a valid company email address")
      .transform((value) => value.toLowerCase()),

    phone: emptyToNullString(25),

    website: emptyToNullString(255),

    industry: emptyToNullString(100),

    companySize: z
      .union([companySizeEnum, z.literal(""), z.null()])
      .optional()
      .transform((val) => (val === "" || val === undefined ? null : val)),

    description: emptyToNullString(1000),

    address: emptyToNullString(500),

    logo: emptyToNullString(500),

    status: companyStatusEnum.optional().default("PENDING"),
  })
  .strip(); // Strip any unpermitted keys like _id, createdBy, subscriptionId

const updateCompanySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Company name must be at least 2 characters")
      .max(100, "Company name cannot exceed 100 characters")
      .optional(),

    email: z
      .string()
      .trim()
      .email("Please provide a valid company email address")
      .transform((value) => value.toLowerCase())
      .optional(),

    phone: emptyToNullString(25),

    website: emptyToNullString(255),

    industry: emptyToNullString(100),

    companySize: z
      .union([companySizeEnum, z.literal(""), z.null()])
      .optional()
      .transform((val) => (val === "" || val === undefined ? null : val)),

    description: emptyToNullString(1000),

    address: emptyToNullString(500),

    logo: emptyToNullString(500),
  })
  .strip()
  .refine(
    (data) => {
      // Must contain at least one valid editable field
      return Object.keys(data).length > 0;
    },
    {
      message: "At least one valid field must be provided for update",
    },
  );

const updateCompanyStatusSchema = z
  .object({
    status: companyStatusEnum,
  })
  .strict();

// FIX: Validate GET /companies query parameters server-side
const getCompaniesQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, parseInt(v, 10) || 1) : 1)),
  limit: z
    .string()
    .optional()
    .transform((v) => (v ? Math.min(100, Math.max(1, parseInt(v, 10) || 10)) : 10)),
  search: z.string().trim().max(200).optional().default(""),
  status: z
    .enum(["ALL", "ACTIVE", "SUSPENDED", "PENDING", "INACTIVE"])
    .optional()
    .default("ALL"),
  sortBy: z
    .enum(["name", "email", "status", "createdAt", "updatedAt"])
    .optional()
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
});

module.exports = {
  createCompanySchema,
  updateCompanySchema,
  updateCompanyStatusSchema,
  getCompaniesQuerySchema,
};
