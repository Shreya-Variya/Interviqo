/**
 * Day 3 — Module D: User Security and Company Isolation Test Suite
 *
 * Comprehensive end-to-end automated security verification for:
 * 1. Authentication & Token Security (missing, malformed, expired, invalid tokens)
 * 2. Inactive User & Deactivated Account Security
 * 3. Role-Based Access Control (RBAC) across Super Admin and Company Admin routes
 * 4. Multi-Tenant Isolation & Cross-Company Data Leakage Defense (Recruiters, Interviewers, Candidates, Company, Dashboard)
 * 5. Parameter Tampering & Privilege Escalation Defense (role, companyId, status tampering)
 * 6. Suspended and Inactive Company Isolation (route access, login, token refresh)
 * 7. Subscription Auto-Expiration Synchronization & Automatic Token Revocation
 * 8. Session & Credential Security (password change revoking refresh tokens)
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Subscription = require("../src/models/Subscription");
const RefreshToken = require("../src/models/RefreshToken");
const { generateAccessToken, generateRefreshToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");
const { hashRefreshToken } = require("../src/utils/refreshToken");
const config = require("../src/config/env");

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
  console.log("\n=================================================================");
  console.log("   DAY 3 — MODULE D: USER SECURITY & COMPANY ISOLATION TEST SUITE ");
  console.log("=================================================================\n");

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for security testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Security Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPassword = "Password123!";
    const testPasswordHash = await hashPassword(testPassword);
    const ts = Date.now();

    // -----------------------------------------------------------------
    // FIXTURES SETUP: 2 Distinct Companies (A & B) + Super Admin + Users
    // -----------------------------------------------------------------
    console.log("--- Setting up Multi-Tenant Security Fixtures ---");

    // Super Admin
    const superAdmin = await User.create({
      firstName: "Super",
      lastName: "Admin",
      email: `super.sec.${ts}@interviqo.com`,
      password: testPasswordHash,
      role: "SUPER_ADMIN",
      isActive: true,
      isEmailVerified: true,
    });
    const superAdminToken = generateAccessToken({
      userId: superAdmin._id.toString(),
      role: superAdmin.role,
      companyId: null,
    });

    // Company A (Active)
    const companyA = await Company.create({
      name: `Alpha Security Corp ${ts}`,
      email: `alpha.${ts}@corp.com`,
      status: "ACTIVE",
      industry: "Cybersecurity",
      companySize: "51-200",
    });
    const subA = await Subscription.create({
      companyId: companyA._id,
      plan: "ENTERPRISE",
      status: "ACTIVE",
      price: 199,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days future
      features: ["All Features"],
    });
    companyA.subscriptionId = subA._id;
    await companyA.save();

    // Company A Admin
    const adminA = await User.create({
      firstName: "Alice",
      lastName: "AdminA",
      email: `alice.admina.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminA = generateAccessToken({
      userId: adminA._id.toString(),
      role: adminA.role,
      companyId: companyA._id.toString(),
    });

    // Company A Recruiter
    const recruiterA = await User.create({
      firstName: "Rachel",
      lastName: "RecruiterA",
      email: `rachel.recruiter.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenRecruiterA = generateAccessToken({
      userId: recruiterA._id.toString(),
      role: recruiterA.role,
      companyId: companyA._id.toString(),
    });

    // Company A Interviewer
    const interviewerA = await User.create({
      firstName: "Ian",
      lastName: "InterviewerA",
      email: `ian.interviewer.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenInterviewerA = generateAccessToken({
      userId: interviewerA._id.toString(),
      role: interviewerA.role,
      companyId: companyA._id.toString(),
    });

    // Company A Candidate
    const candidateA = await User.create({
      firstName: "Charlie",
      lastName: "CandidateA",
      email: `charlie.candidate.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenCandidateA = generateAccessToken({
      userId: candidateA._id.toString(),
      role: candidateA.role,
      companyId: companyA._id.toString(),
    });

    // Company B (Active)
    const companyB = await Company.create({
      name: `Beta Security Corp ${ts}`,
      email: `beta.${ts}@corp.com`,
      status: "ACTIVE",
      industry: "Financial Tech",
      companySize: "11-50",
    });
    const subB = await Subscription.create({
      companyId: companyB._id,
      plan: "PROFESSIONAL",
      status: "ACTIVE",
      price: 99,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      features: ["Pro Features"],
    });
    companyB.subscriptionId = subB._id;
    await companyB.save();

    // Company B Admin
    const adminB = await User.create({
      firstName: "Bob",
      lastName: "AdminB",
      email: `bob.adminb.${ts}@betacorp.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminB = generateAccessToken({
      userId: adminB._id.toString(),
      role: adminB.role,
      companyId: companyB._id.toString(),
    });

    // Company B Recruiter
    const recruiterB = await User.create({
      firstName: "Rhonda",
      lastName: "RecruiterB",
      email: `rhonda.recruiter.${ts}@betacorp.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Company B Interviewer
    const interviewerB = await User.create({
      firstName: "Ivan",
      lastName: "InterviewerB",
      email: `ivan.interviewer.${ts}@betacorp.com`,
      password: testPasswordHash,
      role: "INTERVIEWER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Company B Candidate
    const candidateB = await User.create({
      firstName: "Cynthia",
      lastName: "CandidateB",
      email: `cynthia.candidate.${ts}@betacorp.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    console.log("Fixtures created successfully.\n");

    // =================================================================
    // SECTION 1: AUTHENTICATION & TOKEN SECURITY
    // =================================================================
    console.log("--- Section 1: Authentication & Token Security ---");

    // 1.1 Missing Token
    {
      const res = await request("/api/auth/me");
      record(
        "1.1 Missing Authorization header returns 401",
        res.status === 401 && res.data?.message?.includes("Authentication required"),
        `Status: ${res.status}`,
      );
    }

    // 1.2 Malformed Bearer header
    {
      const res = await request("/api/auth/me", {
        headers: { Authorization: "NotABearerToken" },
      });
      record(
        "1.2 Malformed Authorization header returns 401",
        res.status === 401 && res.data?.message?.includes("authorization format"),
        `Status: ${res.status}`,
      );
    }

    // 1.3 Invalid/Corrupted JWT signature
    {
      const res = await request("/api/auth/me", {
        headers: { Authorization: `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.corrupted.signature` },
      });
      record(
        "1.3 Invalid JWT token signature returns 401",
        res.status === 401,
        `Status: ${res.status}`,
      );
    }

    // 1.4 Expired access token
    {
      const expiredToken = jwt.sign(
        { userId: adminA._id.toString(), role: "COMPANY_ADMIN" },
        config.jwtAccessSecret,
        { expiresIn: "-1s" }, // Expired 1 second ago
      );
      const res = await request("/api/auth/me", {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      record(
        "1.4 Expired access token returns 401",
        res.status === 401 && res.data?.message?.toLowerCase().includes("expired"),
        `Status: ${res.status}, msg: ${res.data?.message}`,
      );
    }

    // 1.5 Access token for non-existent user ID
    {
      const ghostId = new mongoose.Types.ObjectId();
      const ghostToken = generateAccessToken({
        userId: ghostId.toString(),
        role: "COMPANY_ADMIN",
        companyId: companyA._id.toString(),
      });
      const res = await request("/api/auth/me", {
        headers: { Authorization: `Bearer ${ghostToken}` },
      });
      record(
        "1.5 Token with non-existent user returns 401",
        res.status === 401 && res.data?.message?.includes("User account not found"),
        `Status: ${res.status}`,
      );
    }

    // =================================================================
    // SECTION 2: INACTIVE USER & DEACTIVATED ACCOUNT HANDLING
    // =================================================================
    console.log("\n--- Section 2: Inactive User & Deactivated Account Security ---");

    const deactivatedUser = await User.create({
      firstName: "Dan",
      lastName: "Deactivated",
      email: `dan.deact.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: false, // Inactive
      isEmailVerified: true,
    });
    const deactToken = generateAccessToken({
      userId: deactivatedUser._id.toString(),
      role: deactivatedUser.role,
      companyId: companyA._id.toString(),
    });

    // 2.1 Inactive user calling /api/auth/me receives 403
    {
      const res = await request("/api/auth/me", {
        headers: { Authorization: `Bearer ${deactToken}` },
      });
      record(
        "2.1 Inactive user calling /api/auth/me receives 403",
        res.status === 403 && res.data?.message?.toLowerCase().includes("inactive"),
        `Status: ${res.status}`,
      );
    }

    // 2.2 Inactive user attempting login receives 403
    {
      const res = await request("/api/auth/login", {
        method: "POST",
        body: { email: deactivatedUser.email, password: testPassword },
      });
      record(
        "2.2 Inactive user login returns 403",
        res.status === 403 && res.data?.message?.toLowerCase().includes("inactive"),
        `Status: ${res.status}`,
      );
    }

    // 2.3 Inactive user attempting token refresh receives 403
    {
      const deactRefreshToken = generateRefreshToken({
        userId: deactivatedUser._id.toString(),
        role: deactivatedUser.role,
      });
      await RefreshToken.create({
        userId: deactivatedUser._id,
        tokenHash: hashRefreshToken(deactRefreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      const res = await request("/api/auth/refresh", {
        method: "POST",
        body: { refreshToken: deactRefreshToken },
      });
      record(
        "2.3 Inactive user token refresh returns 403",
        res.status === 403 && res.data?.message?.toLowerCase().includes("inactive"),
        `Status: ${res.status}`,
      );
    }

    // =================================================================
    // SECTION 3: ROLE-BASED ACCESS CONTROL (RBAC)
    // =================================================================
    console.log("\n--- Section 3: Role-Based Access Control (RBAC) ---");

    // 3.1 CANDIDATE attempting Super Admin route -> 403
    {
      const res = await request("/api/super-admin/companies", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "3.1 CANDIDATE blocked from Super Admin route (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.2 CANDIDATE attempting Company Admin recruiter route -> 403
    {
      const res = await request("/api/company-admin/recruiters", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "3.2 CANDIDATE blocked from Company Admin recruiters (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.3 CANDIDATE attempting Company Admin interviewer route -> 403
    {
      const res = await request("/api/company-admin/interviewers", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "3.3 CANDIDATE blocked from Company Admin interviewers (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.4 CANDIDATE attempting Company Admin candidate route -> 403
    {
      const res = await request("/api/company-admin/candidates", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "3.4 CANDIDATE blocked from Company Admin candidates (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.5 RECRUITER attempting Company Admin recruiter route -> 403
    {
      const res = await request("/api/company-admin/recruiters", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "3.5 RECRUITER blocked from Company Admin recruiter management (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.6 INTERVIEWER attempting Company Admin interviewer route -> 403
    {
      const res = await request("/api/company-admin/interviewers", {
        headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      });
      record(
        "3.6 INTERVIEWER blocked from Company Admin interviewer management (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.7 COMPANY_ADMIN attempting Super Admin company listing -> 403
    {
      const res = await request("/api/super-admin/companies", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "3.7 COMPANY_ADMIN blocked from Super Admin company listing (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.8 COMPANY_ADMIN attempting Super Admin company creation -> 403
    {
      const res = await request("/api/super-admin/companies", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: {
          name: "Rogue Corp",
          email: "rogue@corp.com",
          industry: "Tech",
          companySize: "1-10",
        },
      });
      record(
        "3.8 COMPANY_ADMIN blocked from Super Admin company creation (403)",
        res.status === 403,
        `Status: ${res.status}`,
      );
    }

    // 3.9 SUPER_ADMIN successfully accesses Super Admin route -> 200
    {
      const res = await request("/api/super-admin/companies", {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      record(
        "3.9 SUPER_ADMIN allowed on Super Admin company list (200)",
        res.status === 200 && res.data?.success === true,
        `Status: ${res.status}`,
      );
    }

    // =================================================================
    // SECTION 4: MULTI-TENANT ISOLATION & CROSS-COMPANY ACCESS DEFENSE
    // =================================================================
    console.log("\n--- Section 4: Multi-Tenant Isolation & Cross-Company Access Defense ---");

    // 4.1 Cross-tenant Recruiter Read: Company A admin accessing Company B recruiter -> 404
    {
      const res = await request(`/api/company-admin/recruiters/${recruiterB._id}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.1 Company A Admin cannot GET Company B recruiter (returns 404)",
        res.status === 404,
        `Status: ${res.status}, msg: ${res.data?.message}`,
      );
    }

    // 4.2 Cross-tenant Recruiter Update: Company A admin updating Company B recruiter -> 404
    {
      const res = await request(`/api/company-admin/recruiters/${recruiterB._id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { firstName: "HackedName" },
      });
      record(
        "4.2 Company A Admin cannot PATCH Company B recruiter (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.3 Cross-tenant Recruiter Status: Company A admin changing status of Company B recruiter -> 404
    {
      const res = await request(`/api/company-admin/recruiters/${recruiterB._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { isActive: false },
      });
      record(
        "4.3 Company A Admin cannot change status of Company B recruiter (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.4 Cross-tenant Recruiter Resend Invite -> 404
    {
      const res = await request(`/api/company-admin/recruiters/${recruiterB._id}/resend-setup-email`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.4 Company A Admin cannot resend invite to Company B recruiter (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.5 Cross-tenant Interviewer Read: Company A admin accessing Company B interviewer -> 404
    {
      const res = await request(`/api/company-admin/interviewers/${interviewerB._id}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.5 Company A Admin cannot GET Company B interviewer (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.6 Cross-tenant Interviewer Update -> 404
    {
      const res = await request(`/api/company-admin/interviewers/${interviewerB._id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { firstName: "HackedInterviewer" },
      });
      record(
        "4.6 Company A Admin cannot PATCH Company B interviewer (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.7 Cross-tenant Interviewer Status -> 404
    {
      const res = await request(`/api/company-admin/interviewers/${interviewerB._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { isActive: false },
      });
      record(
        "4.7 Company A Admin cannot change status of Company B interviewer (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.8 Cross-tenant Interviewer Resend Invite -> 404
    {
      const res = await request(`/api/company-admin/interviewers/${interviewerB._id}/resend-setup-email`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.8 Company A Admin cannot resend invite to Company B interviewer (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.9 Cross-tenant Candidate Read: Company A admin accessing Company B candidate -> 404
    {
      const res = await request(`/api/company-admin/candidates/${candidateB._id}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.9 Company A Admin cannot GET Company B candidate (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.10 Cross-tenant Candidate Update -> 404
    {
      const res = await request(`/api/company-admin/candidates/${candidateB._id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { firstName: "HackedCandidate" },
      });
      record(
        "4.10 Company A Admin cannot PATCH Company B candidate (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.11 Cross-tenant Candidate Status -> 404
    {
      const res = await request(`/api/company-admin/candidates/${candidateB._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { isActive: false },
      });
      record(
        "4.11 Company A Admin cannot change status of Company B candidate (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.12 Cross-tenant Candidate Resend Invite -> 404
    {
      const res = await request(`/api/company-admin/candidates/${candidateB._id}/resend-setup-email`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.12 Company A Admin cannot resend invite to Company B candidate (returns 404)",
        res.status === 404,
        `Status: ${res.status}`,
      );
    }

    // 4.13 Recruiter Listing is tenant-scoped (Company B recruiters never in Company A list)
    {
      const res = await request("/api/company-admin/recruiters", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ids = (res.data?.data?.recruiters || []).map((r) => r._id.toString());
      record(
        "4.13 Recruiter listing contains only Company A recruiters",
        ids.includes(recruiterA._id.toString()) && !ids.includes(recruiterB._id.toString()),
        `Count: ${ids.length}`,
      );
    }

    // 4.14 Interviewer Listing is tenant-scoped
    {
      const res = await request("/api/company-admin/interviewers", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ids = (res.data?.data?.interviewers || []).map((i) => i._id.toString());
      record(
        "4.14 Interviewer listing contains only Company A interviewers",
        ids.includes(interviewerA._id.toString()) && !ids.includes(interviewerB._id.toString()),
        `Count: ${ids.length}`,
      );
    }

    // 4.15 Candidate Listing is tenant-scoped
    {
      const res = await request("/api/company-admin/candidates", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ids = (res.data?.data?.candidates || []).map((c) => c._id.toString());
      record(
        "4.15 Candidate listing contains only Company A candidates",
        ids.includes(candidateA._id.toString()) && !ids.includes(candidateB._id.toString()),
        `Count: ${ids.length}`,
      );
    }

    // 4.16 Company Admin company details view is strictly scoped to own company
    {
      const res = await request("/api/company-admin/company", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.16 Company details returns Company A info only",
        res.data?.data?.company?._id?.toString() === companyA._id.toString() &&
          res.data?.data?.company?.name === companyA.name,
        `Company returned: ${res.data?.data?.company?.name}`,
      );
    }

    // 4.17 Company Admin Dashboard overview is scoped to own company
    {
      const res = await request("/api/company-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record(
        "4.17 Dashboard overview is strictly tenant-scoped",
        res.status === 200 && res.data?.data?.company?._id?.toString() === companyA._id.toString(),
        `Tenant: ${res.data?.data?.company?.name}`,
      );
    }

    // =================================================================
    // SECTION 5: PARAMETER TAMPERING & PRIVILEGE ESCALATION DEFENSE
    // =================================================================
    console.log("\n--- Section 5: Parameter Tampering & Privilege Escalation Defense ---");

    // 5.1 Recruiter creation ignores client-injected companyId
    {
      const tamperedRes = await request("/api/company-admin/recruiters", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: {
          firstName: "Tamper",
          lastName: "Recruiter",
          email: `tamper.rec.${ts}@evil.com`,
          companyId: companyB._id.toString(), // Attacker injecting Company B
          role: "SUPER_ADMIN", // Attacker injecting SUPER_ADMIN
        },
      });

      const createdUser = await User.findOne({ email: `tamper.rec.${ts}@evil.com` });
      record(
        "5.1 Injected companyId & role on recruiter creation are stripped/overridden",
        tamperedRes.status === 201 &&
          createdUser &&
          createdUser.companyId.toString() === companyA._id.toString() &&
          createdUser.role === "RECRUITER",
        `Created role: ${createdUser?.role}, companyId: ${createdUser?.companyId}`,
      );
    }

    // 5.2 Interviewer creation ignores client-injected companyId & role
    {
      const tamperedRes = await request("/api/company-admin/interviewers", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: {
          firstName: "Tamper",
          lastName: "Interviewer",
          email: `tamper.int.${ts}@evil.com`,
          companyId: companyB._id.toString(),
          role: "SUPER_ADMIN",
        },
      });

      const createdUser = await User.findOne({ email: `tamper.int.${ts}@evil.com` });
      record(
        "5.2 Injected companyId & role on interviewer creation are stripped/overridden",
        tamperedRes.status === 201 &&
          createdUser &&
          createdUser.companyId.toString() === companyA._id.toString() &&
          createdUser.role === "INTERVIEWER",
        `Created role: ${createdUser?.role}`,
      );
    }

    // 5.3 Candidate creation ignores client-injected companyId & role
    {
      const tamperedRes = await request("/api/company-admin/candidates", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: {
          firstName: "Tamper",
          lastName: "Candidate",
          email: `tamper.cand.${ts}@evil.com`,
          companyId: companyB._id.toString(),
          role: "SUPER_ADMIN",
        },
      });

      const createdUser = await User.findOne({ email: `tamper.cand.${ts}@evil.com` });
      record(
        "5.3 Injected companyId & role on candidate creation are stripped/overridden",
        tamperedRes.status === 201 &&
          createdUser &&
          createdUser.companyId.toString() === companyA._id.toString() &&
          createdUser.role === "CANDIDATE",
        `Created role: ${createdUser?.role}`,
      );
    }

    // 5.4 Profile update strips role, companyId, password, and status
    {
      const updateRes = await request("/api/auth/profile", {
        method: "PUT",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: {
          firstName: "AliceUpdated",
          role: "SUPER_ADMIN", // Privilege escalation attempt
          companyId: companyB._id.toString(), // Tenant hijacking attempt
          isActive: false,
        },
      });

      const refreshedAdminA = await User.findById(adminA._id);
      record(
        "5.4 Profile update ignores tampering with role, companyId, or status",
        updateRes.status === 200 &&
          refreshedAdminA.firstName === "AliceUpdated" &&
          refreshedAdminA.role === "COMPANY_ADMIN" &&
          refreshedAdminA.companyId.toString() === companyA._id.toString() &&
          refreshedAdminA.isActive === true,
        `Role: ${refreshedAdminA.role}, companyId: ${refreshedAdminA.companyId}`,
      );
    }

    // 5.5 Company profile update strips status, subscriptionId, and email
    {
      const updateCompanyRes = await request("/api/company-admin/company", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: {
          name: "Alpha Security Corp Renamed",
          status: "SUSPENDED", // Attempting to alter company status
          email: "hacked@evil.com", // Attempting to alter company contact email
          subscriptionId: subB._id.toString(), // Attempting to steal Company B's sub
        },
      });

      const refreshedCompanyA = await Company.findById(companyA._id);
      record(
        "5.5 Company profile update strips protected fields (status, subscriptionId, email)",
        updateCompanyRes.status === 200 &&
          refreshedCompanyA.name === "Alpha Security Corp Renamed" &&
          refreshedCompanyA.status === "ACTIVE" &&
          refreshedCompanyA.email === companyA.email &&
          refreshedCompanyA.subscriptionId.toString() === subA._id.toString(),
        `Status: ${refreshedCompanyA.status}, Email: ${refreshedCompanyA.email}`,
      );
    }

    // =================================================================
    // SECTION 6: SUSPENDED & INACTIVE COMPANY RESTRICTIONS
    // =================================================================
    console.log("\n--- Section 6: Suspended & Inactive Company Isolation ---");

    // Create Company C (Suspended)
    const companyC = await Company.create({
      name: `Suspended Corp ${ts}`,
      email: `suspended.${ts}@corp.com`,
      status: "SUSPENDED",
      industry: "Retail",
      companySize: "1-10",
    });
    const adminC = await User.create({
      firstName: "Charlie",
      lastName: "SuspendedAdmin",
      email: `adminc.susp.${ts}@suspended.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyC._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminC = generateAccessToken({
      userId: adminC._id.toString(),
      role: adminC.role,
      companyId: companyC._id.toString(),
    });

    // 6.1 Suspended company user calling protected route receives 403
    {
      const res = await request("/api/company-admin/company", {
        headers: { Authorization: `Bearer ${tokenAdminC}` },
      });
      record(
        "6.1 Suspended company user blocked from protected route (403)",
        res.status === 403 && res.data?.message?.toLowerCase().includes("suspended"),
        `Status: ${res.status}, msg: ${res.data?.message}`,
      );
    }

    // 6.2 Suspended company user attempting login receives 403
    {
      const res = await request("/api/auth/login", {
        method: "POST",
        body: { email: adminC.email, password: testPassword },
      });
      record(
        "6.2 Suspended company user login returns 403",
        res.status === 403 && res.data?.message?.toLowerCase().includes("suspended"),
        `Status: ${res.status}, msg: ${res.data?.message}`,
      );
    }

    // 6.3 Suspended company user token refresh receives 403
    {
      const refreshC = generateRefreshToken({
        userId: adminC._id.toString(),
        role: adminC.role,
      });
      await RefreshToken.create({
        userId: adminC._id,
        tokenHash: hashRefreshToken(refreshC),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      const res = await request("/api/auth/refresh", {
        method: "POST",
        body: { refreshToken: refreshC },
      });
      record(
        "6.3 Suspended company user token refresh returns 403",
        res.status === 403 && res.data?.message?.toLowerCase().includes("suspended"),
        `Status: ${res.status}, msg: ${res.data?.message}`,
      );
    }

    // Create Company D (Inactive)
    const companyD = await Company.create({
      name: `Inactive Corp ${ts}`,
      email: `inactive.${ts}@corp.com`,
      status: "INACTIVE",
      industry: "Education",
      companySize: "1-10",
    });
    const adminD = await User.create({
      firstName: "Diana",
      lastName: "InactiveAdmin",
      email: `admind.inact.${ts}@inactive.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyD._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminD = generateAccessToken({
      userId: adminD._id.toString(),
      role: adminD.role,
      companyId: companyD._id.toString(),
    });

    // 6.4 Inactive company user calling protected route receives 403
    {
      const res = await request("/api/company-admin/company", {
        headers: { Authorization: `Bearer ${tokenAdminD}` },
      });
      record(
        "6.4 Inactive company user blocked from protected route (403)",
        res.status === 403 && res.data?.message?.toLowerCase().includes("inactive"),
        `Status: ${res.status}`,
      );
    }

    // 6.5 Inactive company user login receives 403
    {
      const res = await request("/api/auth/login", {
        method: "POST",
        body: { email: adminD.email, password: testPassword },
      });
      record(
        "6.5 Inactive company user login returns 403",
        res.status === 403 && res.data?.message?.toLowerCase().includes("inactive"),
        `Status: ${res.status}`,
      );
    }

    // =================================================================
    // SECTION 7: SUBSCRIPTION AUTO-EXPIRATION SYNCHRONIZATION
    // =================================================================
    console.log("\n--- Section 7: Subscription Auto-Expiration Synchronization ---");

    // Create Company E with ACTIVE status but an expired subscription (endDate in past)
    const companyE = await Company.create({
      name: `Expiring Corp ${ts}`,
      email: `expiring.${ts}@corp.com`,
      status: "ACTIVE", // Currently active in database
      industry: "Logistics",
      companySize: "11-50",
    });
    const expiredSubE = await Subscription.create({
      companyId: companyE._id,
      plan: "STARTER",
      status: "ACTIVE", // Active flag
      price: 49,
      billingCycle: "MONTHLY",
      startDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
      endDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // Expired 5 days ago!
      features: ["Starter"],
    });
    companyE.subscriptionId = expiredSubE._id;
    await companyE.save();

    const adminE = await User.create({
      firstName: "Edward",
      lastName: "ExpiringAdmin",
      email: `admine.exp.${ts}@expiring.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyE._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminE = generateAccessToken({
      userId: adminE._id.toString(),
      role: adminE.role,
      companyId: companyE._id.toString(),
    });

    const refreshE = generateRefreshToken({
      userId: adminE._id.toString(),
      role: adminE.role,
    });
    const refreshERecord = await RefreshToken.create({
      userId: adminE._id,
      tokenHash: hashRefreshToken(refreshE),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    // 7.1 Protected route call triggers auto-expiration, suspends company, and revokes tokens
    {
      const res = await request("/api/company-admin/company", {
        headers: { Authorization: `Bearer ${tokenAdminE}` },
      });

      const updatedCompanyE = await Company.findById(companyE._id);
      const updatedSubE = await Subscription.findById(expiredSubE._id);
      const updatedRefreshE = await RefreshToken.findById(refreshERecord._id);

      record(
        "7.1 Auto-expiration triggers on protected route access, suspends company & revokes refresh tokens",
        res.status === 403 &&
          updatedCompanyE.status === "SUSPENDED" &&
          updatedSubE.status === "EXPIRED" &&
          updatedRefreshE.revokedAt !== null,
        `HTTP: ${res.status}, Company: ${updatedCompanyE.status}, Sub: ${updatedSubE.status}, Token revoked: ${!!updatedRefreshE.revokedAt}`,
      );
    }

    // 7.2 Post-expiration login is immediately rejected
    {
      const res = await request("/api/auth/login", {
        method: "POST",
        body: { email: adminE.email, password: testPassword },
      });
      record(
        "7.2 Login rejected for user of auto-expired/suspended company (403)",
        res.status === 403 && res.data?.message?.toLowerCase().includes("suspended"),
        `Status: ${res.status}`,
      );
    }

    // 7.3 Refresh token rejected for auto-expired/suspended company
    {
      const res = await request("/api/auth/refresh", {
        method: "POST",
        body: { refreshToken: refreshE },
      });
      record(
        "7.3 Revoked refresh token rejected with 401",
        res.status === 401 && res.data?.message?.toLowerCase().includes("revoked"),
        `Status: ${res.status}, msg: ${res.data?.message}`,
      );
    }

    // =================================================================
    // SECTION 8: SESSION & CREDENTIAL SECURITY
    // =================================================================
    console.log("\n--- Section 8: Session & Credential Security ---");

    // 8.1 Password change revokes active refresh tokens
    {
      const testUser = await User.create({
        firstName: "Sam",
        lastName: "SessionUser",
        email: `sam.sess.${ts}@alphacorp.com`,
        password: testPasswordHash,
        role: "RECRUITER",
        companyId: companyA._id,
        isActive: true,
        isEmailVerified: true,
      });

      const userAccessToken = generateAccessToken({
        userId: testUser._id.toString(),
        role: testUser.role,
        companyId: companyA._id.toString(),
      });

      const userRefreshToken = generateRefreshToken({
        userId: testUser._id.toString(),
        role: testUser.role,
      });
      const userRefreshRecord = await RefreshToken.create({
        userId: testUser._id,
        tokenHash: hashRefreshToken(userRefreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      // Change password
      const changePasswordRes = await request("/api/auth/change-password", {
        method: "POST",
        headers: { Authorization: `Bearer ${userAccessToken}` },
        body: {
          currentPassword: testPassword,
          newPassword: "BrandNewPassword456!",
          confirmPassword: "BrandNewPassword456!",
        },
      });

      const refreshedTokenRecord = await RefreshToken.findById(userRefreshRecord._id);

      record(
        "8.1 Password change successfully invalidates existing refresh token sessions",
        changePasswordRes.status === 200 && refreshedTokenRecord.revokedAt !== null,
        `Status: ${changePasswordRes.status}, Revoked: ${!!refreshedTokenRecord.revokedAt}`,
      );

      // 8.2 Attempting to use the revoked refresh token fails
      const refreshRes = await request("/api/auth/refresh", {
        method: "POST",
        body: { refreshToken: userRefreshToken },
      });
      record(
        "8.2 Revoked refresh token rejected after password change (401)",
        refreshRes.status === 401 && refreshRes.data?.message?.toLowerCase().includes("revoked"),
        `Status: ${refreshRes.status}`,
      );
    }

    // =================================================================
    // SUMMARY REPORT
    // =================================================================
    console.log("\n=======================================================");
    console.log("             SECURITY TEST EXECUTION SUMMARY           ");
    console.log("=======================================================");
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;
    console.log(`Total Security Tests Run: ${results.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed > 0) {
      console.log("\n❌ Failed Tests:");
      results
        .filter((r) => !r.passed)
        .forEach((r) => console.log(` - ${r.testName}: ${r.details}`));
      process.exitCode = 1;
    } else {
      console.log("\n✨ ALL MODULE D SECURITY & ISOLATION TESTS PASSED (100%) ✨\n");
    }
  } catch (error) {
    console.error("Test execution failed with error:", error);
    process.exitCode = 1;
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

run();
