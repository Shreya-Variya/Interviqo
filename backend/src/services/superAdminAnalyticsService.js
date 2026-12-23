const mongoose = require("mongoose");
const Company = require("../models/Company");
const User = require("../models/User");
const Subscription = require("../models/Subscription");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const { syncExpiredSubscriptions } = require("./subscriptionService");

/**
 * Helper to generate an array of YYYY-MM-DD date strings between start and end date
 */
const generateDateRangeArray = (startDate, endDate) => {
  const dates = [];
  const curr = new Date(startDate);
  curr.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);

  while (curr <= end) {
    const yyyy = curr.getFullYear();
    const mm = String(curr.getMonth() + 1).padStart(2, "0");
    const dd = String(curr.getDate()).padStart(2, "0");
    dates.push(`${yyyy}-${mm}-${dd}`);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

/**
 * 1. Comprehensive Platform Overview
 * Aggregates real-time statistics across companies, users, subscriptions, jobs, applications, and interviews
 */
const getSuperAdminOverview = async () => {
  // Sync expired subscriptions
  try {
    await syncExpiredSubscriptions();
  } catch (err) {
    console.warn("Notice: Subscription expiration sync skipped:", err.message);
  }

  // 1. Company aggregation
  const [
    totalCompanies,
    companyStatusCounts,
    totalUsers,
    userRoleCounts,
    activeUsersCount,
    activeCompanyAdminsCount,
    totalSubscriptions,
    subStatusCounts,
    activeSubDocs,
    totalJobs,
    jobStatusCounts,
    totalApplications,
    applicationStatusCounts,
    totalInterviews,
    interviewStatusCounts,
    interviewTypeCounts,
    recentCompanies,
  ] = await Promise.all([
    Company.countDocuments(),
    Company.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    User.countDocuments(),
    User.aggregate([
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ role: "COMPANY_ADMIN", isActive: true }),
    Subscription.countDocuments(),
    Subscription.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Subscription.find({ status: "ACTIVE" }).select("price billingCycle plan"),
    Job.countDocuments(),
    Job.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Application.countDocuments(),
    Application.aggregate([
      { $group: { _id: "$applicationStatus", count: { $sum: 1 } } },
    ]),
    Interview.countDocuments(),
    Interview.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Interview.aggregate([
      { $group: { _id: "$interviewType", count: { $sum: 1 } } },
    ]),
    Company.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("subscriptionId", "plan status price billingCycle")
      .populate("createdBy", "firstName lastName email")
      .lean(),
  ]);

  // Format Company Statuses
  const companyStatuses = {
    ACTIVE: 0,
    SUSPENDED: 0,
    PENDING: 0,
    INACTIVE: 0,
  };
  companyStatusCounts.forEach((c) => {
    if (c._id && companyStatuses[c._id] !== undefined) {
      companyStatuses[c._id] = c.count;
    }
  });

  // Format Users by Role
  const usersByRole = {
    SUPER_ADMIN: 0,
    COMPANY_ADMIN: 0,
    RECRUITER: 0,
    INTERVIEWER: 0,
    CANDIDATE: 0,
  };
  userRoleCounts.forEach((u) => {
    if (u._id && usersByRole[u._id] !== undefined) {
      usersByRole[u._id] = u.count;
    }
  });

  // Format Subscriptions & MRR
  const subStatuses = {
    ACTIVE: 0,
    EXPIRED: 0,
    CANCELLED: 0,
    PENDING: 0,
  };
  subStatusCounts.forEach((s) => {
    if (s._id && subStatuses[s._id] !== undefined) {
      subStatuses[s._id] = s.count;
    }
  });

  const planDistribution = {
    FREE: 0,
    STARTER: 0,
    PROFESSIONAL: 0,
    ENTERPRISE: 0,
  };

  let mrr = 0;
  for (const sub of activeSubDocs) {
    if (planDistribution[sub.plan] !== undefined) {
      planDistribution[sub.plan] += 1;
    }
    if (sub.billingCycle === "YEARLY") {
      mrr += Math.round((sub.price || 0) / 12);
    } else {
      mrr += sub.price || 0;
    }
  }

  // Format Jobs Statuses
  const jobStatuses = {
    PUBLISHED: 0,
    DRAFT: 0,
    CLOSED: 0,
    ARCHIVED: 0,
  };
  jobStatusCounts.forEach((j) => {
    if (j._id && jobStatuses[j._id] !== undefined) {
      jobStatuses[j._id] = j.count;
    }
  });

  // Format Applications Statuses
  const applicationStatuses = {};
  applicationStatusCounts.forEach((a) => {
    if (a._id) {
      applicationStatuses[a._id] = a.count;
    }
  });

  // Format Interviews
  const interviewStatuses = {
    SCHEDULED: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  interviewStatusCounts.forEach((i) => {
    if (i._id && interviewStatuses[i._id] !== undefined) {
      interviewStatuses[i._id] = i.count;
    }
  });

  const interviewTypes = {
    ONLINE: 0,
    IN_PERSON: 0,
    PHONE: 0,
  };
  interviewTypeCounts.forEach((t) => {
    if (t._id && interviewTypes[t._id] !== undefined) {
      interviewTypes[t._id] = t.count;
    }
  });

  // Quick recent activities
  const recentActivities = await getRecentActivities({ limit: 6 });

  return {
    companies: {
      total: totalCompanies,
      active: companyStatuses.ACTIVE,
      suspended: companyStatuses.SUSPENDED,
      pending: companyStatuses.PENDING,
      inactive: companyStatuses.INACTIVE,
    },
    users: {
      total: totalUsers,
      active: activeUsersCount,
      inactive: Math.max(0, totalUsers - activeUsersCount),
      byRole: usersByRole,
    },
    admins: {
      total: usersByRole.COMPANY_ADMIN || 0,
      active: activeCompanyAdminsCount,
      pendingSetup: Math.max(0, (usersByRole.COMPANY_ADMIN || 0) - activeCompanyAdminsCount),
    },
    subscriptions: {
      total: totalSubscriptions,
      active: subStatuses.ACTIVE,
      expired: subStatuses.EXPIRED,
      cancelled: subStatuses.CANCELLED,
      pending: subStatuses.PENDING,
      mrr,
      plans: planDistribution,
    },
    jobs: {
      total: totalJobs,
      published: jobStatuses.PUBLISHED,
      draft: jobStatuses.DRAFT,
      closed: jobStatuses.CLOSED,
      archived: jobStatuses.ARCHIVED,
    },
    applications: {
      total: totalApplications,
      byStatus: applicationStatuses,
    },
    interviews: {
      total: totalInterviews,
      byStatus: interviewStatuses,
      byType: interviewTypes,
    },
    recentCompanies,
    recentActivities: recentActivities.activities,
  };
};

/**
 * 2. Analytics with Date-Range Filters
 * Aggregates time-series trends and company-wise platform usage
 */
const getSuperAdminAnalytics = async ({
  range = "30d",
  startDate: customStart,
  endDate: customEnd,
}) => {
  let startDate;
  let endDate = new Date();

  // Parse and validate date ranges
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

    // Maximum 366 days window check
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

  // Run aggregation pipelines concurrently
  const [
    companyTrendsRaw,
    userTrendsRaw,
    jobTrendsRaw,
    appTrendsRaw,
    interviewTrendsRaw,
    subscriptionTrendsRaw,
    topCompaniesUsage,
  ] = await Promise.all([
    // Company Registrations
    Company.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // User Registrations with Role Breakdown
    User.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            role: "$role",
          },
          count: { $sum: 1 },
        },
      },
    ]),

    // Job Postings
    Job.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          total: { $sum: 1 },
          published: {
            $sum: { $cond: [{ $eq: ["$status", "PUBLISHED"] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Applications Submitted
    Application.aggregate([
      { $match: { appliedAt: { $gte: startDate, $lte: endDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$appliedAt" } },
          total: { $sum: 1 },
          hired: {
            $sum: { $cond: [{ $in: ["$applicationStatus", ["SELECTED", "HIRED", "OFFERED"]] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Interviews Activity
    Interview.aggregate([
      { $match: { scheduledAt: { $gte: startDate, $lte: endDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$scheduledAt" } },
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
          },
          online: {
            $sum: { $cond: [{ $eq: ["$interviewType", "ONLINE"] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Subscription Growth
    Subscription.aggregate([
      { $match: { startDate: { $gte: startDate, $lte: endDate } } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$startDate" } },
            plan: "$plan",
          },
          count: { $sum: 1 },
        },
      },
    ]),

    // Top Active Companies by Platform Usage
    Company.aggregate([
      { $match: { status: { $ne: "INACTIVE" } } },
      {
        $lookup: {
          from: "jobs",
          localField: "_id",
          foreignField: "companyId",
          as: "jobsList",
        },
      },
      {
        $lookup: {
          from: "applications",
          localField: "_id",
          foreignField: "companyId",
          as: "appsList",
        },
      },
      {
        $lookup: {
          from: "interviews",
          localField: "_id",
          foreignField: "companyId",
          as: "interviewsList",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "companyId",
          as: "usersList",
        },
      },
      {
        $lookup: {
          from: "subscriptions",
          localField: "subscriptionId",
          foreignField: "_id",
          as: "subDetails",
        },
      },
      {
        $project: {
          name: 1,
          email: 1,
          logo: 1,
          status: 1,
          industry: 1,
          createdAt: 1,
          jobsCount: { $size: "$jobsList" },
          applicationsCount: { $size: "$appsList" },
          interviewsCount: { $size: "$interviewsList" },
          usersCount: { $size: "$usersList" },
          plan: { $ifNull: [{ $arrayElemAt: ["$subDetails.plan", 0] }, "FREE"] },
          subscriptionStatus: { $ifNull: [{ $arrayElemAt: ["$subDetails.status", 0] }, "ACTIVE"] },
          activityScore: {
            $add: [
              { $multiply: [{ $size: "$jobsList" }, 3] },
              { $multiply: [{ $size: "$appsList" }, 2] },
              { $multiply: [{ $size: "$interviewsList" }, 4] },
              { $multiply: [{ $size: "$usersList" }, 1] },
            ],
          },
        },
      },
      { $sort: { activityScore: -1, jobsCount: -1 } },
      { $limit: 10 },
    ]),
  ]);

  // Construct Continuous Time-Series with Zero-Filling
  const companyMap = new Map(companyTrendsRaw.map((item) => [item._id, item.count]));
  const jobMap = new Map(jobTrendsRaw.map((item) => [item._id, item]));
  const appMap = new Map(appTrendsRaw.map((item) => [item._id, item]));
  const intMap = new Map(interviewTrendsRaw.map((item) => [item._id, item]));

  // User Map grouped by date and role
  const userDateMap = new Map();
  for (const item of userTrendsRaw) {
    const d = item._id.date;
    const role = item._id.role;
    if (!userDateMap.has(d)) {
      userDateMap.set(d, {
        total: 0,
        candidates: 0,
        recruiters: 0,
        interviewers: 0,
        companyAdmins: 0,
      });
    }
    const entry = userDateMap.get(d);
    entry.total += item.count;
    if (role === "CANDIDATE") entry.candidates += item.count;
    if (role === "RECRUITER") entry.recruiters += item.count;
    if (role === "INTERVIEWER") entry.interviewers += item.count;
    if (role === "COMPANY_ADMIN") entry.companyAdmins += item.count;
  }

  // Subscription Map grouped by date and plan
  const subDateMap = new Map();
  for (const item of subscriptionTrendsRaw) {
    const d = item._id.date;
    const plan = item._id.plan;
    if (!subDateMap.has(d)) {
      subDateMap.set(d, { total: 0, free: 0, starter: 0, pro: 0, enterprise: 0 });
    }
    const entry = subDateMap.get(d);
    entry.total += item.count;
    if (plan === "FREE") entry.free += item.count;
    if (plan === "STARTER") entry.starter += item.count;
    if (plan === "PROFESSIONAL") entry.pro += item.count;
    if (plan === "ENTERPRISE") entry.enterprise += item.count;
  }

  let cumulativeCompanies = 0;
  let cumulativeUsers = 0;

  const timeSeries = allDates.map((dateStr) => {
    const compCount = companyMap.get(dateStr) || 0;
    cumulativeCompanies += compCount;

    const userEntry = userDateMap.get(dateStr) || {
      total: 0,
      candidates: 0,
      recruiters: 0,
      interviewers: 0,
      companyAdmins: 0,
    };
    cumulativeUsers += userEntry.total;

    const jobEntry = jobMap.get(dateStr) || { total: 0, published: 0 };
    const appEntry = appMap.get(dateStr) || { total: 0, hired: 0 };
    const intEntry = intMap.get(dateStr) || { total: 0, completed: 0, online: 0 };
    const subEntry = subDateMap.get(dateStr) || { total: 0, free: 0, starter: 0, pro: 0, enterprise: 0 };

    return {
      date: dateStr,
      companies: {
        new: compCount,
        cumulative: cumulativeCompanies,
      },
      users: {
        new: userEntry.total,
        cumulative: cumulativeUsers,
        candidates: userEntry.candidates,
        recruiters: userEntry.recruiters,
        interviewers: userEntry.interviewers,
        companyAdmins: userEntry.companyAdmins,
      },
      jobs: {
        created: jobEntry.total,
        published: jobEntry.published,
      },
      applications: {
        submitted: appEntry.total,
        hired: appEntry.hired,
      },
      interviews: {
        scheduled: intEntry.total,
        completed: intEntry.completed,
        online: intEntry.online,
      },
      subscriptions: {
        new: subEntry.total,
        plans: {
          free: subEntry.free,
          starter: subEntry.starter,
          pro: subEntry.pro,
          enterprise: subEntry.enterprise,
        },
      },
    };
  });

  return {
    filter: {
      range,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      totalDays: allDates.length,
    },
    timeSeries,
    companyUsage: topCompaniesUsage,
  };
};

/**
 * 3. Paginated Recent Companies
 */
const getRecentCompanies = async ({ page = 1, limit = 10 }) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [totalCount, companies] = await Promise.all([
    Company.countDocuments(),
    Company.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate("subscriptionId", "plan status price billingCycle startDate endDate")
      .populate("createdBy", "firstName lastName email role")
      .lean(),
  ]);

  // Aggregate user and job counts per company
  const companyIds = companies.map((c) => c._id);
  const [jobCounts, userCounts] = await Promise.all([
    Job.aggregate([
      { $match: { companyId: { $in: companyIds } } },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $match: { companyId: { $in: companyIds } } },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
  ]);

  const jobCountMap = new Map(jobCounts.map((j) => [j._id.toString(), j.count]));
  const userCountMap = new Map(userCounts.map((u) => [u._id.toString(), u.count]));

  const enriched = companies.map((comp) => ({
    ...comp,
    totalJobs: jobCountMap.get(comp._id.toString()) || 0,
    totalUsers: userCountMap.get(comp._id.toString()) || 0,
  }));

  return {
    companies: enriched,
    pagination: {
      total: totalCount,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(totalCount / limitNum) || 1,
    },
  };
};

/**
 * 4. Recent Platform-Wide Activity Stream
 * Synthesizes cross-platform events into a clean chronological timeline
 */
const getRecentActivities = async ({ limit = 15 }) => {
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

  // Pull recent events concurrently across all key collections
  const [
    recentCompanies,
    recentUsers,
    recentJobs,
    recentApps,
    recentInterviews,
    recentSubscriptions,
  ] = await Promise.all([
    Company.find()
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .select("name email status createdAt")
      .lean(),
    User.find()
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .select("firstName lastName email role companyId createdAt")
      .populate("companyId", "name")
      .lean(),
    Job.find()
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate("companyId", "name")
      .select("title department status companyId createdAt")
      .lean(),
    Application.find()
      .sort({ appliedAt: -1, createdAt: -1 })
      .limit(limitNum)
      .populate("jobId", "title")
      .populate("companyId", "name")
      .populate("candidateId", "firstName lastName email")
      .select("jobId companyId candidateId applicationStatus appliedAt createdAt")
      .lean(),
    Interview.find()
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate("companyId", "name")
      .populate("candidateId", "firstName lastName")
      .select("title interviewType scheduledAt status companyId candidateId createdAt")
      .lean(),
    Subscription.find()
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate("companyId", "name")
      .select("plan status price billingCycle companyId createdAt startDate")
      .lean(),
  ]);

  const activities = [];

  // Map Companies
  recentCompanies.forEach((c) => {
    activities.push({
      id: `company-${c._id}`,
      type: "COMPANY_REGISTERED",
      category: "ORGANIZATION",
      icon: "bi-building-check",
      iconColor: "#6366f1",
      title: "New Company Onboarded",
      description: `${c.name} registered on the platform.`,
      status: c.status,
      timestamp: c.createdAt || new Date(),
      metadata: {
        companyId: c._id,
        name: c.name,
        email: c.email,
      },
    });
  });

  // Map Users
  recentUsers.forEach((u) => {
    const roleLabel = u.role ? u.role.replace("_", " ") : "User";
    const compText = u.companyId?.name ? ` for ${u.companyId.name}` : "";
    activities.push({
      id: `user-${u._id}`,
      type: "USER_REGISTERED",
      category: "USER",
      icon: "bi-person-plus-fill",
      iconColor: "#0ea5e9",
      title: `New ${roleLabel} Signup`,
      description: `${u.firstName} ${u.lastName} registered${compText}.`,
      status: u.role,
      timestamp: u.createdAt || new Date(),
      metadata: {
        userId: u._id,
        email: u.email,
        role: u.role,
      },
    });
  });

  // Map Jobs
  recentJobs.forEach((j) => {
    const compName = j.companyId?.name || "A company";
    activities.push({
      id: `job-${j._id}`,
      type: "JOB_POSTED",
      category: "HIRING",
      icon: "bi-briefcase-fill",
      iconColor: "#10b981",
      title: "Job Position Opened",
      description: `${compName} posted "${j.title}" in ${j.department || "General"}.`,
      status: j.status,
      timestamp: j.createdAt || new Date(),
      metadata: {
        jobId: j._id,
        title: j.title,
        companyName: compName,
      },
    });
  });

  // Map Applications
  recentApps.forEach((a) => {
    const candName = a.candidateId ? `${a.candidateId.firstName} ${a.candidateId.lastName}` : "A candidate";
    const jobTitle = a.jobId?.title || "a role";
    const compName = a.companyId?.name || "the hiring team";
    activities.push({
      id: `app-${a._id}`,
      type: "APPLICATION_SUBMITTED",
      category: "APPLICATIONS",
      icon: "bi-file-earmark-person-fill",
      iconColor: "#f59e0b",
      title: "Job Application Submitted",
      description: `${candName} applied for ${jobTitle} at ${compName}.`,
      status: a.applicationStatus,
      timestamp: a.appliedAt || a.createdAt || new Date(),
      metadata: {
        applicationId: a._id,
        candidateName: candName,
        jobTitle,
      },
    });
  });

  // Map Interviews
  recentInterviews.forEach((i) => {
    const candName = i.candidateId ? `${i.candidateId.firstName} ${i.candidateId.lastName}` : "Candidate";
    const compName = i.companyId?.name || "Company";
    activities.push({
      id: `interview-${i._id}`,
      type: "INTERVIEW_SCHEDULED",
      category: "INTERVIEWS",
      icon: "bi-calendar-check-fill",
      iconColor: "#ec4899",
      title: "Interview Scheduled",
      description: `Round "${i.title}" scheduled for ${candName} at ${compName}.`,
      status: i.status,
      timestamp: i.createdAt || i.scheduledAt || new Date(),
      metadata: {
        interviewId: i._id,
        title: i.title,
        type: i.interviewType,
      },
    });
  });

  // Map Subscriptions
  recentSubscriptions.forEach((s) => {
    const compName = s.companyId?.name || "Organization";
    activities.push({
      id: `sub-${s._id}`,
      type: "SUBSCRIPTION_ACTIVATED",
      category: "FINANCIAL",
      icon: "bi-credit-card-2-front-fill",
      iconColor: "#8b5cf6",
      title: "Subscription Activated",
      description: `${compName} activated ${s.plan} plan (${s.billingCycle || "MONTHLY"}).`,
      status: s.status,
      timestamp: s.createdAt || s.startDate || new Date(),
      metadata: {
        plan: s.plan,
        price: s.price,
      },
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
  getSuperAdminOverview,
  getSuperAdminAnalytics,
  getRecentCompanies,
  getRecentActivities,
};
