const mongoose = require("mongoose");
const Application = require("../models/Application");
const { APPLICATION_STATUSES } = Application;
const Job = require("../models/Job");
const Company = require("../models/Company");
const User = require("../models/User");
const { isValidObjectId } = require("../utils/tenantSecurity");
const {
  notifyCandidateApplicationStatusUpdate,
  notifyApplicationReceived,
} = require("./notificationService");

/**
 * Escape special regex characters for safe MongoDB queries (ReDoS defense)
 */
const escapeRegex = (string) => {
  if (typeof string !== "string") return "";
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * List published jobs for candidate viewing and applications
 */
const getPublishedJobs = async ({
  search,
  categoryId,
  department,
  employmentType,
  workplaceType,
  location,
  companyId,
  experienceMin,
  experienceMax,
  salaryMin,
  salaryMax,
  sortBy = "publishedAt",
  sortOrder = "desc",
  page = 1,
  limit = 10,
  candidateId = null,
} = {}) => {
  const query = { status: "PUBLISHED" };

  // Keyword search
  if (search && search.trim()) {
    const escaped = escapeRegex(search.trim());
    query.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { department: { $regex: escaped, $options: "i" } },
      { location: { $regex: escaped, $options: "i" } },
      { requiredSkills: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
    ];
  }

  // Filters
  if (categoryId && categoryId !== "ALL") {
    if (isValidObjectId(categoryId)) {
      query.categoryId = categoryId;
    }
  }

  if (department && department !== "ALL" && department.trim()) {
    query.department = department.trim();
  }

  if (employmentType && employmentType !== "ALL") {
    query.employmentType = employmentType;
  }

  if (workplaceType && workplaceType !== "ALL") {
    query.workplaceType = workplaceType;
  }

  if (location && location.trim()) {
    query.location = { $regex: escapeRegex(location.trim()), $options: "i" };
  }

  if (companyId && isValidObjectId(companyId)) {
    query.companyId = companyId;
  }

  // Experience filter
  const expMinNum = experienceMin !== undefined && experienceMin !== "" ? Number(experienceMin) : null;
  const expMaxNum = experienceMax !== undefined && experienceMax !== "" ? Number(experienceMax) : null;

  if (expMinNum !== null && !isNaN(expMinNum)) {
    query.experienceMin = { ...(query.experienceMin || {}), $gte: expMinNum };
  }
  if (expMaxNum !== null && !isNaN(expMaxNum)) {
    query.experienceMax = { ...(query.experienceMax || {}), $lte: expMaxNum };
  }

  // Salary filter
  const salMinNum = salaryMin !== undefined && salaryMin !== "" ? Number(salaryMin) : null;
  const salMaxNum = salaryMax !== undefined && salaryMax !== "" ? Number(salaryMax) : null;

  if (salMinNum !== null && !isNaN(salMinNum)) {
    query.salaryMax = { ...(query.salaryMax || {}), $gte: salMinNum };
  }
  if (salMaxNum !== null && !isNaN(salMaxNum)) {
    query.salaryMin = { ...(query.salaryMin || {}), $lte: salMaxNum };
  }

  // Sorting
  const allowedSortFields = ["publishedAt", "createdAt", "title", "department", "experienceMin", "salaryMin"];
  const sortField = allowedSortFields.includes(sortBy) ? sortBy : "publishedAt";
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const sortOptions = { [sortField]: sortDirection };

  // Pagination
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [total, jobsList] = await Promise.all([
    Job.countDocuments(query),
    Job.find(query)
      .populate("companyId", "name logo industry location companySize")
      .populate("categoryId", "name slug")
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum)
      .lean(),
  ]);

  // If candidateId is provided, check which jobs the candidate has already applied to
  if (candidateId && isValidObjectId(candidateId) && jobsList.length > 0) {
    const jobIds = jobsList.map((j) => j._id);
    const existingApps = await Application.find({
      candidateId,
      jobId: { $in: jobIds },
    })
      .select("jobId applicationStatus appliedAt")
      .lean();

    const appMap = new Map();
    existingApps.forEach((a) => {
      appMap.set(a.jobId.toString(), a);
    });

    jobsList.forEach((job) => {
      const app = appMap.get(job._id.toString());
      job.hasApplied = Boolean(app);
      job.myApplication = app || null;
    });
  }

  const totalPages = Math.ceil(total / limitNum) || 1;

  return {
    jobs: jobsList,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  };
};

