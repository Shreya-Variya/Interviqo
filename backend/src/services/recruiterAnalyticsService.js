const mongoose = require("mongoose");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const Evaluation = require("../models/Evaluation");
const User = require("../models/User");

/**
 * Helper: Generate continuous array of YYYY-MM-DD date strings
 */
function generateDateRangeArray(startDate, endDate) {
  const dates = [];
  const current = new Date(startDate);
  current.setHours(0, 0, 0, 0);

  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);

  while (current <= end) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, "0");
    const day = String(current.getDate()).padStart(2, "0");
    dates.push(`${year}-${month}-${day}`);
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

/**
 * Helper: Validate and normalize ObjectIds
 */
function validateIds(companyId, recruiterId) {
  if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid or missing company ID");
    error.statusCode = 400;
    throw error;
  }
  if (!recruiterId || !mongoose.Types.ObjectId.isValid(recruiterId)) {
    const error = new Error("Invalid or missing recruiter ID");
    error.statusCode = 400;
    throw error;
  }
  return {
    cId: new mongoose.Types.ObjectId(companyId),
    rId: new mongoose.Types.ObjectId(recruiterId),
  };
}

/**
 * Common calculation for recruitment conversion rates
 */
const calculateConversionRates = (stages, total) => {
  const totalApps = total || 0;
  const applied = stages.applied || 0;
  const underReview = stages.underReview || 0;
  const shortlisted = stages.shortlisted || 0;
  const interview = stages.interview || 0;
  const selected = stages.selected || 0;
  const hired = stages.hired || 0;

  const totalReviewedAndBeyond = underReview + shortlisted + interview + selected + hired;
  const totalShortlistedAndBeyond = shortlisted + interview + selected + hired;
  const totalInterviewAndBeyond = interview + selected + hired;
  const totalHiredAndSelected = selected + hired;

  const appliedToReview = totalApps > 0 ? Number(((totalReviewedAndBeyond / totalApps) * 100).toFixed(1)) : 0;
  const reviewToShortlist = totalReviewedAndBeyond > 0 ? Number(((totalShortlistedAndBeyond / totalReviewedAndBeyond) * 100).toFixed(1)) : 0;
  const shortlistToInterview = totalShortlistedAndBeyond > 0 ? Number(((totalInterviewAndBeyond / totalShortlistedAndBeyond) * 100).toFixed(1)) : 0;
  const interviewToHired = totalInterviewAndBeyond > 0 ? Number(((totalHiredAndSelected / totalInterviewAndBeyond) * 100).toFixed(1)) : 0;
  const overallHireRate = totalApps > 0 ? Number(((totalHiredAndSelected / totalApps) * 100).toFixed(1)) : 0;

  return {
    appliedToReview,
    reviewToShortlist,
    shortlistToInterview,
    interviewToHired,
    overallHireRate,
  };
};

/**
 * Helper: Generate funnel stages array
 */
