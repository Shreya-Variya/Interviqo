const mongoose = require("mongoose");
const Job = require("../models/Job");
const JobCategory = require("../models/JobCategory");
const { JOB_EMPLOYMENT_TYPES, JOB_WORKPLACE_TYPES, JOB_STATUSES } = Job;
const { isValidObjectId } = require("../utils/tenantSecurity");

/**
 * Valid Status Transitions Matrix:
 * DRAFT -> PUBLISHED, ARCHIVED
 * PUBLISHED -> CLOSED
 * CLOSED -> PUBLISHED, ARCHIVED
 * ARCHIVED -> [] (Terminal state; cannot be published or reopened without an authorized restoration workflow)
 */
const VALID_STATUS_TRANSITIONS = {
  DRAFT: ["PUBLISHED", "ARCHIVED"],
  PUBLISHED: ["CLOSED"],
  CLOSED: ["PUBLISHED", "ARCHIVED"],
  ARCHIVED: [],
};

/**
 * Validate that a job requisition has all required information before publishing
 */
const validateJobCompletenessForPublishing = (job) => {
  const issues = [];

  if (!job.title || typeof job.title !== "string" || job.title.trim().length < 3) {
    issues.push("Job title must be at least 3 characters long");
  }

  if (!job.description || typeof job.description !== "string" || job.description.trim().length < 10) {
    issues.push("Job description must be at least 10 characters long");
  }

  if (!job.department || typeof job.department !== "string" || !job.department.trim()) {
    issues.push("Department is required");
  }

  if (!job.employmentType || !JOB_EMPLOYMENT_TYPES.includes(job.employmentType)) {
    issues.push("Valid employment type is required");
  }

  if (!job.workplaceType || !JOB_WORKPLACE_TYPES.includes(job.workplaceType)) {
    issues.push("Valid workplace type is required");
  }

  if (!job.location || typeof job.location !== "string" || !job.location.trim()) {
    issues.push("Location is required");
  }

  if (!Array.isArray(job.requiredSkills) || job.requiredSkills.filter(Boolean).length === 0) {
    issues.push("At least one required skill must be specified");
  }

  if (job.experienceMin !== undefined && job.experienceMin !== null && job.experienceMin < 0) {
    issues.push("Minimum experience cannot be negative");
  }

  if (
    job.experienceMin !== null &&
    job.experienceMin !== undefined &&
    job.experienceMax !== null &&
    job.experienceMax !== undefined &&
    job.experienceMax < job.experienceMin
  ) {
    issues.push("Maximum experience cannot be less than minimum experience");
  }

  if (
    job.salaryMin !== null &&
    job.salaryMin !== undefined &&
    job.salaryMax !== null &&
    job.salaryMax !== undefined &&
    job.salaryMax < job.salaryMin
  ) {
    issues.push("Maximum salary cannot be less than minimum salary");
  }

  if (issues.length > 0) {
    const error = new Error(`Cannot publish incomplete job requisition: ${issues.join("; ")}`);
    error.statusCode = 400;
    error.errors = issues.map((msg) => ({ message: msg }));
    throw error;
  }
};

/**
 * Escape special regex characters to prevent ReDoS & regex injection
 */
