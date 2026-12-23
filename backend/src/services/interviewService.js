const mongoose = require("mongoose");
const Interview = require("../models/Interview");
const Application = require("../models/Application");
const Job = require("../models/Job");
const User = require("../models/User");
const Company = require("../models/Company");
const {
  sendInterviewScheduledEmail,
  sendInterviewRescheduledEmail,
  sendInterviewCancelledEmail,
} = require("./emailService");
const { findInterviewerConflicts } = require("./interviewerAvailabilityService");
const { createInAppNotification } = require("./notificationService");
const { syncOrphanedApplications } = require("./applicationService");

const isValidObjectId = (id) => id && mongoose.Types.ObjectId.isValid(id);

/**
 * Schedule a new interview for a shortlisted candidate application
 */
const scheduleInterview = async ({
  companyId,
  createdBy,
  createdByName = "Recruiter",
  interviewData,
}) => {
  const changedByName = createdByName;
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // 1. Verify Company exists and is active
  const company = await Company.findById(companyId);
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  if (company.status === "SUSPENDED" || company.status === "INACTIVE") {
    const error = new Error(`Cannot schedule an interview for a ${company.status.toLowerCase()} company`);
    error.statusCode = 400;
    throw error;
  }

  // 2. Verify Application exists and belongs strictly to authenticated company
  if (!isValidObjectId(interviewData.applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: interviewData.applicationId,
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department location workplaceType status");

  if (!application) {
    const error = new Error("Application not found for your organization");
    error.statusCode = 404;
    throw error;
  }

  // 3. Candidate Eligibility Rule: Only eligible shortlisted or active interview candidates
  const ELIGIBLE_STATUSES = ["SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED"];
  if (!ELIGIBLE_STATUSES.includes(application.applicationStatus)) {
    if (["APPLIED", "UNDER_REVIEW"].includes(application.applicationStatus)) {
      const error = new Error(
        `Only shortlisted candidates are eligible for interview scheduling. Current application status is "${application.applicationStatus}". Please shortlist the candidate first.`
      );
      error.statusCode = 400;
      throw error;
    }
    if (["REJECTED", "WITHDRAWN"].includes(application.applicationStatus)) {
      const error = new Error(
        `Cannot schedule an interview for a ${application.applicationStatus.toLowerCase()} application.`
      );
      error.statusCode = 400;
      throw error;
    }
    if (["SELECTED", "OFFERED", "HIRED"].includes(application.applicationStatus)) {
      const error = new Error(
        `Candidate has already advanced to "${application.applicationStatus}" stage.`
      );
      error.statusCode = 400;
      throw error;
    }
    const error = new Error(
      `Candidate application status "${application.applicationStatus}" is not eligible for interview scheduling.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 4. Validate Interview Date/Time
  const scheduledTime = new Date(interviewData.scheduledAt);
  if (isNaN(scheduledTime.getTime())) {
    const error = new Error("Invalid scheduled date and time");
    error.statusCode = 400;
    throw error;
  }

  // Prevent scheduling in the past (allow 1 minute grace period)
  if (scheduledTime.getTime() < Date.now() - 60000) {
    const error = new Error("Interview cannot be scheduled in the past");
    error.statusCode = 400;
    throw error;
  }

  // 5. Validate Interview Format specifics
  // Meeting link is optional for ONLINE interviews as Interviqo provides a built-in real-time interview room
  if (interviewData.interviewType === "IN_PERSON" && (!interviewData.location || !interviewData.location.trim())) {
    const error = new Error("A physical location is required for in-person interviews");
    error.statusCode = 400;
    throw error;
  }

  // 6. Validate Interviewers (if assigned)
  const interviewerIds = [];
  if (Array.isArray(interviewData.interviewers) && interviewData.interviewers.length > 0) {
    for (const iId of interviewData.interviewers) {
      if (!isValidObjectId(iId)) {
        const error = new Error(`Invalid interviewer ID: ${iId}`);
        error.statusCode = 400;
        throw error;
      }
      const interviewerUser = await User.findOne({
        _id: iId,
        companyId: new mongoose.Types.ObjectId(companyId),
      });

      if (!interviewerUser) {
        const error = new Error(`Interviewer (${iId}) not found in your company workspace`);
        error.statusCode = 404;
        throw error;
      }

      if (!interviewerUser.isActive) {
        const error = new Error(`Interviewer ${interviewerUser.firstName} ${interviewerUser.lastName} is deactivated`);
        error.statusCode = 400;
        throw error;
      }

      interviewerIds.push(interviewerUser._id);
    }

    // Check scheduling conflicts for requested interviewers
    const { hasConflict, conflicts } = await findInterviewerConflicts({
      interviewerIds,
      scheduledAt: scheduledTime,
      duration: Number(interviewData.duration) || 45,
      companyId,
    });

    if (hasConflict) {
      const error = new Error(conflicts[0].message || "Scheduling conflict detected for assigned interviewer(s)");
      error.statusCode = 409;
      error.conflicts = conflicts;
      throw error;
    }
  }

  // 7. Create Interview Document
  const interviewDocId = new mongoose.Types.ObjectId();
  const generatedRoomId = `room_${interviewDocId.toString()}`;
  const meetingLink =
    interviewData.meetingLink && interviewData.meetingLink.trim()
      ? interviewData.meetingLink.trim()
      : null;

  const interview = await Interview.create({
    _id: interviewDocId,
    companyId: new mongoose.Types.ObjectId(companyId),
    applicationId: application._id,
    jobId: application.jobId._id || application.jobId,
    candidateId: application.candidateId._id || application.candidateId,
    interviewers: interviewerIds,
    title: interviewData.title.trim(),
    description: interviewData.description ? interviewData.description.trim() : "",
    interviewType: interviewData.interviewType,
    scheduledAt: scheduledTime,
    duration: Number(interviewData.duration) || 45,
    timezone: interviewData.timezone || "Asia/Kolkata",
    meetingLink,
    roomId: interviewData.interviewType === "ONLINE" ? generatedRoomId : null,
    location: interviewData.location ? interviewData.location.trim() : null,
    instructions: interviewData.instructions ? interviewData.instructions.trim() : "",
    status: "SCHEDULED",
    createdBy: new mongoose.Types.ObjectId(createdBy),
    history: [
      {
        changedBy: new mongoose.Types.ObjectId(createdBy),
        changedByName,
        changedAt: new Date(),
        changes: { action: "CREATED" },
        note: `Interview scheduled: "${interviewData.title.trim()}"`,
      },
    ],
  });

  // 8. Advance Application status from SHORTLISTED -> INTERVIEW (recruitment pipeline consistency)
  if (application.applicationStatus === "SHORTLISTED") {
    application.applicationStatus = "INTERVIEW";
    if (!Array.isArray(application.statusHistory)) application.statusHistory = [];
    application.statusHistory.push({
      fromStatus: "SHORTLISTED",
      toStatus: "INTERVIEW",
      changedBy: new mongoose.Types.ObjectId(createdBy),
      changedByName,
      changedAt: new Date(),
      note: `Interview scheduled: "${interviewData.title.trim()}" on ${scheduledTime.toLocaleDateString()}`,
    });
    await application.save();
  }

  // 9. Send Notification Email & In-App Alerts to Candidate & Interviewers (safe / non-blocking)
  const candidate = application.candidateId;
  const candidateEmail = candidate?.email;
  const candidateName = candidate ? `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim() || candidateEmail : "Candidate";
  const jobTitle = application.jobId?.title || "Requisition";

  // In-app alert for candidate
  if (candidate?._id) {
    createInAppNotification({
      recipient: candidate._id,
      companyId,
      type: "INTERVIEW_SCHEDULED",
      title: `Interview Scheduled: ${interview.title}`,
      message: `Your interview for ${jobTitle} at ${company.name} is scheduled on ${new Date(interview.scheduledAt).toLocaleString()}.`,
      interviewId: interview._id,
      jobId: application.jobId?._id,
      applicationId: application._id,
      metadata: {
        scheduledAt: interview.scheduledAt,
        interviewType: interview.interviewType,
        meetingLink: interview.meetingLink,
        location: interview.location,
      },
    });
  }

  // In-app alert for creator / scheduler (Recruiter or Company Admin)
  if (createdBy && isValidObjectId(createdBy)) {
    createInAppNotification({
      recipient: createdBy,
      companyId,
      type: "INTERVIEW_SCHEDULED",
      title: `Interview Scheduled: ${interview.title}`,
      message: `Interview with ${candidateName} for ${jobTitle} has been scheduled for ${new Date(interview.scheduledAt).toLocaleString()}.`,
      interviewId: interview._id,
      jobId: application.jobId?._id,
      applicationId: application._id,
      metadata: {
        scheduledAt: interview.scheduledAt,
        interviewType: interview.interviewType,
        meetingLink: interview.meetingLink,
        location: interview.location,
      },
    });
  }

  if (candidateEmail) {
    sendInterviewScheduledEmail({
      email: candidateEmail,
      recipientName: candidateName,
      isCandidate: true,
      companyName: company.name,
      jobTitle,
      interviewTitle: interview.title,
      interviewType: interview.interviewType,
      scheduledAt: interview.scheduledAt,
      duration: interview.duration,
      timezone: interview.timezone,
      meetingLink: interview.meetingLink,
      location: interview.location,
      instructions: interview.instructions,
    }).catch((emailErr) => {
      console.error("[Email Notification] Failed to send interview email to candidate:", emailErr.message);
    });
  }

  // Also notify assigned interviewers
  if (interviewerIds.length > 0) {
    User.find({ _id: { $in: interviewerIds } })
      .select("email firstName lastName")
      .then((panelMembers) => {
        panelMembers.forEach((member) => {
          // In-app alert for interviewer
          createInAppNotification({
            recipient: member._id,
            companyId,
            type: "INTERVIEW_SCHEDULED",
            title: `Interview Assignment: ${interview.title}`,
            message: `You are assigned to evaluate candidate for ${jobTitle} on ${new Date(interview.scheduledAt).toLocaleString()}.`,
            interviewId: interview._id,
            jobId: application.jobId?._id,
            applicationId: application._id,
            metadata: {
              scheduledAt: interview.scheduledAt,
              interviewType: interview.interviewType,
              meetingLink: interview.meetingLink,
              location: interview.location,
            },
          });

          sendInterviewScheduledEmail({
            email: member.email,
            recipientName: `${member.firstName} ${member.lastName}`.trim(),
            isCandidate: false,
            companyName: company.name,
            jobTitle,
            interviewTitle: interview.title,
            interviewType: interview.interviewType,
            scheduledAt: interview.scheduledAt,
            duration: interview.duration,
            timezone: interview.timezone,
            meetingLink: interview.meetingLink,
            location: interview.location,
            instructions: interview.instructions,
          }).catch((panelErr) => {
            console.error(`[Email Notification] Failed to send interview email to panel member ${member.email}:`, panelErr.message);
          });
        });
      })
      .catch((err) => console.error("[Email Notification] Panel query error:", err.message));
  }

  // Real-Time Dashboard Events (Company, Candidate, Interviewers)
  try {
    const { emitToCompany, emitToUser } = require("../socket/interviewSocket");
    const schedPayload = {
      interviewId: interview._id,
      title: interview.title,
      roundName: interview.roundName,
      scheduledAt: interview.scheduledAt,
      candidateId: candidate?._id || candidateId,
      companyId,
    };
    emitToCompany(companyId, "interview:scheduled", schedPayload);
    emitToCompany(companyId, "dashboard:interview_scheduled", schedPayload);
    if (schedPayload.candidateId) {
      emitToUser(schedPayload.candidateId, "interview:scheduled", schedPayload);
      emitToUser(schedPayload.candidateId, "dashboard:interview_scheduled", schedPayload);
    }
    if (Array.isArray(interviewerIds)) {
      interviewerIds.forEach((invId) => {
        emitToUser(invId, "interview:scheduled", schedPayload);
        emitToUser(invId, "dashboard:interview_scheduled", schedPayload);
      });
    }
  } catch (sockErr) {
    console.error("Non-fatal socket emission error in scheduleInterview:", sockErr.message);
  }

  // 10. Return fully populated interview
  return await Interview.findById(interview._id)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone")
    .populate("createdBy", "firstName lastName email role")
    .lean();
};

/**
 * List interviews for the authenticated company with pagination, filtering, searching, and sorting
 */
const getCompanyInterviews = async ({
  companyId,
  page = 1,
  limit = 10,
  search = "",
  status = "ALL",
  interviewType = "ALL",
  jobId = null,
  candidateId = null,
  from = null,
  to = null,
  sortBy = "scheduledAt",
  sortOrder = "asc",
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const query = { companyId: new mongoose.Types.ObjectId(companyId) };

  // Status Filter
  if (status && status !== "ALL") {
    query.status = status;
  }

  // Interview Type Filter
  if (interviewType && interviewType !== "ALL") {
    query.interviewType = interviewType;
  }

  // Job Filter
  if (jobId && jobId !== "ALL") {
    if (!isValidObjectId(jobId)) {
      const error = new Error("Invalid job ID filter");
      error.statusCode = 400;
      throw error;
    }
    query.jobId = new mongoose.Types.ObjectId(jobId);
  }

  // Candidate Filter
  if (candidateId) {
    if (!isValidObjectId(candidateId)) {
      const error = new Error("Invalid candidate ID filter");
      error.statusCode = 400;
      throw error;
    }
    query.candidateId = new mongoose.Types.ObjectId(candidateId);
  }

  // Date Range Filter on scheduledAt
  if (from || to) {
    query.scheduledAt = {};
    if (from) {
      const fromDate = new Date(from);
      if (!isNaN(fromDate.getTime())) query.scheduledAt.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (!isNaN(toDate.getTime())) query.scheduledAt.$lte = toDate;
    }
    if (Object.keys(query.scheduledAt).length === 0) {
      delete query.scheduledAt;
    }
  }

  // Search across interview title or candidate / job info
  if (search && search.trim()) {
    const searchRegex = new RegExp(search.trim(), "i");

    // Match candidate or job in company
    const [matchingCandidates, matchingJobs] = await Promise.all([
      User.find({
        companyId: new mongoose.Types.ObjectId(companyId),
        $or: [
          { firstName: searchRegex },
          { lastName: searchRegex },
          { email: searchRegex },
        ],
      }).select("_id"),
      Job.find({
        companyId: new mongoose.Types.ObjectId(companyId),
        $or: [{ title: searchRegex }, { department: searchRegex }],
      }).select("_id"),
    ]);

    const matchingCandidateIds = matchingCandidates.map((c) => c._id);
    const matchingJobIds = matchingJobs.map((j) => j._id);

    query.$or = [
      { title: searchRegex },
      { description: searchRegex },
      { candidateId: { $in: matchingCandidateIds } },
      { jobId: { $in: matchingJobIds } },
    ];
  }

  // Pagination & Sorting
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const allowedSortFields = ["scheduledAt", "createdAt", "title", "status", "duration"];
  const sortField = allowedSortFields.includes(sortBy) ? sortBy : "scheduledAt";
  const sortDirection = sortOrder === "desc" ? -1 : 1;

  const [total, interviews, statsAggregation] = await Promise.all([
    Interview.countDocuments(query),
    Interview.find(query)
      .populate("candidateId", "firstName lastName email phone")
      .populate("jobId", "title department workplaceType location")
      .populate("interviewers", "firstName lastName email phone")
      .populate("createdBy", "firstName lastName email role")
      .sort({ [sortField]: sortDirection })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Interview.aggregate([
      { $match: { companyId: new mongoose.Types.ObjectId(companyId) } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  // Aggregate stats summary
  const stats = {
    total: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };

  statsAggregation.forEach((item) => {
    stats.total += item.count;
    if (item._id === "SCHEDULED") stats.scheduled = item.count;
    else if (item._id === "IN_PROGRESS") stats.inProgress = item.count;
    else if (item._id === "COMPLETED") stats.completed = item.count;
    else if (item._id === "CANCELLED") stats.cancelled = item.count;
  });

  const totalPages = Math.ceil(total / limitNum) || 1;

  return {
    interviews,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
    stats,
  };
};

/**
 * Get single interview details by ID strictly scoped to company
 */
const getInterviewById = async ({ companyId, interviewId }) => {
  if (!isValidObjectId(companyId) || !isValidObjectId(interviewId)) {
    const error = new Error("Invalid ID format");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findOne({
    _id: new mongoose.Types.ObjectId(interviewId),
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("candidateId", "firstName lastName email phone headline location")
    .populate("jobId", "title department workplaceType location employmentType")
    .populate("applicationId", "applicationStatus appliedAt resume coverLetter")
    .populate("interviewers", "firstName lastName email phone role")
    .populate("createdBy", "firstName lastName email role")
    .populate("history.changedBy", "firstName lastName email")
    .lean();

  if (!interview) {
    const error = new Error("Interview not found in your organization");
    error.statusCode = 404;
    throw error;
  }

  return interview;
};

/**
 * Update interview details with history preservation & validation
 */
const updateInterview = async ({
  companyId,
  interviewId,
  updatedBy,
  updatedByName = "Recruiter",
  updateData,
}) => {
  const changedByName = updatedByName;
  if (!isValidObjectId(companyId) || !isValidObjectId(interviewId)) {
    const error = new Error("Invalid ID format");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findOne({
    _id: new mongoose.Types.ObjectId(interviewId),
    companyId: new mongoose.Types.ObjectId(companyId),
  });

  if (!interview) {
    const error = new Error("Interview not found in your organization");
    error.statusCode = 404;
    throw error;
  }

  // Prevent modifying completed or cancelled interviews unless reactivating
  if (interview.status === "COMPLETED" && updateData.status !== "COMPLETED") {
    const error = new Error("Completed interviews cannot be modified");
    error.statusCode = 400;
    throw error;
  }

  const changes = {};

  // Title
  if (updateData.title !== undefined && updateData.title.trim() !== interview.title) {
    changes.title = { from: interview.title, to: updateData.title.trim() };
    interview.title = updateData.title.trim();
  }

  // Description
  if (updateData.description !== undefined && updateData.description.trim() !== interview.description) {
    changes.description = { from: interview.description, to: updateData.description.trim() };
    interview.description = updateData.description.trim();
  }

  // Interview Type
  const targetType = updateData.interviewType || interview.interviewType;
  if (updateData.interviewType !== undefined && updateData.interviewType !== interview.interviewType) {
    changes.interviewType = { from: interview.interviewType, to: updateData.interviewType };
    interview.interviewType = updateData.interviewType;
  }

  // Scheduled Date / Time
  if (updateData.scheduledAt !== undefined) {
    const newDate = new Date(updateData.scheduledAt);
    if (isNaN(newDate.getTime())) {
      const error = new Error("Invalid scheduled date format");
      error.statusCode = 400;
      throw error;
    }
    // Only check past date if scheduledAt is being updated to a new time
    if (newDate.getTime() !== interview.scheduledAt.getTime()) {
      if (newDate.getTime() < Date.now() - 60000 && interview.status === "SCHEDULED") {
        const error = new Error("Cannot reschedule interview to a past date/time");
        error.statusCode = 400;
        throw error;
      }
      changes.scheduledAt = { from: interview.scheduledAt, to: newDate };
      interview.scheduledAt = newDate;
    }
  }

  // Duration
  if (updateData.duration !== undefined && Number(updateData.duration) !== interview.duration) {
    changes.duration = { from: interview.duration, to: Number(updateData.duration) };
    interview.duration = Number(updateData.duration);
  }

  // Timezone
  if (updateData.timezone !== undefined && updateData.timezone.trim() !== interview.timezone) {
    changes.timezone = { from: interview.timezone, to: updateData.timezone.trim() };
    interview.timezone = updateData.timezone.trim();
  }

  // Meeting Link & Location based on targetType
  if (updateData.meetingLink !== undefined) {
    changes.meetingLink = { from: interview.meetingLink, to: updateData.meetingLink };
    interview.meetingLink = updateData.meetingLink ? updateData.meetingLink.trim() : null;
  }

  if (updateData.location !== undefined) {
    changes.location = { from: interview.location, to: updateData.location };
    interview.location = updateData.location ? updateData.location.trim() : null;
  }

  // Validate format requirements
  if (targetType === "ONLINE") {
    if (!interview.roomId) {
      interview.roomId = `room_${interview._id.toString()}`;
    }
  }
  if (targetType === "IN_PERSON" && !interview.location) {
    const error = new Error("Location is required for in-person interviews");
    error.statusCode = 400;
    throw error;
  }

  // Instructions
  if (updateData.instructions !== undefined && updateData.instructions.trim() !== interview.instructions) {
    changes.instructions = { from: interview.instructions, to: updateData.instructions.trim() };
    interview.instructions = updateData.instructions.trim();
  }

  // Interviewers
  if (Array.isArray(updateData.interviewers)) {
    const verifiedIds = [];
    for (const iId of updateData.interviewers) {
      if (!isValidObjectId(iId)) {
        const error = new Error(`Invalid interviewer ID: ${iId}`);
        error.statusCode = 400;
        throw error;
      }
      const verified = await User.findOne({
        _id: iId,
        companyId: new mongoose.Types.ObjectId(companyId),
      });
      if (!verified) {
        const error = new Error(`Interviewer ${iId} not found in this company`);
        error.statusCode = 404;
        throw error;
      }
      verifiedIds.push(verified._id);
    }
    changes.interviewers = { count: verifiedIds.length };
    interview.interviewers = verifiedIds;
  }

  // Check conflicts if interviewers, time, or duration were modified and status is not cancelled
  if (
    interview.interviewers.length > 0 &&
    (updateData.interviewers !== undefined || updateData.scheduledAt !== undefined || updateData.duration !== undefined) &&
    interview.status !== "CANCELLED"
  ) {
    const { hasConflict, conflicts } = await findInterviewerConflicts({
      interviewerIds: interview.interviewers,
      scheduledAt: interview.scheduledAt,
      duration: interview.duration,
      excludeInterviewId: interview._id,
      companyId,
    });

    if (hasConflict) {
      const error = new Error(conflicts[0].message || "Scheduling conflict detected for assigned interviewer(s)");
      error.statusCode = 409;
      error.conflicts = conflicts;
      throw error;
    }
  }

  // Status Change
  if (updateData.status !== undefined && updateData.status !== interview.status) {
    changes.status = { from: interview.status, to: updateData.status };
    interview.status = updateData.status;
  }

  // History entry
  if (Object.keys(changes).length > 0) {
    if (!Array.isArray(interview.history)) interview.history = [];
    interview.history.push({
      changedBy: new mongoose.Types.ObjectId(updatedBy),
      changedByName,
      changedAt: new Date(),
      changes,
      note: updateData.note || "Interview updated",
    });
  }

  await interview.save();

  return await Interview.findById(interview._id)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone")
    .populate("createdBy", "firstName lastName email role")
    .lean();
};

/**
 * Fetch candidate applications eligible for scheduling (SHORTLISTED, INTERVIEW)
 */
const getEligibleApplicationsForInterview = async ({ companyId, jobId = null }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // Purge any orphaned applications whose candidate was deleted
  await syncOrphanedApplications(companyId);

  const filter = {
    companyId: new mongoose.Types.ObjectId(companyId),
    applicationStatus: { $in: ["SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED"] },
  };

  if (jobId && jobId !== "ALL") {
    if (!isValidObjectId(jobId)) {
      const error = new Error("Invalid job ID");
      error.statusCode = 400;
      throw error;
    }
    filter.jobId = new mongoose.Types.ObjectId(jobId);
  }

  const applications = await Application.find(filter)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .select("applicationStatus appliedAt candidateId jobId")
    .sort({ appliedAt: -1 })
    .lean();

  return applications.filter((app) => app.candidateId != null);
};

/**
 * Reschedule an interview to a new date/time with conflict validation & audit history
 */
const rescheduleInterview = async ({
  interviewId,
  companyId,
  updatedBy,
  updatedByName = "Recruiter",
  rescheduleData,
}) => {
  if (!isValidObjectId(interviewId)) {
    const error = new Error("Invalid interview ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findOne({
    _id: interviewId,
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills");

  if (!interview) {
    const error = new Error("Interview not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  if (interview.status === "COMPLETED") {
    const error = new Error("Cannot reschedule an interview that has already been completed");
    error.statusCode = 400;
    throw error;
  }

  if (interview.status === "CANCELLED") {
    const error = new Error("Cannot reschedule a cancelled interview. Please schedule a new interview instead");
    error.statusCode = 400;
    throw error;
  }

  // Validate scheduledAt
  const newScheduledAt = new Date(rescheduleData.scheduledAt);
  if (isNaN(newScheduledAt.getTime())) {
    const error = new Error("Invalid scheduled date and time format");
    error.statusCode = 400;
    throw error;
  }
  if (newScheduledAt.getTime() < Date.now() - 60000) {
    const error = new Error("Cannot reschedule interview to a past date/time");
    error.statusCode = 400;
    throw error;
  }

  // Duration
  const newDuration =
    rescheduleData.duration !== undefined ? Number(rescheduleData.duration) : interview.duration;
  if (isNaN(newDuration) || newDuration < 10 || newDuration > 480) {
    const error = new Error("Duration must be between 10 and 480 minutes");
    error.statusCode = 400;
    throw error;
  }

  // Timezone & interview type
  const newTimezone = rescheduleData.timezone ? rescheduleData.timezone.trim() : interview.timezone;
  const newInterviewType = rescheduleData.interviewType || interview.interviewType;

  // Meeting Link & Location
  let newMeetingLink =
    rescheduleData.meetingLink !== undefined
      ? (rescheduleData.meetingLink && rescheduleData.meetingLink.trim() ? rescheduleData.meetingLink.trim() : null)
      : interview.meetingLink;
  let newLocation =
    rescheduleData.location !== undefined ? rescheduleData.location : interview.location;

  if (newInterviewType === "ONLINE") {
    if (rescheduleData.meetingLink !== undefined && (!newMeetingLink || !newMeetingLink.trim())) {
      const error = new Error("Meeting link cannot be empty for online interviews");
      error.statusCode = 400;
      throw error;
    }
    if (!interview.roomId) {
      interview.roomId = `room_${interview._id.toString()}`;
    }
  }
  if (newInterviewType === "IN_PERSON") {
    if (!newLocation || !newLocation.trim()) {
      const error = new Error("Physical location is required for in-person interviews");
      error.statusCode = 400;
      throw error;
    }
    newLocation = newLocation.trim();
  }

  // Recheck availability for all assigned interviewers
  const assignedInterviewerIds = (interview.interviewers || []).map((i) => i._id || i);
  if (assignedInterviewerIds.length > 0) {
    const { hasConflict, conflicts } = await findInterviewerConflicts({
      interviewerIds: assignedInterviewerIds,
      scheduledAt: newScheduledAt,
      duration: newDuration,
      excludeInterviewId: interview._id,
      companyId,
    });

    if (hasConflict) {
      const error = new Error(
        conflicts[0]?.message || "Scheduling conflict detected for assigned interviewer(s) at the new time"
      );
      error.statusCode = 409;
      error.conflicts = conflicts;
      throw error;
    }
  }

  // Reason
  const reason =
    (rescheduleData.rescheduleReason || rescheduleData.reason || "").trim() ||
    "Interview schedule adjusted by recruitment team";

  // Previous details for audit history
  const previousDetails = {
    scheduledAt: interview.scheduledAt,
    duration: interview.duration,
    timezone: interview.timezone,
    interviewType: interview.interviewType,
    meetingLink: interview.meetingLink,
    location: interview.location,
    instructions: interview.instructions,
    status: interview.status,
  };

  // Apply updates
  interview.scheduledAt = newScheduledAt;
  interview.duration = newDuration;
  interview.timezone = newTimezone;
  interview.interviewType = newInterviewType;
  interview.meetingLink = newMeetingLink;
  interview.location = newLocation;
  if (rescheduleData.instructions !== undefined) {
    interview.instructions = rescheduleData.instructions ? rescheduleData.instructions.trim() : "";
  }
  interview.status = "SCHEDULED";

  // Updated details for audit history
  const updatedDetails = {
    scheduledAt: interview.scheduledAt,
    duration: interview.duration,
    timezone: interview.timezone,
    interviewType: interview.interviewType,
    meetingLink: interview.meetingLink,
    location: interview.location,
    instructions: interview.instructions,
    status: interview.status,
  };

  if (!Array.isArray(interview.history)) interview.history = [];
  interview.history.push({
    action: "RESCHEDULED",
    changedBy: new mongoose.Types.ObjectId(updatedBy),
    changedByName: updatedByName,
    changedAt: new Date(),
    previousDetails,
    updatedDetails,
    reason,
    changes: {
      scheduledAt: { from: previousDetails.scheduledAt, to: updatedDetails.scheduledAt },
      duration: { from: previousDetails.duration, to: updatedDetails.duration },
      interviewType: { from: previousDetails.interviewType, to: updatedDetails.interviewType },
    },
    note: `Interview rescheduled: ${reason}`,
  });

  await interview.save();

  // Async notifications
  (async () => {
    try {
      const company = await Company.findById(companyId).select("name").lean();
      const companyName = company ? company.name : "Interviqo Partner";
      const jobTitle = interview.jobId?.title || "Position";

      if (interview.candidateId) {
        createInAppNotification({
          recipient: interview.candidateId._id,
          companyId,
          type: "INTERVIEW_RESCHEDULED",
          title: `Interview Rescheduled: ${interview.title}`,
          message: `Your interview session for ${jobTitle} has been rescheduled to ${new Date(interview.scheduledAt).toLocaleString()}.${reason ? ` Reason: ${reason}` : ""}`,
          interviewId: interview._id,
          jobId: interview.jobId?._id,
          applicationId: interview.applicationId,
          metadata: {
            scheduledAt: interview.scheduledAt,
            interviewType: interview.interviewType,
            meetingLink: interview.meetingLink,
            location: interview.location,
            reason,
          },
        });

        if (interview.candidateId.email) {
          await sendInterviewRescheduledEmail({
            email: interview.candidateId.email,
            recipientName:
              `${interview.candidateId.firstName || ""} ${interview.candidateId.lastName || ""}`.trim() ||
              "Candidate",
            isCandidate: true,
            companyName,
            jobTitle,
            interviewTitle: interview.title,
            interviewType: interview.interviewType,
            previousDate: previousDetails.scheduledAt,
            newScheduledAt: interview.scheduledAt,
            duration: interview.duration,
            timezone: interview.timezone,
            meetingLink: interview.meetingLink,
            location: interview.location,
            rescheduleReason: reason,
          });
        }
      }

      for (const inv of interview.interviewers || []) {
        if (inv) {
          createInAppNotification({
            recipient: inv._id,
            companyId,
            type: "INTERVIEW_RESCHEDULED",
            title: `Interview Rescheduled: ${interview.title}`,
            message: `The interview session for ${jobTitle} has been rescheduled to ${new Date(interview.scheduledAt).toLocaleString()}.${reason ? ` Reason: ${reason}` : ""}`,
            interviewId: interview._id,
            jobId: interview.jobId?._id,
            applicationId: interview.applicationId,
            metadata: {
              scheduledAt: interview.scheduledAt,
              interviewType: interview.interviewType,
              meetingLink: interview.meetingLink,
              location: interview.location,
              reason,
            },
          });

          if (inv.email) {
            await sendInterviewRescheduledEmail({
              email: inv.email,
              recipientName: `${inv.firstName || ""} ${inv.lastName || ""}`.trim() || "Interviewer",
              isCandidate: false,
              companyName,
              jobTitle,
              interviewTitle: interview.title,
              interviewType: interview.interviewType,
              previousDate: previousDetails.scheduledAt,
              newScheduledAt: interview.scheduledAt,
              duration: interview.duration,
              timezone: interview.timezone,
              meetingLink: interview.meetingLink,
              location: interview.location,
              rescheduleReason: reason,
            });
          }
        }
      }

      // In-app alert for updater (Recruiter or Company Admin)
      if (updatedBy && isValidObjectId(updatedBy)) {
        const candidateName =
          `${interview.candidateId?.firstName || ""} ${interview.candidateId?.lastName || ""}`.trim() || "Candidate";
        createInAppNotification({
          recipient: updatedBy,
          companyId,
          type: "INTERVIEW_RESCHEDULED",
          title: `Interview Rescheduled: ${interview.title}`,
          message: `Interview with ${candidateName} for ${jobTitle} has been rescheduled to ${new Date(interview.scheduledAt).toLocaleString()}.${reason ? ` Reason: ${reason}` : ""}`,
          interviewId: interview._id,
          jobId: interview.jobId?._id,
          applicationId: interview.applicationId,
          metadata: {
            scheduledAt: interview.scheduledAt,
            interviewType: interview.interviewType,
            meetingLink: interview.meetingLink,
            location: interview.location,
            reason,
          },
        });
      }
    } catch (err) {
      console.error("Non-fatal: Failed to send reschedule notification emails:", err.message);
    }
  })();

  // Real-Time Dashboard Events (Company, Candidate, Interviewers)
  try {
    const { emitToCompany, emitToUser } = require("../socket/interviewSocket");
    const reschedPayload = {
      interviewId: interview._id,
      title: interview.title,
      roundName: interview.roundName,
      scheduledAt: interview.scheduledAt,
      candidateId: interview.candidateId?._id || interview.candidateId,
      companyId,
    };
    emitToCompany(companyId, "interview:rescheduled", reschedPayload);
    emitToCompany(companyId, "dashboard:interview_updated", reschedPayload);
    if (reschedPayload.candidateId) {
      emitToUser(reschedPayload.candidateId, "interview:rescheduled", reschedPayload);
      emitToUser(reschedPayload.candidateId, "dashboard:interview_updated", reschedPayload);
    }
    if (Array.isArray(interview.interviewers)) {
      interview.interviewers.forEach((inv) => {
        const invId = inv._id || inv;
        emitToUser(invId, "interview:rescheduled", reschedPayload);
        emitToUser(invId, "dashboard:interview_updated", reschedPayload);
      });
    }
  } catch (sockErr) {
    console.error("Non-fatal socket emission error in rescheduleInterview:", sockErr.message);
  }

  return await Interview.findById(interview._id)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills")
    .populate("createdBy", "firstName lastName email role")
    .lean();
};

/**
 * Cancel an interview with mandatory reason, status update to CANCELLED, and slot release
 */
const cancelInterview = async ({
  interviewId,
  companyId,
  cancelledBy,
  cancelledByName = "Recruiter",
  cancellationData,
}) => {
  if (!isValidObjectId(interviewId)) {
    const error = new Error("Invalid interview ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findOne({
    _id: interviewId,
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills");

  if (!interview) {
    const error = new Error("Interview not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  if (interview.status === "COMPLETED") {
    const error = new Error("Cannot cancel an interview that has already been completed");
    error.statusCode = 400;
    throw error;
  }

  if (interview.status === "CANCELLED") {
    const error = new Error("Interview is already cancelled");
    error.statusCode = 400;
    throw error;
  }

  const reason = (
    cancellationData?.cancellationReason ||
    cancellationData?.reason ||
    ""
  ).trim();

  if (!reason || reason.length < 3) {
    const error = new Error("Cancellation reason is required and must be at least 3 characters");
    error.statusCode = 400;
    throw error;
  }

  const previousDetails = {
    status: interview.status,
    scheduledAt: interview.scheduledAt,
    duration: interview.duration,
    timezone: interview.timezone,
  };

  const cancelledAt = new Date();

  interview.status = "CANCELLED";
  interview.cancellationReason = reason;
  interview.cancelledBy = new mongoose.Types.ObjectId(cancelledBy);
  interview.cancelledAt = cancelledAt;

  const updatedDetails = {
    status: "CANCELLED",
    cancellationReason: reason,
    cancelledBy,
    cancelledAt,
  };

  if (!Array.isArray(interview.history)) interview.history = [];
  interview.history.push({
    action: "CANCELLED",
    changedBy: new mongoose.Types.ObjectId(cancelledBy),
    changedByName: cancelledByName,
    changedAt: cancelledAt,
    previousDetails,
    updatedDetails,
    reason,
    changes: {
      status: { from: previousDetails.status, to: "CANCELLED" },
      cancellationReason: reason,
    },
    note: `Interview cancelled: ${reason}`,
  });

  await interview.save();

  // Async cancellation notification emails
  (async () => {
    try {
      const company = await Company.findById(companyId).select("name").lean();
      const companyName = company ? company.name : "Interviqo Partner";
      const jobTitle = interview.jobId?.title || "Position";

      if (interview.candidateId) {
        createInAppNotification({
          recipient: interview.candidateId._id,
          companyId,
          type: "INTERVIEW_CANCELLED",
          title: `Interview Cancelled: ${interview.title}`,
          message: `Your interview session for ${jobTitle} has been cancelled. Reason: ${reason}`,
          interviewId: interview._id,
          jobId: interview.jobId?._id,
          applicationId: interview.applicationId,
          metadata: {
            scheduledAt: interview.scheduledAt,
            cancellationReason: reason,
          },
        });

        if (interview.candidateId.email) {
          await sendInterviewCancelledEmail({
            email: interview.candidateId.email,
            recipientName:
              `${interview.candidateId.firstName || ""} ${interview.candidateId.lastName || ""}`.trim() ||
              "Candidate",
            isCandidate: true,
            companyName,
            jobTitle,
            interviewTitle: interview.title,
            scheduledAt: interview.scheduledAt,
            timezone: interview.timezone,
            cancellationReason: reason,
          });
        }
      }

      for (const inv of interview.interviewers || []) {
        if (inv) {
          createInAppNotification({
            recipient: inv._id,
            companyId,
            type: "INTERVIEW_CANCELLED",
            title: `Interview Cancelled: ${interview.title}`,
            message: `The interview session for ${jobTitle} has been cancelled and your time slot has been released. Reason: ${reason}`,
            interviewId: interview._id,
            jobId: interview.jobId?._id,
            applicationId: interview.applicationId,
            metadata: {
              scheduledAt: interview.scheduledAt,
              cancellationReason: reason,
            },
          });

          if (inv.email) {
            await sendInterviewCancelledEmail({
              email: inv.email,
              recipientName: `${inv.firstName || ""} ${inv.lastName || ""}`.trim() || "Interviewer",
              isCandidate: false,
              companyName,
              jobTitle,
              interviewTitle: interview.title,
              scheduledAt: interview.scheduledAt,
              timezone: interview.timezone,
              cancellationReason: reason,
            });
          }
        }
      }

      // In-app alert for canceller (Recruiter or Company Admin)
      if (cancelledBy && isValidObjectId(cancelledBy)) {
        const candidateName =
          `${interview.candidateId?.firstName || ""} ${interview.candidateId?.lastName || ""}`.trim() || "Candidate";
        createInAppNotification({
          recipient: cancelledBy,
          companyId,
          type: "INTERVIEW_CANCELLED",
          title: `Interview Cancelled: ${interview.title}`,
          message: `Interview with ${candidateName} for ${jobTitle} has been cancelled. Reason: ${reason}`,
          interviewId: interview._id,
          jobId: interview.jobId?._id,
          applicationId: interview.applicationId,
          metadata: {
            scheduledAt: interview.scheduledAt,
            cancellationReason: reason,
          },
        });
      }
    } catch (err) {
      console.error("Non-fatal: Failed to send cancellation notification emails:", err.message);
    }
  })();

  // Real-Time Dashboard Events (Company, Candidate, Interviewers)
  try {
    const { emitToCompany, emitToUser } = require("../socket/interviewSocket");
    const cancelPayload = {
      interviewId: interview._id,
      title: interview.title,
      roundName: interview.roundName,
      status: "CANCELLED",
      candidateId: interview.candidateId?._id || interview.candidateId,
      companyId,
    };
    emitToCompany(companyId, "interview:cancelled", cancelPayload);
    emitToCompany(companyId, "dashboard:interview_cancelled", cancelPayload);
    if (cancelPayload.candidateId) {
      emitToUser(cancelPayload.candidateId, "interview:cancelled", cancelPayload);
      emitToUser(cancelPayload.candidateId, "dashboard:interview_cancelled", cancelPayload);
    }
    if (Array.isArray(interview.interviewers)) {
      interview.interviewers.forEach((inv) => {
        const invId = inv._id || inv;
        emitToUser(invId, "interview:cancelled", cancelPayload);
        emitToUser(invId, "dashboard:interview_cancelled", cancelPayload);
      });
    }
  } catch (sockErr) {
    console.error("Non-fatal socket emission error in cancelInterview:", sockErr.message);
  }

  return await Interview.findById(interview._id)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills")
    .populate("createdBy", "firstName lastName email role")
    .lean();
};

/**
 * Retrieve immutable audit history for an interview (newest first)
 */
const getInterviewHistory = async ({ interviewId, companyId }) => {
  if (!isValidObjectId(interviewId)) {
    const error = new Error("Invalid interview ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findOne({
    _id: interviewId,
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("history.changedBy", "firstName lastName email role")
    .lean();

  if (!interview) {
    const error = new Error("Interview not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  // Sort history chronologically newest first
  const historyList = (interview.history || []).sort(
    (a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime()
  );

  return {
    interviewId: interview._id,
    title: interview.title,
    status: interview.status,
    scheduledAt: interview.scheduledAt,
    duration: interview.duration,
    timezone: interview.timezone,
    cancellationReason: interview.cancellationReason || null,
    cancelledAt: interview.cancelledAt || null,
    candidate: interview.candidateId,
    job: interview.jobId,
    totalHistoryEntries: historyList.length,
    history: historyList,
  };
};

/**
 * GET /api/interviews/overview
 * Company-wide interview metrics, upcoming sessions, and recent activity
 */
const getCompanyInterviewsOverview = async ({ companyId }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const now = new Date();
  const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const [statsAggregation, upcoming24hCount, upcomingInterviews, recentInterviews] = await Promise.all([
    Interview.aggregate([
      { $match: { companyId: new mongoose.Types.ObjectId(companyId) } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Interview.countDocuments({
      companyId: new mongoose.Types.ObjectId(companyId),
      scheduledAt: { $gte: now, $lte: next24h },
      status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
    }),
    Interview.find({
      companyId: new mongoose.Types.ObjectId(companyId),
      scheduledAt: { $gte: now },
      status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
    })
      .populate("candidateId", "firstName lastName email phone")
      .populate("jobId", "title department workplaceType location")
      .populate("interviewers", "firstName lastName email phone skills")
      .populate("createdBy", "firstName lastName email role")
      .sort({ scheduledAt: 1 })
      .limit(5)
      .lean(),
    Interview.find({
      companyId: new mongoose.Types.ObjectId(companyId),
    })
      .populate("candidateId", "firstName lastName email phone")
      .populate("jobId", "title department workplaceType location")
      .populate("interviewers", "firstName lastName email phone skills")
      .populate("createdBy", "firstName lastName email role")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const stats = {
    total: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
    upcoming24h: upcoming24hCount,
  };

  statsAggregation.forEach((item) => {
    stats.total += item.count;
    if (item._id === "SCHEDULED") stats.scheduled = item.count;
    else if (item._id === "IN_PROGRESS") stats.inProgress = item.count;
    else if (item._id === "COMPLETED") stats.completed = item.count;
    else if (item._id === "CANCELLED") stats.cancelled = item.count;
  });

  return {
    stats,
    upcomingInterviews,
    recentInterviews,
  };
};

/**
 * GET /api/interviews/calendar
 * Fetch company interviews formatted for calendar view across a date range
 */
const getCompanyInterviewsCalendar = async ({
  companyId,
  month = null,
  year = null,
  from = null,
  to = null,
  interviewerId = null,
  jobId = null,
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  let startDate;
  let endDate;

  if (from && to) {
    startDate = new Date(from);
    endDate = new Date(to);
  } else if (month && year) {
    const y = parseInt(year, 10);
    const m = parseInt(month, 10) - 1; // 0-indexed in JS Date
    startDate = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
    endDate = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
  } else {
    // Default to current month
    const now = new Date();
    startDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0));
    endDate = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999));
  }

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    const error = new Error("Invalid calendar date range");
    error.statusCode = 400;
    throw error;
  }

  const query = {
    companyId: new mongoose.Types.ObjectId(companyId),
    scheduledAt: { $gte: startDate, $lte: endDate },
  };

  if (isValidObjectId(interviewerId)) {
    query.interviewers = new mongoose.Types.ObjectId(interviewerId);
  }

  if (isValidObjectId(jobId)) {
    query.jobId = new mongoose.Types.ObjectId(jobId);
  }

  const interviews = await Interview.find(query)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills")
    .populate("createdBy", "firstName lastName email role")
    .sort({ scheduledAt: 1 })
    .lean();

  // Group events by day key 'YYYY-MM-DD'
  const groupedByDate = {};
  for (const item of interviews) {
    const dateKey = new Date(item.scheduledAt).toISOString().split("T")[0];
    if (!groupedByDate[dateKey]) {
      groupedByDate[dateKey] = [];
    }
    groupedByDate[dateKey].push(item);
  }

  return {
    range: {
      from: startDate.toISOString(),
      to: endDate.toISOString(),
    },
    totalEvents: interviews.length,
    events: interviews,
    groupedByDate,
  };
};

/**
 * Fetch interviews strictly scoped to the logged-in interviewer
 */
const getInterviewerInterviews = async ({
  interviewerId,
  companyId,
  timeframe = "all", // "upcoming" | "past" | "all"
  status = "ALL",
  page = 1,
  limit = 10,
}) => {
  if (!isValidObjectId(interviewerId)) {
    const error = new Error("Invalid interviewer ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const query = {
    companyId: new mongoose.Types.ObjectId(companyId),
    interviewers: new mongoose.Types.ObjectId(interviewerId),
  };

  if (status && status !== "ALL") {
    query.status = status;
  }

  const now = new Date();
  const activeCutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000); // 4h window for ongoing/delayed sessions
  let sort = { scheduledAt: 1 };

  if (timeframe === "upcoming") {
    query.$or = [
      { status: "IN_PROGRESS" },
      {
        status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
        scheduledAt: { $gte: activeCutoff },
      },
    ];
    sort = { scheduledAt: 1 };
  } else if (timeframe === "past") {
    query.$or = [
      { status: { $in: ["COMPLETED", "CANCELLED"] } },
      {
        status: "SCHEDULED",
        scheduledAt: { $lt: activeCutoff },
      },
    ];
    sort = { scheduledAt: -1 };
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [interviews, total, scheduledCount, inProgressCount, completedCount, cancelledCount] =
    await Promise.all([
      Interview.find(query)
        .populate("candidateId", "firstName lastName email phone")
        .populate("jobId", "title department workplaceType location")
        .populate("interviewers", "firstName lastName email phone skills")
        .populate("createdBy", "firstName lastName email role")
        .sort(sort)
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Interview.countDocuments(query),
      Interview.countDocuments({
        companyId: new mongoose.Types.ObjectId(companyId),
        interviewers: new mongoose.Types.ObjectId(interviewerId),
        status: "SCHEDULED",
      }),
      Interview.countDocuments({
        companyId: new mongoose.Types.ObjectId(companyId),
        interviewers: new mongoose.Types.ObjectId(interviewerId),
        status: "IN_PROGRESS",
      }),
      Interview.countDocuments({
        companyId: new mongoose.Types.ObjectId(companyId),
        interviewers: new mongoose.Types.ObjectId(interviewerId),
        status: "COMPLETED",
      }),
      Interview.countDocuments({
        companyId: new mongoose.Types.ObjectId(companyId),
        interviewers: new mongoose.Types.ObjectId(interviewerId),
        status: "CANCELLED",
      }),
    ]);

  return {
    interviews,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
    stats: {
      totalAssigned: scheduledCount + inProgressCount + completedCount + cancelledCount,
      scheduled: scheduledCount,
      inProgress: inProgressCount,
      completed: completedCount,
      cancelled: cancelledCount,
    },
  };
};

/**
 * Fetch interviews strictly scoped to the logged-in candidate
 */
const getCandidateInterviews = async ({
  candidateId,
  timeframe = "all", // "upcoming" | "past" | "all"
  status = "ALL",
  page = 1,
  limit = 10,
}) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const query = {
    candidateId: new mongoose.Types.ObjectId(candidateId),
  };

  if (status && status !== "ALL") {
    query.status = status;
  }

  const now = new Date();
  const activeCutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000); // 4h window for ongoing/delayed sessions
  let sort = { scheduledAt: 1 };

  if (timeframe === "upcoming") {
    query.$or = [
      { status: "IN_PROGRESS" },
      {
        status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
        scheduledAt: { $gte: activeCutoff },
      },
    ];
    sort = { scheduledAt: 1 };
  } else if (timeframe === "past") {
    query.$or = [
      { status: { $in: ["COMPLETED", "CANCELLED"] } },
      {
        status: "SCHEDULED",
        scheduledAt: { $lt: activeCutoff },
      },
    ];
    sort = { scheduledAt: -1 };
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [interviews, total, scheduledCount, inProgressCount, completedCount, cancelledCount] =
    await Promise.all([
      Interview.find(query)
        .populate("jobId", "title department workplaceType location")
        .populate("companyId", "name logo email website")
        .populate("interviewers", "firstName lastName email headline")
        .sort(sort)
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Interview.countDocuments(query),
      Interview.countDocuments({
        candidateId: new mongoose.Types.ObjectId(candidateId),
        status: "SCHEDULED",
      }),
      Interview.countDocuments({
        candidateId: new mongoose.Types.ObjectId(candidateId),
        status: "IN_PROGRESS",
      }),
      Interview.countDocuments({
        candidateId: new mongoose.Types.ObjectId(candidateId),
        status: "COMPLETED",
      }),
      Interview.countDocuments({
        candidateId: new mongoose.Types.ObjectId(candidateId),
        status: "CANCELLED",
      }),
    ]);

  return {
    interviews,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
    stats: {
      totalRounds: scheduledCount + inProgressCount + completedCount + cancelledCount,
      scheduled: scheduledCount,
      inProgress: inProgressCount,
      completed: completedCount,
      cancelled: cancelledCount,
    },
  };
};

module.exports = {
  scheduleInterview,
  getCompanyInterviews,
  getInterviewById,
  updateInterview,
  getEligibleApplicationsForInterview,
  rescheduleInterview,
  cancelInterview,
  getInterviewHistory,
  getCompanyInterviewsOverview,
  getCompanyInterviewsCalendar,
  getInterviewerInterviews,
  getCandidateInterviews,
};