function buildFunnelStages(stageBreakdown, totalCount, conversionRates) {
  const totalApps = totalCount || 0;
  const underReview = stageBreakdown.underReview || 0;
  const shortlisted = stageBreakdown.shortlisted || 0;
  const interview = stageBreakdown.interview || 0;
  const selected = stageBreakdown.selected || 0;
  const hired = stageBreakdown.hired || 0;

  return [
    {
      stage: "Applied",
      label: "Applications Received",
      count: totalApps,
      percentage: 100,
      dropoffRate: totalApps > 0
        ? Number((((totalApps - (underReview + shortlisted + interview + selected + hired)) / totalApps) * 100).toFixed(1))
        : 0,
      color: "#6366f1",
    },
    {
      stage: "Under Review",
      label: "Screened / In Review",
      count: underReview + shortlisted + interview + selected + hired,
      percentage: totalApps > 0
        ? Number((((underReview + shortlisted + interview + selected + hired) / totalApps) * 100).toFixed(1))
        : 0,
      dropoffRate: conversionRates.reviewToShortlist > 0 ? Number((100 - conversionRates.reviewToShortlist).toFixed(1)) : 0,
      color: "#0ea5e9",
    },
    {
      stage: "Shortlisted",
      label: "Shortlisted for Interview",
      count: shortlisted + interview + selected + hired,
      percentage: totalApps > 0
        ? Number((((shortlisted + interview + selected + hired) / totalApps) * 100).toFixed(1))
        : 0,
      dropoffRate: conversionRates.shortlistToInterview > 0 ? Number((100 - conversionRates.shortlistToInterview).toFixed(1)) : 0,
      color: "#8b5cf6",
    },
    {
      stage: "Interview",
      label: "Interview Process",
      count: interview + selected + hired,
      percentage: totalApps > 0
        ? Number((((interview + selected + hired) / totalApps) * 100).toFixed(1))
        : 0,
      dropoffRate: conversionRates.interviewToHired > 0 ? Number((100 - conversionRates.interviewToHired).toFixed(1)) : 0,
      color: "#f59e0b",
    },
    {
      stage: "Hired",
      label: "Selected / Hired",
      count: selected + hired,
      percentage: totalApps > 0
        ? Number((((selected + hired) / totalApps) * 100).toFixed(1))
        : 0,
      dropoffRate: 0,
      color: "#10b981",
    },
  ];
}

/**
 * 1. Recruiter Dashboard Overview
 * Strictly scoped to authenticated recruiter's company workspace
 */
