const mongoose = require("mongoose");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const User = require("../models/User");
const Notification = require("../models/Notification");

/**
 * Helper to validate Mongo ObjectId
 */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Safe start-of-day in UTC
 */
const startOfDayUTC = (date) => {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

/**
 * Safe end-of-day in UTC
 */
const endOfDayUTC = (date) => {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
};

/**
 * Format Date to YYYY-MM-DD
 */
const formatDateKey = (date) => {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Build continuous zero-filled calendar array between start and end dates
 */
const buildContinuousDateMap = (startDate, endDate, template) => {
  const map = new Map();
  const current = new Date(startDate);
  const end = new Date(endDate);

  while (current <= end) {
    const key = formatDateKey(current);
    map.set(key, { date: key, ...template });
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return map;
};

/**
 * Calculate profile completion percentage based on actual fields in User model
 * Total: 100%
 * - Basic Info (25%): firstName (5%), lastName (5%), email (5%), phone (5%), location (5%)
 * - Headline & Summary (15%): headline (8%), summary (7%)
 * - Skills (15%): >=3 skills (15%), 1-2 skills (7%)
 * - Work Experience (15%): >=1 entry (15%)
 * - Education (15%): >=1 entry (15%)
 * - Resume (15%): resume.url uploaded (15%)
 */
const computeProfileCompletion = (user) => {
  if (!user) {
    return {
      percentage: 0,
      breakdown: {},
      missingFields: ["Profile data unavailable"],
      nextAction: "Complete your profile",
    };
  }

  let score = 0;
  const missing = [];

  // 1. Basic Info (25%)
  const hasFirstName = Boolean(user.firstName?.trim());
  const hasLastName = Boolean(user.lastName?.trim());
  const hasEmail = Boolean(user.email?.trim());
  const hasPhone = Boolean(user.phone?.trim());
  const hasLocation = Boolean(user.location?.trim());

  if (hasFirstName) score += 5; else missing.push("First Name");
  if (hasLastName) score += 5; else missing.push("Last Name");
  if (hasEmail) score += 5; else missing.push("Email");
  if (hasPhone) score += 5; else missing.push("Phone Number");
  if (hasLocation) score += 5; else missing.push("Location / City");

  // 2. Headline & Summary (15%)
  const hasHeadline = Boolean(user.headline?.trim());
  const hasSummary = Boolean(user.summary?.trim());

  if (hasHeadline) score += 8; else missing.push("Professional Headline");
  if (hasSummary) score += 7; else missing.push("Summary / Bio");

  // 3. Skills (15%)
  const skillsCount = Array.isArray(user.skills) ? user.skills.length : 0;
  if (skillsCount >= 3) {
    score += 15;
  } else if (skillsCount > 0) {
    score += 7;
    missing.push("Add at least 3 skills");
  } else {
    missing.push("Key Skills");
  }

  // 4. Experience (15%)
  const expCount = Array.isArray(user.experience) ? user.experience.length : 0;
  if (expCount >= 1) {
    score += 15;
  } else {
    missing.push("Work Experience");
  }

  // 5. Education (15%)
  const eduCount = Array.isArray(user.education) ? user.education.length : 0;
  if (eduCount >= 1) {
    score += 15;
  } else {
    missing.push("Education History");
  }

  // 6. Resume (15%)
  const hasResume = Boolean(user.resume?.url?.trim());
  if (hasResume) {
    score += 15;
  } else {
    missing.push("Resume / CV");
  }

  let nextAction = "Profile complete!";
  if (!hasResume) {
    nextAction = "Upload your resume to apply faster to jobs";
  } else if (skillsCount < 3) {
    nextAction = "Add more relevant skills to stand out to recruiters";
  } else if (expCount === 0) {
    nextAction = "Add your past work experience or internships";
  } else if (!hasHeadline) {
    nextAction = "Add a compelling professional headline";
  } else if (missing.length > 0) {
    nextAction = `Add your ${missing[0]} to complete your profile`;
  }

  return {
    percentage: Math.min(100, Math.max(0, score)),
    breakdown: {
      basicInfo: {
        completed: hasFirstName && hasLastName && hasEmail && hasPhone && hasLocation,
        score: (hasFirstName ? 5 : 0) + (hasLastName ? 5 : 0) + (hasEmail ? 5 : 0) + (hasPhone ? 5 : 0) + (hasLocation ? 5 : 0),
        max: 25,
      },
      headlineSummary: {
        completed: hasHeadline && hasSummary,
        score: (hasHeadline ? 8 : 0) + (hasSummary ? 7 : 0),
        max: 15,
      },
      skills: {
        completed: skillsCount >= 3,
        count: skillsCount,
        score: skillsCount >= 3 ? 15 : skillsCount > 0 ? 7 : 0,
        max: 15,
      },
      experience: {
        completed: expCount >= 1,
        count: expCount,
        score: expCount >= 1 ? 15 : 0,
        max: 15,
      },
      education: {
        completed: eduCount >= 1,
        count: eduCount,
        score: eduCount >= 1 ? 15 : 0,
        max: 15,
      },
      resume: {
        completed: hasResume,
        score: hasResume ? 15 : 0,
        max: 15,
        url: user.resume?.url || null,
        originalName: user.resume?.originalName || null,
        uploadedAt: user.resume?.uploadedAt || null,
      },
    },
    missingFields: missing,
    nextAction,
  };
};

/**
 * 1. GET CANDIDATE DASHBOARD OVERVIEW
 * Aggregate statistics for the authenticated candidate
 */
const getCandidateOverview = async ({ candidateId }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const candidateObjId = new mongoose.Types.ObjectId(candidateId);
  const now = new Date();
  const activeCutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000); // 4 hour buffer for active interviews

  const [
    userDoc,
    applicationStatusAgg,
    upcomingInterviewsCount,
    completedInterviewsCount,
    cancelledInterviewsCount,
  ] = await Promise.all([
    User.findById(candidateObjId)
      .select("firstName lastName email phone location headline summary skills experience education resume profileImage role")
      .lean(),

    Application.aggregate([
      { $match: { candidateId: candidateObjId } },
      { $group: { _id: "$applicationStatus", count: { $sum: 1 } } },
    ]),

    Interview.countDocuments({
      candidateId: candidateObjId,
      $or: [
        { status: "IN_PROGRESS" },
        {
          status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
          scheduledAt: { $gte: activeCutoff },
        },
      ],
    }),

    Interview.countDocuments({
      candidateId: candidateObjId,
      status: "COMPLETED",
    }),

    Interview.countDocuments({
      candidateId: candidateObjId,
      status: "CANCELLED",
    }),
  ]);

  if (!userDoc) {
    const error = new Error("Candidate user record not found");
    error.statusCode = 404;
    throw error;
  }

  // Parse application status map
  const statusCounts = {
    APPLIED: 0,
    UNDER_REVIEW: 0,
    SHORTLISTED: 0,
    INTERVIEW: 0,
    INTERVIEW_SCHEDULED: 0,
    SELECTED: 0,
    OFFERED: 0,
    HIRED: 0,
    REJECTED: 0,
    WITHDRAWN: 0,
  };

  let totalApplications = 0;
  applicationStatusAgg.forEach((item) => {
    if (statusCounts[item._id] !== undefined) {
      statusCounts[item._id] = item.count;
    }
    totalApplications += item.count;
  });

  const interviewStageCount = (statusCounts.INTERVIEW || 0) + (statusCounts.INTERVIEW_SCHEDULED || 0);
  const selectedCount = (statusCounts.SELECTED || 0) + (statusCounts.OFFERED || 0) + (statusCounts.HIRED || 0);
  const activeApplications = totalApplications - (statusCounts.REJECTED + statusCounts.WITHDRAWN);

  // Compute profile completion
  const profileCompletion = computeProfileCompletion(userDoc);

  // Check pending actions for the candidate
  const pendingActions = [];
  if (profileCompletion.percentage < 80) {
    pendingActions.push({
      type: "PROFILE_INCOMPLETE",
      title: "Profile Incomplete",
      description: profileCompletion.nextAction,
      priority: "HIGH",
      actionUrl: "/candidate/profile",
      actionLabel: "Update Profile",
    });
  }

  if (!userDoc.resume?.url) {
    pendingActions.push({
      type: "RESUME_MISSING",
      title: "Upload Resume",
      description: "Upload your CV to apply to available jobs faster",
      priority: "HIGH",
      actionUrl: "/candidate/profile",
      actionLabel: "Upload Resume",
    });
  }

  if (upcomingInterviewsCount > 0) {
    pendingActions.push({
      type: "UPCOMING_INTERVIEW",
      title: "Interview Ready",
      description: `You have ${upcomingInterviewsCount} upcoming interview round(s) scheduled`,
      priority: "MEDIUM",
      actionUrl: "/candidate/interviews",
      actionLabel: "View Schedule",
    });
  }

  return {
    totalApplications,
    activeApplications,
    pendingApplications: statusCounts.APPLIED,
    underReviewApplications: statusCounts.UNDER_REVIEW,
    shortlistedApplications: statusCounts.SHORTLISTED,
    interviewStageApplications: interviewStageCount,
    selectedApplications: selectedCount,
    rejectedApplications: statusCounts.REJECTED,
    withdrawnApplications: statusCounts.WITHDRAWN,

    // Interviews
    upcomingInterviews: upcomingInterviewsCount,
    completedInterviews: completedInterviewsCount,
    cancelledInterviews: cancelledInterviewsCount,

    // Candidate profile & resume overview
    profileCompletionPercentage: profileCompletion.percentage,
    profileCompletionBreakdown: profileCompletion.breakdown,
    missingProfileFields: profileCompletion.missingFields,
    nextProfileAction: profileCompletion.nextAction,

    hasResume: Boolean(userDoc.resume?.url),
    resume: userDoc.resume || null,

    pendingActions,
    candidate: {
      id: userDoc._id,
      fullName: `${userDoc.firstName || ""} ${userDoc.lastName || ""}`.trim(),
      firstName: userDoc.firstName,
      lastName: userDoc.lastName,
      email: userDoc.email,
      phone: userDoc.phone,
      location: userDoc.location,
      headline: userDoc.headline,
      profileImage: userDoc.profileImage,
    },
  };
};

/**
 * 2. GET CANDIDATE DASHBOARD ANALYTICS
 * Time-series application trends, stage funnel, status distribution, and interview trends
 */
const getCandidateAnalytics = async ({
  candidateId,
  range = "30d",
  startDate,
  endDate,
}) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const candidateObjId = new mongoose.Types.ObjectId(candidateId);
  const now = new Date();
  let filterStart;
  let filterEnd = endOfDayUTC(now);

  if (range === "custom") {
    if (!startDate || !endDate) {
      const error = new Error("Both startDate and endDate are required for custom date range");
      error.statusCode = 400;
      throw error;
    }

    filterStart = startOfDayUTC(startDate);
    filterEnd = endOfDayUTC(endDate);

    if (isNaN(filterStart.getTime()) || isNaN(filterEnd.getTime())) {
      const error = new Error("Invalid startDate or endDate format. Use YYYY-MM-DD");
      error.statusCode = 400;
      throw error;
    }

    if (filterStart > filterEnd) {
      const error = new Error("startDate cannot be greater than endDate");
      error.statusCode = 400;
      throw error;
    }
  } else if (range === "7d") {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - 6);
    filterStart = startOfDayUTC(d);
  } else if (range === "90d") {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - 89);
    filterStart = startOfDayUTC(d);
  } else {
    // default 30d
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - 29);
    filterStart = startOfDayUTC(d);
  }

  // 1. Daily Application Trends in Range
  const appDailyAgg = await Application.aggregate([
    {
      $match: {
        candidateId: candidateObjId,
        appliedAt: { $gte: filterStart, $lte: filterEnd },
      },
    },
    {
      $project: {
        date: { $dateToString: { format: "%Y-%m-%d", date: "$appliedAt" } },
        status: "$applicationStatus",
      },
    },
    {
      $group: {
        _id: { date: "$date", status: "$status" },
        count: { $sum: 1 },
      },
    },
  ]);

  // 2. Application Status Distribution (all candidate applications or in date range)
  const statusAgg = await Application.aggregate([
    { $match: { candidateId: candidateObjId } },
    { $group: { _id: "$applicationStatus", count: { $sum: 1 } } },
  ]);

  // 3. Daily Interview Trends in Range
  const interviewDailyAgg = await Interview.aggregate([
    {
      $match: {
        candidateId: candidateObjId,
        scheduledAt: { $gte: filterStart, $lte: filterEnd },
      },
    },
    {
      $project: {
        date: { $dateToString: { format: "%Y-%m-%d", date: "$scheduledAt" } },
        status: 1,
      },
    },
    {
      $group: {
        _id: { date: "$date", status: "$status" },
        count: { $sum: 1 },
      },
    },
  ]);

  // Build continuous time series for applications
  const appDateMap = buildContinuousDateMap(filterStart, filterEnd, {
    submitted: 0,
    underReview: 0,
    shortlisted: 0,
    interview: 0,
    selected: 0,
    rejected: 0,
    total: 0,
  });

  appDailyAgg.forEach((item) => {
    const dateKey = item._id.date;
    const status = item._id.status;
    const count = item.count;

    if (appDateMap.has(dateKey)) {
      const entry = appDateMap.get(dateKey);
      entry.total += count;

      if (status === "APPLIED") entry.submitted += count;
      else if (status === "UNDER_REVIEW") entry.underReview += count;
      else if (status === "SHORTLISTED") entry.shortlisted += count;
      else if (status === "INTERVIEW" || status === "INTERVIEW_SCHEDULED") entry.interview += count;
      else if (status === "SELECTED" || status === "OFFERED" || status === "HIRED") entry.selected += count;
      else if (status === "REJECTED") entry.rejected += count;
    }
  });

  const applicationTrends = Array.from(appDateMap.values());

  // Build continuous time series for interviews
  const interviewDateMap = buildContinuousDateMap(filterStart, filterEnd, {
    scheduled: 0,
    completed: 0,
    cancelled: 0,
    total: 0,
  });

  interviewDailyAgg.forEach((item) => {
    const dateKey = item._id.date;
    const status = item._id.status;
    const count = item.count;

    if (interviewDateMap.has(dateKey)) {
      const entry = interviewDateMap.get(dateKey);
      entry.total += count;

      if (status === "SCHEDULED" || status === "IN_PROGRESS") entry.scheduled += count;
      else if (status === "COMPLETED") entry.completed += count;
      else if (status === "CANCELLED") entry.cancelled += count;
    }
  });

  const interviewTrends = Array.from(interviewDateMap.values());

  // Format status distribution
  const allStatuses = [
    { key: "APPLIED", label: "Applied" },
    { key: "UNDER_REVIEW", label: "Under Review" },
    { key: "SHORTLISTED", label: "Shortlisted" },
    { key: "INTERVIEW", label: "Interview Scheduled" },
    { key: "SELECTED", label: "Selected / Offered" },
    { key: "REJECTED", label: "Rejected" },
    { key: "WITHDRAWN", label: "Withdrawn" },
  ];

  const statusCountMap = new Map();
  let totalAppsCount = 0;

  statusAgg.forEach((s) => {
    let key = s._id;
    if (key === "INTERVIEW_SCHEDULED") key = "INTERVIEW";
    if (key === "OFFERED" || key === "HIRED") key = "SELECTED";

    statusCountMap.set(key, (statusCountMap.get(key) || 0) + s.count);
    totalAppsCount += s.count;
  });

  const statusDistribution = allStatuses.map((s) => {
    const count = statusCountMap.get(s.key) || 0;
    const percentage = totalAppsCount > 0 ? Number(((count / totalAppsCount) * 100).toFixed(1)) : 0;
    return {
      status: s.key,
      label: s.label,
      count,
      percentage,
    };
  });

  // Recruitment stage progression funnel
  const funnel = [
    { stage: "Applied", count: totalAppsCount },
    {
      stage: "Under Review",
      count:
        (statusCountMap.get("UNDER_REVIEW") || 0) +
        (statusCountMap.get("SHORTLISTED") || 0) +
        (statusCountMap.get("INTERVIEW") || 0) +
        (statusCountMap.get("SELECTED") || 0),
    },
    {
      stage: "Shortlisted",
      count:
        (statusCountMap.get("SHORTLISTED") || 0) +
        (statusCountMap.get("INTERVIEW") || 0) +
        (statusCountMap.get("SELECTED") || 0),
    },
    {
      stage: "Interview Round",
      count: (statusCountMap.get("INTERVIEW") || 0) + (statusCountMap.get("SELECTED") || 0),
    },
    {
      stage: "Selected / Offered",
      count: statusCountMap.get("SELECTED") || 0,
    },
  ];

  // Summary counts in range
  const totalApplicationsInRange = applicationTrends.reduce((acc, curr) => acc + curr.total, 0);
  const totalInterviewsInRange = interviewTrends.reduce((acc, curr) => acc + curr.total, 0);
  const completedInterviewsInRange = interviewTrends.reduce((acc, curr) => acc + curr.completed, 0);
  const interviewCompletionRate =
    totalInterviewsInRange > 0
      ? Number(((completedInterviewsInRange / totalInterviewsInRange) * 100).toFixed(1))
      : 0;

  return {
    dateRange: {
      range,
      startDate: filterStart.toISOString().split("T")[0],
      endDate: filterEnd.toISOString().split("T")[0],
      days: applicationTrends.length,
    },
    applicationTrends,
    interviewTrends,
    statusDistribution,
    funnel,
    summary: {
      totalApplicationsInRange,
      totalInterviewsInRange,
      completedInterviewsInRange,
      interviewCompletionRate,
    },
  };
};

