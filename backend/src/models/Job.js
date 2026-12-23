const mongoose = require("mongoose");

const JOB_EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP"];
const JOB_WORKPLACE_TYPES = ["ONSITE", "REMOTE", "HYBRID"];
const JOB_STATUSES = ["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"];

const jobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Job title is required"],
      trim: true,
      minlength: [3, "Job title must be at least 3 characters"],
      maxlength: [120, "Job title cannot exceed 120 characters"],
    },
    description: {
      type: String,
      required: [true, "Job description is required"],
      trim: true,
      minlength: [10, "Job description must be at least 10 characters"],
    },
    responsibilities: {
      type: String,
      trim: true,
      default: "",
    },
    requirements: {
      type: String,
      trim: true,
      default: "",
    },
    department: {
      type: String,
      trim: true,
      maxlength: [60, "Department cannot exceed 60 characters"],
      default: "General",
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JobCategory",
      default: null,
      index: true,
    },
    employmentType: {
      type: String,
      enum: {
        values: JOB_EMPLOYMENT_TYPES,
        message: "Employment type must be FULL_TIME, PART_TIME, CONTRACT, or INTERNSHIP",
      },
      default: "FULL_TIME",
    },
    workplaceType: {
      type: String,
      enum: {
        values: JOB_WORKPLACE_TYPES,
        message: "Workplace type must be ONSITE, REMOTE, or HYBRID",
      },
      default: "ONSITE",
    },
    location: {
      type: String,
      trim: true,
      maxlength: [100, "Location cannot exceed 100 characters"],
      default: "Remote",
    },
    experienceMin: {
      type: Number,
      min: [0, "Minimum experience cannot be negative"],
      default: 0,
    },
    experienceMax: {
      type: Number,
      min: [0, "Maximum experience cannot be negative"],
      default: null,
    },
    requiredSkills: {
      type: [String],
      default: [],
      set: (skills) =>
        Array.isArray(skills)
          ? skills.map((s) => (typeof s === "string" ? s.trim() : s)).filter(Boolean)
          : [],
    },
    preferredSkills: {
      type: [String],
      default: [],
      set: (skills) =>
        Array.isArray(skills)
          ? skills.map((s) => (typeof s === "string" ? s.trim() : s)).filter(Boolean)
          : [],
    },
    salaryMin: {
      type: Number,
      min: [0, "Minimum salary cannot be negative"],
      default: null,
    },
    salaryMax: {
      type: Number,
      min: [0, "Maximum salary cannot be negative"],
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: JOB_STATUSES,
        message: "Status must be DRAFT, PUBLISHED, CLOSED, or ARCHIVED",
      },
      default: "DRAFT",
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company reference is required"],
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator reference is required"],
      index: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for high-speed tenant-scoped filtering
jobSchema.index({ companyId: 1, status: 1 });
jobSchema.index({ companyId: 1, createdAt: -1 });
jobSchema.index({ companyId: 1, department: 1 });
jobSchema.index({ companyId: 1, categoryId: 1 });
jobSchema.index({ companyId: 1, employmentType: 1 });
jobSchema.index({ companyId: 1, workplaceType: 1 });
jobSchema.index({ companyId: 1, location: 1 });
jobSchema.index({ companyId: 1, experienceMin: 1 });

// Full-text search index across key job attributes
jobSchema.index({
  title: "text",
  department: "text",
  requiredSkills: "text",
  location: "text",
});

module.exports = mongoose.model("Job", jobSchema);
module.exports.JOB_EMPLOYMENT_TYPES = JOB_EMPLOYMENT_TYPES;
module.exports.JOB_WORKPLACE_TYPES = JOB_WORKPLACE_TYPES;
module.exports.JOB_STATUSES = JOB_STATUSES;