const getRecruiterOverview = async ({ companyId, recruiterId }) => {
  const { cId, rId } = validateIds(companyId, recruiterId);

  // 1. Fetch all jobs belonging to the recruiter's company
  const recruiterJobs = await Job.find({ companyId: cId })
    .select("_id title status department createdAt publishedAt createdBy")
    .lean();

  const recruiterJobIds = recruiterJobs.map((j) => j._id);

  // Job metrics
  const jobStats = {
    total: recruiterJobs.length,
    active: recruiterJobs.filter((j) => j.status === "PUBLISHED").length,
    published: recruiterJobs.filter((j) => j.status === "PUBLISHED").length,
    draft: recruiterJobs.filter((j) => j.status === "DRAFT").length,
    closed: recruiterJobs.filter((j) => j.status === "CLOSED").length,
    archived: recruiterJobs.filter((j) => j.status === "ARCHIVED").length,
  };

  // 2. Fetch applications in recruiter's company workspace
  let applicationStats = {
    total: 0,
    new: 0,
    applied: 0,
    underReview: 0,
    pending: 0,
    shortlisted: 0,
    interview: 0,
    selected: 0,
    offered: 0,
    hired: 0,
    rejected: 0,
    withdrawn: 0,
    stageBreakdown: {
      applied: 0,
      underReview: 0,
      shortlisted: 0,
      interview: 0,
      selected: 0,
      offered: 0,
      hired: 0,
      rejected: 0,
      withdrawn: 0,
    },
  };

  if (recruiterJobIds.length > 0) {
    const appAgg = await Application.aggregate([
      {
        $match: {
          companyId: cId,
          jobId: { $in: recruiterJobIds },
        },
      },
      {
        $group: {
          _id: "$applicationStatus",
          count: { $sum: 1 },
        },
      },
    ]);

    const counts = {};
    let totalCount = 0;
    appAgg.forEach((item) => {
      counts[item._id] = item.count;
      totalCount += item.count;
    });

    const applied = counts["APPLIED"] || 0;
    const underReview = counts["UNDER_REVIEW"] || 0;
    const shortlisted = counts["SHORTLISTED"] || 0;
    const interview = (counts["INTERVIEW"] || 0) + (counts["INTERVIEW_SCHEDULED"] || 0);
    const selected = counts["SELECTED"] || 0;
    const offered = counts["OFFERED"] || 0;
    const hired = counts["HIRED"] || 0;
    const rejected = counts["REJECTED"] || 0;
    const withdrawn = counts["WITHDRAWN"] || 0;

    applicationStats = {
      total: totalCount,
      new: applied,
      applied,
      underReview,
      pending: applied + underReview,
      shortlisted,
      interview,
      selected,
      offered,
      hired,
      rejected,
      withdrawn,
      stageBreakdown: {
        applied,
        underReview,
        shortlisted,
        interview,
        selected,
        offered,
        hired,
        rejected,
        withdrawn,
      },
    };
  }

  // 3. Interview statistics in recruiter's company workspace
  const interviewScope = { companyId: cId };

  const interviewAgg = await Interview.aggregate([
    { $match: interviewScope },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]);

  const interviewCounts = {
    total: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };

  interviewAgg.forEach((item) => {
    interviewCounts.total += item.count;
    if (item._id === "SCHEDULED") interviewCounts.scheduled = item.count;
    else if (item._id === "IN_PROGRESS") interviewCounts.inProgress = item.count;
    else if (item._id === "COMPLETED") interviewCounts.completed = item.count;
    else if (item._id === "CANCELLED") interviewCounts.cancelled = item.count;
  });

  // 4. Pending interview evaluations
  // Completed interviews in recruiter's company scope without SUBMITTED evaluation
  let pendingEvaluationsCount = 0;
  const completedInterviews = await Interview.find({
    ...interviewScope,
    status: "COMPLETED",
  })
    .select("_id")
    .lean();

  if (completedInterviews.length > 0) {
    const completedIds = completedInterviews.map((i) => i._id);
    const submittedEvals = await Evaluation.find({
      companyId: cId,
      interviewId: { $in: completedIds },
      status: "SUBMITTED",
    }).distinct("interviewId");

    const submittedSet = new Set(submittedEvals.map((id) => id.toString()));
    pendingEvaluationsCount = completedIds.filter(
      (id) => !submittedSet.has(id.toString())
    ).length;
  }

  // 5. Upcoming interviews (next 5)
  const upcomingInterviews = await Interview.find({
    ...interviewScope,
    status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
    scheduledAt: { $gte: new Date(Date.now() - 3600000) },
  })
    .sort({ scheduledAt: 1 })
    .limit(5)
    .populate("candidateId", "firstName lastName email profileImage phone")
    .populate("jobId", "title department location employmentType")
    .populate("interviewers", "firstName lastName email profileImage")
    .lean();

  // 6. Recent activities (latest 10)
  const recentActivitiesResult = await getRecruiterRecentActivities({
    companyId: cId,
    recruiterId: rId,
    limit: 10,
  });

  // 7. Funnel conversion rates
  const conversionRates = calculateConversionRates(
    applicationStats.stageBreakdown,
    applicationStats.total
  );

  const funnel = buildFunnelStages(
    applicationStats.stageBreakdown,
    applicationStats.total,
    conversionRates
  );

  // 8. All-time Job Performance breakdown
  const jobPerformance = [];
  if (recruiterJobs.length > 0) {
    const jobAppAgg = await Application.aggregate([
      {
        $match: {
          companyId: cId,
          jobId: { $in: recruiterJobIds },
        },
      },
      {
        $group: {
          _id: {
            jobId: "$jobId",
            status: "$applicationStatus",
          },
          count: { $sum: 1 },
        },
      },
    ]);

    const jobStatsMap = {};
    recruiterJobs.forEach((j) => {
      jobStatsMap[j._id.toString()] = {
        jobId: j._id,
        title: j.title,
        department: j.department || "General",
        status: j.status,
        createdAt: j.createdAt,
        totalApplicants: 0,
        applied: 0,
        underReview: 0,
        shortlisted: 0,
        interview: 0,
        hired: 0,
        rejected: 0,
      };
    });

    jobAppAgg.forEach((item) => {
      const jId = item._id.jobId?.toString();
      const status = item._id.status;
      if (jobStatsMap[jId]) {
        jobStatsMap[jId].totalApplicants += item.count;
        if (status === "APPLIED") jobStatsMap[jId].applied += item.count;
        else if (status === "UNDER_REVIEW") jobStatsMap[jId].underReview += item.count;
        else if (status === "SHORTLISTED") jobStatsMap[jId].shortlisted += item.count;
        else if (status === "INTERVIEW" || status === "INTERVIEW_SCHEDULED") jobStatsMap[jId].interview += item.count;
        else if (status === "HIRED" || status === "SELECTED" || status === "OFFERED") jobStatsMap[jId].hired += item.count;
        else if (status === "REJECTED") jobStatsMap[jId].rejected += item.count;
      }
    });

    Object.values(jobStatsMap).forEach((jStat) => {
      const hireRate = jStat.totalApplicants > 0
        ? Number(((jStat.hired / jStat.totalApplicants) * 100).toFixed(1))
        : 0;
      jobPerformance.push({
        ...jStat,
        hireRate,
      });
    });

    jobPerformance.sort((a, b) => b.totalApplicants - a.totalApplicants);
  }

  return {
    jobs: jobStats,
    applications: applicationStats,
    interviews: {
      ...interviewCounts,
      pendingEvaluations: pendingEvaluationsCount,
    },
    conversionRates,
    funnel,
    jobPerformance,
    upcomingInterviews,
    recentActivities: recentActivitiesResult.activities,
  };
};

