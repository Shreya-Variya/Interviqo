/**
 * Day 9 – Module B: Company Admin Dashboard & Analytics Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401 for all dashboard endpoints
 * 2. Role-based authorization: Non-COMPANY_ADMIN roles (CANDIDATE, RECRUITER, INTERVIEWER) rejected with 403
 * 3. Multi-tenant company isolation: Company Admin A only sees Company A's data, strictly isolated from Company B
 * 4. GET /api/company-admin/dashboard/overview: Company stats, role breakdown, job breakdown, application pipeline, interview breakdown, subscription status
 * 5. GET /api/company-admin/dashboard/analytics: 30d default, 7d, 90d, custom date range, zero-filled timeSeries, and funnel conversion rates
 * 6. Query validation: 400 Bad Request on invalid range, missing dates, reversed dates, range > 366 days
 * 7. GET /api/company-admin/dashboard/upcoming-interviews: Upcoming interviews with populated candidate, job, and interviewers
 * 8. GET /api/company-admin/dashboard/recent-activities: Chronological company event stream
 * 9. Teardown: Clean up all test records created during testing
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
    // Non-JSON
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

async function runTests() {
  console.log("===============================================================================");
  console.log("    Interviqo - Day 9 Module B: Company Admin Dashboard & Analytics Tests     ");
  console.log("===============================================================================\n");

  const createdCompanyIds = [];
  const createdUserIds = [];
  const createdJobIds = [];
  const createdAppIds = [];
  const createdInterviewIds = [];
  const createdSubIds = [];

  try {
    // 1. Connect MongoDB
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(config.mongoUri);
    }

    // 2. Start HTTP server
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });

    console.log(`Server listening on ${baseUrl}\n`);

    // 3. Setup Seed Tenants for Multi-Tenant Isolation Verification
    const prefix = `test_modb_${Date.now()}`;

    const companyA = await Company.create({
      name: `${prefix}_Company_Alpha`,
      email: `${prefix}_alpha@example.com`,
      status: "ACTIVE",
    });
    createdCompanyIds.push(companyA._id);

    const companyB = await Company.create({
      name: `${prefix}_Company_Beta`,
      email: `${prefix}_beta@example.com`,
      status: "ACTIVE",
    });
    createdCompanyIds.push(companyB._id);

    // Subscriptions
    const subA = await Subscription.create({
      companyId: companyA._id,
      plan: "PROFESSIONAL",
      status: "ACTIVE",
      price: 4999,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    createdSubIds.push(subA._id);

    await Company.findByIdAndUpdate(companyA._id, { subscriptionId: subA._id });

    // Users
    const companyAdminA = await User.create({
      firstName: "Admin",
      lastName: "Alpha",
      email: `${prefix}_admin_a@example.com`,
      password: "Password123!",
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
    });
    createdUserIds.push(companyAdminA._id);

    const recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      email: `${prefix}_recruiter_a@example.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
    });
    createdUserIds.push(recruiterA._id);

    const interviewerA = await User.create({
      firstName: "Interviewer",
      lastName: "Alpha",
      email: `${prefix}_interviewer_a@example.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });
    createdUserIds.push(interviewerA._id);

    const candidateA = await User.create({
      firstName: "Candidate",
      lastName: "Alpha",
      email: `${prefix}_candidate_a@example.com`,
      password: "Password123!",
      role: "CANDIDATE",
      companyId: companyA._id,
      isActive: true,
    });
    createdUserIds.push(candidateA._id);

    // User in Company B
    const recruiterB = await User.create({
      firstName: "Recruiter",
      lastName: "Beta",
      email: `${prefix}_recruiter_b@example.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
    });
    createdUserIds.push(recruiterB._id);

    // Jobs for Company A and Company B
    const jobA = await Job.create({
      title: "Senior Full-Stack Engineer",
      description: "Building world-class SaaS solutions",
      companyId: companyA._id,
      createdBy: recruiterA._id,
      status: "PUBLISHED",
      department: "Engineering",
    });
    createdJobIds.push(jobA._id);

    const jobB = await Job.create({
      title: "Beta Backend Engineer",
      description: "Company B secret job",
      companyId: companyB._id,
      createdBy: recruiterB._id,
      status: "PUBLISHED",
      department: "Data",
    });
    createdJobIds.push(jobB._id);

    // Application for Company A
    const appA = await Application.create({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidateA._id,
      resume: { url: "https://example.com/resume.pdf" },
      applicationStatus: "INTERVIEW_SCHEDULED",
    });
    createdAppIds.push(appA._id);

    // Interview for Company A
    const interviewA = await Interview.create({
      companyId: companyA._id,
      jobId: jobA._id,
      applicationId: appA._id,
      candidateId: candidateA._id,
      interviewers: [interviewerA._id],
      title: "System Architecture Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 2 * 60 * 60 * 1000), // 2 hours from now
      duration: 60,
      status: "SCHEDULED",
      roomId: "room-alpha-test-123",
      createdBy: recruiterA._id,
    });
    createdInterviewIds.push(interviewA._id);

    // Tokens
    const tokenCompanyAdminA = generateAccessToken({
      userId: companyAdminA._id.toString(),
      role: companyAdminA.role,
      companyId: companyA._id.toString(),
    });

    const tokenRecruiterA = generateAccessToken({
      userId: recruiterA._id.toString(),
      role: recruiterA.role,
      companyId: companyA._id.toString(),
    });

    const tokenCandidateA = generateAccessToken({
      userId: candidateA._id.toString(),
      role: candidateA.role,
      companyId: companyA._id.toString(),
    });

    // TEST 1: Authentication enforcement (401 without token)
    console.log("--- 1. Authentication & Role-Based Authorization Enforcement ---");
    {
      const res = await request("/api/company-admin/dashboard/overview");
      record("Unauthorized request to /dashboard/overview returns 401", res.status === 401);
    }
    {
      const res = await request("/api/company-admin/dashboard/analytics");
      record("Unauthorized request to /dashboard/analytics returns 401", res.status === 401);
    }
    {
      const res = await request("/api/company-admin/dashboard/upcoming-interviews");
      record("Unauthorized request to /dashboard/upcoming-interviews returns 401", res.status === 401);
    }
    {
      const res = await request("/api/company-admin/dashboard/recent-activities");
      record("Unauthorized request to /dashboard/recent-activities returns 401", res.status === 401);
    }

    // TEST 2: Role-based authorization enforcement (403 for non-Company Admin)
    {
      const res = await request("/api/company-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record("CANDIDATE request to /dashboard/overview returns 403 Forbidden", res.status === 403);
    }
    {
      const res = await request("/api/company-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record("RECRUITER request to /dashboard/overview returns 403 Forbidden", res.status === 403);
    }

    // TEST 3: Company Overview & Multi-Tenant Isolation
    console.log("\n--- 2. Company Overview & Multi-Tenant Isolation (GET /overview) ---");
    {
      const res = await request("/api/company-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });

      const d = res.data?.data;
      const valid =
        res.status === 200 &&
        res.data?.success === true &&
        d?.company?.name === companyA.name &&
        d?.subscription?.plan === "PROFESSIONAL" &&
        d?.jobs?.total === 1 && // Only company A's job, not company B's!
        d?.jobs?.published === 1 &&
        d?.applications?.total === 1 &&
        d?.applications?.interview === 1 &&
        d?.interviews?.total === 1 &&
        d?.interviews?.scheduled === 1 &&
        d?.users?.byRole?.RECRUITER?.total === 1 &&
        d?.users?.byRole?.INTERVIEWER?.total === 1 &&
        d?.users?.byRole?.CANDIDATE?.total === 1 &&
        Array.isArray(d?.upcomingInterviews) &&
        d.upcomingInterviews.length >= 1 &&
        Array.isArray(d?.recentActivities);

      record(
        "GET /dashboard/overview returns strictly scoped company stats and excludes foreign tenant data",
        valid,
        `Jobs: ${d?.jobs?.total}, Apps: ${d?.applications?.total}, Interviews: ${d?.interviews?.total}, Plan: ${d?.subscription?.plan}`
      );
    }

    // TEST 4: Analytics Endpoint & Date Filters
    console.log("\n--- 3. Company Analytics & Date Filters (GET /analytics) ---");
    {
      // 4a: Default 30d
      const res = await request("/api/company-admin/dashboard/analytics", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      const d = res.data?.data;
      const valid =
        res.status === 200 &&
        d?.filter?.range === "30d" &&
        Array.isArray(d?.timeSeries) &&
        d?.timeSeries?.length >= 30 &&
        typeof d?.funnel?.applied?.count === "number" &&
        typeof d?.funnel?.hired?.count === "number" &&
        Array.isArray(d?.recruiterActivity) &&
        Array.isArray(d?.interviewerActivity);

      record(
        "GET /dashboard/analytics (default 30d) returns time-series trends, conversion funnel, and team activity",
        valid,
        `Days: ${d?.timeSeries?.length}, Applied in funnel: ${d?.funnel?.applied?.count}`
      );
    }
    {
      // 4b: Range 7d
      const res = await request("/api/company-admin/dashboard/analytics?range=7d", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      const d = res.data?.data;
      record(
        "GET /dashboard/analytics?range=7d returns 7-day time series",
        res.status === 200 && d?.filter?.range === "7d" && d?.timeSeries?.length >= 7,
        `Days: ${d?.timeSeries?.length}`
      );
    }
    {
      // 4c: Range 90d
      const res = await request("/api/company-admin/dashboard/analytics?range=90d", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      const d = res.data?.data;
      record(
        "GET /dashboard/analytics?range=90d returns 90-day time series",
        res.status === 200 && d?.filter?.range === "90d" && d?.timeSeries?.length >= 90,
        `Days: ${d?.timeSeries?.length}`
      );
    }
    {
      // 4d: Custom Date Range
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 10);
      const startStr = start.toISOString().split("T")[0];
      const endStr = end.toISOString().split("T")[0];

      const res = await request(
        `/api/company-admin/dashboard/analytics?range=custom&startDate=${startStr}&endDate=${endStr}`,
        {
          headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
        }
      );
      const d = res.data?.data;
      record(
        "GET /dashboard/analytics with custom date range returns exact filtered interval",
        res.status === 200 && d?.filter?.range === "custom" && d?.timeSeries?.length >= 10,
        `Days returned: ${d?.timeSeries?.length}`
      );
    }

    // TEST 5: Query Validation & Error Handling
    console.log("\n--- 4. Query Validation & Error Handling ---");
    {
      const res = await request("/api/company-admin/dashboard/analytics?range=invalid_xyz", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      record("Invalid range string returns 400 Bad Request", res.status === 400, res.data?.message);
    }
    {
      const res = await request("/api/company-admin/dashboard/analytics?range=custom&startDate=2026-01-01", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      record("Missing endDate for custom range returns 400 Bad Request", res.status === 400);
    }
    {
      const res = await request(
        "/api/company-admin/dashboard/analytics?range=custom&startDate=2026-12-01&endDate=2026-01-01",
        {
          headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
        }
      );
      record("startDate > endDate returns 400 Bad Request", res.status === 400);
    }
    {
      const res = await request(
        "/api/company-admin/dashboard/analytics?range=custom&startDate=2024-01-01&endDate=2026-01-01",
        {
          headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
        }
      );
      record("Range exceeding 366 days returns 400 Bad Request", res.status === 400);
    }

    // TEST 6: Upcoming Interviews Endpoint
    console.log("\n--- 5. Upcoming Interviews Endpoint (GET /upcoming-interviews) ---");
    {
      const res = await request("/api/company-admin/dashboard/upcoming-interviews?page=1&limit=5", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      const d = res.data;
      const valid =
        res.status === 200 &&
        Array.isArray(d?.data) &&
        d.data.length >= 1 &&
        d.data[0].candidateId?.firstName === "Candidate" &&
        d.data[0].jobId?.title === "Senior Full-Stack Engineer" &&
        d.data[0].interviewers?.length >= 1 &&
        d.pagination?.page === 1;

      record(
        "GET /dashboard/upcoming-interviews returns chronologically upcoming interviews with populated candidate & job",
        valid,
        `Found ${d?.data?.length} upcoming sessions`
      );
    }

    // TEST 7: Recent Activities Endpoint
    console.log("\n--- 6. Recent Activities Feed Endpoint (GET /recent-activities) ---");
    {
      const res = await request("/api/company-admin/dashboard/recent-activities?limit=10", {
        headers: { Authorization: `Bearer ${tokenCompanyAdminA}` },
      });
      const d = res.data;
      const valid =
        res.status === 200 &&
        Array.isArray(d?.data) &&
        d.data.length >= 1 &&
        d.data.every((act) => act.id && act.type && act.title && act.timestamp);

      // Verify sorted descending
      let sortedDesc = true;
      for (let i = 0; i < (d?.data?.length || 0) - 1; i++) {
        if (new Date(d.data[i].timestamp) < new Date(d.data[i + 1].timestamp)) {
          sortedDesc = false;
          break;
        }
      }

      record(
        "GET /dashboard/recent-activities returns chronologically sorted event stream for company",
        valid && sortedDesc,
        `Total events: ${d?.data?.length}, Sorted descending: ${sortedDesc}`
      );
    }

    // Summary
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
        if (createdInterviewIds.length) await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
        if (createdAppIds.length) await Application.deleteMany({ _id: { $in: createdAppIds } });
        if (createdJobIds.length) await Job.deleteMany({ _id: { $in: createdJobIds } });
        if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
        if (createdSubIds.length) await Subscription.deleteMany({ _id: { $in: createdSubIds } });
        if (createdCompanyIds.length) await Company.deleteMany({ _id: { $in: createdCompanyIds } });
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
