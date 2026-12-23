const mongoose = require("mongoose");
const Application = require("../models/Application");
const Job = require("../models/Job");
const User = require("../models/User");
const { syncOrphanedApplications } = require("./applicationService");

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Common calculation for recruitment conversion rates
 */
const calculateConversionRates = (stages, total) => {
  const reviewedAndBeyond =
    stages.underReview + stages.shortlisted + stages.interview + stages.selected;
  const shortlistedAndBeyond = stages.shortlisted + stages.interview + stages.selected;
  const interviewAndBeyond = stages.interview + stages.selected;

  const appliedToReview = total > 0 ? Number(((reviewedAndBeyond / total) * 100).toFixed(1)) : 0;
  const reviewToShortlist =
    reviewedAndBeyond > 0 ? Number(((shortlistedAndBeyond / reviewedAndBeyond) * 100).toFixed(1)) : 0;
  const shortlistToInterview =
    shortlistedAndBeyond > 0 ? Number(((interviewAndBeyond / shortlistedAndBeyond) * 100).toFixed(1)) : 0;
  const interviewToSelected =
    interviewAndBeyond > 0 ? Number(((stages.selected / interviewAndBeyond) * 100).toFixed(1)) : 0;
  const overallSelectedRate = total > 0 ? Number(((stages.selected / total) * 100).toFixed(1)) : 0;

  return {
    appliedToReview,
    appliedToUnderReview: appliedToReview,
    reviewToShortlist,
    underReviewToShortlisted: reviewToShortlist,
    shortlistToInterview,
    shortlistedToInterview: shortlistToInterview,
    interviewToSelected,
    overallSelectedRate,
  };
};

/**
 * Company-scoped application statistics & recruitment overview
 * (Used for Company Admin and Recruiter dashboard analytics)
 */