/**
 * 2. Recruiter Recruitment Analytics
 * Comprehensive time-series trends and performance metrics
 */
const getRecruiterAnalytics = async ({
  companyId,
  recruiterId,
  range = "30d",
  startDate,
  endDate,
}) => {
  const { cId, rId } = validateIds(companyId, recruiterId);

  // Date range resolution
  const now = new Date();
  let start = new Date();
  let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const cleanRange = (range || "30d").toLowerCase();
  if (cleanRange === "7d") {
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (cleanRange === "90d") {
    start.setDate(now.getDate() - 89);
    start.setHours(0, 0, 0, 0);
  } else if (cleanRange === "custom") {
    if (!startDate || !endDate) {
      const error = new Error("Both startDate and endDate are required for custom date range");
      error.statusCode = 400;
      throw error;
    }
    start = new Date(startDate);
    end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      const error = new Error("Invalid startDate or endDate format. Please provide valid ISO strings");
      error.statusCode = 400;
      throw error;
    }
    if (start > end) {
      const error = new Error("startDate cannot be greater than endDate");
      error.statusCode = 400;
      throw error;
    }
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else {
    // Default: 30d
    start.setDate(now.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }

  const dateList = generateDateRangeArray(start, end);

  // 1. Get recruiter company jobs
  const recruiterJobs = await Job.find({ companyId: cId })
    .select("_id title department status createdAt publishedAt createdBy")
    .lean();

  const recruiterJobIds = recruiterJobs.map((j) => j._id);
  const interviewScope = { companyId: cId };

  // 2. Application trends over time in range
  const appTrendsMap = new Map();
  dateList.forEach((d) => {
    appTrendsMap.set(d, {
      date: d,
      applied: 0,
      shortlisted: 0,
      hired: 0,
      rejected: 0,
    });
  });

  let applicationStatusCounts = {
    applied: 0,
    underReview: 0,
    shortlisted: 0,
    interview: 0,
    selected: 0,
    hired: 0,
    rejected: 0,
    withdrawn: 0,
  };

  if (recruiterJobIds.length > 0) {
    const appAgg = await Application.aggregate([
      {
        $match: {
          companyId: cId,
          jobId: { $in: recruiterJobIds },
          appliedAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$appliedAt" } },
            status: "$applicationStatus",
          },
          count: { $sum: 1 },
        },
      },
    ]);

    appAgg.forEach((item) => {
      const d = item._id.date;
      const status = item._id.status;
      if (appTrendsMap.has(d)) {
        const point = appTrendsMap.get(d);
        point.applied += item.count;
        if (status === "SHORTLISTED") point.shortlisted += item.count;
        if (status === "HIRED" || status === "SELECTED" || status === "OFFERED") point.hired += item.count;
        if (status === "REJECTED") point.rejected += item.count;
      }

      if (status === "APPLIED") applicationStatusCounts.applied += item.count;
      else if (status === "UNDER_REVIEW") applicationStatusCounts.underReview += item.count;
      else if (status === "SHORTLISTED") applicationStatusCounts.shortlisted += item.count;
      else if (status === "INTERVIEW" || status === "INTERVIEW_SCHEDULED") applicationStatusCounts.interview += item.count;
      else if (status === "SELECTED") applicationStatusCounts.selected += item.count;
      else if (status === "HIRED" || status === "OFFERED") applicationStatusCounts.hired += item.count;
      else if (status === "REJECTED") applicationStatusCounts.rejected += item.count;
      else if (status === "WITHDRAWN") applicationStatusCounts.withdrawn += item.count;
    });
  }

  const applicationTrends = Array.from(appTrendsMap.values());

  // 3. Interview trends over time in range
  const interviewTrendsMap = new Map();
  dateList.forEach((d) => {
    interviewTrendsMap.set(d, {
      date: d,
      scheduled: 0,
      completed: 0,
      cancelled: 0,
    });
  });

  const interviewAgg = await Interview.aggregate([
    {
      $match: {
        ...interviewScope,
        scheduledAt: { $gte: start, $lte: end },
      },
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: "%Y-%m-%d", date: "$scheduledAt" } },
          status: "$status",
        },
        count: { $sum: 1 },
      },
    },
  ]);

  interviewAgg.forEach((item) => {
    const d = item._id.date;
    const status = item._id.status;
    if (interviewTrendsMap.has(d)) {
      const point = interviewTrendsMap.get(d);
      if (status === "SCHEDULED") point.scheduled += item.count;
      else if (status === "COMPLETED") point.completed += item.count;
      else if (status === "CANCELLED") point.cancelled += item.count;
    }
  });

  const interviewTrends = Array.from(interviewTrendsMap.values());

  // 4. Job-wise candidate progress breakdown (All-time or in-range, with all-time fallback)
  const jobPerformance = [];
  if (recruiterJobs.length > 0) {
    const jobAppAgg = await Application.aggregate([
      {
        $match: {
          companyId: cId,
          jobId: { $in: recruiterJobIds },
        },
      },
      {
        $group: {
          _id: {
            jobId: "$jobId",
            status: "$applicationStatus",
          },
          count: { $sum: 1 },
        },
      },
    ]);

    const jobStatsMap = {};
    recruiterJobs.forEach((j) => {
      jobStatsMap[j._id.toString()] = {
        jobId: j._id,
        title: j.title,
        department: j.department || "General",
        status: j.status,
        createdAt: j.createdAt,
        totalApplicants: 0,
        applied: 0,
        underReview: 0,
        shortlisted: 0,
        interview: 0,
        hired: 0,
        rejected: 0,
      };
    });

    jobAppAgg.forEach((item) => {
      const jId = item._id.jobId?.toString();
      const status = item._id.status;
      if (jobStatsMap[jId]) {
        jobStatsMap[jId].totalApplicants += item.count;
        if (status === "APPLIED") jobStatsMap[jId].applied += item.count;
        else if (status === "UNDER_REVIEW") jobStatsMap[jId].underReview += item.count;
        else if (status === "SHORTLISTED") jobStatsMap[jId].shortlisted += item.count;
        else if (status === "INTERVIEW" || status === "INTERVIEW_SCHEDULED") jobStatsMap[jId].interview += item.count;
        else if (status === "HIRED" || status === "SELECTED" || status === "OFFERED") jobStatsMap[jId].hired += item.count;
        else if (status === "REJECTED") jobStatsMap[jId].rejected += item.count;
      }
    });

    Object.values(jobStatsMap).forEach((jStat) => {
      const hireRate = jStat.totalApplicants > 0
        ? Number(((jStat.hired / jStat.totalApplicants) * 100).toFixed(1))
        : 0;
      jobPerformance.push({
        ...jStat,
        hireRate,
      });
    });

    jobPerformance.sort((a, b) => b.totalApplicants - a.totalApplicants);
  }

  // 5. Funnel conversion metrics
  const totalAppsInRange = Object.values(applicationStatusCounts).reduce((a, b) => a + b, 0);
  const conversionRates = calculateConversionRates(applicationStatusCounts, totalAppsInRange);
  const funnel = buildFunnelStages(applicationStatusCounts, totalAppsInRange, conversionRates);

  // 6. Recruiter individual productivity & activity metrics in range
  const jobsCreatedInRange = await Job.countDocuments({
    companyId: cId,
    createdAt: { $gte: start, $lte: end },
  });

  const jobsPublishedInRange = await Job.countDocuments({
    companyId: cId,
    status: "PUBLISHED",
    $or: [
      { publishedAt: { $gte: start, $lte: end } },
      { createdAt: { $gte: start, $lte: end } },
    ],
  });

  const interviewsScheduledInRange = await Interview.countDocuments({
    ...interviewScope,
    scheduledAt: { $gte: start, $lte: end },
  });

  const interviewsCompletedInRange = await Interview.countDocuments({
    ...interviewScope,
    status: "COMPLETED",
    scheduledAt: { $gte: start, $lte: end },
  });

  // Calculate average time to hire (days from application to hired status in range)
  let avgTimeToHireDays = 0;
  if (recruiterJobIds.length > 0) {
    const hiredApps = await Application.find({
      companyId: cId,
      jobId: { $in: recruiterJobIds },
      applicationStatus: { $in: ["HIRED", "SELECTED", "OFFERED"] },
      updatedAt: { $gte: start, $lte: end },
    })
      .select("appliedAt updatedAt")
      .lean();

    if (hiredApps.length > 0) {
      const totalHireTimeMs = hiredApps.reduce((acc, app) => {
        const appDate = new Date(app.appliedAt || app.createdAt);
        const hireDate = new Date(app.updatedAt);
        return acc + Math.max(0, hireDate - appDate);
      }, 0);
      avgTimeToHireDays = Number((totalHireTimeMs / (hiredApps.length * 86400000)).toFixed(1));
    }
  }

  const productivityMetrics = {
    jobsCreated: jobsCreatedInRange,
    jobsPublished: jobsPublishedInRange,
    interviewsScheduled: interviewsScheduledInRange,
    interviewsCompleted: interviewsCompletedInRange,
    candidatesHired: applicationStatusCounts.selected + applicationStatusCounts.hired,
    applicationsScreened: totalAppsInRange - applicationStatusCounts.applied,
    avgTimeToHireDays,
  };

  return {
    dateRange: {
      range: cleanRange,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    },
    applicationTrends,
    interviewTrends,
    applicationStatusCounts,
    funnel,
    conversionRates,
    jobPerformance,
    productivityMetrics,
  };
};

