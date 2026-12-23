const mongoose = require("mongoose");
const Company = require("../models/Company");
const User = require("../models/User");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const Subscription = require("../models/Subscription");
const { syncCompanySubscriptionStatus } = require("../utils/tenantSecurity");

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
 * Helper: Validate and normalize company ID
 */
function validateCompanyId(companyId) {
  if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
    const error = new Error("Invalid or missing company ID");
    error.statusCode = 400;
    throw error;
  }
  return new mongoose.Types.ObjectId(companyId);
}

/**
 * 1. Company Admin Dashboard Overview
 * Strictly scoped to the authenticated user's company
 */
const getCompanyOverview = async ({ companyId }) => {
  const cId = validateCompanyId(companyId);

  const company = await Company.findById(cId).lean();
  if (!company) {
    const error = new Error("Company not found");
    error.statusCode = 404;
    throw error;
  }

  // Ensure subscription status sync
  await syncCompanySubscriptionStatus(company);

  // Parallel multi-collection aggregation queries
  const [
    subscription,
    admins,
    userStatsAgg,
    jobStatsAgg,
    applicationStatsAgg,
    interviewStatsAgg,
    upcomingInterviews,
    recentActivities,
  ] = await Promise.all([
    // 1. Subscription
    Subscription.findOne({ companyId: cId })
      .select("plan status startDate endDate price billingCycle features")
      .lean(),

    // 2. Company Admins list
    User.find({
      companyId: cId,
      role: "COMPANY_ADMIN",
    })
      .select("firstName lastName email phone isActive isEmailVerified createdAt")
      .sort({ createdAt: -1 })
      .lean(),

    // 3. Users grouped by role and active status
    User.aggregate([
      { $match: { companyId: cId } },
      {
        $group: {
          _id: "$role",
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ["$isActive", true] }, 1, 0] } },
          inactive: { $sum: { $cond: [{ $eq: ["$isActive", false] }, 1, 0] } },
        },
      },
    ]),

    // 4. Jobs grouped by status
    Job.aggregate([
      { $match: { companyId: cId } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]),

    // 5. Applications grouped by status
    Application.aggregate([
      { $match: { companyId: cId } },
      {
        $group: {
          _id: "$applicationStatus",
          count: { $sum: 1 },
        },
      },
    ]),

    // 6. Interviews grouped by status and type
    Interview.aggregate([
      { $match: { companyId: cId } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]),

    // 7. Upcoming scheduled interviews (next 5)
    Interview.find({
      companyId: cId,
      status: { $in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledAt: { $gte: new Date(Date.now() - 3600000) }, // from 1 hour ago into future
    })
      .sort({ scheduledAt: 1 })
      .limit(5)
      .populate("candidateId", "firstName lastName email profileImage")
      .populate("jobId", "title department")
      .populate("interviewers", "firstName lastName email")
      .lean(),

    // 8. Recent company events (latest 8)
    getCompanyRecentActivities({ companyId: cId, limit: 8 }),
  ]);

  // Format User Stats with direct role shortcuts
  const users = {
    total: 0,
    active: 0,
    inactive: 0,
    recruiters: { total: 0, active: 0, inactive: 0 },
    interviewers: { total: 0, active: 0, inactive: 0 },
    candidates: { total: 0, active: 0, inactive: 0 },
    admins: {
      total: admins.length,
      active: admins.filter((a) => a.isActive).length,
      inactive: admins.filter((a) => !a.isActive).length,
    },
    byRole: {
      COMPANY_ADMIN: { total: 0, active: 0, inactive: 0 },
      RECRUITER: { total: 0, active: 0, inactive: 0 },
      INTERVIEWER: { total: 0, active: 0, inactive: 0 },
      CANDIDATE: { total: 0, active: 0, inactive: 0 },
    },
  };

  userStatsAgg.forEach((entry) => {
    const role = entry._id;
    if (users.byRole[role]) {
      users.byRole[role] = {
        total: entry.total,
        active: entry.active,
        inactive: entry.inactive,
      };
      users.total += entry.total;
      users.active += entry.active;
      users.inactive += entry.inactive;
    }
    if (role === "RECRUITER") {
      users.recruiters = { total: entry.total, active: entry.active, inactive: entry.inactive };
    } else if (role === "INTERVIEWER") {
      users.interviewers = { total: entry.total, active: entry.active, inactive: entry.inactive };
    } else if (role === "CANDIDATE") {
      users.candidates = { total: entry.total, active: entry.active, inactive: entry.inactive };
    } else if (role === "COMPANY_ADMIN") {
      users.admins = { total: entry.total, active: entry.active, inactive: entry.inactive };
    }
  });

  // Format Job Stats
  const jobs = {
    total: 0,
    published: 0,
    draft: 0,
    closed: 0,
    archived: 0,
  };
  jobStatsAgg.forEach((entry) => {
    const key = (entry._id || "").toLowerCase();
    if (jobs[key] !== undefined) {
      jobs[key] = entry.count;
    }
    jobs.total += entry.count;
  });

  // Format Application Stats with complete stages & conversion rates
  const applications = {
    total: 0,
    applied: 0,
    underReview: 0,
    shortlisted: 0,
    interview: 0,
    selected: 0,
    offered: 0,
    hired: 0,
    rejected: 0,
    withdrawn: 0,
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
    funnel: {
      applied: { count: 0, percentage: 100 },
      underReview: { count: 0, percentage: 0 },
      shortlisted: { count: 0, percentage: 0 },
      interviewed: { count: 0, percentage: 0 },
      hired: { count: 0, percentage: 0 },
    },
  };

  applicationStatsAgg.forEach((entry) => {
    const status = entry._id;
    const count = entry.count;
    applications.total += count;
    if (status === "APPLIED") {
      applications.applied = count;
      applications.stages.applied = count;
    } else if (status === "UNDER_REVIEW") {
      applications.underReview = count;
      applications.stages.underReview = count;
    } else if (status === "SHORTLISTED") {
      applications.shortlisted = count;
      applications.stages.shortlisted = count;
    } else if (status === "INTERVIEW" || status === "INTERVIEW_SCHEDULED") {
      applications.interview += count;
      applications.stages.interview += count;
    } else if (status === "SELECTED") {
      applications.selected = count;
      applications.stages.selected = count;
    } else if (status === "OFFERED") {
      applications.offered = count;
      applications.stages.offered = count;
    } else if (status === "HIRED") {
      applications.hired = count;
      applications.stages.hired = count;
    } else if (status === "REJECTED") {
      applications.rejected = count;
      applications.stages.rejected = count;
    } else if (status === "WITHDRAWN") {
      applications.withdrawn = count;
      applications.stages.withdrawn = count;
    }
  });

  const totApps = applications.total;
  if (totApps > 0) {
    const underReviewAndBeyond =
      applications.underReview +
      applications.shortlisted +
      applications.interview +
      applications.selected +
      applications.offered +
      applications.hired;
    const shortlistedAndBeyond =
      applications.shortlisted +
      applications.interview +
      applications.selected +
      applications.offered +
      applications.hired;
    const interviewedAndBeyond =
      applications.interview +
      applications.selected +
      applications.offered +
      applications.hired;
    const hiredAndBeyond =
      applications.selected + applications.offered + applications.hired;

    applications.funnel = {
      applied: { count: totApps, percentage: 100 },
      underReview: {
        count: underReviewAndBeyond,
        percentage: Number(((underReviewAndBeyond / totApps) * 100).toFixed(1)),
      },
      shortlisted: {
        count: shortlistedAndBeyond,
        percentage: Number(((shortlistedAndBeyond / totApps) * 100).toFixed(1)),
      },
      interviewed: {
        count: interviewedAndBeyond,
        percentage: Number(((interviewedAndBeyond / totApps) * 100).toFixed(1)),
      },
      hired: {
        count: hiredAndBeyond,
        percentage: Number(((hiredAndBeyond / totApps) * 100).toFixed(1)),
      },
    };
  }

  // Format Interview Stats
  const interviews = {
    total: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };
  interviewStatsAgg.forEach((entry) => {
    const status = entry._id;
    interviews.total += entry.count;
    if (status === "SCHEDULED") interviews.scheduled = entry.count;
    else if (status === "IN_PROGRESS") interviews.inProgress = entry.count;
    else if (status === "COMPLETED") interviews.completed = entry.count;
    else if (status === "CANCELLED") interviews.cancelled = entry.count;
  });

  // Calculate days remaining on subscription
  let daysRemaining = null;
  if (subscription && subscription.endDate) {
    const diffMs = new Date(subscription.endDate) - new Date();
    daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }

  // Legacy & direct stats object
  const stats = {
    adminsCount: admins.length,
    recruitersCount: users.recruiters.total,
    interviewersCount: users.interviewers.total,
    candidatesCount: users.candidates.total,
    jobsCount: jobs.total,
    jobs,
    plan: subscription?.plan || "NONE",
    subscriptionStatus: subscription?.status || "NO_SUBSCRIPTION",
    daysRemaining,
    companyStatus: company.status,
  };

  return {
    company: {
      _id: company._id,
      name: company.name,
      email: company.email,
      phone: company.phone,
      website: company.website,
      industry: company.industry,
      companySize: company.companySize,
      description: company.description,
      address: company.address,
      logo: company.logo,
      status: company.status,
      createdAt: company.createdAt,
    },
    subscription: subscription
      ? {
          plan: subscription.plan,
          status: subscription.status,
          price: subscription.price,
          billingCycle: subscription.billingCycle,
          startDate: subscription.startDate,
          endDate: subscription.endDate,
          features: subscription.features || [],
          daysRemaining,
        }
      : {
          plan: "FREE",
          status: "NO_SUBSCRIPTION",
          price: 0,
          billingCycle: "MONTHLY",
          startDate: null,
          endDate: null,
          features: [],
          daysRemaining: null,
        },
    users,
    jobs,
    applications,
    interviews,
    stats,
    admins,
    upcomingInterviews,
    recentActivities: recentActivities.activities || [],
  };
};