/**
 * Get published job details by ID
 */
const getPublishedJobById = async ({ jobId, candidateId = null }) => {
  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  const job = await Job.findById(jobId)
    .populate("companyId", "name logo industry website location companySize description")
    .populate("categoryId", "name slug")
    .lean();

  if (!job) {
    const error = new Error("Job requisition not found");
    error.statusCode = 404;
    throw error;
  }

  if (job.status !== "PUBLISHED") {
    const error = new Error("This job requisition is no longer accepting applications");
    error.statusCode = 400;
    throw error;
  }

  // Check if requesting candidate has applied
  if (candidateId && isValidObjectId(candidateId)) {
    const existingApp = await Application.findOne({
      jobId: job._id,
      candidateId,
    })
      .select("applicationStatus appliedAt resume coverLetter")
      .lean();

    job.hasApplied = Boolean(existingApp);
    job.myApplication = existingApp || null;
  }

  return job;
};

/**
 * Apply to a published job requisition
 */
const applyForJob = async ({
  jobId,
  candidateId,
  resumeFile,
  resumeData,
  coverLetter = "",
}) => {
  if (!isValidObjectId(jobId)) {
    const error = new Error("Invalid job ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  // Fetch candidate user
  const candidate = await User.findById(candidateId);
  if (!candidate) {
    const error = new Error("Candidate user not found");
    error.statusCode = 404;
    throw error;
  }

  // 1. Fetch Job
  const job = await Job.findById(jobId);
  if (!job) {
    const error = new Error("Job requisition not found");
    error.statusCode = 404;
    throw error;
  }

  // 2. Only PUBLISHED jobs can receive applications
  if (job.status !== "PUBLISHED") {
    const error = new Error("Applications are only accepted for active, published job requisitions");
    error.statusCode = 400;
    throw error;
  }

  // 3. Duplicate Application Prevention
  const existingApp = await Application.findOne({
    jobId: job._id,
    candidateId,
  });

  if (existingApp) {
    const error = new Error("You have already submitted an application for this job requisition");
    error.statusCode = 409;
    throw error;
  }

  // 4. Validate Resume
  let resumePayload = null;

  if (resumeFile) {
    resumePayload = {
      url: `/uploads/resumes/${resumeFile.filename}`,
      originalName: resumeFile.originalname || "resume.pdf",
      mimeType: resumeFile.mimetype || "application/pdf",
      size: resumeFile.size || 0,
    };
  } else if (resumeData && typeof resumeData === "object" && resumeData.url) {
    resumePayload = {
      url: String(resumeData.url).trim(),
      originalName: String(resumeData.originalName || "resume.pdf").trim(),
      mimeType: String(resumeData.mimeType || "application/pdf").trim(),
      size: Number(resumeData.size) || 0,
    };
  }

  // Fallback to candidate's stored profile resume if available
  if (!resumePayload || !resumePayload.url) {
    if (candidate?.resume?.url) {
      resumePayload = {
        url: candidate.resume.url,
        originalName: candidate.resume.originalName || "resume.pdf",
        mimeType: candidate.resume.mimeType || "application/pdf",
        size: candidate.resume.size || 0,
      };
    }
  }

  if (!resumePayload || !resumePayload.url) {
    const error = new Error("Resume is required to submit your job application");
    error.statusCode = 400;
    throw error;
  }

  // 5. Validate Cover Letter
  const trimmedCoverLetter = (coverLetter || "").trim();
  if (trimmedCoverLetter.length > 5000) {
    const error = new Error("Cover letter cannot exceed 5000 characters");
    error.statusCode = 400;
    throw error;
  }

  // 6. Create Application record with derived companyId from the Job
  try {
    const application = new Application({
      jobId: job._id,
      companyId: job.companyId, // Strictly derived from the Job record
      candidateId,             // Strictly derived from req.user
      resume: resumePayload,
      coverLetter: trimmedCoverLetter,
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
    });

    await application.save();

    const populatedApp = await Application.findById(application._id)
      .populate("jobId", "title department employmentType workplaceType location status")
      .populate("companyId", "name logo industry location");

    notifyApplicationReceived({
      application,
      candidate,
      job,
      company: populatedApp.companyId,
    }).catch((err) =>
      console.error("Non-fatal: Failed to send application received notification:", err.message)
    );

    return populatedApp;
  } catch (err) {
    // Catch MongoDB duplicate key error (code 11000) from unique compound index
    if (err.code === 11000) {
      const error = new Error("You have already submitted an application for this job requisition");
      error.statusCode = 409;
      throw error;
    }
    throw err;
  }
};

/**
 * Retrieve candidate's applications list
 */
const getCandidateApplications = async ({
  candidateId,
  page = 1,
  limit = 10,
  status,
}) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const query = { candidateId };

  if (status && status !== "ALL") {
    query.applicationStatus = status;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [total, applications] = await Promise.all([
    Application.countDocuments(query),
    Application.find(query)
      .populate("jobId", "title department employmentType workplaceType location status salaryMin salaryMax")
      .populate("companyId", "name logo industry location")
      .sort({ appliedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
  ]);

  const totalPages = Math.ceil(total / limitNum) || 1;

  return {
    applications,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  };
};

/**
 * Retrieve candidate application details with ownership protection
 */
const getCandidateApplicationById = async ({ applicationId, candidateId }) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findById(applicationId)
    .populate("jobId", "title department description responsibilities requirements employmentType workplaceType location status requiredSkills preferredSkills salaryMin salaryMax")
    .populate("companyId", "name logo industry location website description")
    .lean();

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // Strict ownership check: only the candidate who submitted it can view it
  if (application.candidateId.toString() !== candidateId.toString()) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  return application;
};

/**
 * Automatically purge orphaned applications and interviews where the referenced candidate
 * no longer exists in the User collection (e.g. candidate was deleted manually).
 */
const syncOrphanedApplications = async (companyId = null) => {
  try {
    const filter = {};
    if (companyId && isValidObjectId(companyId)) {
      filter.companyId = new mongoose.Types.ObjectId(companyId);
    }

    const candidateIds = await Application.distinct("candidateId", filter);
    if (!candidateIds || candidateIds.length === 0) return;

    const validCandidateOids = candidateIds.filter(
      (id) => id && mongoose.Types.ObjectId.isValid(id)
    );

    const existingUsers = await User.find({ _id: { $in: validCandidateOids } })
      .select("_id")
      .lean();
    const existingUserSet = new Set(existingUsers.map((u) => u._id.toString()));

    const orphanedIds = candidateIds.filter(
      (cid) => !cid || !existingUserSet.has(cid.toString())
    );

    if (orphanedIds.length > 0) {
      const deleteFilter = {
        ...filter,
        $or: [
          { candidateId: null },
          { candidateId: { $exists: false } },
          { candidateId: { $in: orphanedIds } },
        ],
      };
      await Application.deleteMany(deleteFilter);

      const Interview = mongoose.models.Interview || require("../models/Interview");
      const interviewDeleteFilter = {
        ...filter,
        candidateId: { $in: orphanedIds },
      };
      await Interview.deleteMany(interviewDeleteFilter);
    }
  } catch (err) {
    console.error("[syncOrphanedApplications] Warning:", err.message);
  }
};

/**
 * List applications for company jobs (Recruiter / Company Admin)
 */
const getCompanyApplications = async ({
  companyId,
  user,
  query = {},
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // Purge any orphaned applications whose candidate was deleted from the User collection
  await syncOrphanedApplications(companyId);

  const queryObj = { companyId: new mongoose.Types.ObjectId(companyId) };

  // Status Filter
  const statusFilter = query.status || query.applicationStatus;
  if (statusFilter && statusFilter !== "ALL") {
    const statuses = String(statusFilter)
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s) => APPLICATION_STATUSES.includes(s));

    if (statuses.length === 1) {
      queryObj.applicationStatus = statuses[0];
    } else if (statuses.length > 1) {
      queryObj.applicationStatus = { $in: statuses };
    }
  }

  // Job Filter
  if (query.jobId && query.jobId !== "ALL") {
    if (!isValidObjectId(query.jobId)) {
      const error = new Error("Invalid job ID");
      error.statusCode = 400;
      throw error;
    }
    // Verify job belongs to this company
    const jobExists = await Job.findOne({
      _id: query.jobId,
      companyId,
    }).select("_id");

    if (!jobExists) {
      return {
        applications: [],
        pagination: {
          total: 0,
          page: 1,
          limit: Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10)),
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    }
    queryObj.jobId = new mongoose.Types.ObjectId(query.jobId);
  }

  // Date Range Filter
  const startDate = query.startDate || query.fromDate;
  const endDate = query.endDate || query.toDate;
  if (startDate) {
    const parsedStart = new Date(startDate);
    if (!isNaN(parsedStart.getTime())) {
      queryObj.appliedAt = { ...(queryObj.appliedAt || {}), $gte: parsedStart };
    }
  }
  if (endDate) {
    const parsedEnd = new Date(endDate);
    if (!isNaN(parsedEnd.getTime())) {
      parsedEnd.setHours(23, 59, 59, 999);
      queryObj.appliedAt = { ...(queryObj.appliedAt || {}), $lte: parsedEnd };
    }
  }

  // Search Filter: candidate name, candidate email, or job title
  if (query.search && query.search.trim()) {
    const searchTrimmed = query.search.trim();
    const escaped = escapeRegex(searchTrimmed);
    const searchRegex = new RegExp(escaped, "i");

    // Search candidates in User collection
    const matchingCandidates = await User.find({
      $or: [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { email: searchRegex },
      ],
    })
      .select("_id")
      .lean();
    const candidateIds = matchingCandidates.map((c) => c._id);

    // Search jobs belonging to this company
    const matchingJobs = await Job.find({
      companyId,
      title: searchRegex,
    })
      .select("_id")
      .lean();
    const jobIds = matchingJobs.map((j) => j._id);

    queryObj.$or = [
      { candidateId: { $in: candidateIds } },
      { jobId: { $in: jobIds } },
    ];
  }

  // Sorting
  const allowedSortFields = ["appliedAt", "createdAt", "updatedAt", "applicationStatus"];
  const sortBy = allowedSortFields.includes(query.sortBy) ? query.sortBy : "appliedAt";
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sortOptions = { [sortBy]: sortDirection };

  // Pagination
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const [total, applications] = await Promise.all([
    Application.countDocuments(queryObj),
    Application.find(queryObj)
      .populate("candidateId", "firstName lastName email phone avatar location")
      .populate("jobId", "title department employmentType workplaceType location status salaryMin salaryMax")
      .populate("companyId", "name logo industry location")
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;

  return {
    applications,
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
 * Retrieve full details of an application for company review
 */
const getCompanyApplicationById = async ({ applicationId, companyId }) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findById(applicationId)
    .populate("candidateId", "firstName lastName email phone avatar location headline summary bio education experience skills")
    .populate("jobId", "title department description responsibilities requirements employmentType workplaceType location status salaryMin salaryMax requiredSkills preferredSkills")
    .populate("companyId", "name logo industry location website description")
    .populate("notes.authorId", "firstName lastName email role")
    .populate("statusHistory.changedBy", "firstName lastName email role")
    .lean();

  if (!application || !application.candidateId) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // Strict company isolation: reject cross-company access with 404
  const targetCompanyId = application.companyId?._id
    ? application.companyId._id.toString()
    : application.companyId.toString();

  if (targetCompanyId !== companyId.toString()) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  return application;
};

/**
 * Valid Pipeline Transitions Matrix:
 * APPLIED -> UNDER_REVIEW, SHORTLISTED, REJECTED, WITHDRAWN
 * UNDER_REVIEW -> SHORTLISTED, INTERVIEW, INTERVIEW_SCHEDULED, REJECTED, WITHDRAWN
 * SHORTLISTED -> INTERVIEW, INTERVIEW_SCHEDULED, SELECTED, REJECTED, WITHDRAWN
 * INTERVIEW / INTERVIEW_SCHEDULED -> SELECTED, OFFERED, HIRED, REJECTED, WITHDRAWN
 * SELECTED / OFFERED / HIRED -> REJECTED, WITHDRAWN
 * REJECTED -> [] (Terminal)
 * WITHDRAWN -> [] (Terminal)
 */
const VALID_APPLICATION_TRANSITIONS = {
  APPLIED: ["UNDER_REVIEW", "SHORTLISTED", "REJECTED", "WITHDRAWN"],
  UNDER_REVIEW: ["SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED", "REJECTED", "WITHDRAWN"],
  SHORTLISTED: ["INTERVIEW", "INTERVIEW_SCHEDULED", "SELECTED", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["SELECTED", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"],
  INTERVIEW_SCHEDULED: ["SELECTED", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"],
  SELECTED: ["REJECTED", "WITHDRAWN"],
  OFFERED: ["SELECTED", "HIRED", "REJECTED", "WITHDRAWN"],
  HIRED: ["SELECTED", "REJECTED", "WITHDRAWN"],
  REJECTED: [],
  WITHDRAWN: [],
};

const ADVANCE_STAGE_MAP = {
  APPLIED: "UNDER_REVIEW",
  UNDER_REVIEW: "SHORTLISTED",
  SHORTLISTED: "INTERVIEW",
  INTERVIEW: "SELECTED",
  INTERVIEW_SCHEDULED: "SELECTED",
};

/**
 * Update application status with audit trail & transition rules
 */
const updateCompanyApplicationStatus = async ({
  applicationId,
  companyId,
  status,
  changedBy,
  note = "",
}) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (!APPLICATION_STATUSES.includes(status)) {
    const error = new Error(`Invalid status. Must be one of: ${APPLICATION_STATUSES.join(", ")}`);
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: applicationId,
    companyId,
  });

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // Business Rule: Withdrawn applications are locked and cannot be changed
  if (application.applicationStatus === "WITHDRAWN") {
    const error = new Error("Cannot modify a withdrawn application");
    error.statusCode = 400;
    throw error;
  }

  // Prevent duplicate status assignment
  if (application.applicationStatus === status) {
    const error = new Error(`Application is already in ${status} status`);
    error.statusCode = 400;
    throw error;
  }

  // Validate allowed status transitions
  const allowedTransitions = VALID_APPLICATION_TRANSITIONS[application.applicationStatus] || [];
  if (!allowedTransitions.includes(status)) {
    const error = new Error(
      `Invalid status transition from ${application.applicationStatus} to ${status}. Allowed stages: ${
        allowedTransitions.length > 0 ? allowedTransitions.join(", ") : "none (terminal stage)"
      }`
    );
    error.statusCode = 400;
    throw error;
  }

  const fromStatus = application.applicationStatus;

  // Record status transition in audit history
  application.statusHistory.push({
    fromStatus,
    toStatus: status,
    changedBy: changedBy._id,
    changedByName: `${changedBy.firstName || ""} ${changedBy.lastName || ""}`.trim() || changedBy.email,
    changedAt: new Date(),
    note: (note || "").trim(),
  });

  application.applicationStatus = status;
  await application.save();

  const updatedApplication = await Application.findById(application._id)
    .populate("candidateId", "firstName lastName email phone avatar location")
    .populate("jobId", "title department employmentType workplaceType location status")
    .populate("companyId", "name logo industry location")
    .populate("notes.authorId", "firstName lastName email role")
    .populate("statusHistory.changedBy", "firstName lastName email role")
    .lean();

  // Send in-app notification and email to candidate for status update
  notifyCandidateApplicationStatusUpdate({
    application: updatedApplication,
    fromStatus,
    toStatus: status,
    changedBy,
    note,
  }).catch((err) => {
    console.error("Non-fatal: Failed to notify candidate of status update:", err.message);
  });

  return updatedApplication;
};

/**
 * Move application to next sequential recruitment stage
 * APPLIED -> UNDER_REVIEW -> SHORTLISTED -> INTERVIEW -> SELECTED
 */
const advanceCompanyApplicationStage = async ({
  applicationId,
  companyId,
  changedBy,
  note = "",
}) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: applicationId,
    companyId,
  });

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  if (application.applicationStatus === "WITHDRAWN") {
    const error = new Error("Cannot advance a withdrawn application");
    error.statusCode = 400;
    throw error;
  }

  if (application.applicationStatus === "REJECTED") {
    const error = new Error("Cannot advance a rejected application");
    error.statusCode = 400;
    throw error;
  }

  if (
    application.applicationStatus === "SELECTED" ||
    application.applicationStatus === "HIRED" ||
    application.applicationStatus === "OFFERED"
  ) {
    const error = new Error(`Application has already reached the final stage (${application.applicationStatus})`);
    error.statusCode = 400;
    throw error;
  }

  const nextStatus = ADVANCE_STAGE_MAP[application.applicationStatus];
  if (!nextStatus) {
    const error = new Error(`Unable to advance application from stage ${application.applicationStatus}`);
    error.statusCode = 400;
    throw error;
  }

  return updateCompanyApplicationStatus({
    applicationId,
    companyId,
    status: nextStatus,
    changedBy,
    note: note || `Advanced to ${nextStatus.replace("_", " ")} stage`,
  });
};

/**
 * Reject application with optional reason/note
 */
const rejectCompanyApplication = async ({
  applicationId,
  companyId,
  changedBy,
  reason = "",
}) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: applicationId,
    companyId,
  });

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  if (application.applicationStatus === "WITHDRAWN") {
    const error = new Error("Cannot reject a withdrawn application");
    error.statusCode = 400;
    throw error;
  }

  if (application.applicationStatus === "REJECTED") {
    const error = new Error("Application is already rejected");
    error.statusCode = 400;
    throw error;
  }

  return updateCompanyApplicationStatus({
    applicationId,
    companyId,
    status: "REJECTED",
    changedBy,
    note: reason || "Application rejected by hiring team",
  });
};

