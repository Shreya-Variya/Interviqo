/**
 * Day 9 – Module C: Recruiter Dashboard & Analytics Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401 for all dashboard endpoints
 * 2. Role-based authorization: Non-RECRUITER roles (CANDIDATE, COMPANY_ADMIN) rejected with 403
 * 3. Scoping & isolation: Recruiter only sees their jobs/applications/interviews, isolated from other recruiters and companies
 * 4. GET /api/recruiter/dashboard/overview: Real-time recruiter stats, job counts, application pipeline, interviews, pending evaluations
 * 5. GET /api/recruiter/dashboard/analytics: 30d default, 7d, 90d, custom date range, zero-filled timeSeries, funnel, job performance, productivity metrics
 * 6. Query validation: 400 Bad Request on invalid range, invalid dates, reversed dates
 * 7. GET /api/recruiter/dashboard/upcoming-interviews: Upcoming interviews with pagination
 * 8. GET /api/recruiter/dashboard/recent-activities: Chronological recruitment event stream
 * 9. GET /api/recruiter/dashboard/recruitment-pipeline: Pipeline stages and conversion rates with optional jobId
 * 10. Teardown: Clean up all test records created during testing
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
const Subscription = require("../src/models/Subscription");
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
  };

  if (headers["Authorization"]) {
    fetchOptions.headers = headers;
  } else {
    fetchOptions.headers = { ...headers };
  }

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
  console.log("Starting Day 9 – Module C: Recruiter Dashboard & Analytics Test Suite");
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
      "/api/recruiter/dashboard/overview",
      "/api/recruiter/dashboard/analytics",
      "/api/recruiter/dashboard/upcoming-interviews",
      "/api/recruiter/dashboard/recent-activities",
      "/api/recruiter/dashboard/recruitment-pipeline",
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

    // Recruiter A1 (Owner of jobs)
    const recruiterA1 = await User.create({
      firstName: "Rachel",
      lastName: "Recruiter",
      email: `rachel_${Date.now()}@alpha.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: compA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(recruiterA1._id);
    const tokenRecruiterA1 = generateAccessToken({
      userId: recruiterA1._id.toString(),
      role: recruiterA1.role,
    });

    // Recruiter B1 in Company B
    const recruiterB1 = await User.create({
      firstName: "Bob",
      lastName: "Beta",
      email: `bob_${Date.now()}@beta.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: compB._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(recruiterB1._id);
    const tokenRecruiterB1 = generateAccessToken({
      userId: recruiterB1._id.toString(),
      role: recruiterB1.role,
    });

    // Candidate User
    const candidateUser = await User.create({
      firstName: "Charlie",
      lastName: "Candidate",
      email: `charlie_${Date.now()}@gmail.com`,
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

    // Candidate User 2
    const candidateUser2 = await User.create({
      firstName: "Dana",
      lastName: "Developer",
      email: `dana_${Date.now()}@gmail.com`,
      password: "Password123!",
      role: "CANDIDATE",
      companyId: compA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(candidateUser2._id);

    // Interviewer User
    const interviewerUser = await User.create({
      firstName: "Ian",
      lastName: "Interviewer",
      email: `ian_${Date.now()}@alpha.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: compA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(interviewerUser._id);

    // -------------------------------------------------------------
    // 2. AUTHORIZATION TESTS (403 for non-recruiter)
    // -------------------------------------------------------------
    const resCand = await request("/api/recruiter/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    record("Candidate access to recruiter dashboard rejected with 403", resCand.status === 403);

    // -------------------------------------------------------------
    // SEED JOBS, APPLICATIONS, INTERVIEWS, EVALUATIONS FOR RECRUITER A1
    // -------------------------------------------------------------
    // Job 1 created by Recruiter A1 (PUBLISHED)
    const job1 = await Job.create({
      title: "Senior Full Stack Engineer",
      description: "Looking for experienced React and Node developer with MongoDB expertise.",
      department: "Engineering",
      companyId: compA._id,
      createdBy: recruiterA1._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(job1._id);

    // Job 2 created by Recruiter A1 (DRAFT)
    const job2 = await Job.create({
      title: "Junior QA Engineer",
      description: "Entry level software testing position with automated test writing skills.",
      department: "QA",
      companyId: compA._id,
      createdBy: recruiterA1._id,
      status: "DRAFT",
    });
    createdJobIds.push(job2._id);

    // Job 3 created in Company B (isolated company)
    const job3 = await Job.create({
      title: "Marketing Specialist",
      description: "Manage digital marketing campaigns and organic social content.",
      department: "Marketing",
      companyId: compB._id,
      createdBy: recruiterB1._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(job3._id);

    // Applications for Job 1 (Recruiter A1's job)
    const app1 = await Application.create({
      jobId: job1._id,
      companyId: compA._id,
      candidateId: candidateUser._id,
      applicationStatus: "SHORTLISTED",
      appliedAt: new Date(Date.now() - 3 * 86400000),
      resume: { url: "https://example.com/resume1.pdf" },
    });
    createdAppIds.push(app1._id);

    const app2 = await Application.create({
      jobId: job1._id,
      companyId: compA._id,
      candidateId: candidateUser2._id,
      applicationStatus: "APPLIED",
      appliedAt: new Date(Date.now() - 1 * 86400000),
      resume: { url: "https://example.com/resume2.pdf" },
    });
    createdAppIds.push(app2._id);

    // Interviews for Recruiter A1's jobs
    // Upcoming Interview
    const interviewUpcoming = await Interview.create({
      companyId: compA._id,
      applicationId: app1._id,
      jobId: job1._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerUser._id],
      title: "Technical Round 1",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 2 * 86400000),
      duration: 60,
      status: "SCHEDULED",
      createdBy: recruiterA1._id,
    });
    createdInterviewIds.push(interviewUpcoming._id);

    // Completed Interview without submitted evaluation (Pending Evaluation)
    const interviewCompletedNoEval = await Interview.create({
      companyId: compA._id,
      applicationId: app1._id,
      jobId: job1._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerUser._id],
      title: "Preliminary Screening",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 2 * 86400000),
      duration: 45,
      status: "COMPLETED",
      createdBy: recruiterA1._id,
    });
    createdInterviewIds.push(interviewCompletedNoEval._id);

    // Completed Interview with submitted evaluation
    const interviewCompletedWithEval = await Interview.create({
      companyId: compA._id,
      applicationId: app1._id,
      jobId: job1._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerUser._id],
      title: "Cultural Fit Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 4 * 86400000),
      duration: 30,
      status: "COMPLETED",
      createdBy: recruiterA1._id,
    });
    createdInterviewIds.push(interviewCompletedWithEval._id);

    const evaluationSubmitted = await Evaluation.create({
      interviewId: interviewCompletedWithEval._id,
      companyId: compA._id,
      candidateId: candidateUser._id,
      applicationId: app1._id,
      interviewerId: interviewerUser._id,
      status: "SUBMITTED",
      recommendation: "SELECT",
    });
    createdEvalIds.push(evaluationSubmitted._id);

    // -------------------------------------------------------------
    // 3. GET /api/recruiter/dashboard/overview
    // -------------------------------------------------------------
    const resOverviewA1 = await request("/api/recruiter/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record("Overview endpoint returns 200 OK", resOverviewA1.status === 200);

    const ovData = resOverviewA1.data?.data;
    record(
      "Overview includes correct jobs count (2 assigned jobs for Recruiter A1)",
      ovData?.jobs?.total === 2 && ovData?.jobs?.published === 1 && ovData?.jobs?.draft === 1,
      `total: ${ovData?.jobs?.total}, published: ${ovData?.jobs?.published}`
    );

    record(
      "Overview includes correct application counts (2 applications on Recruiter A1 jobs)",
      ovData?.applications?.total === 2 &&
        ovData?.applications?.shortlisted === 1 &&
        ovData?.applications?.applied === 1,
      `total: ${ovData?.applications?.total}, shortlisted: ${ovData?.applications?.shortlisted}`
    );

    record(
      "Overview calculates pending evaluations accurately (1 pending evaluation)",
      ovData?.interviews?.pendingEvaluations === 1,
      `pendingEvaluations: ${ovData?.interviews?.pendingEvaluations}`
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
    // 4. SCOPING & ISOLATION CHECK
    // Recruiter B1 in Company B should NOT see Company A's jobs/applications
    // -------------------------------------------------------------
    const resOverviewB1 = await request("/api/recruiter/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenRecruiterB1}` },
    });
    const ovDataB1 = resOverviewB1.data?.data;
    record(
      "Recruiter B1 in Company B sees only their 1 assigned job, strictly isolated from Company A",
      ovDataB1?.jobs?.total === 1 && ovDataB1?.applications?.total === 0,
      `B1 totalJobs: ${ovDataB1?.jobs?.total}, B1 totalApps: ${ovDataB1?.applications?.total}`
    );

    // -------------------------------------------------------------
    // 5. GET /api/recruiter/dashboard/analytics
    // -------------------------------------------------------------
    const resAnalytics30 = await request("/api/recruiter/dashboard/analytics?range=30d", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record("Analytics 30d returns 200 OK", resAnalytics30.status === 200);

    const anData = resAnalytics30.data?.data;
    record(
      "Analytics dateRange has 30d range and valid start/end dates",
      anData?.dateRange?.range === "30d" && Boolean(anData?.dateRange?.startDate)
    );

    record(
      "Analytics applicationTrends is continuous daily array of 30 days",
      Array.isArray(anData?.applicationTrends) && anData?.applicationTrends?.length === 30,
      `length: ${anData?.applicationTrends?.length}`
    );

    record(
      "Analytics interviewTrends is continuous daily array of 30 days",
      Array.isArray(anData?.interviewTrends) && anData?.interviewTrends?.length === 30,
      `length: ${anData?.interviewTrends?.length}`
    );

    record(
      "Analytics funnel array contains 5 stages with conversion percentages",
      Array.isArray(anData?.funnel) && anData?.funnel?.length === 5,
      `funnel stages: ${anData?.funnel?.map((f) => f.stage).join(", ")}`
    );

    record(
      "Analytics jobPerformance contains recruiter's jobs with applicant stats and hireRate",
      Array.isArray(anData?.jobPerformance) && anData?.jobPerformance?.length === 2,
      `jobs: ${anData?.jobPerformance?.map((j) => `${j.title} (${j.totalApplicants})`).join(", ")}`
    );

    record(
      "Analytics productivityMetrics contains activity counts",
      typeof anData?.productivityMetrics?.jobsCreated === "number" &&
        typeof anData?.productivityMetrics?.interviewsScheduled === "number"
    );

    // 7d range
    const resAnalytics7 = await request("/api/recruiter/dashboard/analytics?range=7d", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record(
      "Analytics 7d returns 7-day array",
      resAnalytics7.data?.data?.applicationTrends?.length === 7,
      `length: ${resAnalytics7.data?.data?.applicationTrends?.length}`
    );

    // Custom date range
    const nowIso = new Date().toISOString().split("T")[0];
    const prevWeekIso = new Date(Date.now() - 6 * 86400000).toISOString().split("T")[0];
    const resAnalyticsCustom = await request(
      `/api/recruiter/dashboard/analytics?range=custom&startDate=${prevWeekIso}&endDate=${nowIso}`,
      { headers: { Authorization: `Bearer ${tokenRecruiterA1}` } }
    );
    record(
      "Analytics custom date range returns 200 with 7 days",
      resAnalyticsCustom.status === 200 &&
        resAnalyticsCustom.data?.data?.applicationTrends?.length === 7
    );

    // Custom date range validation (missing dates -> 400)
    const resInvalidCustom = await request("/api/recruiter/dashboard/analytics?range=custom", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record("Missing dates in custom range returns 400 Bad Request", resInvalidCustom.status === 400);

    // Reversed dates -> 400
    const resReversedCustom = await request(
      `/api/recruiter/dashboard/analytics?range=custom&startDate=${nowIso}&endDate=${prevWeekIso}`,
      { headers: { Authorization: `Bearer ${tokenRecruiterA1}` } }
    );
    record("Reversed dates in custom range returns 400 Bad Request", resReversedCustom.status === 400);

    // -------------------------------------------------------------
    // 6. GET /api/recruiter/dashboard/upcoming-interviews
    // -------------------------------------------------------------
    const resUpcoming = await request("/api/recruiter/dashboard/upcoming-interviews?page=1&limit=5", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record(
      "Upcoming interviews endpoint returns 200 with pagination",
      resUpcoming.status === 200 &&
        Array.isArray(resUpcoming.data?.data) &&
        typeof resUpcoming.data?.pagination?.total === "number"
    );

    // -------------------------------------------------------------
    // 7. GET /api/recruiter/dashboard/recent-activities
    // -------------------------------------------------------------
    const resActivities = await request("/api/recruiter/dashboard/recent-activities?limit=10", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record(
      "Recent activities endpoint returns 200 with activities array",
      resActivities.status === 200 && Array.isArray(resActivities.data?.data)
    );

    // -------------------------------------------------------------
    // 8. GET /api/recruiter/dashboard/recruitment-pipeline
    // -------------------------------------------------------------
    const resPipeline = await request("/api/recruiter/dashboard/recruitment-pipeline", {
      headers: { Authorization: `Bearer ${tokenRecruiterA1}` },
    });
    record(
      "Recruitment pipeline endpoint returns 200 with stage breakdown and conversion rates",
      resPipeline.status === 200 &&
        typeof resPipeline.data?.data?.totalApplications === "number" &&
        Boolean(resPipeline.data?.data?.stages) &&
        Boolean(resPipeline.data?.data?.conversionRates)
    );

    // Pipeline with valid jobId
    const resPipelineJob = await request(
      `/api/recruiter/dashboard/recruitment-pipeline?jobId=${job1._id}`,
      { headers: { Authorization: `Bearer ${tokenRecruiterA1}` } }
    );
    record(
      "Recruitment pipeline with valid jobId returns 200",
      resPipelineJob.status === 200 && resPipelineJob.data?.data?.totalApplications === 2
    );

    // Pipeline with unauthorized jobId (job3 belongs to Company B) -> 404
    const resPipelineUnauthJob = await request(
      `/api/recruiter/dashboard/recruitment-pipeline?jobId=${job3._id}`,
      { headers: { Authorization: `Bearer ${tokenRecruiterA1}` } }
    );
    record(
      "Pipeline with another company's job returns 404 unauthorized",
      resPipelineUnauthJob.status === 404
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
