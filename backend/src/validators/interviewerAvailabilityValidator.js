const { z } = require("zod");
const mongoose = require("mongoose");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const isValidObjectId = (val) => typeof val === "string" && objectIdRegex.test(val);

const listAvailableInterviewersSchema = z.object({
  scheduledAt: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || !isNaN(new Date(v).getTime()), {
      message: "Invalid scheduledAt date format",
    }),
  duration: z
    .union([z.number(), z.string()])
    .optional()
    .default(45)
    .transform((val) => (typeof val === "string" ? parseInt(val, 10) : val))
    .refine((val) => !isNaN(val) && val >= 10 && val <= 480, {
      message: "Duration must be between 10 and 480 minutes",
    }),
  search: z.string().trim().max(100).optional().default(""),
  excludeInterviewId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidObjectId(v), {
      message: "Invalid excludeInterviewId format",
    }),
  skills: z.string().trim().optional(),
});

const checkInterviewerAvailabilitySchema = z.object({
  scheduledAt: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || !isNaN(new Date(v).getTime()), {
      message: "Invalid scheduledAt date format",
    }),
  duration: z
    .union([z.number(), z.string()])
    .optional()
    .default(45)
    .transform((val) => (typeof val === "string" ? parseInt(val, 10) : val))
    .refine((val) => !isNaN(val) && val >= 10 && val <= 480, {
      message: "Duration must be between 10 and 480 minutes",
    }),
  excludeInterviewId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidObjectId(v), {
      message: "Invalid excludeInterviewId format",
    }),
});

const getInterviewerScheduleSchema = z.object({
  from: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || !isNaN(new Date(v).getTime()), {
      message: "Invalid from date format",
    }),
  to: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || !isNaN(new Date(v).getTime()), {
      message: "Invalid to date format",
    }),
  status: z
    .enum(["ALL", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
    .optional()
    .default("ALL"),
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, parseInt(v, 10) || 1) : 1)),
  limit: z
    .string()
    .optional()
    .transform((v) => (v ? Math.min(100, Math.max(1, parseInt(v, 10) || 10)) : 10)),
});

const assignInterviewersSchema = z
  .object({
    interviewerId: z
      .string()
      .trim()
      .refine(isValidObjectId, { message: "Invalid interviewer ID format" })
      .optional(),
    interviewerIds: z
      .array(
        z.string().trim().refine(isValidObjectId, { message: "Invalid interviewer ID format" })
      )
      .optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strip()
  .refine(
    (data) =>
      Boolean(
        data.interviewerId ||
          (Array.isArray(data.interviewerIds) && data.interviewerIds.length > 0)
      ),
    {
      message: "At least one interviewer ID must be provided",
      path: ["interviewerIds"],
    }
  );

module.exports = {
  listAvailableInterviewersSchema,
  checkInterviewerAvailabilitySchema,
  getInterviewerScheduleSchema,
  assignInterviewersSchema,
  isValidObjectId,
};
