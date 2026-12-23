const mongoose = require("mongoose");
const Interview = require("../models/Interview");
const User = require("../models/User");

const isValidObjectId = (id) => id && mongoose.Types.ObjectId.isValid(id);

/**
 * Escape special regex characters for safe MongoDB queries (ReDoS defense)
 */
const escapeRegex = (string) => {
  if (typeof string !== "string") return "";
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * Format a Date object into human-readable string (e.g. "10:30 AM")
 */
const formatTime = (date, timezone = "Asia/Kolkata") => {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(date));
  } catch {
    return new Date(date).toISOString();
  }
};

/**
 * Core Conflict Engine:
 * Detects whether any of the given interviewer IDs have an overlapping interview
 * for the requested time interval [scheduledAt, scheduledAt + duration).
 *
 * Conflict Condition:
 * An existing interview E overlaps with [T_start, T_end) iff:
 * E.scheduledAt < T_end AND E.scheduledAt + E.duration > T_start
 *
 * Exclusions:
 * - Cancelled interviews (status: "CANCELLED") are strictly ignored.
 * - Completed interviews (status: "COMPLETED") are strictly ignored.
 * - Current interview (excludeInterviewId) is ignored to permit editing.
 */
const findInterviewerConflicts = async ({
  interviewerIds = [],
  scheduledAt,
  duration = 45,
  excludeInterviewId = null,
  companyId = null,
}) => {
  if (!interviewerIds || interviewerIds.length === 0) {
    return { hasConflict: false, conflicts: [] };
  }

  const slotStart = new Date(scheduledAt);
  if (isNaN(slotStart.getTime())) {
    const error = new Error("Invalid scheduled date/time for conflict verification");
    error.statusCode = 400;
    throw error;
  }

  const slotDuration = Number(duration) || 45;
  const slotEnd = new Date(slotStart.getTime() + slotDuration * 60 * 1000);

  // Normalize IDs to ObjectIds
  const normalizedIds = interviewerIds
    .filter((id) => isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (normalizedIds.length === 0) {
    return { hasConflict: false, conflicts: [] };
  }

  // Pre-query filter: only consider active scheduled or in-progress interviews
  const filter = {
    interviewers: { $in: normalizedIds },
    status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
    // Starts before requested slot ends
    scheduledAt: { $lt: slotEnd },
  };

  if (excludeInterviewId && isValidObjectId(excludeInterviewId)) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludeInterviewId) };
  }

  if (companyId && isValidObjectId(companyId)) {
    filter.companyId = new mongoose.Types.ObjectId(companyId);
  }

  // Optimize search window: max interview duration is 480 mins (8 hours)
  const windowStart = new Date(slotStart.getTime() - 480 * 60 * 1000);
  filter.scheduledAt.$gte = windowStart;

  const candidateInterviews = await Interview.find(filter)
    .populate("candidateId", "firstName lastName email")
    .populate("jobId", "title")
    .populate("interviewers", "firstName lastName email")
    .lean();

  const conflicts = [];

  for (const existing of candidateInterviews) {
    const existingStart = new Date(existing.scheduledAt);
    const existingDuration = existing.duration || 45;
    const existingEnd = new Date(existingStart.getTime() + existingDuration * 60 * 1000);

    // Exact interval overlap check: E.start < T.end AND E.end > T.start
    if (existingStart < slotEnd && existingEnd > slotStart) {
      // Find which interviewer(s) from our list matched this existing interview
      const existingInterviewerIdStrings = (existing.interviewers || []).map((i) =>
        (i._id || i).toString()
      );

      for (const targetId of normalizedIds) {
        const idStr = targetId.toString();
        if (existingInterviewerIdStrings.includes(idStr)) {
          const matchedUser = (existing.interviewers || []).find(
            (i) => (i._id || i).toString() === idStr
          );
          const interviewerName = matchedUser
            ? `${matchedUser.firstName || ""} ${matchedUser.lastName || ""}`.trim() || matchedUser.email
            : `Interviewer (${idStr})`;

          const candidateName = existing.candidateId
            ? `${existing.candidateId.firstName || ""} ${existing.candidateId.lastName || ""}`.trim() || existing.candidateId.email
            : "Candidate";

          conflicts.push({
            interviewerId: idStr,
            interviewerName,
            interviewerEmail: matchedUser?.email || null,
            conflictingInterview: {
              _id: existing._id,
              title: existing.title,
              status: existing.status,
              scheduledAt: existingStart,
              duration: existingDuration,
              endAt: existingEnd,
              timezone: existing.timezone || "Asia/Kolkata",
              candidateName,
              jobTitle: existing.jobId?.title || "Role",
            },
            message: `Interviewer "${interviewerName}" has a scheduling conflict with interview "${existing.title}" (${formatTime(existingStart)} - ${formatTime(existingEnd)})`,
          });
        }
      }
    }
  }

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
};