const getCompanyApplicationsOverview = async ({
  companyId,
  user,
  query = {},
}) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // Purge any orphaned applications whose candidate was deleted
  await syncOrphanedApplications(companyId);

  const match = {
    companyId: new mongoose.Types.ObjectId(companyId),
  };

  // Job Filter
  if (query.jobId && query.jobId !== "ALL") {
    if (!isValidObjectId(query.jobId)) {
      const error = new Error("Invalid job ID");
      error.statusCode = 400;
      throw error;
    }
    match.jobId = new mongoose.Types.ObjectId(query.jobId);
  }

  // Date Range Filters
  if (query.startDate || query.endDate) {
    match.appliedAt = {};
    if (query.startDate) {
      const sDate = new Date(query.startDate);
      if (!isNaN(sDate.getTime())) match.appliedAt.$gte = sDate;
    }
    if (query.endDate) {
      const eDate = new Date(query.endDate);
      if (!isNaN(eDate.getTime())) match.appliedAt.$lte = eDate;
    }
    if (Object.keys(match.appliedAt).length === 0) {
      delete match.appliedAt;
    }
  }

  // Perform aggregation
  const [facetResult] = await Application.aggregate([
    { $match: match },
    {
      $facet: {
        statusCounts: [
          {
            $group: {
              _id: "$applicationStatus",
              count: { $sum: 1 },
            },
          },
        ],
        totalCount: [{ $count: "total" }],
        jobBreakdown: [
          {
            $group: {
              _id: "$jobId",
              total: { $sum: 1 },
              applied: { $sum: { $cond: [{ $eq: ["$applicationStatus", "APPLIED"] }, 1, 0] } },
              underReview: { $sum: { $cond: [{ $eq: ["$applicationStatus", "UNDER_REVIEW"] }, 1, 0] } },
              shortlisted: { $sum: { $cond: [{ $eq: ["$applicationStatus", "SHORTLISTED"] }, 1, 0] } },
              interview: {
                $sum: {
                  $cond: [
                    { $in: ["$applicationStatus", ["INTERVIEW", "INTERVIEW_SCHEDULED"]] },
                    1,
                    0,
                  ],
                },
              },
              selected: {
                $sum: {
                  $cond: [
                    { $in: ["$applicationStatus", ["SELECTED", "OFFERED", "HIRED"]] },
                    1,
                    0,
                  ],
                },
              },
              rejected: { $sum: { $cond: [{ $eq: ["$applicationStatus", "REJECTED"] }, 1, 0] } },
              withdrawn: { $sum: { $cond: [{ $eq: ["$applicationStatus", "WITHDRAWN"] }, 1, 0] } },
            },
          },
          { $sort: { total: -1 } },
          { $limit: 10 },
          {
            $lookup: {
              from: "jobs",
              localField: "_id",
              foreignField: "_id",
              as: "jobDetails",
            },
          },
          { $unwind: { path: "$jobDetails", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              jobId: "$_id",
              title: { $ifNull: ["$jobDetails.title", "Requisition"] },
              department: { $ifNull: ["$jobDetails.department", "General"] },
              status: { $ifNull: ["$jobDetails.status", "CLOSED"] },
              total: 1,
              applied: 1,
              underReview: 1,
              shortlisted: 1,
              interview: 1,
              selected: 1,
              rejected: 1,
              withdrawn: 1,
            },
          },
        ],
        recentApplications: [
          { $sort: { appliedAt: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "users",
              localField: "candidateId",
              foreignField: "_id",
              as: "candidate",
            },
          },
          { $unwind: { path: "$candidate", preserveNullAndEmptyArrays: true } },
          {
            $lookup: {
              from: "jobs",
              localField: "jobId",
              foreignField: "_id",
              as: "job",
            },
          },
          { $unwind: { path: "$job", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              applicationStatus: 1,
              appliedAt: 1,
              candidate: {
                _id: "$candidate._id",
                firstName: "$candidate.firstName",
                lastName: "$candidate.lastName",
                fullName: {
                  $trim: {
                    input: {
                      $concat: [
                        { $ifNull: ["$candidate.firstName", ""] },
                        " ",
                        { $ifNull: ["$candidate.lastName", ""] },
                      ],
                    },
                  },
                },
                email: "$candidate.email",
                phone: "$candidate.phone",
                location: "$candidate.location",
              },
              candidateId: {
                _id: "$candidate._id",
                firstName: "$candidate.firstName",
                lastName: "$candidate.lastName",
                fullName: {
                  $trim: {
                    input: {
                      $concat: [
                        { $ifNull: ["$candidate.firstName", ""] },
                        " ",
                        { $ifNull: ["$candidate.lastName", ""] },
                      ],
                    },
                  },
                },
                email: "$candidate.email",
                phone: "$candidate.phone",
                location: "$candidate.location",
              },
              job: {
                _id: "$job._id",
                title: "$job.title",
                department: "$job.department",
                location: "$job.location",
                employmentType: "$job.employmentType",
                status: "$job.status",
              },
              jobId: {
                _id: "$job._id",
                title: "$job.title",
                department: "$job.department",
                location: "$job.location",
                employmentType: "$job.employmentType",
                status: "$job.status",
              },
            },
          },
        ],
      },
    },
  ]);

  const stages = {
    applied: 0,
    underReview: 0,
    shortlisted: 0,
    interview: 0,
    selected: 0,
    rejected: 0,
    withdrawn: 0,
  };

  if (facetResult && Array.isArray(facetResult.statusCounts)) {
    facetResult.statusCounts.forEach((item) => {
      const st = item._id;
      const count = item.count || 0;
      if (st === "APPLIED") stages.applied += count;
      else if (st === "UNDER_REVIEW") stages.underReview += count;
      else if (st === "SHORTLISTED") stages.shortlisted += count;
      else if (st === "INTERVIEW" || st === "INTERVIEW_SCHEDULED") stages.interview += count;
      else if (st === "SELECTED" || st === "OFFERED" || st === "HIRED") stages.selected += count;
      else if (st === "REJECTED") stages.rejected += count;
      else if (st === "WITHDRAWN") stages.withdrawn += count;
    });
  }

  const total = facetResult?.totalCount?.[0]?.total || 0;
  const activeCount =
    stages.applied + stages.underReview + stages.shortlisted + stages.interview;

  const conversionRates = calculateConversionRates(stages, total);

  return {
    totalApplications: total,
    activeCount,
    stages,
    conversionRates,
    jobWiseSummary: facetResult?.jobBreakdown || [],
    recentApplications: facetResult?.recentApplications || [],
  };
};

