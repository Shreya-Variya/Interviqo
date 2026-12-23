const { z } = require("zod");

const PLAN_ENUM = ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"];
const STATUS_ENUM = ["PENDING", "ACTIVE", "EXPIRED", "CANCELLED"];
const BILLING_CYCLE_ENUM = ["MONTHLY", "YEARLY"];

const PLAN_DEFAULTS = {
  FREE: {
    price: 0,
    features: [
      "1 company workspace",
      "Basic candidate management",
      "Core interview workflow",
    ],
  },
  STARTER: {
    price: 999,
    features: [
      "Everything in Free",
      "Job management",
      "Team collaboration",
      "Interview scheduling",
    ],
  },
  PROFESSIONAL: {
    price: 2499,
    features: [
      "Everything in Starter",
      "Advanced interview workflow",
      "AI-assisted features",
      "Hiring analytics",
    ],
  },
  ENTERPRISE: {
    price: 7999,
    features: [
      "Everything in Professional",
      "Custom configuration",
      "Platform support",
      "Flexible subscription",
    ],
  },
};

const createOrUpdateSubscriptionSchema = z
  .object({
    plan: z.enum(PLAN_ENUM, {
      required_error: "Plan is required",
      invalid_type_error: `Plan must be one of: ${PLAN_ENUM.join(", ")}`,
    }),

    status: z
      .enum(STATUS_ENUM, {
        invalid_type_error: `Status must be one of: ${STATUS_ENUM.join(", ")}`,
      })
      .optional()
      .default("ACTIVE"),

    price: z
      .number({ required_error: "Price is required" })
      .min(0, "Price cannot be negative"),

    billingCycle: z.enum(BILLING_CYCLE_ENUM, {
      required_error: "Billing cycle is required",
      invalid_type_error: `Billing cycle must be one of: ${BILLING_CYCLE_ENUM.join(", ")}`,
    }),

    startDate: z
      .string({ required_error: "Start date is required" })
      .or(z.date())
      .refine((val) => !isNaN(new Date(val).getTime()), {
        message: "Invalid start date format",
      })
      .transform((val) => new Date(val)),

    endDate: z
      .string()
      .or(z.date())
      .nullable()
      .optional()
      .refine((val) => val == null || !isNaN(new Date(val).getTime()), {
        message: "Invalid end date format",
      })
      .transform((val) => (val ? new Date(val) : null)),

    features: z
      .array(
        z
          .string()
          .trim()
          .min(1, "Feature item cannot be empty"),
      )
      .optional()
      .default([]),

    paymentId: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((val) => (val === "" || val === undefined ? null : val)),
  })
  .refine(
    (data) => {
      if (data.endDate && data.startDate) {
        return new Date(data.endDate) >= new Date(data.startDate);
      }
      return true;
    },
    {
      message: "End date cannot be earlier than start date",
      path: ["endDate"],
    },
  )
  .strip();

const updateSubscriptionStatusSchema = z
  .object({
    status: z.enum(STATUS_ENUM, {
      required_error: "Status is required",
      invalid_type_error: `Status must be one of: ${STATUS_ENUM.join(", ")}`,
    }),
    reason: z.string().trim().max(500, "Reason cannot exceed 500 characters").optional().nullable(),
  })
  .strip();

const renewSubscriptionSchema = z
  .object({
    billingCycle: z.enum(BILLING_CYCLE_ENUM).optional(),
    extendDurationMonths: z
      .number({ invalid_type_error: "Duration must be a number" })
      .int("Duration must be a whole number of months")
      .positive("Duration must be at least 1 month")
      .max(120, "Duration cannot exceed 120 months")
      .optional(),
    price: z
      .number({ invalid_type_error: "Price must be a number" })
      .min(0, "Price cannot be negative")
      .optional(),
    plan: z.enum(PLAN_ENUM).optional(),
  })
  .strip();

module.exports = {
  PLAN_ENUM,
  STATUS_ENUM,
  BILLING_CYCLE_ENUM,
  PLAN_DEFAULTS,
  createOrUpdateSubscriptionSchema,
  updateSubscriptionStatusSchema,
  renewSubscriptionSchema,
};