/**
 * Retrieve status history audit trail for an application
 */
const getApplicationStatusHistory = async ({ applicationId, companyId }) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: applicationId,
    companyId,
  })
    .populate("statusHistory.changedBy", "firstName lastName email role")
    .select("applicationStatus appliedAt statusHistory jobId candidateId")
    .lean();

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  return {
    applicationId: application._id,
    currentStatus: application.applicationStatus,
    appliedAt: application.appliedAt,
    statusHistory: application.statusHistory || [],
  };
};

/**
 * Get recruitment pipeline statistics for company jobs
 */
const getRecruitmentPipelineStats = async ({ companyId, jobId = null }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // Purge any orphaned applications whose candidate was deleted
  await syncOrphanedApplications(companyId);

  const filter = { companyId: new mongoose.Types.ObjectId(companyId) };

  if (jobId && jobId !== "ALL") {
    if (!isValidObjectId(jobId)) {
      const error = new Error("Invalid job ID");
      error.statusCode = 400;
      throw error;
    }
    filter.jobId = new mongoose.Types.ObjectId(jobId);
  }

  const rawApplications = await Application.find(filter)
    .populate("jobId", "title department")
    .populate("candidateId", "firstName lastName email")
    .select("applicationStatus appliedAt statusHistory jobId candidateId")
    .lean();

  const applications = rawApplications.filter((app) => app.candidateId != null);

  const total = applications.length;

  const stageCounts = {
    APPLIED: 0,
    UNDER_REVIEW: 0,
    SHORTLISTED: 0,
    INTERVIEW: 0,
    SELECTED: 0,
    REJECTED: 0,
    WITHDRAWN: 0,
  };

  const allTransitions = [];

  applications.forEach((app) => {
    const st = app.applicationStatus;
    if (st === "APPLIED") stageCounts.APPLIED += 1;
    else if (st === "UNDER_REVIEW") stageCounts.UNDER_REVIEW += 1;
    else if (st === "SHORTLISTED") stageCounts.SHORTLISTED += 1;
    else if (st === "INTERVIEW" || st === "INTERVIEW_SCHEDULED") stageCounts.INTERVIEW += 1;
    else if (st === "SELECTED" || st === "OFFERED" || st === "HIRED") stageCounts.SELECTED += 1;
    else if (st === "REJECTED") stageCounts.REJECTED += 1;
    else if (st === "WITHDRAWN") stageCounts.WITHDRAWN += 1;

    if (Array.isArray(app.statusHistory)) {
      app.statusHistory.forEach((h) => {
        allTransitions.push({
          applicationId: app._id,
          candidateName: app.candidateId
            ? `${app.candidateId.firstName || ""} ${app.candidateId.lastName || ""}`.trim() || app.candidateId.email
            : "Candidate",
          jobTitle: app.jobId?.title || "Requisition",
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          changedByName: h.changedByName || "Recruiter",
          changedAt: h.changedAt,
          note: h.note || "",
        });
      });
    }
  });

  // Sort transitions by changedAt descending
  allTransitions.sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));
  const recentTransitions = allTransitions.slice(0, 10);

  const activeCount =
    stageCounts.APPLIED + stageCounts.UNDER_REVIEW + stageCounts.SHORTLISTED + stageCounts.INTERVIEW;

  // Compute Funnel Progression Rates
  const reviewedAndBeyond =
    stageCounts.UNDER_REVIEW + stageCounts.SHORTLISTED + stageCounts.INTERVIEW + stageCounts.SELECTED;
  const shortlistedAndBeyond = stageCounts.SHORTLISTED + stageCounts.INTERVIEW + stageCounts.SELECTED;
  const interviewAndBeyond = stageCounts.INTERVIEW + stageCounts.SELECTED;

  const conversionRates = {
    appliedToReview: total > 0 ? Number(((reviewedAndBeyond / total) * 100).toFixed(1)) : 0,
    reviewToShortlist:
      reviewedAndBeyond > 0 ? Number(((shortlistedAndBeyond / reviewedAndBeyond) * 100).toFixed(1)) : 0,
    shortlistToInterview:
      shortlistedAndBeyond > 0 ? Number(((interviewAndBeyond / shortlistedAndBeyond) * 100).toFixed(1)) : 0,
    interviewToSelected:
      interviewAndBeyond > 0 ? Number(((stageCounts.SELECTED / interviewAndBeyond) * 100).toFixed(1)) : 0,
    overallSelectedRate: total > 0 ? Number(((stageCounts.SELECTED / total) * 100).toFixed(1)) : 0,
  };

  return {
    total,
    activeCount,
    stages: stageCounts,
    conversionRates,
    recentTransitions,
  };
};

