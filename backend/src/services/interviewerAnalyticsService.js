const mongoose = require("mongoose");
const Interview = require("../models/Interview");
const Evaluation = require("../models/Evaluation");
const Job = require("../models/Job");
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
function validateIds(companyId, interviewerId) {
  if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid or missing company ID");
    error.statusCode = 400;
    throw error;
  }
  if (!interviewerId || !mongoose.Types.ObjectId.isValid(interviewerId)) {
    const error = new Error("Invalid or missing interviewer ID");
    error.statusCode = 400;
    throw error;
  }
  return {
    cId: new mongoose.Types.ObjectId(companyId),
    intvId: new mongoose.Types.ObjectId(interviewerId),
  };
}

/**
 * 1. Interviewer Dashboard Overview
 * Scoped strictly to authenticated interviewer within their company
 */
const getInterviewerOverview = async ({ companyId, interviewerId }) => {
  const { cId, intvId } = validateIds(companyId, interviewerId);

  const baseMatch = {
    companyId: cId,
    interviewers: intvId,
  };

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  // Parallel aggregations for fast performance
  const [
    statusCountsAgg,
    todayCount,
    upcomingCount,
    rescheduledCount,
    submittedEvalsCount,
    submittedEvalInterviewIds,
    completedInterviews,
    todayInterviews,
    upcomingInterviews,
    recentActivitiesResult,
  ] = await Promise.all([
    // 1. Interviews grouped by status
    Interview.aggregate([
      { $match: baseMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),

    // 2. Today's interviews count
    Interview.countDocuments({
      ...baseMatch,
      scheduledAt: { $gte: startOfToday, $lte: endOfToday },
    }),

    // 3. Upcoming interviews count
    Interview.countDocuments({
      ...baseMatch,
      status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledAt: { $gte: new Date(Date.now() - 3600000) },
    }),

    // 4. Rescheduled interviews count (history contains RESCHEDULED action)
    Interview.countDocuments({
      ...baseMatch,
      "history.action": "RESCHEDULED",
    }),

    // 5. Submitted evaluations count by this interviewer
    Evaluation.countDocuments({
      companyId: cId,
      interviewerId: intvId,
      status: "SUBMITTED",
    }),

    // 6. Distinct interview IDs that have submitted evaluations from this interviewer
    Evaluation.find({
      companyId: cId,
      interviewerId: intvId,
      status: "SUBMITTED",
    }).distinct("interviewId"),

    // 7. Completed interviews assigned to this interviewer (for pending eval calc and avg duration)
    Interview.find({
      ...baseMatch,
      status: "COMPLETED",
    })
      .select("_id duration scheduledAt")
      .lean(),

    // 8. Today's interview list (first 5)
    Interview.find({
      ...baseMatch,
      scheduledAt: { $gte: startOfToday, $lte: endOfToday },
    })
      .sort({ scheduledAt: 1 })
      .limit(5)
      .populate("candidateId", "firstName lastName email profileImage phone")
      .populate("jobId", "title department location employmentType")
      .populate("interviewers", "firstName lastName email profileImage")
      .lean(),

    // 9. Upcoming interviews list (first 5)
    Interview.find({
      ...baseMatch,
      status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledAt: { $gte: new Date(Date.now() - 3600000) },
    })
      .sort({ scheduledAt: 1 })
      .limit(5)
      .populate("candidateId", "firstName lastName email profileImage phone")
      .populate("jobId", "title department location employmentType")
      .populate("interviewers", "firstName lastName email profileImage")
      .lean(),

    // 10. Recent activities
    getInterviewerRecentActivities({ companyId: cId, interviewerId: intvId, limit: 10 }),
  ]);

  // Format Status Counts
  const statusCounts = {
    total: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };

  statusCountsAgg.forEach((item) => {
    statusCounts.total += item.count;
    if (item._id === "SCHEDULED") statusCounts.scheduled = item.count;
    else if (item._id === "IN_PROGRESS") statusCounts.inProgress = item.count;
    else if (item._id === "COMPLETED") statusCounts.completed = item.count;
    else if (item._id === "CANCELLED") statusCounts.cancelled = item.count;
  });

  // Calculate Pending Evaluations:
  // Completed interviews where this interviewer has NOT submitted an evaluation
  const submittedSet = new Set(submittedEvalInterviewIds.map((id) => id.toString()));
  const pendingCompletedInterviews = completedInterviews.filter(
    (i) => !submittedSet.has(i._id.toString())
  );
  const pendingEvaluationsCount = pendingCompletedInterviews.length;

  // Calculate Average Interview Duration (minutes) among completed interviews
  let averageDurationMinutes = 0;
  if (completedInterviews.length > 0) {
    const totalDuration = completedInterviews.reduce((acc, curr) => acc + (curr.duration || 45), 0);
    averageDurationMinutes = Math.round(totalDuration / completedInterviews.length);
  }

  // Calculate Evaluation Completion Rate (%)
  const totalCompletedRounds = completedInterviews.length;
  const evaluationCompletionRate =
    totalCompletedRounds > 0
      ? Number(((submittedEvalsCount / totalCompletedRounds) * 100).toFixed(1))
      : 0;

  return {
    interviews: {
      total: statusCounts.total,
      today: todayCount,
      upcoming: upcomingCount,
      completed: statusCounts.completed,
      cancelled: statusCounts.cancelled,
      rescheduled: rescheduledCount,
      inProgress: statusCounts.inProgress,
    },
    evaluations: {
      pending: pendingEvaluationsCount,
      submitted: submittedEvalsCount,
      completionRate: evaluationCompletionRate,
    },
    metrics: {
      averageDurationMinutes,
      completedRoundsCount: totalCompletedRounds,
    },
    todayInterviews,
    upcomingInterviews,
    recentActivities: recentActivitiesResult.activities,
  };
};

/**
 * 2. Interviewer Dashboard Analytics
 * Date-filtered time series, status/type distributions, and performance metrics
 */
const getInterviewerAnalytics = async ({
  companyId,
  interviewerId,
  range = "30d",
  startDate,
  endDate,
}) => {
  const { cId, intvId } = validateIds(companyId, interviewerId);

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

  const baseMatch = {
    companyId: cId,
    interviewers: intvId,
  };

  // 1. Time-series maps initialization (zero-filled continuous daily points)
  const interviewTrendsMap = new Map();
  dateList.forEach((d) => {
    interviewTrendsMap.set(d, {
      date: d,
      scheduled: 0,
      completed: 0,
      cancelled: 0,
    });
  });

  const evaluationTrendsMap = new Map();
  dateList.forEach((d) => {
    evaluationTrendsMap.set(d, {
      date: d,
      submitted: 0,
    });
  });

  // Parallel analytical aggregations
  const [
    dailyInterviewsAgg,
    dailyEvaluationsAgg,
    typeDistributionAgg,
    statusDistributionAgg,
    evaluationSummaryAgg,
    allCompletedInRange,
  ] = await Promise.all([
    // Daily interviews scheduled/completed/cancelled in range
    Interview.aggregate([
      {
        $match: {
          ...baseMatch,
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
    ]),

    // Daily evaluation submissions by interviewer in range
    Evaluation.aggregate([
      {
        $match: {
          companyId: cId,
          interviewerId: intvId,
          status: "SUBMITTED",
          createdAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),

    // Interview type distribution in range (ONLINE, IN_PERSON, PHONE)
    Interview.aggregate([
      {
        $match: {
          ...baseMatch,
          scheduledAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: "$interviewType",
          count: { $sum: 1 },
        },
      },
    ]),

    // Interview status distribution in range
    Interview.aggregate([
      {
        $match: {
          ...baseMatch,
          scheduledAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]),

    // Evaluation ratings and recommendation breakdown in range
    Evaluation.aggregate([
      {
        $match: {
          companyId: cId,
          interviewerId: intvId,
          status: "SUBMITTED",
          createdAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: null,
          totalSubmitted: { $sum: 1 },
          selectCount: { $sum: { $cond: [{ $eq: ["$recommendation", "SELECT"] }, 1, 0] } },
          rejectCount: { $sum: { $cond: [{ $eq: ["$recommendation", "REJECT"] }, 1, 0] } },
          furtherRoundCount: { $sum: { $cond: [{ $eq: ["$recommendation", "FURTHER_ROUND"] }, 1, 0] } },
          avgTechnical: { $avg: "$ratings.technicalSkills" },
          avgCommunication: { $avg: "$ratings.communicationSkills" },
          avgProblemSolving: { $avg: "$ratings.problemSolving" },
          avgRoleSpecific: { $avg: "$ratings.roleSpecificSkills" },
          avgOverall: { $avg: "$ratings.overallRating" },
        },
      },
    ]),

    // Completed interviews in range for workload duration calculation
    Interview.find({
      ...baseMatch,
      status: "COMPLETED",
      scheduledAt: { $gte: start, $lte: end },
    })
      .select("duration scheduledAt")
      .lean(),
  ]);

  // Populate Interview Daily Trends
  dailyInterviewsAgg.forEach((item) => {
    const d = item._id.date;
    const status = item._id.status;
    if (interviewTrendsMap.has(d)) {
      const point = interviewTrendsMap.get(d);
      if (status === "SCHEDULED") point.scheduled += item.count;
      else if (status === "COMPLETED") point.completed += item.count;
      else if (status === "CANCELLED") point.cancelled += item.count;
    }
  });

  // Populate Evaluation Daily Trends
  dailyEvaluationsAgg.forEach((item) => {
    const d = item._id;
    if (evaluationTrendsMap.has(d)) {
      evaluationTrendsMap.get(d).submitted += item.count;
    }
  });

  const interviewTrends = Array.from(interviewTrendsMap.values());
  const evaluationTrends = Array.from(evaluationTrendsMap.values());

  // Format Type Distribution
  let totalInterviewsInRange = 0;
  const typeMap = { ONLINE: 0, IN_PERSON: 0, PHONE: 0 };
  typeDistributionAgg.forEach((t) => {
    if (typeMap[t._id] !== undefined) {
      typeMap[t._id] = t.count;
      totalInterviewsInRange += t.count;
    }
  });

  const typeDistribution = [
    {
      type: "ONLINE",
      label: "Online Rooms",
      count: typeMap.ONLINE,
      percentage: totalInterviewsInRange > 0 ? Number(((typeMap.ONLINE / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#3b82f6",
    },
    {
      type: "IN_PERSON",
      label: "In Person",
      count: typeMap.IN_PERSON,
      percentage: totalInterviewsInRange > 0 ? Number(((typeMap.IN_PERSON / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#10b981",
    },
    {
      type: "PHONE",
      label: "Phone / Audio",
      count: typeMap.PHONE,
      percentage: totalInterviewsInRange > 0 ? Number(((typeMap.PHONE / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#f59e0b",
    },
  ];

  // Format Status Distribution
  const statusMap = { SCHEDULED: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };
  statusDistributionAgg.forEach((s) => {
    if (statusMap[s._id] !== undefined) {
      statusMap[s._id] = s.count;
    }
  });

  const statusDistribution = [
    {
      status: "SCHEDULED",
      label: "Scheduled",
      count: statusMap.SCHEDULED,
      percentage: totalInterviewsInRange > 0 ? Number(((statusMap.SCHEDULED / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#6366f1",
    },
    {
      status: "IN_PROGRESS",
      label: "In Progress",
      count: statusMap.IN_PROGRESS,
      percentage: totalInterviewsInRange > 0 ? Number(((statusMap.IN_PROGRESS / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#0ea5e9",
    },
    {
      status: "COMPLETED",
      label: "Completed",
      count: statusMap.COMPLETED,
      percentage: totalInterviewsInRange > 0 ? Number(((statusMap.COMPLETED / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#10b981",
    },
    {
      status: "CANCELLED",
      label: "Cancelled",
      count: statusMap.CANCELLED,
      percentage: totalInterviewsInRange > 0 ? Number(((statusMap.CANCELLED / totalInterviewsInRange) * 100).toFixed(1)) : 0,
      color: "#ef4444",
    },
  ];

  // Workload Metrics
  const totalMinutesSpent = allCompletedInRange.reduce((acc, curr) => acc + (curr.duration || 45), 0);
  const totalHoursSpent = Number((totalMinutesSpent / 60).toFixed(1));

  const totalFinished = statusMap.COMPLETED + statusMap.CANCELLED;
  const completionRate =
    totalFinished > 0 ? Number(((statusMap.COMPLETED / totalFinished) * 100).toFixed(1)) : 100;

  // Evaluation Metrics Summary
  const evalSummary = evaluationSummaryAgg[0] || {};
  const totalSubmittedInPeriod = evalSummary.totalSubmitted || 0;

  const evaluationBreakdown = {
    totalSubmitted: totalSubmittedInPeriod,
    recommendations: {
      select: evalSummary.selectCount || 0,
      reject: evalSummary.rejectCount || 0,
      furtherRound: evalSummary.furtherRoundCount || 0,
      selectRate: totalSubmittedInPeriod > 0 ? Number(((evalSummary.selectCount / totalSubmittedInPeriod) * 100).toFixed(1)) : 0,
    },
    ratings: {
      technicalSkills: evalSummary.avgTechnical ? Number(evalSummary.avgTechnical.toFixed(1)) : 0,
      communicationSkills: evalSummary.avgCommunication ? Number(evalSummary.avgCommunication.toFixed(1)) : 0,
      problemSolving: evalSummary.avgProblemSolving ? Number(evalSummary.avgProblemSolving.toFixed(1)) : 0,
      roleSpecificSkills: evalSummary.avgRoleSpecific ? Number(evalSummary.avgRoleSpecific.toFixed(1)) : 0,
      overallRating: evalSummary.avgOverall ? Number(evalSummary.avgOverall.toFixed(1)) : 0,
    },
  };

  // Calculate Turnaround Time (hours between interview scheduledAt and evaluation createdAt)
  let avgTurnaroundHours = 0;
  if (totalSubmittedInPeriod > 0) {
    const evalsWithInterview = await Evaluation.find({
      companyId: cId,
      interviewerId: intvId,
      status: "SUBMITTED",
      createdAt: { $gte: start, $lte: end },
    })
      .populate("interviewId", "scheduledAt")
      .select("interviewId createdAt")
      .lean();

    const turnaroundDiffs = evalsWithInterview
      .filter((e) => e.interviewId && e.interviewId.scheduledAt)
      .map((e) => Math.max(0, (new Date(e.createdAt) - new Date(e.interviewId.scheduledAt)) / 3600000));

    if (turnaroundDiffs.length > 0) {
      avgTurnaroundHours = Number(
        (turnaroundDiffs.reduce((a, b) => a + b, 0) / turnaroundDiffs.length).toFixed(1)
      );
    }
  }

  const workloadMetrics = {
    totalInterviewsAssigned: totalInterviewsInRange,
    interviewsCompleted: statusMap.COMPLETED,
    interviewsCancelled: statusMap.CANCELLED,
    totalHoursConducted: totalHoursSpent,
    completionRate,
    evaluationsSubmitted: totalSubmittedInPeriod,
    averageTurnaroundHours: avgTurnaroundHours,
  };

  return {
    dateRange: {
      range: cleanRange,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    },
    interviewTrends,
    evaluationTrends,
    typeDistribution,
    statusDistribution,
    evaluationBreakdown,
    workloadMetrics,
  };
};

/**
 * 3. Today's Interviews for Interviqo Interviewer
 * Returns interviews scheduled today with candidate, job, room link
 */
const getInterviewerTodayInterviews = async ({ companyId, interviewerId }) => {
  const { cId, intvId } = validateIds(companyId, interviewerId);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const interviews = await Interview.find({
    companyId: cId,
    interviewers: intvId,
    scheduledAt: { $gte: startOfToday, $lte: endOfToday },
  })
    .sort({ scheduledAt: 1 })
    .populate("candidateId", "firstName lastName email profileImage phone")
    .populate("jobId", "title department location employmentType")
    .populate("interviewers", "firstName lastName email profileImage")
    .lean();

  return {
    interviews,
    count: interviews.length,
    date: startOfToday.toISOString().split("T")[0],
  };
};

/**
 * 4. Upcoming Interviews with Pagination
 */
const getInterviewerUpcomingInterviews = async ({
  companyId,
  interviewerId,
  page = 1,
  limit = 10,
}) => {
  const { cId, intvId } = validateIds(companyId, interviewerId);

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const query = {
    companyId: cId,
    interviewers: intvId,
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
 * 5. Pending Evaluations for Completed Interviews
 * Completed interviews assigned to this interviewer without a SUBMITTED evaluation
 */
const getInterviewerPendingEvaluations = async ({
  companyId,
  interviewerId,
  page = 1,
  limit = 10,
}) => {
  const { cId, intvId } = validateIds(companyId, interviewerId);

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  // Find all submitted evaluation interviewIds from this interviewer
  const submittedEvalInterviewIds = await Evaluation.find({
    companyId: cId,
    interviewerId: intvId,
    status: "SUBMITTED",
  }).distinct("interviewId");

  const query = {
    companyId: cId,
    interviewers: intvId,
    status: "COMPLETED",
    _id: { $nin: submittedEvalInterviewIds },
  };

  const [totalCount, interviews] = await Promise.all([
    Interview.countDocuments(query),
    Interview.find(query)
      .sort({ scheduledAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate("candidateId", "firstName lastName email profileImage phone")
      .populate("jobId", "title department location employmentType")
      .populate("applicationId", "applicationStatus appliedAt")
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
 * 6. Chronological Stream of Recent Interview Activities
 */
const getInterviewerRecentActivities = async ({
  companyId,
  interviewerId,
  limit = 15,
}) => {
  const { cId, intvId } = validateIds(companyId, interviewerId);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

  const [recentInterviews, recentEvaluations] = await Promise.all([
    Interview.find({
      companyId: cId,
      interviewers: intvId,
    })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(limitNum)
      .populate("candidateId", "firstName lastName")
      .populate("jobId", "title")
      .select("title interviewType scheduledAt status candidateId jobId history updatedAt createdAt")
      .lean(),

    Evaluation.find({
      companyId: cId,
      interviewerId: intvId,
    })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(limitNum)
      .populate("candidateId", "firstName lastName")
      .populate("interviewId", "title scheduledAt")
      .select("interviewId candidateId status recommendation ratings createdAt updatedAt")
      .lean(),
  ]);

  const activities = [];

  recentInterviews.forEach((i) => {
    const candidateName = i.candidateId
      ? `${i.candidateId.firstName || ""} ${i.candidateId.lastName || ""}`.trim()
      : "Candidate";
    const jobTitle = i.jobId ? i.jobId.title : "Position";

    let icon = "bi-calendar-event-fill";
    let iconColor = "#6366f1";
    let title = `Interview Scheduled`;
    let desc = `${i.title || "Interview"} with ${candidateName} for "${jobTitle}".`;

    if (i.status === "COMPLETED") {
      icon = "bi-check-circle-fill";
      iconColor = "#10b981";
      title = `Interview Completed`;
      desc = `Session completed for ${candidateName} (${jobTitle}).`;
    } else if (i.status === "CANCELLED") {
      icon = "bi-x-circle-fill";
      iconColor = "#ef4444";
      title = `Interview Cancelled`;
      desc = `Session cancelled for ${candidateName} (${jobTitle}).`;
    }

    activities.push({
      id: `intv-${i._id}-${i.status}`,
      type: "INTERVIEW_EVENT",
      category: "INTERVIEWS",
      icon,
      iconColor,
      title,
      description: desc,
      status: i.status,
      timestamp: i.updatedAt || i.createdAt,
      metadata: { interviewId: i._id, scheduledAt: i.scheduledAt },
    });

    // Check if rescheduled
    if (i.history && i.history.some((h) => h.action === "RESCHEDULED")) {
      const reschedEvent = i.history.find((h) => h.action === "RESCHEDULED");
      activities.push({
        id: `resched-${i._id}`,
        type: "INTERVIEW_RESCHEDULED",
        category: "INTERVIEWS",
        icon: "bi-clock-history",
        iconColor: "#f59e0b",
        title: "Interview Rescheduled",
        description: `Session with ${candidateName} was moved to a new time.`,
        status: "RESCHEDULED",
        timestamp: reschedEvent.changedAt || i.updatedAt,
        metadata: { interviewId: i._id },
      });
    }
  });

  recentEvaluations.forEach((e) => {
    const candidateName = e.candidateId
      ? `${e.candidateId.firstName || ""} ${e.candidateId.lastName || ""}`.trim()
      : "Candidate";

    const isSubmitted = e.status === "SUBMITTED";
    activities.push({
      id: `eval-${e._id}-${e.status}`,
      type: "EVALUATION_EVENT",
      category: "EVALUATIONS",
      icon: isSubmitted ? "bi-clipboard-check-fill" : "bi-pencil-square",
      iconColor: isSubmitted ? "#10b981" : "#8b5cf6",
      title: isSubmitted ? "Evaluation Submitted" : "Evaluation Drafted",
      description: isSubmitted
        ? `Submitted ${e.recommendation || "evaluation"} feedback for ${candidateName}.`
        : `Saved draft feedback for ${candidateName}.`,
      status: e.status,
      timestamp: e.updatedAt || e.createdAt,
      metadata: { evaluationId: e._id, interviewId: e.interviewId?._id },
    });
  });

  // Sort descending by timestamp
  activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return {
    activities: activities.slice(0, limitNum),
  };
};

module.exports = {
  getInterviewerOverview,
  getInterviewerAnalytics,
  getInterviewerTodayInterviews,
  getInterviewerUpcomingInterviews,
  getInterviewerPendingEvaluations,
  getInterviewerRecentActivities,
};