/**
 * GET /api/interviewers/available
 * List company interviewers with availability status for a requested slot
 */
const listAvailableInterviewers = async ({
  companyId,
  scheduledAt = null,
  duration = 45,
  search = "",
  excludeInterviewId = null,
  skills = null,
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const query = {
    companyId: new mongoose.Types.ObjectId(companyId),
    role: "INTERVIEWER",
    isActive: true,
  };

  if (search && search.trim().length > 0) {
    const term = escapeRegex(search.trim());
    query.$or = [
      { firstName: { $regex: term, $options: "i" } },
      { lastName: { $regex: term, $options: "i" } },
      { email: { $regex: term, $options: "i" } },
      { skills: { $regex: term, $options: "i" } },
    ];
  }

  if (skills) {
    if (typeof skills === "string" && skills.trim().length > 0) {
      const escapedSkills = escapeRegex(skills.trim());
      query.skills = { $in: [new RegExp(escapedSkills, "i")] };
    } else if (Array.isArray(skills) && skills.length > 0) {
      const regexArr = skills
        .filter((s) => typeof s === "string" && s.trim().length > 0)
        .map((s) => new RegExp(escapeRegex(s.trim()), "i"));
      if (regexArr.length > 0) {
        query.skills = { $in: regexArr };
      }
    }
  }

  const interviewers = await User.find(query)
    .select("_id firstName lastName email phone headline skills profileImage location isActive")
    .sort({ firstName: 1, lastName: 1 })
    .lean();

  // If scheduledAt is provided, evaluate availability & conflicts for each interviewer
  if (scheduledAt) {
    const slotStart = new Date(scheduledAt);
    if (!isNaN(slotStart.getTime())) {
      const interviewerIds = interviewers.map((i) => i._id.toString());
      const { conflicts } = await findInterviewerConflicts({
        interviewerIds,
        scheduledAt: slotStart,
        duration: Number(duration) || 45,
        excludeInterviewId,
        companyId,
      });

      // Build map of interviewerId -> conflicts
      const conflictMap = {};
      for (const c of conflicts) {
        if (!conflictMap[c.interviewerId]) conflictMap[c.interviewerId] = [];
        conflictMap[c.interviewerId].push(c);
      }

      return interviewers.map((u) => {
        const uId = u._id.toString();
        const userConflicts = conflictMap[uId] || [];
        return {
          ...u,
          isAvailable: userConflicts.length === 0,
          conflicts: userConflicts,
          conflictMessage: userConflicts.length > 0 ? userConflicts[0].message : null,
        };
      });
    }
  }

  // If no scheduledAt provided, return all active interviewers marked available
  return interviewers.map((u) => ({
    ...u,
    isAvailable: true,
    conflicts: [],
  }));
};

/**
 * GET /api/interviewers/:interviewerId/availability
 * Check single interviewer availability for a specified time slot
 */
const checkInterviewerAvailability = async ({
  companyId,
  interviewerId,
  scheduledAt = null,
  duration = 45,
  excludeInterviewId = null,
}) => {
  if (!isValidObjectId(companyId) || !isValidObjectId(interviewerId)) {
    const error = new Error("Invalid company or interviewer ID");
    error.statusCode = 400;
    throw error;
  }

  const interviewer = await User.findOne({
    _id: new mongoose.Types.ObjectId(interviewerId),
    companyId: new mongoose.Types.ObjectId(companyId),
    role: "INTERVIEWER",
    isActive: true,
  })
    .select("_id firstName lastName email phone headline skills profileImage isActive")
    .lean();

  if (!interviewer) {
    const error = new Error("Interviewer not found in your organization or is inactive");
    error.statusCode = 404;
    throw error;
  }

  const slotStart = scheduledAt ? new Date(scheduledAt) : new Date();
  if (isNaN(slotStart.getTime())) {
    const error = new Error("Invalid scheduled date format");
    error.statusCode = 400;
    throw error;
  }

  const slotDuration = Number(duration) || 45;
  const slotEnd = new Date(slotStart.getTime() + slotDuration * 60 * 1000);

  const { hasConflict, conflicts } = await findInterviewerConflicts({
    interviewerIds: [interviewerId],
    scheduledAt: slotStart,
    duration: slotDuration,
    excludeInterviewId,
    companyId,
  });

  return {
    interviewer,
    isAvailable: !hasConflict,
    requestedSlot: {
      scheduledAt: slotStart,
      duration: slotDuration,
      endAt: slotEnd,
      timezone: "Asia/Kolkata",
    },
    conflicts,
    message: hasConflict
      ? conflicts[0].message
      : `Interviewer "${interviewer.firstName} ${interviewer.lastName}" is available for the requested slot`,
  };
};

/**
 * GET /api/interviewers/:interviewerId/schedule
 * Fetch assigned interviews / schedule for an interviewer
 */
const getInterviewerSchedule = async ({
  companyId,
  interviewerId,
  from = null,
  to = null,
  status = "ALL",
  page = 1,
  limit = 10,
}) => {
  if (!isValidObjectId(companyId) || !isValidObjectId(interviewerId)) {
    const error = new Error("Invalid company or interviewer ID");
    error.statusCode = 400;
    throw error;
  }

  const interviewer = await User.findOne({
    _id: new mongoose.Types.ObjectId(interviewerId),
    companyId: new mongoose.Types.ObjectId(companyId),
    role: "INTERVIEWER",
  })
    .select("_id firstName lastName email phone headline skills profileImage isActive")
    .lean();

  if (!interviewer) {
    const error = new Error("Interviewer not found in your organization");
    error.statusCode = 404;
    throw error;
  }

  const filter = {
    companyId: new mongoose.Types.ObjectId(companyId),
    interviewers: new mongoose.Types.ObjectId(interviewerId),
  };

  if (status && status !== "ALL") {
    filter.status = status;
  }

  if (from || to) {
    filter.scheduledAt = {};
    if (from) {
      const fromDate = new Date(from);
      if (!isNaN(fromDate.getTime())) filter.scheduledAt.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (!isNaN(toDate.getTime())) filter.scheduledAt.$lte = toDate;
    }
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [interviews, totalInterviews, scheduledCount, inProgressCount, completedCount, cancelledCount] =
    await Promise.all([
      Interview.find(filter)
        .populate("candidateId", "firstName lastName email phone")
        .populate("jobId", "title department workplaceType location")
        .populate("interviewers", "firstName lastName email phone skills")
        .populate("createdBy", "firstName lastName email")
        .sort({ scheduledAt: 1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Interview.countDocuments(filter),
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
    interviewer,
    interviews,
    pagination: {
      total: totalInterviews,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(totalInterviews / safeLimit) || 1,
    },
    stats: {
      total: totalInterviews,
      scheduled: scheduledCount,
      inProgress: inProgressCount,
      completed: completedCount,
      cancelled: cancelledCount,
    },
  };
};

/**
 * POST /api/interviews/:interviewId/interviewers
 * Assign one or multiple interviewers to an interview
 */
const assignInterviewersToInterview = async ({
  companyId,
  interviewId,
  interviewerIds = [],
  updatedBy,
  updatedByName = "Recruiter",
  note = "",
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

  // Prevent modifying completed or cancelled interviews
  if (interview.status === "COMPLETED" || interview.status === "CANCELLED") {
    const error = new Error(`Cannot assign interviewers to a ${interview.status.toLowerCase()} interview`);
    error.statusCode = 400;
    throw error;
  }

  // Normalize input IDs to string array
  const rawIds = Array.isArray(interviewerIds) ? interviewerIds : [interviewerIds];
  const uniqueIds = [...new Set(rawIds.map((id) => id?.toString()).filter(Boolean))];

  if (uniqueIds.length === 0) {
    const error = new Error("At least one interviewer ID must be provided");
    error.statusCode = 400;
    throw error;
  }

  const verifiedInterviewers = [];
  const currentAssignedStr = (interview.interviewers || []).map((id) => id.toString());

  for (const id of uniqueIds) {
    if (!isValidObjectId(id)) {
      const error = new Error(`Invalid interviewer ID format: ${id}`);
      error.statusCode = 400;
      throw error;
    }

    // Verify interviewer exists in company, is active, and has role INTERVIEWER
    const interviewerUser = await User.findOne({
      _id: new mongoose.Types.ObjectId(id),
      companyId: new mongoose.Types.ObjectId(companyId),
      role: "INTERVIEWER",
      isActive: true,
    });

    if (!interviewerUser) {
      const error = new Error(`Interviewer ${id} not found in this company or is inactive`);
      error.statusCode = 404;
      throw error;
    }

    // Prevent duplicate assignment
    if (currentAssignedStr.includes(id)) {
      const error = new Error(
        `Interviewer "${interviewerUser.firstName} ${interviewerUser.lastName}" is already assigned to this interview`
      );
      error.statusCode = 400;
      throw error;
    }

    verifiedInterviewers.push(interviewerUser);
  }

  // Check scheduling conflicts for the interviewers being added
  const { hasConflict, conflicts } = await findInterviewerConflicts({
    interviewerIds: uniqueIds,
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

  // Add new interviewer IDs to interview
  for (const user of verifiedInterviewers) {
    interview.interviewers.push(user._id);
  }

  const interviewerNames = verifiedInterviewers.map((u) => `${u.firstName} ${u.lastName}`);

  if (!Array.isArray(interview.history)) interview.history = [];
  interview.history.push({
    changedBy: new mongoose.Types.ObjectId(updatedBy),
    changedByName,
    changedAt: new Date(),
    changes: {
      action: "INTERVIEWERS_ASSIGNED",
      addedInterviewers: verifiedInterviewers.map((u) => ({
        id: u._id,
        name: `${u.firstName} ${u.lastName}`,
        email: u.email,
      })),
      totalInterviewers: interview.interviewers.length,
    },
    note: note || `Assigned interviewer(s): ${interviewerNames.join(", ")}`,
  });

  await interview.save();

  return await Interview.findById(interview._id)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills")
    .populate("createdBy", "firstName lastName email role")
    .lean();
};

/**
 * DELETE /api/interviews/:interviewId/interviewers/:interviewerId
 * Remove an assigned interviewer from an interview
 */
const removeInterviewerFromInterview = async ({
  companyId,
  interviewId,
  interviewerId,
  updatedBy,
  updatedByName = "Recruiter",
  note = "",
}) => {
  const changedByName = updatedByName;
  if (!isValidObjectId(companyId) || !isValidObjectId(interviewId) || !isValidObjectId(interviewerId)) {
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

  // Prevent modifying completed or cancelled interviews
  if (interview.status === "COMPLETED" || interview.status === "CANCELLED") {
    const error = new Error(`Cannot remove interviewers from a ${interview.status.toLowerCase()} interview`);
    error.statusCode = 400;
    throw error;
  }

  const idStr = interviewerId.toString();
  const index = (interview.interviewers || []).findIndex((id) => id.toString() === idStr);

  if (index === -1) {
    const error = new Error("Interviewer is not assigned to this interview");
    error.statusCode = 400;
    throw error;
  }

  // Pull interviewer name for history note
  const removedUser = await User.findById(interviewerId).select("firstName lastName email").lean();
  const interviewerName = removedUser
    ? `${removedUser.firstName || ""} ${removedUser.lastName || ""}`.trim() || removedUser.email
    : `Interviewer (${idStr})`;

  interview.interviewers.splice(index, 1);

  if (!Array.isArray(interview.history)) interview.history = [];
  interview.history.push({
    changedBy: new mongoose.Types.ObjectId(updatedBy),
    changedByName,
    changedAt: new Date(),
    changes: {
      action: "INTERVIEWER_REMOVED",
      removedInterviewer: {
        id: interviewerId,
        name: interviewerName,
      },
      remainingCount: interview.interviewers.length,
    },
    note: note || `Removed interviewer: ${interviewerName}`,
  });

  await interview.save();

  return await Interview.findById(interview._id)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone skills")
    .populate("createdBy", "firstName lastName email role")
    .lean();
};

module.exports = {
  findInterviewerConflicts,
  listAvailableInterviewers,
  checkInterviewerAvailability,
  getInterviewerSchedule,
  assignInterviewersToInterview,
  removeInterviewerFromInterview,
};