/**
 * 2. Company Admin Time-Series Analytics
 * Dynamic date range filtering for company-specific metrics
 */
const getCompanyAnalytics = async ({
  companyId,
  range = "30d",
  startDate: customStart,
  endDate: customEnd,
}) => {
  const cId = validateCompanyId(companyId);

  let startDate;
  let endDate = new Date();

  // Validate range and dates
  if (range === "custom") {
    if (!customStart) {
      const error = new Error("Start date is required when range is set to 'custom'");
      error.statusCode = 400;
      throw error;
    }
    if (!customEnd) {
      const error = new Error("End date is required when range is set to 'custom'");
      error.statusCode = 400;
      throw error;
    }

    startDate = new Date(customStart);
    if (isNaN(startDate.getTime())) {
      const error = new Error("Invalid start date format");
      error.statusCode = 400;
      throw error;
    }

    endDate = new Date(customEnd);
    if (isNaN(endDate.getTime())) {
      const error = new Error("Invalid end date format");
      error.statusCode = 400;
      throw error;
    }

    if (startDate > endDate) {
      const error = new Error("Invalid date range. Start date must be before or equal to end date.");
      error.statusCode = 400;
      throw error;
    }

    const diffMs = endDate.getTime() - startDate.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    if (diffDays > 366) {
      const error = new Error("Custom date range cannot exceed 366 days");
      error.statusCode = 400;
      throw error;
    }
  } else if (range === "7d") {
    startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === "30d") {
    startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (range === "90d") {
    startDate = new Date(endDate.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else {
    const error = new Error("Invalid range parameter. Allowed: 7d, 30d, 90d, custom.");
    error.statusCode = 400;
    throw error;
  }

  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(23, 59, 59, 999);

  const dateFilter = { createdAt: { $gte: startDate, $lte: endDate } };
  const allDates = generateDateRangeArray(startDate, endDate);

  // Parallel Aggregation Pipelines strictly filtered by companyId
  const [
    priorCandidates,
    priorJobs,
    priorApps,
    dailyCandidates,
    dailyJobs,
    dailyApplications,
    dailyInterviews,
    pipelineFunnelAgg,
    companyRecruiters,
    companyInterviewers,
    recruiterActivityAgg,
    interviewerActivityAgg,
  ] = await Promise.all([
    // Baseline cumulative counts prior to startDate
    User.countDocuments({ companyId: cId, role: "CANDIDATE", createdAt: { $lt: startDate } }),
    Job.countDocuments({ companyId: cId, createdAt: { $lt: startDate } }),
    Application.countDocuments({ companyId: cId, createdAt: { $lt: startDate } }),

    // A. Daily candidate user signups in company
    User.aggregate([
      {
        $match: {
          companyId: cId,
          role: "CANDIDATE",
          ...dateFilter,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),

    // B. Daily jobs posted in company
    Job.aggregate([
      {
        $match: {
          companyId: cId,
          ...dateFilter,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          total: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ["$status", "PUBLISHED"] }, 1, 0] } },
        },
      },
    ]),

    // C. Daily applications submitted for company jobs
    Application.aggregate([
      {
        $match: {
          companyId: cId,
          $or: [
            { createdAt: { $gte: startDate, $lte: endDate } },
            { updatedAt: { $gte: startDate, $lte: endDate } },
          ],
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          submitted: { $sum: 1 },
          shortlisted: {
            $sum: {
              $cond: [
                { $in: ["$applicationStatus", ["SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED", "SELECTED", "OFFERED", "HIRED"]] },
                1,
                0,
              ],
            },
          },
          hired: {
            $sum: {
              $cond: [
                { $in: ["$applicationStatus", ["SELECTED", "HIRED", "OFFERED"]] },
                1,
                0,
              ],
            },
          },
          rejected: { $sum: { $cond: [{ $eq: ["$applicationStatus", "REJECTED"] }, 1, 0] } },
        },
      },
    ]),

    // D. Daily interviews scheduled and completed in company
    Interview.aggregate([
      {
        $match: {
          companyId: cId,
          ...dateFilter,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          scheduled: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          online: { $sum: { $cond: [{ $eq: ["$interviewType", "ONLINE"] }, 1, 0] } },
        },
      },
    ]),

    // E. Pipeline Conversion Funnel
    Application.aggregate([
      {
        $match: {
          companyId: cId,
          $or: [
            { createdAt: { $gte: startDate, $lte: endDate } },
            { updatedAt: { $gte: startDate, $lte: endDate } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          totalApplied: { $sum: 1 },
          underReview: {
            $sum: {
              $cond: [
                { $in: ["$applicationStatus", ["UNDER_REVIEW", "SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED", "SELECTED", "OFFERED", "HIRED"]] },
                1,
                0,
              ],
            },
          },
          shortlisted: {
            $sum: {
              $cond: [
                { $in: ["$applicationStatus", ["SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED", "SELECTED", "OFFERED", "HIRED"]] },
                1,
                0,
              ],
            },
          },
          interviewed: {
            $sum: {
              $cond: [
                { $in: ["$applicationStatus", ["INTERVIEW", "INTERVIEW_SCHEDULED", "SELECTED", "OFFERED", "HIRED"]] },
                1,
                0,
              ],
            },
          },
          hired: {
            $sum: {
              $cond: [
                { $in: ["$applicationStatus", ["SELECTED", "HIRED", "OFFERED"]] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),

    // Company recruiters and admins
    User.find({
      companyId: cId,
      role: { $in: ["RECRUITER", "COMPANY_ADMIN"] },
    }).select("firstName lastName email role").lean(),

    // Company interviewers
    User.find({
      companyId: cId,
      role: "INTERVIEWER",
    }).select("firstName lastName email").lean(),

    // F. Recruiter Activity (Jobs created by each recruiter in company)
    Job.aggregate([
      { $match: { companyId: cId, createdAt: { $gte: startDate, $lte: endDate } } },
      {
        $group: {
          _id: "$createdBy",
          jobsCreated: { $sum: 1 },
          jobsPublished: { $sum: { $cond: [{ $eq: ["$status", "PUBLISHED"] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "recruiter",
        },
      },
      { $unwind: { path: "$recruiter", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          name: { $concat: ["$recruiter.firstName", " ", "$recruiter.lastName"] },
          email: "$recruiter.email",
          jobsCreated: 1,
          jobsPublished: 1,
        },
      },
      { $sort: { jobsCreated: -1 } },
      { $limit: 10 },
    ]),

    // G. Interviewer Activity (Interviews conducted by each interviewer in company)
    Interview.aggregate([
      { $match: { companyId: cId, createdAt: { $gte: startDate, $lte: endDate } } },
      { $unwind: "$interviewers" },
      {
        $group: {
          _id: "$interviewers",
          totalAssigned: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "interviewer",
        },
      },
      { $unwind: { path: "$interviewer", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          name: { $concat: ["$interviewer.firstName", " ", "$interviewer.lastName"] },
          email: "$interviewer.email",
          totalAssigned: 1,
          completed: 1,
        },
      },
      { $sort: { totalAssigned: -1 } },
      { $limit: 10 },
    ]),
  ]);

  // Maps for continuous daily series filling
  const candidateMap = new Map(dailyCandidates.map((d) => [d._id, d.count]));
  const jobMap = new Map(dailyJobs.map((d) => [d._id, d]));
  const appMap = new Map(dailyApplications.map((d) => [d._id, d]));
  const interviewMap = new Map(dailyInterviews.map((d) => [d._id, d]));

  let cumulativeCandidates = priorCandidates;
  let cumulativeJobs = priorJobs;
  let cumulativeApps = priorApps;

  const timeSeries = allDates.map((dateStr) => {
    const candCount = candidateMap.get(dateStr) || 0;
    cumulativeCandidates += candCount;

    const jEntry = jobMap.get(dateStr) || { total: 0, published: 0 };
    cumulativeJobs += jEntry.total;

    const aEntry = appMap.get(dateStr) || { submitted: 0, shortlisted: 0, hired: 0, rejected: 0 };
    cumulativeApps += aEntry.submitted;

    const iEntry = interviewMap.get(dateStr) || { scheduled: 0, completed: 0, online: 0 };

    return {
      date: dateStr,
      label: new Date(dateStr + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      candidates: {
        new: candCount,
        cumulative: cumulativeCandidates,
      },
      jobs: {
        created: jEntry.total,
        published: jEntry.published,
        cumulative: cumulativeJobs,
      },
      applications: {
        submitted: aEntry.submitted,
        shortlisted: aEntry.shortlisted,
        hired: aEntry.hired,
        rejected: aEntry.rejected,
        cumulative: cumulativeApps,
      },
      interviews: {
        scheduled: iEntry.scheduled,
        completed: iEntry.completed,
        online: iEntry.online,
      },
    };
  });

  // Calculate Funnel Conversion Rates
  const rawFunnel = pipelineFunnelAgg[0] || {
    totalApplied: 0,
    underReview: 0,
    shortlisted: 0,
    interviewed: 0,
    hired: 0,
  };

  const totalApplied = rawFunnel.totalApplied || 0;
  const funnel = {
    applied: {
      count: totalApplied,
      percentage: totalApplied > 0 ? 100 : 0,
    },
    underReview: {
      count: rawFunnel.underReview || 0,
      percentage: totalApplied > 0 ? Math.round(((rawFunnel.underReview || 0) / totalApplied) * 100) : 0,
    },
    shortlisted: {
      count: rawFunnel.shortlisted || 0,
      percentage: totalApplied > 0 ? Math.round(((rawFunnel.shortlisted || 0) / totalApplied) * 100) : 0,
    },
    interviewed: {
      count: rawFunnel.interviewed || 0,
      percentage: totalApplied > 0 ? Math.round(((rawFunnel.interviewed || 0) / totalApplied) * 100) : 0,
    },
    hired: {
      count: rawFunnel.hired || 0,
      percentage: totalApplied > 0 ? Math.round(((rawFunnel.hired || 0) / totalApplied) * 100) : 0,
    },
  };

  // Recruiter activity merge
  const recruiterJobMap = new Map();
  recruiterActivityAgg.forEach((ra) => {
    if (ra._id) recruiterJobMap.set(ra._id.toString(), ra);
  });

  const recruiterActivity = companyRecruiters.map((r) => {
    const rId = r._id.toString();
    const jobStats = recruiterJobMap.get(rId) || { jobsCreated: 0, jobsPublished: 0 };
    return {
      _id: r._id,
      name: `${r.firstName} ${r.lastName}`.trim(),
      email: r.email,
      role: r.role,
      jobsCreated: jobStats.jobsCreated,
      jobsPublished: jobStats.jobsPublished,
    };
  });
  recruiterActivityAgg.forEach((ra) => {
    if (ra._id && !recruiterActivity.some((r) => r._id.toString() === ra._id.toString())) {
      recruiterActivity.push({
        _id: ra._id,
        name: ra.name || "Recruiter",
        email: ra.email,
        role: "RECRUITER",
        jobsCreated: ra.jobsCreated,
        jobsPublished: ra.jobsPublished,
      });
    }
  });

  // Interviewer activity merge
  const interviewerMap = new Map();
  interviewerActivityAgg.forEach((ia) => {
    if (ia._id) interviewerMap.set(ia._id.toString(), ia);
  });

  const interviewerActivity = companyInterviewers.map((i) => {
    const iId = i._id.toString();
    const ivStats = interviewerMap.get(iId) || { totalAssigned: 0, completed: 0 };
    return {
      _id: i._id,
      name: `${i.firstName} ${i.lastName}`.trim(),
      email: i.email,
      totalAssigned: ivStats.totalAssigned,
      assigned: ivStats.totalAssigned,
      completed: ivStats.completed,
    };
  });
  interviewerActivityAgg.forEach((ia) => {
    if (ia._id && !interviewerActivity.some((i) => i._id.toString() === ia._id.toString())) {
      interviewerActivity.push({
        _id: ia._id,
        name: ia.name || "Interviewer",
        email: ia.email,
        totalAssigned: ia.totalAssigned,
        assigned: ia.totalAssigned,
        completed: ia.completed,
      });
    }
  });

  const appStatsTotal = Array.from(appMap.values()).reduce((sum, a) => sum + a.submitted, 0);
  const jobStatsCreated = Array.from(jobMap.values()).reduce((sum, j) => sum + j.total, 0);
  const jobStatsPublished = Array.from(jobMap.values()).reduce((sum, j) => sum + j.published, 0);
  const interviewStatsScheduled = Array.from(interviewMap.values()).reduce((sum, i) => sum + i.scheduled, 0);
  const interviewStatsCompleted = Array.from(interviewMap.values()).reduce((sum, i) => sum + i.completed, 0);
  const candidateStatsTotal = Array.from(candidateMap.values()).reduce((sum, c) => sum + c, 0);

  const summary = {
    range,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    daysCount: allDates.length,
    totalApplications: appStatsTotal,
    jobsCreated: jobStatsCreated,
    jobsPublished: jobStatsPublished,
    interviewsScheduled: interviewStatsScheduled,
    interviewsCompleted: interviewStatsCompleted,
    newCandidates: candidateStatsTotal,
  };

  return {
    summary,
    filter: {
      range,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      totalDays: allDates.length,
    },
    timeSeries,
    funnel,
    recruiterActivity,
    interviewerActivity,
  };
};

/**
 * 3. Upcoming Scheduled Interviews within Company
 */
const getCompanyUpcomingInterviews = async ({ companyId, limit = 10, page = 1 }) => {
  const cId = validateCompanyId(companyId);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const skip = (pageNum - 1) * limitNum;

  const query = {
    companyId: cId,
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
 * 4. Recent Chronological Company Activities Stream
 */
const getCompanyRecentActivities = async ({ companyId, limit = 15 }) => {
  const cId = validateCompanyId(companyId);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

  // Pull recent events concurrently strictly for this company
  const [recentJobs, recentApps, recentInterviews, recentUsers] = await Promise.all([
    Job.find({ companyId: cId })
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .select("title department status createdAt createdBy")
      .populate("createdBy", "firstName lastName")
      .lean(),

    Application.find({ companyId: cId })
      .sort({ updatedAt: -1, appliedAt: -1, createdAt: -1 })
      .limit(limitNum)
      .populate("jobId", "title")
      .populate("candidateId", "firstName lastName email")
      .select("jobId candidateId applicationStatus appliedAt createdAt updatedAt")
      .lean(),

    Interview.find({ companyId: cId })
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate("candidateId", "firstName lastName")
      .select("title interviewType scheduledAt status candidateId createdAt")
      .lean(),

    User.find({ companyId: cId, role: { $in: ["RECRUITER", "INTERVIEWER"] } })
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .select("firstName lastName email role isActive createdAt")
      .lean(),
  ]);

  const activities = [];

  // Map Jobs
  recentJobs.forEach((j) => {
    const author = j.createdBy ? `${j.createdBy.firstName} ${j.createdBy.lastName}` : "Team";
    activities.push({
      id: `job-${j._id}`,
      type: "JOB_POSTED",
      category: "HIRING",
      icon: "bi-briefcase-fill",
      iconColor: "#10b981",
      title: "Job Position Opened",
      description: `${author} posted "${j.title}" in ${j.department || "General"}.`,
      status: j.status,
      timestamp: j.createdAt || new Date(),
      metadata: { jobId: j._id, title: j.title },
    });
  });

  // Map Applications
  recentApps.forEach((a) => {
    const candName = a.candidateId ? `${a.candidateId.firstName} ${a.candidateId.lastName}` : "A candidate";
    const jobTitle = a.jobId?.title || "a position";
    const isHired = ["SELECTED", "HIRED", "OFFERED"].includes(a.applicationStatus);
    activities.push({
      id: `app-${a._id}`,
      type: isHired ? "APPLICATION_HIRED" : "APPLICATION_SUBMITTED",
      category: "APPLICATIONS",
      icon: isHired ? "bi-trophy-fill" : "bi-file-earmark-person-fill",
      iconColor: isHired ? "#10b981" : "#f59e0b",
      title: isHired ? "Candidate Selected / Hired" : "Application Received",
      description: isHired
        ? `${candName} was selected/hired for "${jobTitle}".`
        : `${candName} applied for "${jobTitle}".`,
      status: a.applicationStatus,
      timestamp: isHired
        ? (a.updatedAt || a.appliedAt || a.createdAt || new Date())
        : (a.appliedAt || a.createdAt || new Date()),
      metadata: { applicationId: a._id, candidateName: candName, jobTitle },
    });
  });

  // Map Interviews
  recentInterviews.forEach((i) => {
    const candName = i.candidateId ? `${i.candidateId.firstName} ${i.candidateId.lastName}` : "Candidate";
    activities.push({
      id: `interview-${i._id}`,
      type: "INTERVIEW_SCHEDULED",
      category: "INTERVIEWS",
      icon: "bi-calendar-check-fill",
      iconColor: "#6366f1",
      title: "Interview Scheduled",
      description: `Round "${i.title}" scheduled for ${candName}.`,
      status: i.status,
      timestamp: i.createdAt || i.scheduledAt || new Date(),
      metadata: { interviewId: i._id, title: i.title, type: i.interviewType },
    });
  });

  // Map Team Users
  recentUsers.forEach((u) => {
    const roleLabel = u.role ? u.role.replace("_", " ") : "Member";
    activities.push({
      id: `user-${u._id}`,
      type: "TEAM_MEMBER_ADDED",
      category: "TEAM",
      icon: "bi-person-badge-fill",
      iconColor: "#0ea5e9",
      title: `New ${roleLabel} Onboarded`,
      description: `${u.firstName} ${u.lastName} joined the hiring team.`,
      status: u.role,
      timestamp: u.createdAt || new Date(),
      metadata: { userId: u._id, email: u.email, role: u.role },
    });
  });

  // Sort descending by timestamp
  activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return {
    activities: activities.slice(0, limitNum),
    totalRetrieved: activities.length,
  };
};

module.exports = {
  getCompanyOverview,
  getCompanyAnalytics,
  getCompanyUpcomingInterviews,
  getCompanyRecentActivities,
};