/**
 * 3. Recruiter Upcoming Interviews
 * Paginated list of upcoming interviews within recruiter's company scope
 */
const getRecruiterUpcomingInterviews = async ({
  companyId,
  recruiterId,
  page = 1,
  limit = 10,
}) => {
  const { cId, rId } = validateIds(companyId, recruiterId);

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const interviewScope = { companyId: cId };

  const query = {
    ...interviewScope,
    status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
    scheduledAt: { $gte: new Date(Date.now() - 3600000) },
  };

  const [totalCount, interviews] = await Promise.all([
    Interview.countDocuments(query),
    Interview.find(query)
      .sort({ scheduledAt: 1 })
      .skip(skip)
      .limit(limitNum)
      .populate("candidateId", "firstName lastName email profileImage phone")
      .populate("jobId", "title department location employmentType")
      .populate("interviewers", "firstName lastName email profileImage")
      .lean(),
  ]);

  return {
    interviews,
    pagination: {
      total: totalCount,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(totalCount / limitNum) || 1,
    },
  };
};

/**
 * 4. Recruiter Recent Activities
 * Chronological stream of activities relevant to recruiter's company
 */
const getRecruiterRecentActivities = async ({ companyId, recruiterId, limit = 15 }) => {
  const { cId, rId } = validateIds(companyId, recruiterId);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

  const interviewScope = { companyId: cId };

  const [recentJobs, recentApps, recentInterviews] = await Promise.all([
    Job.find({ companyId: cId })
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .select("title department status createdAt")
      .lean(),

    Application.find({ companyId: cId })
      .sort({ appliedAt: -1, createdAt: -1 })
      .limit(limitNum)
      .populate("jobId", "title")
      .populate("candidateId", "firstName lastName email")
      .select("jobId candidateId applicationStatus appliedAt createdAt statusHistory")
      .lean(),

    Interview.find(interviewScope)
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate("candidateId", "firstName lastName")
      .populate("jobId", "title")
      .select("title interviewType scheduledAt status candidateId jobId createdAt")
      .lean(),
  ]);

  const activities = [];

  recentJobs.forEach((j) => {
    activities.push({
      id: `job-${j._id}`,
      type: "JOB_POSTED",
      category: "JOBS",
      icon: "bi-briefcase-fill",
      iconColor: "#6366f1",
      title: "Job Position Created",
      description: `Job "${j.title}" was created in ${j.department || "General"}.`,
      status: j.status,
      timestamp: j.createdAt,
      metadata: { jobId: j._id },
    });
  });

  recentApps.forEach((a) => {
    const candidateName = a.candidateId
      ? `${a.candidateId.firstName || ""} ${a.candidateId.lastName || ""}`.trim() || a.candidateId.email
      : "A candidate";
    const jobTitle = a.jobId ? a.jobId.title : "Assigned Position";

    activities.push({
      id: `app-${a._id}`,
      type: "APPLICATION_RECEIVED",
      category: "APPLICATIONS",
      icon: "bi-file-earmark-person-fill",
      iconColor: "#0ea5e9",
      title: "New Application Received",
      description: `${candidateName} applied for "${jobTitle}".`,
      status: a.applicationStatus,
      timestamp: a.appliedAt || a.createdAt,
      metadata: { applicationId: a._id, jobId: a.jobId?._id },
    });

    if (a.statusHistory && a.statusHistory.length > 0) {
      const latestStatusChange = a.statusHistory[a.statusHistory.length - 1];
      activities.push({
        id: `status-${a._id}-${latestStatusChange._id || latestStatusChange.changedAt}`,
        type: "STATUS_UPDATE",
        category: "APPLICATIONS",
        icon: "bi-arrow-right-circle-fill",
        iconColor: "#8b5cf6",
        title: "Application Status Updated",
        description: `${candidateName}'s application for "${jobTitle}" moved to ${latestStatusChange.toStatus}.`,
        status: latestStatusChange.toStatus,
        timestamp: latestStatusChange.changedAt || a.updatedAt,
        metadata: { applicationId: a._id, jobId: a.jobId?._id },
      });
    }
  });

  recentInterviews.forEach((i) => {
    const candidateName = i.candidateId
      ? `${i.candidateId.firstName || ""} ${i.candidateId.lastName || ""}`.trim()
      : "Candidate";
    const jobTitle = i.jobId ? i.jobId.title : "Position";

    let iconColor = "#f59e0b";
    let icon = "bi-calendar-event-fill";
    if (i.status === "COMPLETED") {
      iconColor = "#10b981";
      icon = "bi-check-circle-fill";
    } else if (i.status === "CANCELLED") {
      iconColor = "#ef4444";
      icon = "bi-x-circle-fill";
    }

    activities.push({
      id: `interview-${i._id}`,
      type: "INTERVIEW_EVENT",
      category: "INTERVIEWS",
      icon,
      iconColor,
      title: `Interview ${i.status.charAt(0) + i.status.slice(1).toLowerCase()}`,
      description: `${i.title || "Interview"} with ${candidateName} for "${jobTitle}".`,
      status: i.status,
      timestamp: i.createdAt || i.scheduledAt,
      metadata: { interviewId: i._id, scheduledAt: i.scheduledAt },
    });
  });

  // Sort chronologically descending
  activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return {
    activities: activities.slice(0, limitNum),
  };
};

