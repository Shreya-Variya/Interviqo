const mongoose = require("mongoose");

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
    },

    logo: {
      type: String,
      trim: true,
      default: null,
    },

    website: {
      type: String,
      trim: true,
      default: null,
    },

    industry: {
      type: String,
      trim: true,
      default: null,
    },

    companySize: {
      type: String,
      enum: {
        values: ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+", null],
        message: "Invalid company size. Allowed: 1-10, 11-50, 51-200, 201-500, 501-1000, 1000+",
      },
      default: null,
    },

    description: {
      type: String,
      trim: true,
      default: null,
    },

    email: {
      type: String,
      required: [true, "Company email is required"],
      unique: true,
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      trim: true,
      default: null,
    },

    address: {
      type: String,
      trim: true,
      default: null,
    },

    status: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "PENDING", "INACTIVE"],
      required: [true, "status is required"],
      default: "PENDING",
    },

    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subscription",
      default: null,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Improvement 15: Index on status for efficient company listing queries
companySchema.index({ status: 1 });
companySchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("Company", companySchema);