/**
 * 3. GET CANDIDATE APPLICATIONS (TRACKING LIST)
 * Paginated application list with job info, company info, pipeline stage, and upcoming interview
 */
const getCandidateApplications = async ({
  candidateId,
  page = 1,
  limit = 10,
  status,
  search,
}) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (safePage - 1) * safeLimit;

  const query = {
    candidateId: new mongoose.Types.ObjectId(candidateId),
  };

  if (status && status !== "ALL") {
    query.applicationStatus = status;
  }

  const [rawApplications, total] = await Promise.all([
    Application.find(query)
      .populate("jobId", "title department employmentType workplaceType location status experienceLevel salaryRange")
      .populate("companyId", "name logo industry location website")
      .sort({ appliedAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Application.countDocuments(query),
  ]);

  // Filter by search string if provided (job title or company name)
  let filtered = rawApplications;
  if (search && search.trim()) {
    const term = search.trim().toLowerCase();
    filtered = filtered.filter(
      (app) =>
        app.jobId?.title?.toLowerCase().includes(term) ||
        app.companyId?.name?.toLowerCase().includes(term) ||
        app.jobId?.department?.toLowerCase().includes(term)
    );
  }

  // Fetch related active interviews for these applications
  const appIds = filtered.map((a) => a._id);
  const activeInterviews = await Interview.find({
    applicationId: { $in: appIds },
    candidateId: new mongoose.Types.ObjectId(candidateId),
    status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
  })
    .select("applicationId title scheduledAt duration timezone interviewType meetingLink roomId location status")
    .lean();

  const interviewByAppId = new Map();
  activeInterviews.forEach((iv) => {
    interviewByAppId.set(iv.applicationId.toString(), iv);
  });

  // Format applications with security sanitization (no internal recruiter notes)
  const applications = filtered.map((app) => {
    const upcomingInterview = interviewByAppId.get(app._id.toString()) || null;

    // Public sanitized timeline for candidate
    const safeTimeline = (app.statusHistory || []).map((h) => ({
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedAt: h.changedAt,
      note: h.note || "",
    }));

    // Pipeline stage progress calculation
    const pipelineStages = ["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW", "SELECTED"];
    let currentStageIndex = 0;
    const st = app.applicationStatus;

    if (st === "APPLIED") currentStageIndex = 0;
    else if (st === "UNDER_REVIEW") currentStageIndex = 1;
    else if (st === "SHORTLISTED") currentStageIndex = 2;
    else if (st === "INTERVIEW" || st === "INTERVIEW_SCHEDULED") currentStageIndex = 3;
    else if (st === "SELECTED" || st === "OFFERED" || st === "HIRED") currentStageIndex = 4;
    else if (st === "REJECTED" || st === "WITHDRAWN") currentStageIndex = -1;

    return {
      _id: app._id,
      job: app.jobId
        ? {
            _id: app.jobId._id,
            title: app.jobId.title,
            department: app.jobId.department,
            employmentType: app.jobId.employmentType,
            workplaceType: app.jobId.workplaceType,
            location: app.jobId.location,
            status: app.jobId.status,
          }
        : null,
      company: app.companyId
        ? {
            _id: app.companyId._id,
            name: app.companyId.name,
            logo: app.companyId.logo,
            industry: app.companyId.industry,
            location: app.companyId.location,
          }
        : null,
      applicationStatus: app.applicationStatus,
      appliedAt: app.appliedAt,
      resume: app.resume || null,
      coverLetter: app.coverLetter || "",
      upcomingInterview,
      timeline: safeTimeline,
      pipelineProgress: {
        stages: pipelineStages,
        currentStageIndex,
        isTerminal: st === "REJECTED" || st === "WITHDRAWN" || st === "HIRED",
        isRejected: st === "REJECTED",
        isWithdrawn: st === "WITHDRAWN",
      },
    };
  });

  return {
    applications,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
};

/**
 * 4. GET CANDIDATE UPCOMING INTERVIEWS
 * Returns upcoming interview rounds with time, room link, meeting link, and join eligibility
 */
const getCandidateUpcomingInterviews = async ({
  candidateId,
  page = 1,
  limit = 5,
}) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(20, Math.max(1, parseInt(limit, 10) || 5));
  const skip = (safePage - 1) * safeLimit;

  const now = new Date();
  const activeCutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000);

  const query = {
    candidateId: new mongoose.Types.ObjectId(candidateId),
    $or: [
      { status: "IN_PROGRESS" },
      {
        status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
        scheduledAt: { $gte: activeCutoff },
      },
    ],
  };

  const [interviews, total] = await Promise.all([
    Interview.find(query)
      .populate("jobId", "title department location workplaceType")
      .populate("companyId", "name logo location website")
      .populate("interviewers", "firstName lastName headline")
      .sort({ scheduledAt: 1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Interview.countDocuments(query),
  ]);

  const nowMs = now.getTime();
  const joinWindowMs = 15 * 60 * 1000; // 15 minutes before scheduled start

  const mappedInterviews = interviews.map((iv) => {
    const schedMs = new Date(iv.scheduledAt).getTime();
    const endMs = schedMs + (iv.duration || 45) * 60 * 1000;

    // Candidate can join if session is IN_PROGRESS, or within 15 mins before start up to end time
    const canJoin =
      iv.status === "IN_PROGRESS" ||
      (nowMs >= schedMs - joinWindowMs && nowMs <= endMs);

    return {
      _id: iv._id,
      title: iv.title,
      description: iv.description || "",
      interviewType: iv.interviewType,
      scheduledAt: iv.scheduledAt,
      duration: iv.duration,
      timezone: iv.timezone,
      status: iv.status,
      roomId: iv.roomId || null,
      meetingLink: iv.meetingLink || null,
      location: iv.location || null,
      instructions: iv.instructions || "",
      canJoin,
      roomUrl: iv.roomId ? `/interviews/${iv._id}/room` : null,
      job: iv.jobId
        ? {
            title: iv.jobId.title,
            department: iv.jobId.department,
            workplaceType: iv.jobId.workplaceType,
            location: iv.jobId.location,
          }
        : null,
      company: iv.companyId
        ? {
            name: iv.companyId.name,
            logo: iv.companyId.logo,
            location: iv.companyId.location,
          }
        : null,
      interviewers: (iv.interviewers || []).map((u) => ({
        fullName: `${u.firstName || ""} ${u.lastName || ""}`.trim(),
        headline: u.headline || "",
      })),
    };
  });

  return {
    interviews: mappedInterviews,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
};

/**
 * 5. GET CANDIDATE RECENT ACTIVITIES STREAM
 * Aggregates application submissions, status updates, and notifications
 */
const getCandidateRecentActivities = async ({
  candidateId,
  limit = 10,
  category = "ALL",
}) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const candidateObjId = new mongoose.Types.ObjectId(candidateId);
  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));

  const [applications, notifications, interviews] = await Promise.all([
    Application.find({ candidateId: candidateObjId })
      .populate("jobId", "title")
      .populate("companyId", "name")
      .sort({ appliedAt: -1 })
      .limit(20)
      .lean(),

    Notification.find({ recipient: candidateObjId })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),

    Interview.find({ candidateId: candidateObjId })
      .populate("jobId", "title")
      .populate("companyId", "name")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const activities = [];

  // Application activities
  applications.forEach((app) => {
    const jobTitle = app.jobId?.title || "Role";
    const companyName = app.companyId?.name || "Company";

    // Application submitted
    activities.push({
      id: `app-submit-${app._id}`,
      type: "APPLICATION_SUBMITTED",
      category: "APPLICATIONS",
      title: `Applied to ${jobTitle}`,
      description: `Submitted application to ${companyName}`,
      timestamp: app.appliedAt || app.createdAt,
      status: app.applicationStatus,
      actionUrl: "/candidate/applications",
    });

    // Status changes
    if (Array.isArray(app.statusHistory)) {
      app.statusHistory.forEach((h, idx) => {
        activities.push({
          id: `app-status-${app._id}-${idx}`,
          type: "APPLICATION_STATUS_UPDATED",
          category: "APPLICATIONS",
          title: `Application Status: ${h.toStatus.replace(/_/g, " ")}`,
          description: `${jobTitle} at ${companyName} moved to ${h.toStatus.replace(/_/g, " ")}`,
          timestamp: h.changedAt,
          status: h.toStatus,
          actionUrl: "/candidate/applications",
        });
      });
    }
  });

  // Notification activities
  notifications.forEach((n) => {
    const cat = n.type.startsWith("INTERVIEW") ? "INTERVIEWS" : "APPLICATIONS";
    activities.push({
      id: `notif-${n._id}`,
      type: n.type,
      category: cat,
      title: n.title,
      description: n.message,
      timestamp: n.createdAt,
      status: "NOTIFICATION",
      actionUrl: cat === "INTERVIEWS" ? "/candidate/interviews" : "/candidate/applications",
    });
  });

  // Interview activities
  interviews.forEach((iv) => {
    const jobTitle = iv.jobId?.title || "Interview";
    const companyName = iv.companyId?.name || "Company";

    activities.push({
      id: `iv-create-${iv._id}`,
      type: "INTERVIEW_SCHEDULED",
      category: "INTERVIEWS",
      title: `Interview Scheduled: ${iv.title}`,
      description: `Scheduled with ${companyName} for ${jobTitle} (${iv.interviewType})`,
      timestamp: iv.createdAt,
      status: iv.status,
      actionUrl: "/candidate/interviews",
    });

    if (Array.isArray(iv.history)) {
      iv.history.forEach((h, idx) => {
        if (h.action === "RESCHEDULED" || h.action === "CANCELLED") {
          activities.push({
            id: `iv-hist-${iv._id}-${idx}`,
            type: `INTERVIEW_${h.action}`,
            category: "INTERVIEWS",
            title: `Interview ${h.action.toLowerCase()}: ${iv.title}`,
            description: h.reason || `Interview ${h.action.toLowerCase()} by team`,
            timestamp: h.changedAt,
            status: iv.status,
            actionUrl: "/candidate/interviews",
          });
        }
      });
    }
  });

  // Filter category if specified
  let filteredActivities = activities;
  if (category && category !== "ALL") {
    filteredActivities = activities.filter((a) => a.category === category);
  }

  // Deduplicate and sort descending by timestamp
  const uniqueMap = new Map();
  filteredActivities.forEach((act) => {
    if (!uniqueMap.has(act.id)) {
      uniqueMap.set(act.id, act);
    }
  });

  const sortedActivities = Array.from(uniqueMap.values())
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, safeLimit);

  return sortedActivities;
};

/**
 * 6. GET CANDIDATE PROFILE COMPLETION
 * Real-time calculation of candidate profile completeness
 */
const getCandidateProfileCompletion = async ({ candidateId }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(candidateId)
    .select("firstName lastName email phone location headline summary skills experience education resume profileImage")
    .lean();

  if (!user) {
    const error = new Error("Candidate not found");
    error.statusCode = 404;
    throw error;
  }

  return computeProfileCompletion(user);
};

module.exports = {
  computeProfileCompletion,
  getCandidateOverview,
  getCandidateAnalytics,
  getCandidateApplications,
  getCandidateUpcomingInterviews,
  getCandidateRecentActivities,
  getCandidateProfileCompletion,
};
