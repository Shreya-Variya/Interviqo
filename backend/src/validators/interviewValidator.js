const { z } = require("zod");
const mongoose = require("mongoose");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const isValidObjectId = (val) => typeof val === "string" && objectIdRegex.test(val);

const scheduleInterviewSchema = z
  .object({
    applicationId: z
      .string({ required_error: "Application ID is required" })
      .trim()
      .refine(isValidObjectId, { message: "Invalid application ID format" }),

    title: z
      .string({ required_error: "Interview title is required" })
      .trim()
      .min(2, "Interview title must be at least 2 characters")
      .max(150, "Interview title cannot exceed 150 characters"),

    description: z
      .string()
      .trim()
      .max(2000, "Description cannot exceed 2000 characters")
      .optional()
      .default(""),

    interviewType: z.enum(["ONLINE", "IN_PERSON", "PHONE"], {
      required_error: "Interview type must be ONLINE, IN_PERSON, or PHONE",
      invalid_type_error: "Interview type must be ONLINE, IN_PERSON, or PHONE",
    }),

    scheduledAt: z
      .string({ required_error: "Scheduled date and time is required" })
      .trim()
      .refine(
        (val) => {
          const d = new Date(val);
          return !isNaN(d.getTime());
        },
        { message: "Invalid scheduled date and time format" }
      )
      .refine(
        (val) => {
          const d = new Date(val);
          // Allow up to 1 minute grace period for test/network clock skew
          return d.getTime() > Date.now() - 60000;
        },
        { message: "Interview cannot be scheduled in the past" }
      ),

    duration: z
      .union([z.number(), z.string()])
      .transform((val) => (typeof val === "string" ? parseInt(val, 10) : val))
      .refine((val) => !isNaN(val) && val >= 10 && val <= 480, {
        message: "Duration must be between 10 and 480 minutes",
      }),

    timezone: z
      .string()
      .trim()
      .max(50)
      .optional()
      .default("Asia/Kolkata"),

    meetingLink: z
      .string()
      .trim()
      .max(500, "Meeting link cannot exceed 500 characters")
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),

    location: z
      .string()
      .trim()
      .max(300, "Location cannot exceed 300 characters")
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),

    interviewers: z
      .array(
        z.string().trim().refine(isValidObjectId, { message: "Invalid interviewer ID format" })
      )
      .optional()
      .default([]),

    instructions: z
      .string()
      .trim()
      .max(3000, "Instructions cannot exceed 3000 characters")
      .optional()
      .default(""),
  })
  .strip()

  .refine(
    (data) => {
      if (data.interviewType === "IN_PERSON") {
        return Boolean(data.location && data.location.trim().length > 0);
      }
      return true;
    },
    {
      message: "Physical location is required for in-person interviews",
      path: ["location"],
    }
  );

const updateInterviewSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Interview title must be at least 2 characters")
      .max(150, "Interview title cannot exceed 150 characters")
      .optional(),

    description: z
      .string()
      .trim()
      .max(2000, "Description cannot exceed 2000 characters")
      .optional(),

    interviewType: z.enum(["ONLINE", "IN_PERSON", "PHONE"]).optional(),

    scheduledAt: z
      .string()
      .trim()
      .refine(
        (val) => {
          const d = new Date(val);
          return !isNaN(d.getTime());
        },
        { message: "Invalid scheduled date and time format" }
      )
      .optional(),

    duration: z
      .union([z.number(), z.string()])
      .transform((val) => (typeof val === "string" ? parseInt(val, 10) : val))
      .refine((val) => !isNaN(val) && val >= 10 && val <= 480, {
        message: "Duration must be between 10 and 480 minutes",
      })
      .optional(),

    timezone: z.string().trim().max(50).optional(),

    meetingLink: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),

    location: z
      .string()
      .trim()
      .max(300)
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),

    interviewers: z
      .array(
        z.string().trim().refine(isValidObjectId, { message: "Invalid interviewer ID format" })
      )
      .optional(),

    instructions: z
      .string()
      .trim()
      .max(3000)
      .optional(),

    status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),

    note: z.string().trim().max(1000).optional().default(""),
  })
  .strip()
  .refine(
    (data) => {
      // Must supply at least one editable field
      const keys = Object.keys(data).filter((k) => k !== "note");
      return keys.length > 0;
    },
    { message: "At least one editable field must be provided" }
  )

  .refine(
    (data) => {
      if (data.interviewType === "IN_PERSON" && data.location !== undefined) {
        return Boolean(data.location && data.location.trim().length > 0);
      }
      return true;
    },
    {
      message: "Physical location is required for in-person interviews",
      path: ["location"],
    }
  )
  .refine(
    (data) => {
      if (data.interviewType === "ONLINE" && data.meetingLink !== undefined) {
        return Boolean(data.meetingLink && typeof data.meetingLink === "string" && data.meetingLink.trim().length > 0);
      }
      return true;
    },
    {
      message: "Meeting link is required for online interviews",
      path: ["meetingLink"],
    }
  );