const escapeRegex = (string) => {
  if (typeof string !== "string") return "";
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * Create a new Job requisition
 * Defaults to DRAFT status and scopes strictly to authenticated user's company
 */
const createJob = async ({ companyId, createdBy, jobData }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(createdBy)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  // Safe clone and sanitize protected fields
  const safeJobData = { ...jobData };
  delete safeJobData.companyId;
  delete safeJobData.createdBy;
  delete safeJobData._id;

  // Validate category if provided
  let categoryId = null;
  if (safeJobData.categoryId) {
    if (!isValidObjectId(safeJobData.categoryId)) {
      const error = new Error("Invalid category ID");
      error.statusCode = 400;
      throw error;
    }
    const cat = await JobCategory.findById(safeJobData.categoryId);
    if (!cat || !cat.isActive) {
      const error = new Error("Selected job category does not exist or is inactive");
      error.statusCode = 400;
      throw error;
    }
    categoryId = cat._id;
  }

  // Default to DRAFT if status not explicitly specified
  const status = safeJobData.status || "DRAFT";
  const publishedAt = status === "PUBLISHED" ? new Date() : null;

  const job = new Job({
    ...safeJobData,
    categoryId,
    status,
    publishedAt,
    companyId,
    createdBy,
  });

  await job.save();

  try {
    const { emitToCompany } = require("../socket/interviewSocket");
    emitToCompany(companyId, "job:updated", {
      jobId: job._id,
      title: job.title,
      status: job.status,
    });
    emitToCompany(companyId, "dashboard:job_updated", {
      jobId: job._id,
      status: job.status,
    });
  } catch (sockErr) {
    console.error("Non-fatal socket emission error in createJob:", sockErr.message);
  }

  return Job.findById(job._id)
    .populate("createdBy", "firstName lastName email role")
    .populate("categoryId", "name slug description isActive")
    .lean();
};

/**
 * List jobs belonging to the authenticated company with pagination, search, and filters
 */
const getJobs = async ({ companyId, query = {} }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  // Tenant-isolated filter: never trust client for tenant separation
  const filter = { companyId: new mongoose.Types.ObjectId(companyId) };

  // Status Filter: Supports single status or comma-separated list
  if (query.status && query.status !== "ALL") {
    const statuses = String(query.status)
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s) => JOB_STATUSES.includes(s));

    if (statuses.length === 1) {
      filter.status = statuses[0];
    } else if (statuses.length > 1) {
      filter.status = { $in: statuses };
    }
  }

  // Employment Type Filter: Supports single or comma-separated list
  if (query.employmentType && query.employmentType !== "ALL") {
    const types = String(query.employmentType)
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter((t) => JOB_EMPLOYMENT_TYPES.includes(t));

    if (types.length === 1) {
      filter.employmentType = types[0];
    } else if (types.length > 1) {
      filter.employmentType = { $in: types };
    }
  }

  // Workplace Type Filter: Supports single or comma-separated list
  if (query.workplaceType && query.workplaceType !== "ALL") {
    const types = String(query.workplaceType)
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter((t) => JOB_WORKPLACE_TYPES.includes(t));

    if (types.length === 1) {
      filter.workplaceType = types[0];
    } else if (types.length > 1) {
      filter.workplaceType = { $in: types };
    }
  }

  // Department Filter
  if (query.department && query.department !== "ALL" && query.department.trim()) {
    filter.department = new RegExp(escapeRegex(query.department.trim()), "i");
  }

  // Category Filter
  if (query.categoryId && query.categoryId !== "ALL" && isValidObjectId(query.categoryId)) {
    filter.categoryId = new mongoose.Types.ObjectId(query.categoryId);
  }

  // Location Filter
  if (query.location && query.location !== "ALL" && query.location.trim()) {
    filter.location = new RegExp(escapeRegex(query.location.trim()), "i");
  }

  // Skills Filter: Matches jobs where requiredSkills contains any of the specified skills
  if (query.skills) {
    let skillList = [];
    if (Array.isArray(query.skills)) {
      skillList = query.skills.map((s) => (typeof s === "string" ? s.trim() : "")).filter(Boolean);
    } else if (typeof query.skills === "string") {
      skillList = query.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }

    if (skillList.length > 0) {
      const skillRegexes = skillList.map((skill) => new RegExp(escapeRegex(skill), "i"));
      filter.requiredSkills = { $in: skillRegexes };
    }
  }

  // Experience Min Filter
  if (query.experienceMin !== undefined && query.experienceMin !== null && query.experienceMin !== "") {
    const minVal = Number(query.experienceMin);
    if (!isNaN(minVal)) {
      filter.experienceMin = { ...(filter.experienceMin || {}), $gte: minVal };
    }
  }

  // Experience Max Filter
  if (query.experienceMax !== undefined && query.experienceMax !== null && query.experienceMax !== "") {
    const maxVal = Number(query.experienceMax);
    if (!isNaN(maxVal)) {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { experienceMax: { $lte: maxVal } },
          { experienceMax: null, experienceMin: { $lte: maxVal } },
        ],
      });
    }
  }

  // Salary Min Filter
  if (query.salaryMin !== undefined && query.salaryMin !== null && query.salaryMin !== "") {
    const minSalary = Number(query.salaryMin);
    if (!isNaN(minSalary)) {
      filter.salaryMin = { ...(filter.salaryMin || {}), $gte: minSalary };
    }
  }

  // Salary Max Filter
  if (query.salaryMax !== undefined && query.salaryMax !== null && query.salaryMax !== "") {
    const maxSalary = Number(query.salaryMax);
    if (!isNaN(maxSalary)) {
      filter.salaryMax = { ...(filter.salaryMax || {}), $lte: maxSalary };
    }
  }

  // Free-text Search across title, description, department, location, requiredSkills, preferredSkills
  if (query.search && query.search.trim()) {
    const escaped = escapeRegex(query.search.trim());
    const searchRegex = new RegExp(escaped, "i");
    const searchCondition = {
      $or: [
        { title: searchRegex },
        { description: searchRegex },
        { department: searchRegex },
        { location: searchRegex },
        { requiredSkills: searchRegex },
        { preferredSkills: searchRegex },
      ],
    };

    if (filter.$and) {
      filter.$and.push(searchCondition);
    } else {
      filter.$and = [searchCondition];
    }
  }

  // Sorting
  const allowedSortFields = [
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
  const sortBy = allowedSortFields.includes(query.sortBy) ? query.sortBy : "createdAt";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;
  const sortOptions = { [sortBy]: sortOrder };

  const [total, jobs] = await Promise.all([
    Job.countDocuments(filter),
    Job.find(filter)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .populate("createdBy", "firstName lastName email role")
      .populate("categoryId", "name slug description isActive")
      .lean(),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;

  return {
    jobs,
    total,
    page,
    limit,
    totalPages,
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
};

/**
 * Retrieve a single job record ensuring strict company ownership
 */
const getJobById = async ({ companyId, jobId }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  const job = await Job.findOne({
    _id: jobId,
    companyId,
  })
    .populate("createdBy", "firstName lastName email role")
    .populate("categoryId", "name slug description isActive")
    .lean();

  if (!job) {
    const error = new Error("Job not found");
    error.statusCode = 404;
    throw error;
  }

  return job;
};

/**
 * Update permitted fields on a job
 * Protects companyId and createdBy from tampering
 */
const updateJob = async ({ companyId, jobId, updateData }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  const existingJob = await Job.findOne({ _id: jobId, companyId });
  if (!existingJob) {
    const error = new Error("Job not found");
    error.statusCode = 404;
    throw error;
  }

  // Safe clone and strip protected fields
  const safeData = { ...updateData };
  delete safeData.companyId;
  delete safeData.createdBy;
  delete safeData._id;
  delete safeData.createdAt;
  delete safeData.updatedAt;

  // Validate category if changing
  if (safeData.categoryId !== undefined) {
    if (safeData.categoryId === null || safeData.categoryId === "") {
      safeData.categoryId = null;
    } else {
      if (!isValidObjectId(safeData.categoryId)) {
        const error = new Error("Invalid category ID");
        error.statusCode = 400;
        throw error;
      }
      const cat = await JobCategory.findById(safeData.categoryId);
      if (!cat || !cat.isActive) {
        const error = new Error("Selected job category does not exist or is inactive");
        error.statusCode = 400;
        throw error;
      }
      safeData.categoryId = cat._id;
    }
  }

  // Status transition validation if status is changing
  if (safeData.status && safeData.status !== existingJob.status) {
    const allowedTransitions = VALID_STATUS_TRANSITIONS[existingJob.status] || [];
    if (!allowedTransitions.includes(safeData.status)) {
      const error = new Error(
        `Invalid status transition from '${existingJob.status}' to '${safeData.status}'. ${
          existingJob.status === "ARCHIVED"
            ? "Archived jobs cannot be published or reopened without an authorized restoration workflow."
            : `Allowed target status(es): ${allowedTransitions.join(", ")}`
        }`
      );
      error.statusCode = 400;
      throw error;
    }

    if (safeData.status === "PUBLISHED") {
      // Validate completeness on transition to PUBLISHED
      const mergedForValidation = { ...existingJob.toObject(), ...safeData };
      validateJobCompletenessForPublishing(mergedForValidation);
      if (!existingJob.publishedAt) {
        safeData.publishedAt = new Date();
      }
    }
  }

  // Remove undefined fields so Object.assign does not overwrite with undefined
  Object.keys(safeData).forEach((key) => {
    if (safeData[key] === undefined) {
      delete safeData[key];
    }
  });

  Object.assign(existingJob, safeData);
  await existingJob.save();

  try {
    const { emitToCompany } = require("../socket/interviewSocket");
    emitToCompany(companyId, "job:updated", {
      jobId: existingJob._id,
      title: existingJob.title,
      status: existingJob.status,
    });
    emitToCompany(companyId, "dashboard:job_updated", {
      jobId: existingJob._id,
      status: existingJob.status,
    });
  } catch (sockErr) {
    console.error("Non-fatal socket emission error in updateJob:", sockErr.message);
  }

  return Job.findById(jobId)
    .populate("createdBy", "firstName lastName email role")
    .populate("categoryId", "name slug description isActive")
    .lean();
};

/**
 * Centralized Status Management function
 * Validates ownership, transitions, job completeness, and updates timestamps
 */
const updateJobStatus = async ({
  companyId,
  jobId,
  targetStatus,
  expectedCurrentStatus,
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  if (!JOB_STATUSES.includes(targetStatus)) {
    const error = new Error(
      `Invalid target status: '${targetStatus}'. Allowed: ${JOB_STATUSES.join(", ")}`
    );
    error.statusCode = 400;
    throw error;
  }

  const job = await Job.findOne({ _id: jobId, companyId });
  if (!job) {
    const error = new Error("Job not found");
    error.statusCode = 404;
    throw error;
  }

  // Guard: If an endpoint expects a specific starting status (e.g. reopen requires CLOSED)
  if (expectedCurrentStatus) {
    const expected = Array.isArray(expectedCurrentStatus)
      ? expectedCurrentStatus
      : [expectedCurrentStatus];
    if (!expected.includes(job.status)) {
      const error = new Error(
        `Action not allowed: Job is currently in '${job.status}' status. Requires: ${expected.join(" or ")}`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // Guard: Job is already in target status
  if (job.status === targetStatus) {
    const error = new Error(`Job is already in '${targetStatus}' status`);
    error.statusCode = 400;
    throw error;
  }

  // Guard: Enforce valid transition matrix
  const allowedTransitions = VALID_STATUS_TRANSITIONS[job.status] || [];
  if (!allowedTransitions.includes(targetStatus)) {
    const error = new Error(
      `Invalid status transition from '${job.status}' to '${targetStatus}'. ${
        job.status === "ARCHIVED"
          ? "Archived jobs cannot be published or reopened without an explicitly authorized restoration workflow."
          : `Allowed target status(es): ${allowedTransitions.join(", ")}`
      }`
    );
    error.statusCode = 400;
    throw error;
  }

  // Guard: Completeness validation when publishing
  if (targetStatus === "PUBLISHED") {
    validateJobCompletenessForPublishing(job);

    // Set publishedAt on first publication; preserve original date on reopen
    if (!job.publishedAt) {
      job.publishedAt = new Date();
    }
  }

  job.status = targetStatus;
  await job.save();

  try {
    const { emitToCompany } = require("../socket/interviewSocket");
    emitToCompany(companyId, "job:updated", {
      jobId: job._id,
      title: job.title,
      status: job.status,
    });
    emitToCompany(companyId, "dashboard:job_updated", {
      jobId: job._id,
      status: job.status,
    });
  } catch (sockErr) {
    console.error("Non-fatal socket emission error in updateJobStatus:", sockErr.message);
  }

  return Job.findById(jobId)
    .populate("createdBy", "firstName lastName email role")
    .populate("categoryId", "name slug description isActive")
    .lean();
};

/**
 * Publish a DRAFT job requisition
 */
const publishJob = async ({ companyId, jobId }) => {
  return updateJobStatus({
    companyId,
    jobId,
    targetStatus: "PUBLISHED",
    expectedCurrentStatus: "DRAFT",
  });
};

/**
 * Close an active PUBLISHED job requisition
 */
const closeJob = async ({ companyId, jobId }) => {
  return updateJobStatus({
    companyId,
    jobId,
    targetStatus: "CLOSED",
    expectedCurrentStatus: "PUBLISHED",
  });
};

/**
 * Reopen a CLOSED job requisition (preserves original publishedAt)
 */
const reopenJob = async ({ companyId, jobId }) => {
  return updateJobStatus({
    companyId,
    jobId,
    targetStatus: "PUBLISHED",
    expectedCurrentStatus: "CLOSED",
  });
};

/**
 * Archive a DRAFT or CLOSED job requisition
 */
const archiveJob = async ({ companyId, jobId }) => {
  return updateJobStatus({
    companyId,
    jobId,
    targetStatus: "ARCHIVED",
    expectedCurrentStatus: ["DRAFT", "CLOSED"],
  });
};

/**
 * Delete a job after verifying business rules and references
 */
const deleteJob = async ({ companyId, jobId }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  const job = await Job.findOne({ _id: jobId, companyId });
  if (!job) {
    const error = new Error("Job not found");
    error.statusCode = 404;
    throw error;
  }

  // Business Rule Check: Verify if referenced by any applications
  if (mongoose.models.Application) {
    const applicationCount = await mongoose.models.Application.countDocuments({ jobId });
    if (applicationCount > 0) {
      const error = new Error(
        `Cannot delete job: ${applicationCount} active candidate application(s) are associated with this requisition`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // Business Rule Check: Verify if referenced by any interviews
  if (mongoose.models.Interview) {
    const interviewCount = await mongoose.models.Interview.countDocuments({ jobId });
    if (interviewCount > 0) {
      const error = new Error(
        `Cannot delete job: ${interviewCount} interview session(s) are associated with this requisition`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  await Job.deleteOne({ _id: jobId, companyId });

  return {
    success: true,
    message: "Job deleted successfully",
    jobId,
  };
};

/**
 * Get company-scoped job overview metrics and statistics
 */
const getCompanyJobsOverview = async ({ companyId }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const companyObjectId = new mongoose.Types.ObjectId(companyId);

  const [statusCounts, workplaceCounts, employmentCounts, recentJobs] = await Promise.all([
    Job.aggregate([
      { $match: { companyId: companyObjectId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Job.aggregate([
      { $match: { companyId: companyObjectId } },
      { $group: { _id: "$workplaceType", count: { $sum: 1 } } },
    ]),
    Job.aggregate([
      { $match: { companyId: companyObjectId } },
      { $group: { _id: "$employmentType", count: { $sum: 1 } } },
    ]),
    Job.find({ companyId: companyObjectId })
      .populate("categoryId", "name slug")
      .populate("createdBy", "firstName lastName email")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  let total = 0;
  let draft = 0;
  let published = 0;
  let closed = 0;
  let archived = 0;

  for (const item of statusCounts) {
    total += item.count;
    if (item._id === "DRAFT") draft = item.count;
    else if (item._id === "PUBLISHED") published = item.count;
    else if (item._id === "CLOSED") closed = item.count;
    else if (item._id === "ARCHIVED") archived = item.count;
  }

  const byWorkplaceType = {
    REMOTE: 0,
    ONSITE: 0,
    HYBRID: 0,
  };
  for (const item of workplaceCounts) {
    if (byWorkplaceType[item._id] !== undefined) {
      byWorkplaceType[item._id] = item.count;
    }
  }

  const byEmploymentType = {
    FULL_TIME: 0,
    PART_TIME: 0,
    CONTRACT: 0,
    INTERNSHIP: 0,
  };
  for (const item of employmentCounts) {
    if (byEmploymentType[item._id] !== undefined) {
      byEmploymentType[item._id] = item.count;
    }
  }

  return {
    total,
    draft,
    published,
    closed,
    archived,
    byWorkplaceType,
    byEmploymentType,
    recentJobs,
  };
};

module.exports = {
  createJob,
  getJobs,
  getJobById,
  updateJob,
  deleteJob,
  updateJobStatus,
  publishJob,
  closeJob,
  reopenJob,
  archiveJob,
  getCompanyJobsOverview,
  VALID_STATUS_TRANSITIONS,
  validateJobCompletenessForPublishing,
};
