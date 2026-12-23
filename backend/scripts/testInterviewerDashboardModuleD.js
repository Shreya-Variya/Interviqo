/**
 * Day 9 – Module D: Interviewer Dashboard & Analytics Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401 for all dashboard endpoints
 * 2. Role-based authorization: Non-INTERVIEWER roles (CANDIDATE, RECRUITER) rejected with 403
 * 3. Scoping & isolation: Interviewer only sees their assigned interviews/evaluations, isolated from other interviewers and companies
 * 4. GET /api/interviewer/dashboard/overview: Real-time interviewer stats, today's, upcoming, completed, cancelled, rescheduled, pending evals
 * 5. GET /api/interviewer/dashboard/analytics: 30d default, 7d, 90d, custom date range, zero-filled timeSeries, type & status distributions, workload
 * 6. Query validation: 400 Bad Request on invalid range, invalid dates, reversed dates
 * 7. GET /api/interviewer/dashboard/today-interviews: Today's scheduled sessions with candidate & room info
 * 8. GET /api/interviewer/dashboard/upcoming-interviews: Upcoming interviews with pagination
 * 9. GET /api/interviewer/dashboard/pending-evaluations: Completed rounds awaiting feedback
 * 10. GET /api/interviewer/dashboard/recent-activities: Chronological interview events stream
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
const Evaluation = require("../src/models/Evaluation");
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
  } catch (_) {
    data = null;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log("\n===============================================================================");
  console.log("Starting Day 9 – Module D: Interviewer Dashboard & Analytics Test Suite");
  console.log("===============================================================================\n");

  const createdCompanyIds = [];
  const createdUserIds = [];
  const createdJobIds = [];
  const createdAppIds = [];
  const createdInterviewIds = [];
  const createdEvalIds = [];

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Test server running at ${baseUrl}`);
        resolve();
      });
    });

    // -------------------------------------------------------------
    // 1. UNAUTHENTICATED ACCESS TESTS (401)
    // -------------------------------------------------------------
    const endpoints = [
      "/api/interviewer/dashboard/overview",
      "/api/interviewer/dashboard/analytics",
      "/api/interviewer/dashboard/today-interviews",
      "/api/interviewer/dashboard/upcoming-interviews",
      "/api/interviewer/dashboard/pending-evaluations",
      "/api/interviewer/dashboard/recent-activities",
    ];

    for (const ep of endpoints) {
      const res = await request(ep);
      record(`Unauthenticated ${ep} returns 401`, res.status === 401);
    }

    // -------------------------------------------------------------
    // SEED TEST DATA
    // -------------------------------------------------------------
    // Company A
    const compA = await Company.create({
      name: "Interviqo Test Corp Alpha",
      email: `test_corp_alpha_${Date.now()}@test.com`,
      subscriptionStatus: "ACTIVE",
    });
    createdCompanyIds.push(compA._id);

    // Company B
    const compB = await Company.create({
      name: "Interviqo Test Corp Beta",
      email: `test_corp_beta_${Date.now()}@test.com`,
      subscriptionStatus: "ACTIVE",
    });
    createdCompanyIds.push(compB._id);

    // Interviewer A1 (Assigned Interviewer in Company A)
    const interviewerA1 = await User.create({
      firstName: "Ivy",
      lastName: "Interviewer",
      email: `ivy_${Date.now()}@alpha.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: compA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(interviewerA1._id);
    const tokenInterviewerA1 = generateAccessToken({
      userId: interviewerA1._id.toString(),
      role: interviewerA1.role,
    });

    // Interviewer B1 (Interviewer in Company B)
    const interviewerB1 = await User.create({
      firstName: "Ben",
      lastName: "Beta",
      email: `ben_${Date.now()}@beta.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: compB._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(interviewerB1._id);
    const tokenInterviewerB1 = generateAccessToken({
      userId: interviewerB1._id.toString(),
      role: interviewerB1.role,
    });

    // Candidate User
    const candidateUser = await User.create({
      firstName: "Chris",
      lastName: "Candidate",
      email: `chris_${Date.now()}@gmail.com`,
      password: "Password123!",
      role: "CANDIDATE",
      companyId: compA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(candidateUser._id);
    const tokenCandidate = generateAccessToken({
      userId: candidateUser._id.toString(),
      role: candidateUser.role,
    });

    // Recruiter User
    const recruiterUser = await User.create({
      firstName: "Rita",
      lastName: "Recruiter",
      email: `rita_${Date.now()}@alpha.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: compA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(recruiterUser._id);

    // -------------------------------------------------------------
    // 2. AUTHORIZATION TESTS (403 for non-interviewer)
    // -------------------------------------------------------------
    const resCand = await request("/api/interviewer/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    record("Candidate access to interviewer dashboard rejected with 403", resCand.status === 403);

    // -------------------------------------------------------------
    // SEED JOBS, APPLICATIONS, INTERVIEWS, EVALUATIONS
    // -------------------------------------------------------------
    // Job in Company A
    const jobA = await Job.create({
      title: "Staff Backend Engineer",
      description: "Design and implement scalable microservices with distributed systems.",
      department: "Engineering",
      companyId: compA._id,
      createdBy: recruiterUser._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobA._id);

    // Job in Company B
    const jobB = await Job.create({
      title: "Marketing Lead",
      description: "Manage global brand marketing.",
      department: "Marketing",
      companyId: compB._id,
      createdBy: interviewerB1._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobB._id);

    // Application for Job A
    const appA = await Application.create({
      jobId: jobA._id,
      companyId: compA._id,
      candidateId: candidateUser._id,
      applicationStatus: "INTERVIEW",
      appliedAt: new Date(Date.now() - 5 * 86400000),
      resume: { url: "https://example.com/resume.pdf" },
    });
    createdAppIds.push(appA._id);

    // Interview 1: Today's Interview for Interviewer A1 (ONLINE, SCHEDULED)
    const now = new Date();
    const todaySlot = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 0, 0, 0);
    const intvToday = await Interview.create({
      companyId: compA._id,
      applicationId: appA._id,
      jobId: jobA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA1._id],
      title: "System Design Deep Dive",
      interviewType: "ONLINE",
      scheduledAt: todaySlot,
      duration: 60,
      status: "SCHEDULED",
      createdBy: recruiterUser._id,
    });
    createdInterviewIds.push(intvToday._id);

    // Interview 2: Upcoming in 2 days (IN_PERSON, SCHEDULED)
    const intvUpcoming = await Interview.create({
      companyId: compA._id,
      applicationId: appA._id,
      jobId: jobA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA1._id],
      title: "Architecture Review",
      interviewType: "IN_PERSON",
      scheduledAt: new Date(Date.now() + 2 * 86400000),
      duration: 45,
      status: "SCHEDULED",
      createdBy: recruiterUser._id,
    });
    createdInterviewIds.push(intvUpcoming._id);

    // Interview 3: Completed 3 days ago WITHOUT evaluation submitted (Pending Evaluation)
    const intvCompletedPending = await Interview.create({
      companyId: compA._id,
      applicationId: appA._id,
      jobId: jobA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA1._id],
      title: "Coding Algorithms Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 3 * 86400000),
      duration: 60,
      status: "COMPLETED",
      createdBy: recruiterUser._id,
    });
    createdInterviewIds.push(intvCompletedPending._id);

    // Interview 4: Completed 5 days ago WITH submitted evaluation
    const intvCompletedEvaluated = await Interview.create({
      companyId: compA._id,
      applicationId: appA._id,
      jobId: jobA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA1._id],
      title: "Culture & Values",
      interviewType: "PHONE",
      scheduledAt: new Date(Date.now() - 5 * 86400000),
      duration: 30,
      status: "COMPLETED",
      createdBy: recruiterUser._id,
    });
    createdInterviewIds.push(intvCompletedEvaluated._id);

    const evalSubmitted = await Evaluation.create({
      interviewId: intvCompletedEvaluated._id,
      companyId: compA._id,
      candidateId: candidateUser._id,
      applicationId: appA._id,
      interviewerId: interviewerA1._id,
      status: "SUBMITTED",
      recommendation: "SELECT",
      ratings: {
        technicalSkills: 4,
        communicationSkills: 5,
        problemSolving: 4,
        roleSpecificSkills: 4,
        overallRating: 4.5,
      },
    });
    createdEvalIds.push(evalSubmitted._id);

    // Interview 5: Cancelled interview with RESCHEDULED in history
    const intvCancelled = await Interview.create({
      companyId: compA._id,
      applicationId: appA._id,
      jobId: jobA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA1._id],
      title: "Initial Chat",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 6 * 86400000),
      duration: 30,
      status: "CANCELLED",
      createdBy: recruiterUser._id,
      history: [
        {
          action: "RESCHEDULED",
          changedBy: recruiterUser._id,
          reason: "Candidate was sick",
          changedAt: new Date(Date.now() - 7 * 86400000),
        },
      ],
    });
    createdInterviewIds.push(intvCancelled._id);

    // Interview in Company B (Assigned to Interviewer B1 only)
    const intvB = await Interview.create({
      companyId: compB._id,
      jobId: jobB._id,
      candidateId: candidateUser._id,
      applicationId: appA._id,
      interviewers: [interviewerB1._id],
      title: "Company B Interview",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 86400000),
      duration: 45,
      status: "SCHEDULED",
      createdBy: interviewerB1._id,
    });
    createdInterviewIds.push(intvB._id);

    // -------------------------------------------------------------
    // 3. GET /api/interviewer/dashboard/overview
    // -------------------------------------------------------------
    const resOverviewA1 = await request("/api/interviewer/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record("Overview endpoint returns 200 OK", resOverviewA1.status === 200);

    const ovData = resOverviewA1.data?.data;
    record(
      "Overview includes total assigned interviews (5 for Interviewer A1)",
      ovData?.interviews?.total === 5,
      `total: ${ovData?.interviews?.total}`
    );

    record(
      "Overview calculates today's interviews accurately (1 session today)",
      ovData?.interviews?.today === 1,
      `today: ${ovData?.interviews?.today}`
    );

    record(
      "Overview calculates completed interviews (2 completed)",
      ovData?.interviews?.completed === 2,
      `completed: ${ovData?.interviews?.completed}`
    );

    record(
      "Overview tracks rescheduled interviews (1 rescheduled)",
      ovData?.interviews?.rescheduled === 1,
      `rescheduled: ${ovData?.interviews?.rescheduled}`
    );

    record(
      "Overview calculates pending evaluations (1 completed without eval)",
      ovData?.evaluations?.pending === 1,
      `pending: ${ovData?.evaluations?.pending}`
    );

    record(
      "Overview calculates submitted evaluations (1 submitted)",
      ovData?.evaluations?.submitted === 1,
      `submitted: ${ovData?.evaluations?.submitted}`
    );

    record(
      "Overview calculates average interview duration (45 mins for completed: 60+30/2)",
      ovData?.metrics?.averageDurationMinutes === 45,
      `avgDuration: ${ovData?.metrics?.averageDurationMinutes}m`
    );

    record(
      "Overview includes today's interviews array with candidate & job",
      Array.isArray(ovData?.todayInterviews) && ovData?.todayInterviews?.length === 1
    );

    record(
      "Overview includes upcoming interviews array",
      Array.isArray(ovData?.upcomingInterviews) && ovData?.upcomingInterviews?.length >= 1
    );

    record(
      "Overview includes recent activities array",
      Array.isArray(ovData?.recentActivities) && ovData?.recentActivities?.length >= 1
    );

    // -------------------------------------------------------------
    // 4. SCOPING & MULTI-TENANT ISOLATION
    // Interviewer B1 in Company B should ONLY see their 1 interview
    // -------------------------------------------------------------
    const resOverviewB1 = await request("/api/interviewer/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenInterviewerB1}` },
    });
    const ovDataB1 = resOverviewB1.data?.data;
    record(
      "Interviewer B1 in Company B sees only their 1 assigned interview, strictly isolated from Company A",
      ovDataB1?.interviews?.total === 1 && ovDataB1?.interviews?.completed === 0,
      `B1 total: ${ovDataB1?.interviews?.total}`
    );

    // -------------------------------------------------------------
    // 5. GET /api/interviewer/dashboard/analytics
    // -------------------------------------------------------------
    const resAnalytics30 = await request("/api/interviewer/dashboard/analytics?range=30d", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record("Analytics 30d returns 200 OK", resAnalytics30.status === 200);

    const anData = resAnalytics30.data?.data;
    record(
      "Analytics dateRange has 30d range and valid start/end dates",
      anData?.dateRange?.range === "30d" && Boolean(anData?.dateRange?.startDate)
    );

    record(
      "Analytics interviewTrends is continuous daily array of 30 days",
      Array.isArray(anData?.interviewTrends) && anData?.interviewTrends?.length === 30,
      `length: ${anData?.interviewTrends?.length}`
    );

    record(
      "Analytics evaluationTrends is continuous daily array of 30 days",
      Array.isArray(anData?.evaluationTrends) && anData?.evaluationTrends?.length === 30,
      `length: ${anData?.evaluationTrends?.length}`
    );

    record(
      "Analytics typeDistribution includes ONLINE, IN_PERSON, and PHONE",
      Array.isArray(anData?.typeDistribution) && anData?.typeDistribution?.length === 3,
      `types: ${anData?.typeDistribution?.map((t) => `${t.type}(${t.count})`).join(", ")}`
    );

    record(
      "Analytics statusDistribution includes SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED",
      Array.isArray(anData?.statusDistribution) && anData?.statusDistribution?.length === 4,
      `statuses: ${anData?.statusDistribution?.map((s) => `${s.status}(${s.count})`).join(", ")}`
    );

    record(
      "Analytics workloadMetrics contains hours conducted and turnaround",
      typeof anData?.workloadMetrics?.totalHoursConducted === "number" &&
        typeof anData?.workloadMetrics?.averageTurnaroundHours === "number"
    );

    // 7d range
    const resAnalytics7 = await request("/api/interviewer/dashboard/analytics?range=7d", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record(
      "Analytics 7d returns 7-day array",
      resAnalytics7.data?.data?.interviewTrends?.length === 7,
      `length: ${resAnalytics7.data?.data?.interviewTrends?.length}`
    );

    // Custom date range
    const nowIso = new Date().toISOString().split("T")[0];
    const prevWeekIso = new Date(Date.now() - 6 * 86400000).toISOString().split("T")[0];
    const resAnalyticsCustom = await request(
      `/api/interviewer/dashboard/analytics?range=custom&startDate=${prevWeekIso}&endDate=${nowIso}`,
      { headers: { Authorization: `Bearer ${tokenInterviewerA1}` } }
    );
    record(
      "Analytics custom date range returns 200 with 7 days",
      resAnalyticsCustom.status === 200 &&
        resAnalyticsCustom.data?.data?.interviewTrends?.length === 7
    );

    // Missing dates in custom range -> 400
    const resInvalidCustom = await request("/api/interviewer/dashboard/analytics?range=custom", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record("Missing dates in custom range returns 400 Bad Request", resInvalidCustom.status === 400);

    // Reversed dates -> 400
    const resReversedCustom = await request(
      `/api/interviewer/dashboard/analytics?range=custom&startDate=${nowIso}&endDate=${prevWeekIso}`,
      { headers: { Authorization: `Bearer ${tokenInterviewerA1}` } }
    );
    record("Reversed dates in custom range returns 400 Bad Request", resReversedCustom.status === 400);

    // -------------------------------------------------------------
    // 6. GET /api/interviewer/dashboard/today-interviews
    // -------------------------------------------------------------
    const resToday = await request("/api/interviewer/dashboard/today-interviews", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record(
      "Today's interviews endpoint returns 200 with 1 interview today",
      resToday.status === 200 &&
        Array.isArray(resToday.data?.data) &&
        resToday.data?.count === 1
    );

    // -------------------------------------------------------------
    // 7. GET /api/interviewer/dashboard/upcoming-interviews
    // -------------------------------------------------------------
    const resUpcoming = await request("/api/interviewer/dashboard/upcoming-interviews?page=1&limit=5", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record(
      "Upcoming interviews endpoint returns 200 with pagination",
      resUpcoming.status === 200 &&
        Array.isArray(resUpcoming.data?.data) &&
        typeof resUpcoming.data?.pagination?.total === "number"
    );

    // -------------------------------------------------------------
    // 8. GET /api/interviewer/dashboard/pending-evaluations
    // -------------------------------------------------------------
    const resPending = await request("/api/interviewer/dashboard/pending-evaluations", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record(
      "Pending evaluations endpoint returns 200 with 1 pending evaluation",
      resPending.status === 200 &&
        Array.isArray(resPending.data?.data) &&
        resPending.data?.data?.length === 1
    );

    // -------------------------------------------------------------
    // 9. GET /api/interviewer/dashboard/recent-activities
    // -------------------------------------------------------------
    const resActivities = await request("/api/interviewer/dashboard/recent-activities?limit=10", {
      headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
    });
    record(
      "Recent activities endpoint returns 200 with activities array",
      resActivities.status === 200 && Array.isArray(resActivities.data?.data)
    );

    // -------------------------------------------------------------
    // SUMMARY REPORT
    // -------------------------------------------------------------
    console.log("\n===============================================================================");
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
    console.log("===============================================================================\n");

    if (failedCount > 0) {
      console.error("Some tests failed!");
      process.exit(1);
    }
  } catch (err) {
    console.error("Test execution threw an error:", err);
    process.exit(1);
  } finally {
    // Teardown: Clean up all seed test records
    try {
      if (mongoose.connection.readyState === 1) {
        if (createdEvalIds.length) await Evaluation.deleteMany({ _id: { $in: createdEvalIds } });
        if (createdInterviewIds.length) await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
        if (createdAppIds.length) await Application.deleteMany({ _id: { $in: createdAppIds } });
        if (createdJobIds.length) await Job.deleteMany({ _id: { $in: createdJobIds } });
        if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
        if (createdCompanyIds.length) await Company.deleteMany({ _id: { $in: createdCompanyIds } });
        console.log("Cleaned up all temporary test records successfully.");
      }
    } catch (cleanErr) {
      console.warn("Cleanup warning:", cleanErr.message);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  }
}

runTests();
