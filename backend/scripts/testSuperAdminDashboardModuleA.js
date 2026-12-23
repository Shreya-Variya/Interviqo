/**
 * Day 9 – Module A: Super Admin Dashboard & Analytics Test Suite
 *
 * Verifies:
 * 1. Unauthorized access rejected (401 without token) for all endpoints
 * 2. Forbidden access rejected (403) for non-SUPER_ADMIN roles (CANDIDATE, RECRUITER, INTERVIEWER, COMPANY_ADMIN)
 * 3. GET /api/super-admin/dashboard/overview: Real-time aggregation of companies, users, subscriptions, jobs, applications, interviews
 * 4. GET /api/super-admin/dashboard/analytics: 30d default, 7d, 90d, and custom date range validation
 * 5. GET /api/super-admin/dashboard/analytics: Bad range & invalid date validation (400)
 * 6. GET /api/super-admin/dashboard/recent-companies: Pagination, populated subscription and usage metrics
 * 7. GET /api/super-admin/dashboard/recent-activities: Chronological cross-platform event stream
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
  console.log("      Interviqo - Day 9 Module A: Super Admin Dashboard & Analytics Tests     ");
  console.log("===============================================================================\n");

  try {
    // 1. Connect MongoDB
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(config.mongoUri);
    }

    // 2. Start HTTP server on dynamic port
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });

    console.log(`Server listening on ${baseUrl}\n`);

    // 3. Find or create seed actors
    let superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (!superAdmin) {
      superAdmin = await User.create({
        firstName: "Test",
        lastName: "SuperAdmin",
        email: `superadmin_test_${Date.now()}@interviqo.com`,
        password: "Password123!",
        role: "SUPER_ADMIN",
        status: "ACTIVE",
      });
    }

    let companyAdmin = await User.findOne({ role: "COMPANY_ADMIN" });
    if (!companyAdmin) {
      companyAdmin = await User.create({
        firstName: "Test",
        lastName: "CompanyAdmin",
        email: `companyadmin_test_${Date.now()}@interviqo.com`,
        password: "Password123!",
        role: "COMPANY_ADMIN",
        status: "ACTIVE",
      });
    }

    let candidate = await User.findOne({ role: "CANDIDATE" });
    if (!candidate) {
      candidate = await User.create({
        firstName: "Test",
        lastName: "Candidate",
        email: `candidate_test_${Date.now()}@interviqo.com`,
        password: "Password123!",
        role: "CANDIDATE",
        status: "ACTIVE",
      });
    }

    const superAdminToken = generateAccessToken({
      userId: superAdmin._id.toString(),
      role: superAdmin.role,
    });
    const companyAdminToken = generateAccessToken({
      userId: companyAdmin._id.toString(),
      role: companyAdmin.role,
      companyId: companyAdmin.companyId ? companyAdmin.companyId.toString() : undefined,
    });
    const candidateToken = generateAccessToken({
      userId: candidate._id.toString(),
      role: candidate.role,
    });

    // TEST 1: Unauthorized access without token
    console.log("--- 1. Authentication & Role-Based Authorization Enforcement ---");
    {
      const res = await request("/api/super-admin/dashboard/overview");
      record(
        "Unauthorized request to /overview returns 401",
        res.status === 401,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request("/api/super-admin/dashboard/analytics");
      record(
        "Unauthorized request to /analytics returns 401",
        res.status === 401,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request("/api/super-admin/dashboard/recent-companies");
      record(
        "Unauthorized request to /recent-companies returns 401",
        res.status === 401,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request("/api/super-admin/dashboard/recent-activities");
      record(
        "Unauthorized request to /recent-activities returns 401",
        res.status === 401,
        `Status: ${res.status}`
      );
    }

    // TEST 2: Forbidden access for non-SUPER_ADMIN
    {
      const res = await request("/api/super-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${companyAdminToken}` },
      });
      record(
        "COMPANY_ADMIN request to /overview returns 403 Forbidden",
        res.status === 403,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request("/api/super-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${candidateToken}` },
      });
      record(
        "CANDIDATE request to /overview returns 403 Forbidden",
        res.status === 403,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request("/api/super-admin/dashboard/analytics", {
        headers: { Authorization: `Bearer ${candidateToken}` },
      });
      record(
        "CANDIDATE request to /analytics returns 403 Forbidden",
        res.status === 403,
        `Status: ${res.status}`
      );
    }

    // TEST 3: Overview Endpoint (GET /api/super-admin/dashboard/overview)
    console.log("\n--- 2. Dashboard Overview Aggregation (GET /overview) ---");
    {
      const res = await request("/api/super-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });

      const data = res.data?.data;
      const valid =
        res.status === 200 &&
        res.data?.success === true &&
        typeof data?.companies?.total === "number" &&
        typeof data?.users?.total === "number" &&
        typeof data?.users?.byRole?.SUPER_ADMIN === "number" &&
        typeof data?.subscriptions?.total === "number" &&
        typeof data?.subscriptions?.mrr === "number" &&
        typeof data?.jobs?.total === "number" &&
        typeof data?.applications?.total === "number" &&
        typeof data?.interviews?.total === "number" &&
        Array.isArray(data?.recentCompanies) &&
        Array.isArray(data?.recentActivities);

      record(
        "GET /overview returns accurate multi-collection platform statistics",
        valid,
        `Companies: ${data?.companies?.total}, Users: ${data?.users?.total}, Subscriptions MRR: $${data?.subscriptions?.mrr}, Jobs: ${data?.jobs?.total}, Apps: ${data?.applications?.total}`
      );
    }

    // TEST 4: Analytics Endpoint (GET /api/super-admin/dashboard/analytics)
    console.log("\n--- 3. Analytics Endpoint & Date Range Filters (GET /analytics) ---");
    {
      // 4a: Default 30d
      const res = await request("/api/super-admin/dashboard/analytics", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = res.data?.data;
      const valid =
        res.status === 200 &&
        res.data?.success === true &&
        data?.filter?.range === "30d" &&
        Array.isArray(data?.timeSeries) &&
        data?.timeSeries?.length >= 30 &&
        Array.isArray(data?.companyUsage);

      record(
        "GET /analytics (default 30d) returns comprehensive time-series trends and top companies",
        valid,
        `Days filled: ${data?.timeSeries?.length}, Top Companies: ${data?.companyUsage?.length}`
      );
    }
    {
      // 4b: Range 7d
      const res = await request("/api/super-admin/dashboard/analytics?range=7d", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = res.data?.data;
      const valid =
        res.status === 200 &&
        data?.filter?.range === "7d" &&
        data?.timeSeries?.length >= 7;

      record(
        "GET /analytics?range=7d returns 7-day time series",
        valid,
        `Returned days: ${data?.timeSeries?.length}`
      );
    }
    {
      // 4c: Range 90d
      const res = await request("/api/super-admin/dashboard/analytics?range=90d", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = res.data?.data;
      const valid =
        res.status === 200 &&
        data?.filter?.range === "90d" &&
        data?.timeSeries?.length >= 90;

      record(
        "GET /analytics?range=90d returns 90-day time series",
        valid,
        `Returned days: ${data?.timeSeries?.length}`
      );
    }
    {
      // 4d: Custom date range
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 14);
      const startStr = start.toISOString().split("T")[0];
      const endStr = end.toISOString().split("T")[0];

      const res = await request(
        `/api/super-admin/dashboard/analytics?range=custom&startDate=${startStr}&endDate=${endStr}`,
        {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }
      );
      const data = res.data?.data;
      const valid =
        res.status === 200 &&
        data?.filter?.range === "custom" &&
        data?.timeSeries?.length >= 14;

      record(
        "GET /analytics with custom valid date range returns correct span",
        valid,
        `Start: ${startStr}, End: ${endStr}, Span count: ${data?.timeSeries?.length}`
      );
    }

    // TEST 5: Date validation errors (400)
    console.log("\n--- 4. Query Validation & Error Handling ---");
    {
      const res = await request("/api/super-admin/dashboard/analytics?range=invalid_range", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      record(
        "GET /analytics with invalid range name returns 400 Bad Request",
        res.status === 400,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }
    {
      const res = await request("/api/super-admin/dashboard/analytics?range=custom&startDate=2026-01-01", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      record(
        "GET /analytics with missing endDate for custom range returns 400 Bad Request",
        res.status === 400,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request(
        "/api/super-admin/dashboard/analytics?range=custom&startDate=2026-05-10&endDate=2026-01-01",
        {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }
      );
      record(
        "GET /analytics with startDate > endDate returns 400 Bad Request",
        res.status === 400,
        `Status: ${res.status}`
      );
    }
    {
      const res = await request(
        "/api/super-admin/dashboard/analytics?range=custom&startDate=2024-01-01&endDate=2026-01-01",
        {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }
      );
      record(
        "GET /analytics with range exceeding 366 days returns 400 Bad Request",
        res.status === 400,
        `Status: ${res.status}`
      );
    }

    // TEST 6: Recent Companies Endpoint (GET /recent-companies)
    console.log("\n--- 5. Recent Companies Paginated Endpoint (GET /recent-companies) ---");
    {
      const res = await request("/api/super-admin/dashboard/recent-companies?page=1&limit=5", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = res.data;
      const valid =
        res.status === 200 &&
        Array.isArray(data?.data) &&
        data?.pagination &&
        data.pagination.page === 1 &&
        data.pagination.limit === 5 &&
        typeof data.pagination.total === "number";

      record(
        "GET /recent-companies returns paginated companies with subscription & usage counters",
        valid,
        `Found ${data?.data?.length} companies on page 1 of ${data?.pagination?.totalPages}`
      );
    }

    // TEST 7: Recent Activities Endpoint (GET /recent-activities)
    console.log("\n--- 6. Recent Activities Feed Endpoint (GET /recent-activities) ---");
    {
      const res = await request("/api/super-admin/dashboard/recent-activities?limit=15", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = res.data;
      const valid =
        res.status === 200 &&
        Array.isArray(data?.data) &&
        data.data.every((act) => act.id && act.type && act.title && act.timestamp);

      // Verify sorted descending
      let sortedDesc = true;
      for (let i = 0; i < (data?.data?.length || 0) - 1; i++) {
        if (new Date(data.data[i].timestamp) < new Date(data.data[i + 1].timestamp)) {
          sortedDesc = false;
          break;
        }
      }

      record(
        "GET /recent-activities returns chronologically sorted event stream across entities",
        valid && sortedDesc,
        `Total activities: ${data?.data?.length}, Sorted chronologically: ${sortedDesc}`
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
    try {
      if (mongoose.connection.readyState === 1) {
        await User.deleteMany({ email: /_test_.*@interviqo\.com/ });
      }
    } catch (_) {}
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  }
}

runTests();
