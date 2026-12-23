const { z } = require("zod");
const { APPLICATION_STATUSES } = require("../models/Application");

const updateApplicationStatusSchema = z
  .object({
    status: z
      .string()
      .trim()
      .optional(),
    applicationStatus: z
      .string()
      .trim()
      .optional(),
    note: z
      .string()
      .trim()
      .max(2000, "Note cannot exceed 2000 characters")
      .optional()
      .default(""),
  })
  .superRefine((data, ctx) => {
    const rawStatus = data.status || data.applicationStatus;
    if (!rawStatus) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["status"],
        message: "Application status is required",
      });
      return;
    }

    if (!APPLICATION_STATUSES.includes(rawStatus)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["status"],
        message: `Status must be one of: ${APPLICATION_STATUSES.join(", ")}`,
      });
    }
  });

const updateApplicationNotesSchema = z
  .object({
    notes: z
      .string()
      .max(10000, "Notes cannot exceed 10000 characters")
      .optional(),
    note: z
      .string()
      .max(10000, "Notes cannot exceed 10000 characters")
      .optional(),
    internalNotes: z
      .string()
      .max(10000, "Notes cannot exceed 10000 characters")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const noteText = data.notes ?? data.note ?? data.internalNotes;
    if (noteText === undefined || noteText === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["notes"],
        message: "Notes content is required",
      });
    }
  });

const rejectApplicationSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(2000, "Reason cannot exceed 2000 characters")
    .optional()
    .default(""),
  note: z
    .string()
    .trim()
    .max(2000, "Note cannot exceed 2000 characters")
    .optional()
    .default(""),
});

const advanceApplicationSchema = z.object({
  note: z
    .string()
    .trim()
    .max(2000, "Note cannot exceed 2000 characters")
    .optional()
    .default(""),
});

const withdrawApplicationSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(2000, "Reason cannot exceed 2000 characters")
    .optional()
    .default(""),
  note: z
    .string()
    .trim()
    .max(2000, "Note cannot exceed 2000 characters")
    .optional()
    .default(""),
});

module.exports = {
  updateApplicationStatusSchema,
  updateApplicationNotesSchema,
  rejectApplicationSchema,
  advanceApplicationSchema,
  withdrawApplicationSchema,
};