/**
 * Candidate withdraws their own application
 */
const withdrawCandidateApplication = async ({
  applicationId,
  candidateId,
  reason = "",
}) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findById(applicationId);
  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // Strict ownership check: candidate can only withdraw their own application
  if (application.candidateId.toString() !== candidateId.toString()) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  if (application.applicationStatus === "WITHDRAWN") {
    const error = new Error("Application has already been withdrawn");
    error.statusCode = 400;
    throw error;
  }

  if (application.applicationStatus === "REJECTED") {
    const error = new Error("Cannot withdraw a rejected application");
    error.statusCode = 400;
    throw error;
  }

  const fromStatus = application.applicationStatus;

  // Record withdrawal in audit trail
  application.statusHistory.push({
    fromStatus,
    toStatus: "WITHDRAWN",
    changedBy: candidateId,
    changedByName: "Candidate",
    changedAt: new Date(),
    note: (reason || "").trim() || "Application withdrawn by candidate",
  });

  application.applicationStatus = "WITHDRAWN";
  await application.save();

  return Application.findById(application._id)
    .populate("jobId", "title department employmentType workplaceType location status")
    .populate("companyId", "name logo industry location")
    .lean();
};

/**
 * Add or update internal notes on an application
 */
const updateCompanyApplicationNotes = async ({
  applicationId,
  companyId,
  notes,
  author,
}) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  if (notes === undefined || notes === null) {
    const error = new Error("Notes content is required");
    error.statusCode = 400;
    throw error;
  }

  const trimmedNotes = String(notes).trim();
  if (trimmedNotes.length > 10000) {
    const error = new Error("Notes cannot exceed 10000 characters");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: applicationId,
    companyId,
  });

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  // Set the current internal notes
  application.internalNotes = trimmedNotes;

  // If non-empty, also append to the structured notes journal
  if (trimmedNotes) {
    application.notes.push({
      authorId: author._id,
      authorName: `${author.firstName || ""} ${author.lastName || ""}`.trim() || author.email,
      authorRole: author.role,
      content: trimmedNotes,
      createdAt: new Date(),
    });
  }

  await application.save();

  return Application.findById(application._id)
    .populate("candidateId", "firstName lastName email phone avatar location")
    .populate("jobId", "title department employmentType workplaceType location status")
    .populate("companyId", "name logo industry location")
    .populate("notes.authorId", "firstName lastName email role")
    .populate("statusHistory.changedBy", "firstName lastName email role")
    .lean();
};

module.exports = {
  getPublishedJobs,
  getPublishedJobById,
  applyForJob,
  getCandidateApplications,
  getCandidateApplicationById,
  getCompanyApplications,
  getCompanyApplicationById,
  updateCompanyApplicationStatus,
  advanceCompanyApplicationStage,
  rejectCompanyApplication,
  getApplicationStatusHistory,
  getRecruitmentPipelineStats,
  withdrawCandidateApplication,
  updateCompanyApplicationNotes,
  syncOrphanedApplications,
};