/**
 * 5. Recruiter Recruitment Pipeline Breakdown
 * Stage breakdown and conversion rates, optional jobId filter
 */
const getRecruiterPipeline = async ({ companyId, recruiterId, jobId }) => {
  const { cId, rId } = validateIds(companyId, recruiterId);

  // 1. Get recruiter company jobs
  const recruiterJobs = await Job.find({ companyId: cId })
    .select("_id title department status")
    .lean();

  const recruiterJobIds = recruiterJobs.map((j) => j._id);

  let targetJobIds = recruiterJobIds;
  if (jobId && jobId !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(jobId)) {
      const error = new Error("Invalid job ID");
      error.statusCode = 400;
      throw error;
    }
    // Verify job belongs to recruiter's company
    const hasJob = recruiterJobIds.some((id) => id.toString() === jobId.toString());
    if (!hasJob) {
      const error = new Error("Job not found or unauthorized for this recruiter");
      error.statusCode = 404;
      throw error;
    }
    targetJobIds = [new mongoose.Types.ObjectId(jobId)];
  }

  if (targetJobIds.length === 0) {
    return {
      totalApplications: 0,
      stages: {
        applied: 0,
        underReview: 0,
        shortlisted: 0,
        interview: 0,
        selected: 0,
        offered: 0,
        hired: 0,
        rejected: 0,
        withdrawn: 0,
      },
      conversionRates: {
        appliedToReview: 0,
        reviewToShortlist: 0,
        shortlistToInterview: 0,
        interviewToHired: 0,
        overallHireRate: 0,
      },
      jobs: recruiterJobs,
    };
  }

  const appAgg = await Application.aggregate([
    {
      $match: {
        companyId: cId,
        jobId: { $in: targetJobIds },
      },
    },
    {
      $group: {
        _id: "$applicationStatus",
        count: { $sum: 1 },
      },
    },
  ]);

  const counts = {};
  let totalCount = 0;
  appAgg.forEach((item) => {
    counts[item._id] = item.count;
    totalCount += item.count;
  });

  const stages = {
    applied: counts["APPLIED"] || 0,
    underReview: counts["UNDER_REVIEW"] || 0,
    shortlisted: counts["SHORTLISTED"] || 0,
    interview: (counts["INTERVIEW"] || 0) + (counts["INTERVIEW_SCHEDULED"] || 0),
    selected: counts["SELECTED"] || 0,
    offered: counts["OFFERED"] || 0,
    hired: counts["HIRED"] || 0,
    rejected: counts["REJECTED"] || 0,
    withdrawn: counts["WITHDRAWN"] || 0,
  };

  const conversionRates = calculateConversionRates(stages, totalCount);

  return {
    totalApplications: totalCount,
    stages,
    conversionRates,
    jobs: recruiterJobs,
  };
};

module.exports = {
  getRecruiterOverview,
  getRecruiterAnalytics,
  getRecruiterUpcomingInterviews,
  getRecruiterRecentActivities,
  getRecruiterPipeline,
};
