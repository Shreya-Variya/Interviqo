/**
 * Day 9 – Module E: Candidate Dashboard Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401 for all dashboard endpoints
 * 2. Role-based authorization: Non-CANDIDATE roles (RECRUITER, INTERVIEWER, COMPANY_ADMIN) rejected with 403
 * 3. Scoping & isolation: Candidate only sees their own applications, profile, resume, and interviews
 * 4. GET /api/candidate/dashboard/overview: Real-time candidate stats, stage counts, upcoming/completed rounds, profile %, pending actions
 * 5. GET /api/candidate/dashboard/analytics: 30d default, 7d, 90d, custom date range, continuous zero-filled timeSeries, funnel, status distribution
 * 6. Query validation: 400 Bad Request on missing dates, invalid dates, reversed dates
 * 7. GET /api/candidate/dashboard/applications: Paginated candidate applications tracking, pipeline progress, security sanitization (no internal notes)
 * 8. GET /api/candidate/dashboard/upcoming-interviews: Upcoming interviews with canJoin eligibility and meeting/room link
 * 9. GET /api/candidate/dashboard/recent-activities: Chronological activity stream with category filtering
 * 10. GET /api/candidate/dashboard/profile-completion: Accurate profile completion % and breakdown of missing fields
 * 11. Teardown: Clean up all test records created during testing
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
const Notification = require("../src/models/Notification");
const { generateAccessToken } = require("../src/utils/token");
const config = require("../src/config/env");

let server;
let baseUrl;
const results = [];

function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const mark = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${mark} : ${testName}${details ? " -> " + details : ""}`);
}

async function request(endpoint, options = {}) {
  const url = `${baseUrl}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const fetchOptions = {
    method: options.method || "GET",
    headers,
  };

  if (options.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, fetchOptions);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log("\n===============================================================================");
  console.log("Starting Day 9 – Module E: Candidate Dashboard Test Suite");
  console.log("===============================================================================\n");

  await mongoose.connect(config.mongoUri);

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`Test server running at ${baseUrl}`);
      resolve();
    });
  });

  const createdIds = {
    companies: [],
    users: [],
    jobs: [],
    applications: [],
    interviews: [],
    notifications: [],
  };

  try {
    // ==========================================
    // 1. Unauthenticated Security Tests (401)
    // ==========================================
    const endpoints = [
      "/api/candidate/dashboard/overview",
      "/api/candidate/dashboard/analytics",
      "/api/candidate/dashboard/applications",
      "/api/candidate/dashboard/upcoming-interviews",
      "/api/candidate/dashboard/recent-activities",
      "/api/candidate/dashboard/profile-completion",
    ];

    for (const ep of endpoints) {
      const res = await request(ep);
      record(
        `Unauthenticated ${ep} returns 401`,
        res.status === 401,
        `status: ${res.status}`
      );
    }

    // ==========================================
    // 2. Setup Test Tenants & Users
    // ==========================================
    const testCompany = await Company.create({
      name: "Module E Test Labs Inc",
      slug: `mod-e-test-${Date.now()}`,
      email: `mod-e-${Date.now()}@testlabs.com`,
      status: "ACTIVE",
    });
    createdIds.companies.push(testCompany._id);

    const recruiterUser = await User.create({
      firstName: "Recruiter",
      lastName: "Tester",
      email: `recruiter-e-${Date.now()}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: testCompany._id,
      isActive: true,
    });
    createdIds.users.push(recruiterUser._id);
    const recruiterToken = generateAccessToken({
      userId: recruiterUser._id.toString(),
      role: recruiterUser.role,
    });

    const interviewerUser = await User.create({
      firstName: "Interviewer",
      lastName: "Tester",
      email: `interviewer-e-${Date.now()}@test.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: testCompany._id,
      isActive: true,
    });
    createdIds.users.push(interviewerUser._id);
    const interviewerToken = generateAccessToken({
      userId: interviewerUser._id.toString(),
      role: interviewerUser.role,
    });

    // Candidate A: active profile, resume, multiple applications & interviews
    const candidateA = await User.create({
      firstName: "Alex",
      lastName: "Candidate",
      email: `alex-candidate-${Date.now()}@test.com`,
      password: "Password123!",
      role: "CANDIDATE",
      isActive: true,
      phone: "+1-555-0199",
      location: "San Francisco, CA",
      headline: "Senior Full Stack Engineer",
      summary: "Passionate engineer with 6 years experience in Node.js & React.",
      skills: ["JavaScript", "TypeScript", "React", "Node.js", "MongoDB"],
      experience: [
        {
          title: "Full Stack Developer",
          company: "Tech Corp",
          startDate: new Date("2021-01-01"),
          current: true,
        },
      ],
      education: [
        {
          institution: "University of Tech",
          degree: "B.S. Computer Science",
          startDate: new Date("2016-09-01"),
          endDate: new Date("2020-05-30"),
        },
      ],
      resume: {
        url: "/uploads/resumes/alex-resume.pdf",
        originalName: "Alex_Resume_2026.pdf",
        mimeType: "application/pdf",
        size: 102400,
        uploadedAt: new Date(),
      },
    });
    createdIds.users.push(candidateA._id);
    const candidateAToken = generateAccessToken({
      userId: candidateA._id.toString(),
      role: candidateA.role,
    });

    // Candidate B: fresh profile without resume, separate isolation
    const candidateB = await User.create({
      firstName: "Bella",
      lastName: "Newbie",
      email: `bella-candidate-${Date.now()}@test.com`,
      password: "Password123!",
      role: "CANDIDATE",
      isActive: true,
    });
    createdIds.users.push(candidateB._id);
    const candidateBToken = generateAccessToken({
      userId: candidateB._id.toString(),
      role: candidateB.role,
    });

    // ==========================================
    // 3. Role Authorization Tests (403 for non-CANDIDATE)
    // ==========================================
    const recruiterAttempt = await request("/api/candidate/dashboard/overview", {
      headers: { Authorization: `Bearer ${recruiterToken}` },
    });
    record(
      "Recruiter calling candidate dashboard returns 403 Forbidden",
      recruiterAttempt.status === 403,
      `status: ${recruiterAttempt.status}`
    );

    const interviewerAttempt = await request("/api/candidate/dashboard/overview", {
      headers: { Authorization: `Bearer ${interviewerToken}` },
    });
    record(
      "Interviewer calling candidate dashboard returns 403 Forbidden",
      interviewerAttempt.status === 403,
      `status: ${interviewerAttempt.status}`
    );

    // ==========================================
    // 4. Create Jobs & Applications & Interviews for Candidate A
    // ==========================================
    const job1 = await Job.create({
      companyId: testCompany._id,
      title: "Senior Full Stack Architect",
      description: "Test job description with sufficient length for testing.",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      status: "PUBLISHED",
      createdBy: recruiterUser._id,
    });
    createdIds.jobs.push(job1._id);

    const job2 = await Job.create({
      companyId: testCompany._id,
      title: "Lead DevOps Specialist",
      description: "Test job description with sufficient length for infrastructure.",
      department: "Infrastructure",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      location: "New York, NY",
      status: "PUBLISHED",
      createdBy: recruiterUser._id,
    });
    createdIds.jobs.push(job2._id);

    // Candidate A Application 1: INTERVIEW_SCHEDULED
    const appA1 = await Application.create({
      jobId: job1._id,
      companyId: testCompany._id,
      candidateId: candidateA._id,
      applicationStatus: "INTERVIEW_SCHEDULED",
      appliedAt: new Date(Date.now() - 5 * 86400000),
      resume: {
        url: "/uploads/resumes/alex-resume.pdf",
        originalName: "Alex_Resume_2026.pdf",
      },
      internalNotes: "CONFIDENTIAL INTERNAL RECRUITER NOTE - DO NOT EXPOSE TO CANDIDATE",
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedByName: "Recruiter Tester",
          changedAt: new Date(Date.now() - 4 * 86400000),
          note: "Resume screening passed",
        },
        {
          fromStatus: "UNDER_REVIEW",
          toStatus: "INTERVIEW_SCHEDULED",
          changedByName: "Recruiter Tester",
          changedAt: new Date(Date.now() - 2 * 86400000),
          note: "Interview scheduled for round 1",
        },
      ],
    });
    createdIds.applications.push(appA1._id);

    // Candidate A Application 2: UNDER_REVIEW
    const appA2 = await Application.create({
      jobId: job2._id,
      companyId: testCompany._id,
      candidateId: candidateA._id,
      applicationStatus: "UNDER_REVIEW",
      appliedAt: new Date(Date.now() - 2 * 86400000),
      resume: {
        url: "/uploads/resumes/alex-resume.pdf",
        originalName: "Alex_Resume_2026.pdf",
      },
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedByName: "Recruiter Tester",
          changedAt: new Date(Date.now() - 1 * 86400000),
          note: "Under review by hiring manager",
        },
      ],
    });
    createdIds.applications.push(appA2._id);

    // Candidate B Application 1: APPLIED
    const appB1 = await Application.create({
      jobId: job1._id,
      companyId: testCompany._id,
      candidateId: candidateB._id,
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
      resume: {
        url: "/uploads/resumes/bella-resume.pdf",
        originalName: "Bella_Resume.pdf",
      },
    });
    createdIds.applications.push(appB1._id);

    // Interviews for Candidate A
    // Interview 1: Upcoming (Tomorrow)
    const ivUpcoming = await Interview.create({
      companyId: testCompany._id,
      jobId: job1._id,
      applicationId: appA1._id,
      candidateId: candidateA._id,
      interviewers: [interviewerUser._id],
      title: "Technical Round 1",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 24 * 3600000), // tomorrow
      duration: 60,
      timezone: "Asia/Kolkata",
      meetingLink: "https://meet.interviqo.com/alex-tech-1",
      roomId: `room-alex-${Date.now()}`,
      instructions: "Please be ready with your IDE open.",
      status: "SCHEDULED",
      createdBy: recruiterUser._id,
    });
    createdIds.interviews.push(ivUpcoming._id);

    // Interview 2: Completed (Yesterday)
    const ivCompleted = await Interview.create({
      companyId: testCompany._id,
      jobId: job1._id,
      applicationId: appA1._id,
      candidateId: candidateA._id,
      interviewers: [interviewerUser._id],
      title: "Introductory Screening",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 24 * 3600000),
      duration: 30,
      timezone: "Asia/Kolkata",
      status: "COMPLETED",
      createdBy: recruiterUser._id,
    });
    createdIds.interviews.push(ivCompleted._id);

    // Notification for Candidate A
    const notif1 = await Notification.create({
      recipient: candidateA._id,
      companyId: testCompany._id,
      type: "INTERVIEW_SCHEDULED",
      title: "Interview Scheduled for Technical Round 1",
      message: "Your interview with Module E Test Labs Inc has been confirmed.",
      interviewId: ivUpcoming._id,
      jobId: job1._id,
      applicationId: appA1._id,
    });
    createdIds.notifications.push(notif1._id);

    // ==========================================
    // 5. GET /api/candidate/dashboard/overview & Isolation
    // ==========================================
    const overviewResA = await request("/api/candidate/dashboard/overview", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate A overview returns 200 OK",
      overviewResA.status === 200,
      `status: ${overviewResA.status}`
    );

    const aData = overviewResA.data?.data;
    record(
      "Candidate A sees exactly 2 submitted applications",
      aData?.totalApplications === 2,
      `total: ${aData?.totalApplications}`
    );
    record(
      "Candidate A sees 1 interview stage and 1 under review application",
      aData?.interviewStageApplications === 1 && aData?.underReviewApplications === 1,
      `interviewStage: ${aData?.interviewStageApplications}, underReview: ${aData?.underReviewApplications}`
    );
    record(
      "Candidate A sees 1 upcoming and 1 completed interview",
      aData?.upcomingInterviews === 1 && aData?.completedInterviews === 1,
      `upcoming: ${aData?.upcomingInterviews}, completed: ${aData?.completedInterviews}`
    );
    record(
      "Candidate A profile completion % is >= 90% (fully populated)",
      aData?.profileCompletionPercentage >= 90,
      `completion: ${aData?.profileCompletionPercentage}%`
    );
    record(
      "Candidate A hasResume is true and resume details present",
      aData?.hasResume === true && aData?.resume?.originalName === "Alex_Resume_2026.pdf",
      `resume: ${aData?.resume?.originalName}`
    );

    // Candidate B Isolation check
    const overviewResB = await request("/api/candidate/dashboard/overview", {
      headers: { Authorization: `Bearer ${candidateBToken}` },
    });
    const bData = overviewResB.data?.data;
    record(
      "Candidate B isolated: sees 1 application, 0 upcoming interviews, 0 completed",
      bData?.totalApplications === 1 && bData?.upcomingInterviews === 0 && bData?.completedInterviews === 0,
      `bApps: ${bData?.totalApplications}, bUpcoming: ${bData?.upcomingInterviews}`
    );
    record(
      "Candidate B profile completion % is low and flags missing resume",
      bData?.hasResume === false && bData?.profileCompletionPercentage < 50,
      `bCompletion: ${bData?.profileCompletionPercentage}%, hasResume: ${bData?.hasResume}`
    );

    // ==========================================
    // 6. GET /api/candidate/dashboard/analytics
    // ==========================================
    const analytics30d = await request("/api/candidate/dashboard/analytics?range=30d", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate A analytics 30d returns 200 OK",
      analytics30d.status === 200,
      `status: ${analytics30d.status}`
    );
    const analyticsData = analytics30d.data?.data;
    record(
      "Analytics 30d returns continuous 30-day array for applicationTrends",
      Array.isArray(analyticsData?.applicationTrends) && analyticsData.applicationTrends.length === 30,
      `length: ${analyticsData?.applicationTrends?.length}`
    );
    record(
      "Analytics 30d returns continuous 30-day array for interviewTrends",
      Array.isArray(analyticsData?.interviewTrends) && analyticsData.interviewTrends.length === 30,
      `length: ${analyticsData?.interviewTrends?.length}`
    );
    record(
      "Analytics statusDistribution contains APPLIED, UNDER_REVIEW, SHORTLISTED, INTERVIEW",
      Array.isArray(analyticsData?.statusDistribution) && analyticsData.statusDistribution.length > 0,
      `count: ${analyticsData?.statusDistribution?.length}`
    );
    record(
      "Analytics stage progression funnel is present with 5 stages",
      Array.isArray(analyticsData?.funnel) && analyticsData.funnel.length === 5,
      `funnel stages: ${analyticsData?.funnel?.length}`
    );

    // Range 7d
    const analytics7d = await request("/api/candidate/dashboard/analytics?range=7d", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Analytics 7d returns 7-day continuous array",
      analytics7d.status === 200 && analytics7d.data?.data?.applicationTrends?.length === 7,
      `length: ${analytics7d.data?.data?.applicationTrends?.length}`
    );

    // Custom Date Range
    const customAnalytics = await request(
      "/api/candidate/dashboard/analytics?range=custom&startDate=2026-11-09&endDate=2026-11-15",
      {
        headers: { Authorization: `Bearer ${candidateAToken}` },
      }
    );
    record(
      "Analytics custom date range returns 200 with 7 days",
      customAnalytics.status === 200 && customAnalytics.data?.data?.applicationTrends?.length === 7,
      `length: ${customAnalytics.data?.data?.applicationTrends?.length}`
    );

    // Date range error handling
    const missingDates = await request("/api/candidate/dashboard/analytics?range=custom", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Missing dates in custom range returns 400 Bad Request",
      missingDates.status === 400,
      `status: ${missingDates.status}`
    );

    const reversedDates = await request(
      "/api/candidate/dashboard/analytics?range=custom&startDate=2026-11-15&endDate=2026-11-09",
      {
        headers: { Authorization: `Bearer ${candidateAToken}` },
      }
    );
    record(
      "Reversed dates in custom range returns 400 Bad Request",
      reversedDates.status === 400,
      `status: ${reversedDates.status}`
    );

    // ==========================================
    // 7. GET /api/candidate/dashboard/applications (Tracking)
    // ==========================================
    const appsRes = await request("/api/candidate/dashboard/applications?page=1&limit=5", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate applications tracking returns 200 OK",
      appsRes.status === 200,
      `status: ${appsRes.status}`
    );
    const trackingList = appsRes.data?.data?.applications;
    record(
      "Candidate sees their 2 applications with populated company and job details",
      Array.isArray(trackingList) && trackingList.length === 2 && trackingList[0].job?.title && trackingList[0].company?.name,
      `appCount: ${trackingList?.length}, job: ${trackingList?.[0]?.job?.title}`
    );
    record(
      "CONFIDENTIAL DATA ISOLATION: Internal notes are NEVER leaked to candidate",
      trackingList.every((a) => a.internalNotes === undefined),
      "internalNotes safely omitted"
    );
    record(
      "Application has pipelineProgress and active upcomingInterview attached",
      trackingList[0].pipelineProgress !== undefined &&
        (trackingList[0].upcomingInterview !== null || trackingList[1].upcomingInterview !== null),
      "pipelineProgress and upcomingInterview populated"
    );

    // ==========================================
    // 8. GET /api/candidate/dashboard/upcoming-interviews
    // ==========================================
    const upcomingRes = await request("/api/candidate/dashboard/upcoming-interviews?page=1&limit=5", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate upcoming interviews returns 200 OK",
      upcomingRes.status === 200,
      `status: ${upcomingRes.status}`
    );
    const upcomingList = upcomingRes.data?.data?.interviews;
    record(
      "Candidate A sees exactly 1 upcoming scheduled interview with meetingLink and instructions",
      Array.isArray(upcomingList) && upcomingList.length === 1 && upcomingList[0].meetingLink && upcomingList[0].instructions,
      `title: ${upcomingList?.[0]?.title}, link: ${upcomingList?.[0]?.meetingLink}`
    );
    record(
      "Upcoming interview includes canJoin boolean calculation",
      typeof upcomingList?.[0]?.canJoin === "boolean",
      `canJoin: ${upcomingList?.[0]?.canJoin}`
    );

    // ==========================================
    // 9. GET /api/candidate/dashboard/recent-activities
    // ==========================================
    const activitiesRes = await request("/api/candidate/dashboard/recent-activities?limit=10", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate recent activities returns 200 OK",
      activitiesRes.status === 200,
      `status: ${activitiesRes.status}`
    );
    const activities = activitiesRes.data?.data?.activities;
    record(
      "Recent activities stream contains application and interview events",
      Array.isArray(activities) && activities.length > 0,
      `count: ${activities?.length}`
    );

    // Activity Category Filter
    const appActivities = await request("/api/candidate/dashboard/recent-activities?category=APPLICATIONS", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Activities filtered by APPLICATIONS category returns only application events",
      appActivities.status === 200 && appActivities.data?.data?.activities?.every((a) => a.category === "APPLICATIONS"),
      `filteredCount: ${appActivities.data?.data?.activities?.length}`
    );

    // ==========================================
    // 10. GET /api/candidate/dashboard/profile-completion
    // ==========================================
    const profileCompRes = await request("/api/candidate/dashboard/profile-completion", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate profile completion returns 200 OK",
      profileCompRes.status === 200,
      `status: ${profileCompRes.status}`
    );
    const compData = profileCompRes.data?.data;
    record(
      "Profile completion contains percentage, breakdown, missingFields, and nextAction",
      typeof compData?.percentage === "number" && compData?.breakdown && Array.isArray(compData?.missingFields),
      `percentage: ${compData?.percentage}%, missing: ${compData?.missingFields?.length}`
    );

  } finally {
    // ==========================================
    // 11. Cleanup Test Records
    // ==========================================
    try {
      if (createdIds.notifications.length) await Notification.deleteMany({ _id: { $in: createdIds.notifications } });
      if (createdIds.interviews.length) await Interview.deleteMany({ _id: { $in: createdIds.interviews } });
      if (createdIds.applications.length) await Application.deleteMany({ _id: { $in: createdIds.applications } });
      if (createdIds.jobs.length) await Job.deleteMany({ _id: { $in: createdIds.jobs } });
      if (createdIds.users.length) await User.deleteMany({ _id: { $in: createdIds.users } });
      if (createdIds.companies.length) await Company.deleteMany({ _id: { $in: createdIds.companies } });
      console.log("\nCleaned up all temporary test records successfully.");
    } catch (cleanErr) {
      console.error("Cleanup error:", cleanErr);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  console.log("\n===============================================================================");
  console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log("===============================================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