const listInterviewsQuerySchema = z.object({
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
    .enum(["ALL", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
    .optional()
    .default("ALL"),
  interviewType: z
    .enum(["ALL", "ONLINE", "IN_PERSON", "PHONE"])
    .optional()
    .default("ALL"),
  jobId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || v === "ALL" || isValidObjectId(v), {
      message: "Invalid jobId filter",
    }),
  candidateId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidObjectId(v), {
      message: "Invalid candidateId filter",
    }),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  sortBy: z
    .enum(["scheduledAt", "createdAt", "title", "status", "duration"])
    .optional()
    .default("scheduledAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("asc"),
});

const rescheduleInterviewSchema = z
  .object({
    scheduledAt: z
      .string({ required_error: "New scheduled date and time is required" })
      .trim()
      .refine(
        (val) => {
          const d = new Date(val);
          return !isNaN(d.getTime());
        },
        { message: "Invalid scheduled date and time format" }
      )
      .refine(
        (val) => {
          const d = new Date(val);
          return d.getTime() > Date.now() - 60000;
        },
        { message: "Interview cannot be rescheduled in the past" }
      ),

    duration: z
      .union([z.number(), z.string()])
      .optional()
      .transform((val) => (typeof val === "string" ? parseInt(val, 10) : val))
      .refine((val) => val === undefined || (!isNaN(val) && val >= 10 && val <= 480), {
        message: "Duration must be between 10 and 480 minutes",
      }),

    timezone: z.string().trim().max(50).optional(),

    interviewType: z.enum(["ONLINE", "IN_PERSON", "PHONE"]).optional(),

    meetingLink: z
      .string()
      .trim()
      .max(500, "Meeting link cannot exceed 500 characters")
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),

    location: z
      .string()
      .trim()
      .max(300, "Location cannot exceed 300 characters")
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),

    instructions: z
      .string()
      .trim()
      .max(3000, "Instructions cannot exceed 3000 characters")
      .optional(),

    reason: z
      .string()
      .trim()
      .max(1000, "Reason cannot exceed 1000 characters")
      .optional(),

    rescheduleReason: z
      .string()
      .trim()
      .max(1000, "Reschedule reason cannot exceed 1000 characters")
      .optional(),
  })
  .strip()

  .refine(
    (data) => {
      if (data.interviewType === "IN_PERSON" && data.location !== undefined) {
        return Boolean(data.location && data.location.trim().length > 0);
      }
      return true;
    },
    {
      message: "Physical location is required for in-person interviews",
      path: ["location"],
    }
  )
  .refine(
    (data) => {
      if (data.interviewType === "ONLINE" && data.meetingLink !== undefined) {
        return Boolean(data.meetingLink && typeof data.meetingLink === "string" && data.meetingLink.trim().length > 0);
      }
      return true;
    },
    {
      message: "Meeting link is required for online interviews",
      path: ["meetingLink"],
    }
  );

const cancelInterviewSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(1000, "Cancellation reason cannot exceed 1000 characters")
      .optional(),

    cancellationReason: z
      .string()
      .trim()
      .max(1000, "Cancellation reason cannot exceed 1000 characters")
      .optional(),
  })
  .strip()
  .refine(
    (data) => {
      const r = (data.reason || data.cancellationReason || "").trim();
      return r.length >= 3;
    },
    {
      message: "Cancellation reason is required and must be at least 3 characters",
      path: ["reason"],
    }
  );

module.exports = {
  scheduleInterviewSchema,
  updateInterviewSchema,
  rescheduleInterviewSchema,
  cancelInterviewSchema,
  listInterviewsQuerySchema,
  isValidObjectId,
};
