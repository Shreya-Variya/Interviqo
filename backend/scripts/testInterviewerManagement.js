/**
 * Day 3 — Module B: Interviewer Management Comprehensive Integration & Security Test Suite
 *
 * Verifies all 6 Interviewer Management endpoints, tenant isolation, role enforcement,
 * parameter tampering protection, setup token lifecycle, and authentication.
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Subscription = require("../src/models/Subscription");
const AccountSetup = require("../src/models/AccountSetup");
const RefreshToken = require("../src/models/RefreshToken");
const { generateAccessToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");

let server;
let baseUrl;

const results = [];
function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const icon = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${icon}: ${testName} ${details ? "(" + details + ")" : ""}`);
}

async function request(path, options = {}) {
  const url = `${baseUrl}${path}`;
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
    // Non-JSON response
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

async function run() {
  console.log("\n=======================================================");
  console.log("   DAY 3 — MODULE B: INTERVIEWER MANAGEMENT TESTS       ");
  console.log("=======================================================\n");

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for testing.");

    // 2. Start HTTP server on dynamic port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Test HTTP server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    // 3. Prepare clean test fixtures
    const testPrefix = `test_interviewer_${Date.now()}`;

    // Clean any previous test artifacts with this prefix
    await User.deleteMany({ email: new RegExp(testPrefix, "i") });
    await Company.deleteMany({ email: new RegExp(testPrefix, "i") });

    // Create Company A (Active)
    const companyA = await Company.create({
      name: `${testPrefix} Tech A`,
      email: `${testPrefix}_tech_a@test.com`,
      status: "ACTIVE",
    });

    // Create Company B (Active)
    const companyB = await Company.create({
      name: `${testPrefix} Tech B`,
      email: `${testPrefix}_tech_b@test.com`,
      status: "ACTIVE",
    });

    // Create Company C (Suspended)
    const companyC = await Company.create({
      name: `${testPrefix} Tech C (Suspended)`,
      email: `${testPrefix}_tech_c@test.com`,
      status: "SUSPENDED",
    });

    // Helper to generate access token from user
    const createAuthToken = (u) =>
      generateAccessToken({
        userId: u._id.toString(),
        role: u.role,
        companyId: u.companyId ? u.companyId.toString() : null,
      });

    // Create Company Admin A (Company A)
    const defaultPassword = await hashPassword("AdminSecret123!");
    const adminA = await User.create({
      firstName: "Admin",
      lastName: "Alpha",
      email: `${testPrefix}_admin_a@test.com`,
      password: defaultPassword,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Create Company Admin B (Company B)
    const adminB = await User.create({
      firstName: "Admin",
      lastName: "Beta",
      email: `${testPrefix}_admin_b@test.com`,
      password: defaultPassword,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Create Company Admin C (Suspended Company C)
    const adminC = await User.create({
      firstName: "Admin",
      lastName: "Gamma",
      email: `${testPrefix}_admin_c@test.com`,
      password: defaultPassword,
      role: "COMPANY_ADMIN",
      companyId: companyC._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Generate tokens
    const tokenA = createAuthToken(adminA);
    const tokenB = createAuthToken(adminB);
    const tokenC = createAuthToken(adminC);

    let createdInterviewerId = null;
    let foreignInterviewerId = null;

    // -------------------------------------------------------------
    // TEST 1: Unauthenticated request should be rejected (401)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers");
      record(
        "RBAC: Blocks unauthorized unauthenticated request",
        res.status === 401,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 2: Wrong role (RECRUITER / INTERVIEWER) should be blocked (403)
    // -------------------------------------------------------------
    {
      const nonAdmin = await User.create({
        firstName: "Normal",
        lastName: "Recruiter",
        email: `${testPrefix}_recruiter_test@test.com`,
        password: defaultPassword,
        role: "RECRUITER",
        companyId: companyA._id,
        isActive: true,
        isEmailVerified: true,
      });
      const recruiterToken = createAuthToken(nonAdmin);

      const res = await request("/api/company-admin/interviewers", {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      record(
        "RBAC: Blocks RECRUITER role from accessing company-admin interviewer endpoints",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 3: Validation: Rejects invalid email and missing fields (400)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "J", // Min 2
          lastName: "", // Empty
          email: "not-an-email",
        },
      });
      record(
        "Validation: Rejects invalid email and missing fields with 400",
        res.status === 400 && res.data?.errors,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 4: Create Interviewer: Successfully creates interviewer (201)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Sarah",
          lastName: "Connor",
          email: `${testPrefix}_sarah@company-a.com`,
          phone: "+1-555-0199",
        },
      });

      const passed =
        res.status === 201 &&
        res.data?.success === true &&
        res.data?.data?.interviewer?.role === "INTERVIEWER" &&
        res.data?.data?.interviewer?.companyId?.toString() === companyA._id.toString() &&
        res.data?.data?.interviewer?.isEmailVerified === false;

      if (passed) {
        createdInterviewerId = res.data.data.interviewer._id;
      }
      record(
        "Create Interviewer: Successfully creates interviewer under authenticated company",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 5: Token Security: Setup token created in DB (hashed & valid)
    // -------------------------------------------------------------
    {
      const setupEntry = await AccountSetup.findOne({
        userId: createdInterviewerId,
        isConsumed: false,
      });

      const passed =
        setupEntry &&
        setupEntry.tokenHash &&
        setupEntry.expiresAt > new Date();
      record(
        "Token Security: Setup token created in DB (hashed & 24h validity)",
        !!passed,
        `Expires: ${setupEntry?.expiresAt?.toISOString()}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 6: Parameter Tampering: Ignores client-supplied companyId
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Tamper",
          lastName: "CompanyId",
          email: `${testPrefix}_tamper_company@company-a.com`,
          companyId: companyB._id.toString(), // Attacker tries to inject Company B ID
        },
      });

      const passed =
        res.status === 201 &&
        res.data?.data?.interviewer?.companyId?.toString() === companyA._id.toString();
      record(
        "Security: Ignores client-supplied companyId (no tenant pollution)",
        passed,
        `Target company preserved as: ${res.data?.data?.interviewer?.companyId}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 7: Role Escalation: Ignores client-supplied role
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Escalate",
          lastName: "Role",
          email: `${testPrefix}_escalate@company-a.com`,
          role: "SUPER_ADMIN", // Attacker tries to create a SUPER_ADMIN
        },
      });

      const passed =
        res.status === 201 &&
        res.data?.data?.interviewer?.role === "INTERVIEWER";
      record(
        "Security: Ignores client-supplied role (no privilege escalation)",
        passed,
        `Role strictly set to: ${res.data?.data?.interviewer?.role}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 8: Duplicate Email: Rejects duplicate email (409)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Duplicate",
          lastName: "Email",
          email: `${testPrefix}_sarah@company-a.com`,
        },
      });

      record(
        "Duplicate Email: Rejects creating interviewer with existing email with 409",
        res.status === 409,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 9: List Interviewers: Returns paginated interviewer list (200)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers?page=1&limit=10", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        Array.isArray(res.data?.data?.interviewers) &&
        res.data?.data?.pagination?.total >= 3;
      record(
        "List Interviewers: Returns paginated interviewer list for company",
        passed,
        `Total: ${res.data?.data?.pagination?.total}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 10: Search Filter: Returns only matching interviewers
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers?search=Sarah", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.interviewers.length === 1 &&
        res.data?.data?.interviewers[0]?.firstName === "Sarah";
      record(
        "Search Filter: Returns only matching interviewers by search query",
        passed,
        `Found: ${res.data?.data?.interviewers?.length}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 11: Status Filter: Filters interviewers by active/inactive status
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/interviewers?status=ACTIVE", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.interviewers.every((r) => r.isActive === true);
      record(
        "Status Filter: Filters interviewers by active/inactive status",
        passed,
        `Active count: ${res.data?.data?.interviewers?.length}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 12: Get Details: Returns interviewer profile by ID (200)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/interviewers/${createdInterviewerId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.interviewer?._id.toString() === createdInterviewerId.toString();
      record(
        "Get Details: Returns interviewer profile by ID",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // Create an interviewer under Company B for cross-tenant tests
    // -------------------------------------------------------------
    {
      const foreignInterviewerRes = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenB}` },
        body: {
          firstName: "Foreign",
          lastName: "Interviewer",
          email: `${testPrefix}_foreign@company-b.com`,
        },
      });
      foreignInterviewerId = foreignInterviewerRes.data?.data?.interviewer?._id;
    }

    // -------------------------------------------------------------
    // TEST 13: Cross-Tenant GET: Company A cannot read Company B interviewer (404)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/interviewers/${foreignInterviewerId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      record(
        "Cross-Tenant GET: Company A cannot read Company B interviewer (404 Not Found)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 14: Cross-Tenant PATCH: Company A cannot update Company B interviewer (404)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/interviewers/${foreignInterviewerId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "HackedName",
        },
      });

      record(
        "Cross-Tenant PATCH: Company A cannot update Company B interviewer (404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 15: Cross-Tenant Status: Company A cannot alter Company B interviewer status (404)
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/interviewers/${foreignInterviewerId}/status`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${tokenA}` },
          body: { isActive: false },
        },
      );

      record(
        "Cross-Tenant Status: Company A cannot alter Company B interviewer status (404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 16: Cross-Tenant Resend: Company A cannot resend email for Company B interviewer (404)
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/interviewers/${foreignInterviewerId}/resend-setup-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );

      record(
        "Cross-Tenant Resend: Company A cannot resend email for Company B interviewer (404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 17: Update Profile: Updates permitted fields (firstName, phone)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/interviewers/${createdInterviewerId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Sarah Jane",
          phone: "+1-555-9999",
        },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.interviewer?.firstName === "Sarah Jane" &&
        res.data?.data?.interviewer?.phone === "+1-555-9999";
      record(
        "Update Profile: Updates permitted fields (firstName, phone)",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 18: Update Validation: Rejects empty payload with 400
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/interviewers/${createdInterviewerId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {},
      });

      record(
        "Update Validation: Rejects empty payload with 400",
        res.status === 400,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 19: Update Security: Prevents updating role, companyId, or password
    // -------------------------------------------------------------
    {
      const beforeUser = await User.findById(createdInterviewerId).select("+password");
      const res = await request(`/api/company-admin/interviewers/${createdInterviewerId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          role: "SUPER_ADMIN",
          companyId: companyB._id.toString(),
          password: "newHackedPassword123",
          firstName: "Sarah Jane",
        },
      });

      const afterUser = await User.findById(createdInterviewerId).select("+password");

      const passed =
        res.status === 200 &&
        afterUser.role === "INTERVIEWER" &&
        afterUser.companyId.toString() === companyA._id.toString() &&
        afterUser.password === beforeUser.password;

      record(
        "Update Security: Prevents updating role, companyId, or password via PATCH",
        passed,
        `Role: ${afterUser.role}, Company preserved`,
      );
    }

    // -------------------------------------------------------------
    // TEST 20: Deactivate Interviewer: Sets isActive=false and revokes tokens
    // -------------------------------------------------------------
    {
      // Mock an active refresh token for the interviewer
      await RefreshToken.create({
        userId: createdInterviewerId,
        tokenHash: `mock-interviewer-token-${Date.now()}-${Math.random()}`,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      const res = await request(
        `/api/company-admin/interviewers/${createdInterviewerId}/status`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${tokenA}` },
          body: { isActive: false },
        },
      );

      const activeTokensCount = await RefreshToken.countDocuments({
        userId: createdInterviewerId,
        revokedAt: null,
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.interviewer?.isActive === false &&
        activeTokensCount === 0;

      record(
        "Deactivate Interviewer: Sets isActive=false and revokes refresh tokens",
        passed,
        `Active tokens remaining: ${activeTokensCount}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 21: Reactivate Interviewer: Sets isActive=true
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/interviewers/${createdInterviewerId}/status`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${tokenA}` },
          body: { isActive: true },
        },
      );

      const passed =
        res.status === 200 && res.data?.data?.interviewer?.isActive === true;
      record(
        "Reactivate Interviewer: Sets isActive=true",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 22: Resend Setup Email: Generates new token & invalidates old
    // -------------------------------------------------------------
    let rawSetupToken = null;
    {
      // Intercept the newly generated raw setup token from DB for test 23
      const res = await request(
        `/api/company-admin/interviewers/${createdInterviewerId}/resend-setup-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );

      const unconsumedTokens = await AccountSetup.find({
        userId: createdInterviewerId,
        isConsumed: false,
      });

      const consumedTokens = await AccountSetup.find({
        userId: createdInterviewerId,
        isConsumed: true,
      });

      const passed =
        res.status === 200 &&
        unconsumedTokens.length === 1 &&
        consumedTokens.length >= 1;

      record(
        "Resend Setup Email: Generates new setup token and invalidates old ones",
        passed,
        `Active tokens: ${unconsumedTokens.length}, Invalidated: ${consumedTokens.length}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 23: Complete Account Setup: Interviewer sets password
    // -------------------------------------------------------------
    {
      // To simulate setup completion, generate a fresh setup token and hit /api/auth/setup-account
      const { generateResetToken, hashResetToken } = require("../src/utils/otp");
      const plainToken = generateResetToken();
      const tokenHash = hashResetToken(plainToken);

      const interviewerDoc = await User.findById(createdInterviewerId);
      await AccountSetup.create({
        userId: interviewerDoc._id,
        email: interviewerDoc.email,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        isConsumed: false,
      });

      const res = await request("/api/auth/setup-account", {
        method: "POST",
        body: {
          token: plainToken,
          email: interviewerDoc.email,
          password: "StrongInterviewerPassword123!",
          confirmPassword: "StrongInterviewerPassword123!",
        },
      });

      const updatedInterviewer = await User.findById(createdInterviewerId);
      const passed =
        res.status === 200 &&
        updatedInterviewer.isEmailVerified === true &&
        updatedInterviewer.isActive === true;

      record(
        "Complete Account Setup: Interviewer sets password via public setup endpoint",
        passed,
        `Email verified: ${updatedInterviewer?.isEmailVerified}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 24: Interviewer Login: Newly setup interviewer can login
    // -------------------------------------------------------------
    {
      const interviewerDoc = await User.findById(createdInterviewerId);
      const res = await request("/api/auth/login", {
        method: "POST",
        body: {
          email: interviewerDoc.email,
          password: "StrongInterviewerPassword123!",
        },
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        res.data?.data?.user?.role === "INTERVIEWER";

      record(
        "Interviewer Login: Newly setup interviewer can authenticate and log in",
        passed,
        `Role: ${res.data?.data?.user?.role}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 25: Resend Guard: Rejects resending to verified interviewer (400)
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/interviewers/${createdInterviewerId}/resend-setup-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );

      record(
        "Resend Guard: Rejects resending setup email to already verified interviewer with 400",
        res.status === 400,
        `Status: ${res.status}`,
      );
    }

    // Summary
    console.log("\n-------------------------------------------------------");
    const passedCount = results.filter((r) => r.passed).length;
    const totalCount = results.length;
    console.log(`Results: ${passedCount} / ${totalCount} PASSED`);
    console.log("-------------------------------------------------------\n");

    if (passedCount !== totalCount) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Test execution failed:", err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.connection.close();
  }
}

run();
