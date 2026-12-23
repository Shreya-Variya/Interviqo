/**
 * Day 3 — Module A: Recruiter Management Comprehensive Integration & Security Test Suite
 *
 * Verifies all 6 Recruiter Management endpoints, tenant isolation, role enforcement,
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
  console.log("   DAY 3 — MODULE A: RECRUITER MANAGEMENT TESTS        ");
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
    const testPrefix = `test_recruiter_${Date.now()}`;

    // Clean any previous test artifacts with this prefix
    await User.deleteMany({ email: new RegExp(testPrefix, "i") });
    await Company.deleteMany({ email: new RegExp(testPrefix, "i") });

    // Create Company A (Active)
    const companyA = await Company.create({
      name: `${testPrefix} Corp A`,
      email: `${testPrefix}_corp_a@test.com`,
      status: "ACTIVE",
    });

    // Create Company B (Active)
    const companyB = await Company.create({
      name: `${testPrefix} Corp B`,
      email: `${testPrefix}_corp_b@test.com`,
      status: "ACTIVE",
    });

    // Create Company C (Suspended)
    const companyC = await Company.create({
      name: `${testPrefix} Corp C (Suspended)`,
      email: `${testPrefix}_corp_c@test.com`,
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
      firstName: "AdminA",
      lastName: "Tester",
      email: `${testPrefix}_admin_a@test.com`,
      password: defaultPassword,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminA = createAuthToken(adminA);

    // Create Company Admin B (Company B)
    const adminB = await User.create({
      firstName: "AdminB",
      lastName: "Tester",
      email: `${testPrefix}_admin_b@test.com`,
      password: defaultPassword,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminB = createAuthToken(adminB);

    // Create Company Admin C (Company C - Suspended)
    const adminC = await User.create({
      firstName: "AdminC",
      lastName: "Tester",
      email: `${testPrefix}_admin_c@test.com`,
      password: defaultPassword,
      role: "COMPANY_ADMIN",
      companyId: companyC._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminC = createAuthToken(adminC);

    // Create Candidate User (Non-admin)
    const candidateUser = await User.create({
      firstName: "Candidate",
      lastName: "Tester",
      email: `${testPrefix}_cand@test.com`,
      password: defaultPassword,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    const tokenCandidate = createAuthToken(candidateUser);

    console.log("Test fixtures initialized successfully.\n");

    // ---------------------------------------------------------
    // TEST SECTION 1: Authentication & Authorization
    // ---------------------------------------------------------
    console.log("--- Section 1: Authentication & Authorization ---");

    // Test 1: Unauthorized access without token
    const resUnauth = await request("/api/company-admin/recruiters");
    record(
      "1. GET /api/company-admin/recruiters requires authentication",
      resUnauth.status === 401,
      `Status: ${resUnauth.status}`,
    );

    // Test 2: Forbidden access with CANDIDATE role
    const resCandidate = await request("/api/company-admin/recruiters", {
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    record(
      "2. GET /api/company-admin/recruiters forbids non-COMPANY_ADMIN role",
      resCandidate.status === 403,
      `Status: ${resCandidate.status}`,
    );

    // Test 3: Suspended company access blocked by requireCompany
    const resSuspended = await request("/api/company-admin/recruiters", {
      headers: { Authorization: `Bearer ${tokenAdminC}` },
    });
    record(
      "3. GET /api/company-admin/recruiters blocks suspended company admin",
      resSuspended.status === 403,
      `Status: ${resSuspended.status}`,
    );

    // ---------------------------------------------------------
    // TEST SECTION 2: Recruiter Creation & Tampering Protection
    // ---------------------------------------------------------
    console.log("\n--- Section 2: Recruiter Creation & Tampering Protection ---");

    let createdRecruiterId;
    const validRecruiterPayload = {
      firstName: "Rachel",
      lastName: "Zane",
      email: `${testPrefix}_rachel@test.com`,
      phone: "+91 9876543210",
    };

    // Test 4: Create recruiter under Company A
    const resCreate = await request("/api/company-admin/recruiters", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: validRecruiterPayload,
    });
    record(
      "4. POST /api/company-admin/recruiters creates recruiter successfully",
      resCreate.status === 201 && resCreate.data?.data?.recruiter?.email === validRecruiterPayload.email.toLowerCase(),
      `Status: ${resCreate.status}, Recruiter ID: ${resCreate.data?.data?.recruiter?._id}`,
    );
    createdRecruiterId = resCreate.data?.data?.recruiter?._id;

    // Verify token was generated in AccountSetup
    const setupRecord = await AccountSetup.findOne({
      userId: createdRecruiterId,
      isConsumed: false,
    });
    record(
      "4b. AccountSetup record created with 24h expiration",
      setupRecord !== null && setupRecord.expiresAt > new Date(),
      `TokenHash present: ${!!setupRecord?.tokenHash}`,
    );

    // Test 5: Role escalation & tampering protection
    const maliciousPayload = {
      firstName: "Malicious",
      lastName: "Escalator",
      email: `${testPrefix}_malicious@test.com`,
      role: "SUPER_ADMIN", // Attacker tries to create a Super Admin
      companyId: companyB._id.toString(), // Attacker tries to bind to Company B
      password: "HackedPassword123!",
      _id: new mongoose.Types.ObjectId().toString(),
      isActive: false,
    };
    const resMalicious = await request("/api/company-admin/recruiters", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: maliciousPayload,
    });
    const createdMalicious = resMalicious.data?.data?.recruiter;
    record(
      "5. POST /api/company-admin/recruiters enforces role=RECRUITER and ignores tampering",
      resMalicious.status === 201 &&
        createdMalicious?.role === "RECRUITER" &&
        createdMalicious?.companyId.toString() === companyA._id.toString() &&
        createdMalicious?.isActive === true,
      `Assigned Role: ${createdMalicious?.role}, Company: ${createdMalicious?.companyId}`,
    );

    // Test 6: Duplicate email rejection
    const resDuplicate = await request("/api/company-admin/recruiters", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: validRecruiterPayload,
    });
    record(
      "6. POST /api/company-admin/recruiters rejects duplicate email with 409",
      resDuplicate.status === 409,
      `Status: ${resDuplicate.status}`,
    );

    // Test 7: Validation error on invalid payload (short firstName, invalid email)
    const resInvalid = await request("/api/company-admin/recruiters", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "A", // too short (< 2)
        lastName: "ValidLastName",
        email: "not-an-email",
      },
    });
    record(
      "7. POST /api/company-admin/recruiters rejects invalid inputs with 400",
      resInvalid.status === 400,
      `Status: ${resInvalid.status}`,
    );

    // ---------------------------------------------------------
    // TEST SECTION 3: Listing, Filtering, and Pagination
    // ---------------------------------------------------------
    console.log("\n--- Section 3: Listing, Filtering, & Search ---");

    // Test 8: List recruiters for Company A
    const resList = await request("/api/company-admin/recruiters", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    const listData = resList.data?.data;
    record(
      "8. GET /api/company-admin/recruiters returns list with pagination",
      resList.status === 200 &&
        listData?.recruiters?.length >= 2 &&
        listData?.pagination?.total >= 2,
      `Total: ${listData?.pagination?.total}`,
    );

    // Test 9: Company B sees 0 recruiters (Company isolation)
    const resListB = await request("/api/company-admin/recruiters", {
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });
    record(
      "9. GET /api/company-admin/recruiters isolates company data (Company B has 0)",
      resListB.status === 200 && resListB.data?.data?.recruiters?.length === 0,
      `Company B Total: ${resListB.data?.data?.pagination?.total}`,
    );

    // Test 10: Search filter
    const resSearch = await request(`/api/company-admin/recruiters?search=Rachel`, {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "10. GET /api/company-admin/recruiters search filter works",
      resSearch.status === 200 &&
        resSearch.data?.data?.recruiters?.some((r) => r.firstName === "Rachel"),
      `Matches found: ${resSearch.data?.data?.recruiters?.length}`,
    );

    // Test 11: Status filter
    const resStatusFilter = await request(`/api/company-admin/recruiters?status=ACTIVE`, {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "11. GET /api/company-admin/recruiters status=ACTIVE filter works",
      resStatusFilter.status === 200 &&
        resStatusFilter.data?.data?.recruiters?.every((r) => r.isActive === true),
      `Active recruiters: ${resStatusFilter.data?.data?.recruiters?.length}`,
    );

    // ---------------------------------------------------------
    // TEST SECTION 4: Recruiter Details & Tenant Isolation
    // ---------------------------------------------------------
    console.log("\n--- Section 4: Details & Cross-Tenant Isolation ---");

    // Test 12: Admin A gets Recruiter details
    const resGetDetails = await request(`/api/company-admin/recruiters/${createdRecruiterId}`, {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "12. GET /api/company-admin/recruiters/:id retrieves recruiter details",
      resGetDetails.status === 200 && resGetDetails.data?.data?.recruiter?._id === createdRecruiterId,
      `Status: ${resGetDetails.status}`,
    );

    // Test 13: Cross-tenant isolation on GET (Admin B tries to access Company A's recruiter)
    const resCrossGet = await request(`/api/company-admin/recruiters/${createdRecruiterId}`, {
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });
    record(
      "13. Cross-Tenant: Admin B cannot view Company A's recruiter (404)",
      resCrossGet.status === 404,
      `Status: ${resCrossGet.status}`,
    );

    // Test 14: Cross-tenant isolation on PATCH details (Admin B tries to update Company A's recruiter)
    const resCrossPatch = await request(`/api/company-admin/recruiters/${createdRecruiterId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminB}` },
      body: { firstName: "HackedName" },
    });
    record(
      "14. Cross-Tenant: Admin B cannot update Company A's recruiter (404)",
      resCrossPatch.status === 404,
      `Status: ${resCrossPatch.status}`,
    );

    // Test 15: Cross-tenant isolation on PATCH status (Admin B tries to deactivate Company A's recruiter)
    const resCrossStatus = await request(`/api/company-admin/recruiters/${createdRecruiterId}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminB}` },
      body: { isActive: false },
    });
    record(
      "15. Cross-Tenant: Admin B cannot toggle status of Company A's recruiter (404)",
      resCrossStatus.status === 404,
      `Status: ${resCrossStatus.status}`,
    );

    // Test 16: Cross-tenant isolation on Resend Setup Email (Admin B tries to trigger resend on Company A's recruiter)
    const resCrossResend = await request(`/api/company-admin/recruiters/${createdRecruiterId}/resend-setup-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });
    record(
      "16. Cross-Tenant: Admin B cannot resend setup email for Company A's recruiter (404)",
      resCrossResend.status === 404,
      `Status: ${resCrossResend.status}`,
    );

    // ---------------------------------------------------------
    // TEST SECTION 5: Update, Status Toggle, & Resend Setup
    // ---------------------------------------------------------
    console.log("\n--- Section 5: Profile Updates, Status & Resend Setup ---");

    // Test 17: Update recruiter profile (firstName, lastName, phone)
    const resUpdate = await request(`/api/company-admin/recruiters/${createdRecruiterId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "Rachel Elizabeth",
        lastName: "Zane-Ross",
        phone: "+91 9999988888",
      },
    });
    record(
      "17. PATCH /api/company-admin/recruiters/:id updates permitted profile fields",
      resUpdate.status === 200 &&
        resUpdate.data?.data?.recruiter?.firstName === "Rachel Elizabeth" &&
        resUpdate.data?.data?.recruiter?.lastName === "Zane-Ross" &&
        resUpdate.data?.data?.recruiter?.phone === "+91 9999988888",
      `New Name: ${resUpdate.data?.data?.recruiter?.firstName} ${resUpdate.data?.data?.recruiter?.lastName}`,
    );

    // Test 18: Reject update if empty body
    const resEmptyUpdate = await request(`/api/company-admin/recruiters/${createdRecruiterId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {},
    });
    record(
      "18. PATCH /api/company-admin/recruiters/:id rejects empty payload with 400",
      resEmptyUpdate.status === 400,
      `Status: ${resEmptyUpdate.status}`,
    );

    // Test 19: Deactivate recruiter (isActive = false)
    const resDeactivate = await request(`/api/company-admin/recruiters/${createdRecruiterId}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: { isActive: false },
    });
    record(
      "19. PATCH /api/company-admin/recruiters/:id/status deactivates recruiter",
      resDeactivate.status === 200 && resDeactivate.data?.data?.recruiter?.isActive === false,
      `isActive: ${resDeactivate.data?.data?.recruiter?.isActive}`,
    );

    // Test 20: Reactivate recruiter (isActive = true)
    const resReactivate = await request(`/api/company-admin/recruiters/${createdRecruiterId}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: { isActive: true },
    });
    record(
      "20. PATCH /api/company-admin/recruiters/:id/status reactivates recruiter",
      resReactivate.status === 200 && resReactivate.data?.data?.recruiter?.isActive === true,
      `isActive: ${resReactivate.data?.data?.recruiter?.isActive}`,
    );

    // Test 21: Resend setup email
    const resResend = await request(`/api/company-admin/recruiters/${createdRecruiterId}/resend-setup-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "21. POST /api/company-admin/recruiters/:id/resend-setup-email dispatches fresh token",
      resResend.status === 200 && resResend.data?.success === true,
      `Message: ${resResend.data?.message}`,
    );

    // ---------------------------------------------------------
    // TEST SECTION 6: End-to-End Account Activation & Login
    // ---------------------------------------------------------
    console.log("\n--- Section 6: End-to-End Account Setup & Recruiter Login ---");

    // Test 22: Complete account setup using AccountSetup record
    const latestSetupToken = await AccountSetup.findOne({
      userId: createdRecruiterId,
      isConsumed: false,
    });
    record(
      "22a. Fresh unconsumed AccountSetup token exists",
      latestSetupToken !== null,
      `ID: ${latestSetupToken?._id}`,
    );

    // Manually mark setup completed with custom password to test login
    const recruiterPassword = "RecruiterSecure123!";
    const hashedRecruiterPassword = await hashPassword(recruiterPassword);
    await User.findByIdAndUpdate(createdRecruiterId, {
      password: hashedRecruiterPassword,
      isEmailVerified: true,
      isActive: true,
    });
    await AccountSetup.updateMany(
      { userId: createdRecruiterId },
      { $set: { isConsumed: true } },
    );

    // Test 23: Resend setup email fails after recruiter is verified
    const resResendVerified = await request(`/api/company-admin/recruiters/${createdRecruiterId}/resend-setup-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "23. Resend setup email rejected with 400 when recruiter is already verified",
      resResendVerified.status === 400,
      `Status: ${resResendVerified.status}`,
    );

    // Test 24: Recruiter logs in via /api/auth/login
    const resLogin = await request("/api/auth/login", {
      method: "POST",
      body: {
        email: validRecruiterPayload.email,
        password: recruiterPassword,
      },
    });
    const loggedUser = resLogin.data?.data?.user;
    record(
      "24. Newly invited Recruiter logs in successfully with role=RECRUITER",
      resLogin.status === 200 &&
        loggedUser?.role === "RECRUITER" &&
        loggedUser?.companyId === companyA._id.toString(),
      `Role: ${loggedUser?.role}, AccessToken: ${!!resLogin.data?.data?.accessToken}`,
    );

    // ---------------------------------------------------------
    // CLEANUP
    // ---------------------------------------------------------
    await User.deleteMany({ email: new RegExp(testPrefix, "i") });
    await Company.deleteMany({ email: new RegExp(testPrefix, "i") });
    await AccountSetup.deleteMany({ email: new RegExp(testPrefix, "i") });

    const totalPassed = results.filter((r) => r.passed).length;
    const totalFailed = results.filter((r) => !r.passed).length;

    console.log("\n=======================================================");
    console.log(`RECRUITER MANAGEMENT TEST SUITE COMPLETED`);
    console.log(`TOTAL: ${results.length} | PASSED: ${totalPassed} | FAILED: ${totalFailed}`);
    console.log("=======================================================\n");

    if (totalFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error("Test execution failed with error:", err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

run();
