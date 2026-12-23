/**
 * Day 3 — Module C: Candidate Management Comprehensive Integration & Security Test Suite
 *
 * Verifies all 6 Candidate Management endpoints, tenant isolation, role enforcement,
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
  console.log("    DAY 3 — MODULE C: CANDIDATE MANAGEMENT TESTS       ");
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
    const testPrefix = `test_candidate_${Date.now()}`;

    // Clean any previous test artifacts with this prefix
    await User.deleteMany({ email: new RegExp(testPrefix, "i") });
    await Company.deleteMany({ email: new RegExp(testPrefix, "i") });

    // Create Company A (Active)
    const companyA = await Company.create({
      name: `${testPrefix} Talents A`,
      email: `${testPrefix}_talents_a@test.com`,
      status: "ACTIVE",
    });

    // Create Company B (Active)
    const companyB = await Company.create({
      name: `${testPrefix} Talents B`,
      email: `${testPrefix}_talents_b@test.com`,
      status: "ACTIVE",
    });

    // Create Company C (Suspended)
    const companyC = await Company.create({
      name: `${testPrefix} Talents C (Suspended)`,
      email: `${testPrefix}_talents_c@test.com`,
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

    // Generate tokens
    const tokenA = createAuthToken(adminA);
    const tokenB = createAuthToken(adminB);

    let createdCandidateId = null;
    let foreignCandidateId = null;

    // -------------------------------------------------------------
    // TEST 1: Unauthenticated request should be rejected (401)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates");
      record(
        "RBAC: Blocks unauthorized unauthenticated request",
        res.status === 401,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 2: Wrong role (CANDIDATE) should be blocked (403)
    // -------------------------------------------------------------
    {
      const candidateUser = await User.create({
        firstName: "Normal",
        lastName: "Applicant",
        email: `${testPrefix}_candidate_test@test.com`,
        password: defaultPassword,
        role: "CANDIDATE",
        companyId: companyA._id,
        isActive: true,
        isEmailVerified: true,
      });
      const candidateToken = createAuthToken(candidateUser);

      const res = await request("/api/company-admin/candidates", {
        headers: { Authorization: `Bearer ${candidateToken}` },
      });
      record(
        "RBAC: Blocks CANDIDATE role from accessing company-admin candidate endpoints",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 3: Validation: Rejects invalid email and missing fields (400)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "E", // Min 2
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
    // TEST 4: Create Candidate: Successfully creates candidate (201)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Emma",
          lastName: "Watson",
          email: `${testPrefix}_emma@candidate.com`,
          phone: "+1-555-0144",
        },
      });

      const passed =
        res.status === 201 &&
        res.data?.success === true &&
        res.data?.data?.candidate?.role === "CANDIDATE" &&
        res.data?.data?.candidate?.companyId?.toString() === companyA._id.toString() &&
        res.data?.data?.candidate?.isEmailVerified === false;

      if (passed) {
        createdCandidateId = res.data.data.candidate._id;
      }
      record(
        "Create Candidate: Successfully creates candidate under authenticated company",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 5: Token Security: Setup token created in DB (hashed & valid)
    // -------------------------------------------------------------
    {
      const setupEntry = await AccountSetup.findOne({
        userId: createdCandidateId,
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
      const res = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Tamper",
          lastName: "CompanyId",
          email: `${testPrefix}_tamper_company@candidate.com`,
          companyId: companyB._id.toString(), // Attacker tries to inject Company B ID
        },
      });

      const passed =
        res.status === 201 &&
        res.data?.data?.candidate?.companyId?.toString() === companyA._id.toString();
      record(
        "Security: Ignores client-supplied companyId (no tenant pollution)",
        passed,
        `Target company preserved as: ${res.data?.data?.candidate?.companyId}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 7: Role Escalation: Ignores client-supplied role
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Escalate",
          lastName: "Role",
          email: `${testPrefix}_escalate@candidate.com`,
          role: "SUPER_ADMIN", // Attacker tries to create a SUPER_ADMIN
        },
      });

      const passed =
        res.status === 201 &&
        res.data?.data?.candidate?.role === "CANDIDATE";
      record(
        "Security: Ignores client-supplied role (no privilege escalation)",
        passed,
        `Role strictly set to: ${res.data?.data?.candidate?.role}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 8: Duplicate Email: Rejects duplicate email (409)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Duplicate",
          lastName: "Email",
          email: `${testPrefix}_emma@candidate.com`,
        },
      });

      record(
        "Duplicate Email: Rejects creating candidate with existing email with 409",
        res.status === 409,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 9: List Candidates: Returns paginated candidate list (200)
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates?page=1&limit=10", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        Array.isArray(res.data?.data?.candidates) &&
        res.data?.data?.pagination?.total >= 3;
      record(
        "List Candidates: Returns paginated candidate list for company",
        passed,
        `Total: ${res.data?.data?.pagination?.total}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 10: Search Filter: Returns only matching candidates
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates?search=Emma", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.candidates.length === 1 &&
        res.data?.data?.candidates[0]?.firstName === "Emma";
      record(
        "Search Filter: Returns only matching candidates by search query",
        passed,
        `Found: ${res.data?.data?.candidates?.length}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 11: Status Filter: Filters candidates by active/inactive status
    // -------------------------------------------------------------
    {
      const res = await request("/api/company-admin/candidates?status=ACTIVE", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.candidates.every((r) => r.isActive === true);
      record(
        "Status Filter: Filters candidates by active/inactive status",
        passed,
        `Active count: ${res.data?.data?.candidates?.length}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 12: Get Details: Returns candidate profile by ID (200)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/candidates/${createdCandidateId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.candidate?._id.toString() === createdCandidateId.toString();
      record(
        "Get Details: Returns candidate profile by ID",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // Create a candidate under Company B for cross-tenant tests
    // -------------------------------------------------------------
    {
      const foreignCandidateRes = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenB}` },
        body: {
          firstName: "Foreign",
          lastName: "Candidate",
          email: `${testPrefix}_foreign@candidate-b.com`,
        },
      });
      foreignCandidateId = foreignCandidateRes.data?.data?.candidate?._id;
    }

    // -------------------------------------------------------------
    // TEST 13: Cross-Tenant GET: Company A cannot read Company B candidate (404)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/candidates/${foreignCandidateId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });

      record(
        "Cross-Tenant GET: Company A cannot read Company B candidate (404 Not Found)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 14: Cross-Tenant PATCH: Company A cannot update Company B candidate (404)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/candidates/${foreignCandidateId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "HackedName",
        },
      });

      record(
        "Cross-Tenant PATCH: Company A cannot update Company B candidate (404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 15: Cross-Tenant Status: Company A cannot alter Company B candidate status (404)
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/candidates/${foreignCandidateId}/status`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${tokenA}` },
          body: { isActive: false },
        },
      );

      record(
        "Cross-Tenant Status: Company A cannot alter Company B candidate status (404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 16: Cross-Tenant Resend: Company A cannot resend email for Company B candidate (404)
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/candidates/${foreignCandidateId}/resend-setup-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );

      record(
        "Cross-Tenant Resend: Company A cannot resend email for Company B candidate (404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 17: Update Profile: Updates permitted fields (firstName, phone)
    // -------------------------------------------------------------
    {
      const res = await request(`/api/company-admin/candidates/${createdCandidateId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          firstName: "Emma Charlotte",
          phone: "+1-555-8888",
        },
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.candidate?.firstName === "Emma Charlotte" &&
        res.data?.data?.candidate?.phone === "+1-555-8888";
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
      const res = await request(`/api/company-admin/candidates/${createdCandidateId}`, {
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
      const beforeUser = await User.findById(createdCandidateId).select("+password");
      const res = await request(`/api/company-admin/candidates/${createdCandidateId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          role: "SUPER_ADMIN",
          companyId: companyB._id.toString(),
          password: "newHackedPassword123",
          firstName: "Emma Charlotte",
        },
      });

      const afterUser = await User.findById(createdCandidateId).select("+password");

      const passed =
        res.status === 200 &&
        afterUser.role === "CANDIDATE" &&
        afterUser.companyId.toString() === companyA._id.toString() &&
        afterUser.password === beforeUser.password;

      record(
        "Update Security: Prevents updating role, companyId, or password via PATCH",
        passed,
        `Role: ${afterUser.role}, Company preserved`,
      );
    }

    // -------------------------------------------------------------
    // TEST 20: Deactivate Candidate: Sets isActive=false and revokes tokens
    // -------------------------------------------------------------
    {
      // Mock an active refresh token for the candidate
      await RefreshToken.create({
        userId: createdCandidateId,
        tokenHash: `mock-candidate-token-${Date.now()}-${Math.random()}`,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      const res = await request(
        `/api/company-admin/candidates/${createdCandidateId}/status`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${tokenA}` },
          body: { isActive: false },
        },
      );

      const activeTokensCount = await RefreshToken.countDocuments({
        userId: createdCandidateId,
        revokedAt: null,
      });

      const passed =
        res.status === 200 &&
        res.data?.data?.candidate?.isActive === false &&
        activeTokensCount === 0;

      record(
        "Deactivate Candidate: Sets isActive=false and revokes refresh tokens",
        passed,
        `Active tokens remaining: ${activeTokensCount}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 21: Reactivate Candidate: Sets isActive=true
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/candidates/${createdCandidateId}/status`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${tokenA}` },
          body: { isActive: true },
        },
      );

      const passed =
        res.status === 200 && res.data?.data?.candidate?.isActive === true;
      record(
        "Reactivate Candidate: Sets isActive=true",
        passed,
        `Status: ${res.status}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 22: Resend Setup Email: Generates new token & invalidates old
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/candidates/${createdCandidateId}/resend-setup-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );

      const unconsumedTokens = await AccountSetup.find({
        userId: createdCandidateId,
        isConsumed: false,
      });

      const consumedTokens = await AccountSetup.find({
        userId: createdCandidateId,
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
    // TEST 23: Complete Account Setup: Candidate sets password
    // -------------------------------------------------------------
    {
      const { generateResetToken, hashResetToken } = require("../src/utils/otp");
      const plainToken = generateResetToken();
      const tokenHash = hashResetToken(plainToken);

      const candidateDoc = await User.findById(createdCandidateId);
      await AccountSetup.create({
        userId: candidateDoc._id,
        email: candidateDoc.email,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        isConsumed: false,
      });

      const res = await request("/api/auth/setup-account", {
        method: "POST",
        body: {
          token: plainToken,
          email: candidateDoc.email,
          password: "StrongCandidatePassword123!",
          confirmPassword: "StrongCandidatePassword123!",
        },
      });

      const updatedCandidate = await User.findById(createdCandidateId);
      const passed =
        res.status === 200 &&
        updatedCandidate.isEmailVerified === true &&
        updatedCandidate.isActive === true;

      record(
        "Complete Account Setup: Candidate sets password via public setup endpoint",
        passed,
        `Email verified: ${updatedCandidate?.isEmailVerified}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 24: Candidate Login: Newly setup candidate can login
    // -------------------------------------------------------------
    {
      const candidateDoc = await User.findById(createdCandidateId);
      const res = await request("/api/auth/login", {
        method: "POST",
        body: {
          email: candidateDoc.email,
          password: "StrongCandidatePassword123!",
        },
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        res.data?.data?.user?.role === "CANDIDATE";

      record(
        "Candidate Login: Newly setup candidate can authenticate and log in",
        passed,
        `Role: ${res.data?.data?.user?.role}`,
      );
    }

    // -------------------------------------------------------------
    // TEST 25: Resend Guard: Rejects resending to verified candidate (400)
    // -------------------------------------------------------------
    {
      const res = await request(
        `/api/company-admin/candidates/${createdCandidateId}/resend-setup-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );

      record(
        "Resend Guard: Rejects resending setup email to already verified candidate with 400",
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
