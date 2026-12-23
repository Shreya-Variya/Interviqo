const mongoose = require("mongoose");

const PLAN = Object.freeze({
  FREE: "FREE",
  STARTER: "STARTER",
  PROFESSIONAL: "PROFESSIONAL",
  ENTERPRISE: "ENTERPRISE",
});

const subscriptionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "companyId is required"],
    },

    plan: {
      type: String,
      enum: Object.values(PLAN),
      required: [true, "plan is required"],
      default: PLAN.FREE,
    },

    status: {
      type: String,
      required: [true, "status is required"],
      enum: ["ACTIVE", "EXPIRED", "CANCELLED", "PENDING"],
      default: "PENDING",
    },

    startDate: {
      type: Date,
      required: [true, "startDate is required"],
    },

    endDate: {
      type: Date,
      default: null,
    },

    price: {
      type: Number,
      required: [true, "price is required"],
      min: [0, "price cannot be negative"],
      default: 0,
    },

    billingCycle: {
      type: String,
      enum: ["MONTHLY", "YEARLY"],
      required: [true, "billingCycle is required"],
      default: "MONTHLY",
    },

    paymentId: {
      type: String,
      trim: true,
      default: null,
    },

    features: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

// Unique index to prevent duplicate subscription documents per company
subscriptionSchema.index({ companyId: 1 }, { unique: true });

module.exports = mongoose.model("Subscription", subscriptionSchema);