/**
 * Get recent applications for company workspace
 */
const getCompanyRecentApplications = async ({ companyId, limit = 5, jobId = null }) => {
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  // Purge any orphaned applications whose candidate was deleted
  await syncOrphanedApplications(companyId);

  const query = { companyId: new mongoose.Types.ObjectId(companyId) };

  if (jobId && jobId !== "ALL") {
    if (!isValidObjectId(jobId)) {
      const error = new Error("Invalid job ID");
      error.statusCode = 400;
      throw error;
    }
    query.jobId = new mongoose.Types.ObjectId(jobId);
  }

  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 5));

  const applications = await Application.find(query)
    .sort({ appliedAt: -1 })
    .limit(safeLimit)
    .populate("candidateId", "firstName lastName email phone location avatar")
    .populate("jobId", "title department employmentType workplaceType location status")
    .lean();

  return applications
    .filter((app) => app.candidateId != null)
    .map((app) => ({
      _id: app._id,
      applicationStatus: app.applicationStatus,
      appliedAt: app.appliedAt,
      resume: app.resume,
      candidate: app.candidateId,
      candidateId: app.candidateId,
      job: app.jobId,
      jobId: app.jobId,
    }));
};

/**
 * Candidate Career Dashboard Overview
 */
const getCandidateApplicationsOverview = async ({ candidateId }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const applications = await Application.find({
    candidateId: new mongoose.Types.ObjectId(candidateId),
  })
    .sort({ appliedAt: -1 })
    .populate("companyId", "name logo industry location")
    .populate("jobId", "title department employmentType workplaceType location status")
    .lean();

  const total = applications.length;

  const stages = {
    applied: 0,
    underReview: 0,
    shortlisted: 0,
    interview: 0,
    selected: 0,
    rejected: 0,
    withdrawn: 0,
  };

  const timelineTransitions = [];

  applications.forEach((app) => {
    const st = app.applicationStatus;
    if (st === "APPLIED") stages.applied += 1;
    else if (st === "UNDER_REVIEW") stages.underReview += 1;
    else if (st === "SHORTLISTED") stages.shortlisted += 1;
    else if (st === "INTERVIEW" || st === "INTERVIEW_SCHEDULED") stages.interview += 1;
    else if (st === "SELECTED" || st === "OFFERED" || st === "HIRED") stages.selected += 1;
    else if (st === "REJECTED") stages.rejected += 1;
    else if (st === "WITHDRAWN") stages.withdrawn += 1;

    if (Array.isArray(app.statusHistory)) {
      app.statusHistory.forEach((h) => {
        timelineTransitions.push({
          applicationId: app._id,
          jobTitle: app.jobId?.title || "Requisition",
          companyName: app.companyId?.name || "Company",
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          changedAt: h.changedAt,
          note: h.note || "",
        });
      });
    }
  });

  // Sort timeline transitions descending
  timelineTransitions.sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));

  const activeCount =
    stages.applied + stages.underReview + stages.shortlisted + stages.interview;

  return {
    totalApplications: total,
    activeCount,
    stages,
    recentApplications: applications.slice(0, 5),
    timeline: timelineTransitions.slice(0, 10),
  };
};

module.exports = {
  getCompanyApplicationsOverview,
  getCompanyRecentApplications,
  getCandidateApplicationsOverview,
};
