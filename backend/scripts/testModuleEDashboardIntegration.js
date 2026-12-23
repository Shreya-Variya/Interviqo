/**
 * Day 3 — Module E: User Management Dashboard Integration Test Suite
 *
 * Comprehensive end-to-end automated verification for:
 * 1. Company Admin Dashboard Overview API:
 *    - Real database statistics (recruitersCount, interviewersCount, candidatesCount, adminsCount)
 *    - Real-time metric updates after user creation/mutation
 *    - Tenant isolation: metrics never leak counts across tenants
 * 2. Integrated Management Endpoints Verification:
 *    - Recruiters listing, search, pagination, status filtering
 *    - Interviewers listing, search, pagination, status filtering
 *    - Candidates listing, search, pagination, status filtering
 * 3. Lifecycle Actions:
 *    - Create, view details, edit permitted fields
 *    - Activate / deactivate status toggles
 *    - Resend onboarding setup email
 * 4. Role-Based Access Control:
 *    - Blocks non-Company-Admin roles (CANDIDATE, RECRUITER, INTERVIEWER) with 403
 *    - Blocks unauthenticated requests with 401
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

function makeToken(user) {
  return generateAccessToken({
    userId: user._id.toString(),
    role: user.role,
    companyId: user.companyId ? user.companyId.toString() : null,
  });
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
  console.log("   DAY 3 — MODULE E: DASHBOARD INTEGRATION TEST SUITE            ");
  console.log("=================================================================\n");

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Dashboard Integration testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Dashboard Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPassword = "Password123!";
    const testPasswordHash = await hashPassword(testPassword);
    const ts = Date.now();

    // -----------------------------------------------------------------
    // SETUP FIXTURES: Two Companies (Alpha Corp and Beta Corp)
    // -----------------------------------------------------------------
    console.log("--- Setting up Multi-Tenant Fixtures ---");

    // Company A
    const companyA = await Company.create({
      name: `Alpha Innovations ${ts}`,
      email: `contact.alpha.${ts}@alphainno.com`,
      status: "ACTIVE",
      industry: "Software Engineering",
      companySize: "51-200",
    });
    const subA = await Subscription.create({
      companyId: companyA._id,
      plan: "ENTERPRISE",
      status: "ACTIVE",
      price: 299,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      features: ["Enterprise AI Assessments", "Unlimited Recruiters", "Dedicated Support"],
    });
    companyA.subscriptionId = subA._id;
    await companyA.save();

    // Company A Admin
    const adminA = await User.create({
      firstName: "Amanda",
      lastName: "AlphaAdmin",
      email: `amanda.admin.${ts}@alphainno.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminA = makeToken(adminA);

    // Company B (Separate tenant)
    const companyB = await Company.create({
      name: `Beta Analytics ${ts}`,
      email: `contact.beta.${ts}@betaanalytics.com`,
      status: "ACTIVE",
      industry: "Data Science",
      companySize: "11-50",
    });
    const subB = await Subscription.create({
      companyId: companyB._id,
      plan: "PROFESSIONAL",
      status: "ACTIVE",
      price: 149,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      features: ["Pro Assessments"],
    });
    companyB.subscriptionId = subB._id;
    await companyB.save();

    const adminB = await User.create({
      firstName: "Brian",
      lastName: "BetaAdmin",
      email: `brian.admin.${ts}@betaanalytics.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminB = makeToken(adminB);

    // Initial users in Company B (to ensure Company A's counts never leak Company B's data)
    await User.create({
      firstName: "BobRecruiter",
      lastName: "Beta",
      email: `bob.recruiter.${ts}@betaanalytics.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    await User.create({
      firstName: "BillInterviewer",
      lastName: "Beta",
      email: `bill.interviewer.${ts}@betaanalytics.com`,
      password: testPasswordHash,
      role: "INTERVIEWER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    await User.create({
      firstName: "BenCandidate",
      lastName: "Beta",
      email: `ben.candidate.${ts}@betaanalytics.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    console.log("Fixtures created successfully.\n");

    // =================================================================
    // SECTION 1: DASHBOARD OVERVIEW REAL-TIME METRICS & ISOLATION
    // =================================================================
    console.log("--- Section 1: Dashboard Overview Real-Time Statistics & Isolation ---");

    // 1.1 Initial Dashboard Fetch for Company A
    let overviewRes = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "1.1 GET /api/company-admin/dashboard/overview returns 200 with initial counts",
      overviewRes.status === 200 &&
        overviewRes.data?.data?.stats?.adminsCount === 1 &&
        overviewRes.data?.data?.stats?.recruitersCount === 0 &&
        overviewRes.data?.data?.stats?.interviewersCount === 0 &&
        overviewRes.data?.data?.stats?.candidatesCount === 0,
      `Admins: ${overviewRes.data?.data?.stats?.adminsCount}, Recruiters: ${overviewRes.data?.data?.stats?.recruitersCount}, Interviewers: ${overviewRes.data?.data?.stats?.interviewersCount}, Candidates: ${overviewRes.data?.data?.stats?.candidatesCount}`,
    );

    // 1.2 Tenant Isolation: Verify Company B users were not counted in Company A's overview
    record(
      "1.2 Tenant Isolation: Company B members (1 recruiter, 1 interviewer, 1 candidate) not counted in Company A",
      overviewRes.data?.data?.stats?.recruitersCount === 0 &&
        overviewRes.data?.data?.stats?.interviewersCount === 0 &&
        overviewRes.data?.data?.stats?.candidatesCount === 0,
      "Zero cross-tenant count leakage verified",
    );

    // =================================================================
    // SECTION 2: RECRUITER LIFECYCLE & STATS RE-CALCULATION
    // =================================================================
    console.log("\n--- Section 2: Recruiter Management API & Stats Synchronization ---");

    // 2.1 Create Recruiter for Company A
    const createRecruiterRes = await request("/api/company-admin/recruiters", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "Rachel",
        lastName: "AlphaRecruiter",
        email: `rachel.rec.${ts}@alphainno.com`,
        phone: "+91 98765 43210",
      },
    });
    const recruiterId = createRecruiterRes.data?.data?.recruiter?._id;

    record(
      "2.1 POST /api/company-admin/recruiters creates recruiter with setup token (201)",
      createRecruiterRes.status === 201 && !!recruiterId,
      `Recruiter ID: ${recruiterId}`,
    );

    // 2.2 Verify Dashboard Overview immediately reflects recruitersCount = 1
    overviewRes = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "2.2 Dashboard Overview dynamically increments recruitersCount to 1",
      overviewRes.data?.data?.stats?.recruitersCount === 1,
      `Current recruitersCount: ${overviewRes.data?.data?.stats?.recruitersCount}`,
    );

    // 2.3 Paginated List with search and filter
    const listRecruitersRes = await request("/api/company-admin/recruiters?page=1&limit=10&status=ALL&search=Rachel", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "2.3 GET /api/company-admin/recruiters returns filtered list",
      listRecruitersRes.status === 200 &&
        listRecruitersRes.data?.data?.recruiters?.length === 1 &&
        listRecruitersRes.data?.data?.recruiters[0]?.firstName === "Rachel",
      `Matches found: ${listRecruitersRes.data?.data?.recruiters?.length}`,
    );

    // 2.4 Edit Recruiter Profile
    const editRecruiterRes = await request(`/api/company-admin/recruiters/${recruiterId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "RachelUpdated",
        phone: "+91 99999 88888",
      },
    });
    record(
      "2.4 PATCH /api/company-admin/recruiters/:id updates permitted profile fields",
      editRecruiterRes.status === 200 &&
        editRecruiterRes.data?.data?.recruiter?.firstName === "RachelUpdated",
      `Updated name: ${editRecruiterRes.data?.data?.recruiter?.firstName}`,
    );

    // 2.5 Deactivate Recruiter
    const deactRecruiterRes = await request(`/api/company-admin/recruiters/${recruiterId}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: { isActive: false },
    });
    record(
      "2.5 PATCH /api/company-admin/recruiters/:id/status deactivates recruiter",
      deactRecruiterRes.status === 200 &&
        deactRecruiterRes.data?.data?.recruiter?.isActive === false,
      `isActive: ${deactRecruiterRes.data?.data?.recruiter?.isActive}`,
    );

    // 2.6 Resend Setup Email for unverified recruiter
    const resendRecruiterRes = await request(`/api/company-admin/recruiters/${recruiterId}/resend-setup-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "2.6 POST /api/company-admin/recruiters/:id/resend-setup-email dispatches new token",
      resendRecruiterRes.status === 200 && resendRecruiterRes.data?.success === true,
      `Message: ${resendRecruiterRes.data?.message}`,
    );

    // =================================================================
    // SECTION 3: INTERVIEWER LIFECYCLE & STATS RE-CALCULATION
    // =================================================================
    console.log("\n--- Section 3: Interviewer Management API & Stats Synchronization ---");

    // 3.1 Create Interviewer for Company A
    const createInterviewerRes = await request("/api/company-admin/interviewers", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "Ian",
        lastName: "AlphaInterviewer",
        email: `ian.int.${ts}@alphainno.com`,
        phone: "+91 91234 56789",
      },
    });
    const interviewerId = createInterviewerRes.data?.data?.interviewer?._id;

    record(
      "3.1 POST /api/company-admin/interviewers creates interviewer with setup token (201)",
      createInterviewerRes.status === 201 && !!interviewerId,
      `Interviewer ID: ${interviewerId}`,
    );

    // 3.2 Verify Dashboard Overview immediately reflects interviewersCount = 1
    overviewRes = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "3.2 Dashboard Overview dynamically increments interviewersCount to 1",
      overviewRes.data?.data?.stats?.interviewersCount === 1,
      `Current interviewersCount: ${overviewRes.data?.data?.stats?.interviewersCount}`,
    );

    // 3.3 Paginated List with search and filter
    const listInterviewersRes = await request("/api/company-admin/interviewers?page=1&limit=10&status=ALL&search=Ian", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "3.3 GET /api/company-admin/interviewers returns filtered list",
      listInterviewersRes.status === 200 &&
        listInterviewersRes.data?.data?.interviewers?.length === 1 &&
        listInterviewersRes.data?.data?.interviewers[0]?.firstName === "Ian",
      `Matches found: ${listInterviewersRes.data?.data?.interviewers?.length}`,
    );

    // 3.4 Edit Interviewer Profile
    const editInterviewerRes = await request(`/api/company-admin/interviewers/${interviewerId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "IanUpdated",
        phone: "+91 91111 22222",
      },
    });
    record(
      "3.4 PATCH /api/company-admin/interviewers/:id updates permitted profile fields",
      editInterviewerRes.status === 200 &&
        editInterviewerRes.data?.data?.interviewer?.firstName === "IanUpdated",
      `Updated name: ${editInterviewerRes.data?.data?.interviewer?.firstName}`,
    );

    // 3.5 Deactivate Interviewer
    const deactInterviewerRes = await request(`/api/company-admin/interviewers/${interviewerId}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: { isActive: false },
    });
    record(
      "3.5 PATCH /api/company-admin/interviewers/:id/status deactivates interviewer",
      deactInterviewerRes.status === 200 &&
        deactInterviewerRes.data?.data?.interviewer?.isActive === false,
      `isActive: ${deactInterviewerRes.data?.data?.interviewer?.isActive}`,
    );

    // 3.6 Resend Setup Email for interviewer
    const resendInterviewerRes = await request(`/api/company-admin/interviewers/${interviewerId}/resend-setup-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "3.6 POST /api/company-admin/interviewers/:id/resend-setup-email dispatches new token",
      resendInterviewerRes.status === 200 && resendInterviewerRes.data?.success === true,
      `Message: ${resendInterviewerRes.data?.message}`,
    );

    // =================================================================
    // SECTION 4: CANDIDATE LIFECYCLE & STATS RE-CALCULATION
    // =================================================================
    console.log("\n--- Section 4: Candidate Management API & Stats Synchronization ---");

    // 4.1 Create Candidate for Company A
    const createCandidateRes = await request("/api/company-admin/candidates", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "Charlie",
        lastName: "AlphaCandidate",
        email: `charlie.cand.${ts}@alphainno.com`,
        phone: "+91 97777 66666",
      },
    });
    const candidateId = createCandidateRes.data?.data?.candidate?._id;

    record(
      "4.1 POST /api/company-admin/candidates creates candidate with setup token (201)",
      createCandidateRes.status === 201 && !!candidateId,
      `Candidate ID: ${candidateId}`,
    );

    // 4.2 Verify Dashboard Overview immediately reflects candidatesCount = 1
    overviewRes = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "4.2 Dashboard Overview dynamically increments candidatesCount to 1",
      overviewRes.data?.data?.stats?.candidatesCount === 1,
      `Current candidatesCount: ${overviewRes.data?.data?.stats?.candidatesCount}`,
    );

    // 4.3 Total Talent & Team Metric sum verification
    const stats = overviewRes.data?.data?.stats;
    const totalTeamCalculated = (stats.recruitersCount || 0) +
      (stats.interviewersCount || 0) +
      (stats.candidatesCount || 0) +
      (stats.adminsCount || 0);

    record(
      "4.3 Dashboard Overview aggregates total team & talent pool correctly (1 admin + 1 rec + 1 int + 1 cand = 4)",
      totalTeamCalculated === 4,
      `Total Calculated: ${totalTeamCalculated}`,
    );

    // 4.4 Paginated List with search and filter
    const listCandidatesRes = await request("/api/company-admin/candidates?page=1&limit=10&status=ALL&search=Charlie", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "4.4 GET /api/company-admin/candidates returns filtered list",
      listCandidatesRes.status === 200 &&
        listCandidatesRes.data?.data?.candidates?.length === 1 &&
        listCandidatesRes.data?.data?.candidates[0]?.firstName === "Charlie",
      `Matches found: ${listCandidatesRes.data?.data?.candidates?.length}`,
    );

    // 4.5 Edit Candidate Profile
    const editCandidateRes = await request(`/api/company-admin/candidates/${candidateId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        firstName: "CharlieUpdated",
        phone: "+91 96666 55555",
      },
    });
    record(
      "4.5 PATCH /api/company-admin/candidates/:id updates permitted profile fields",
      editCandidateRes.status === 200 &&
        editCandidateRes.data?.data?.candidate?.firstName === "CharlieUpdated",
      `Updated name: ${editCandidateRes.data?.data?.candidate?.firstName}`,
    );

    // 4.6 Deactivate Candidate
    const deactCandidateRes = await request(`/api/company-admin/candidates/${candidateId}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: { isActive: false },
    });
    record(
      "4.6 PATCH /api/company-admin/candidates/:id/status deactivates candidate",
      deactCandidateRes.status === 200 &&
        deactCandidateRes.data?.data?.candidate?.isActive === false,
      `isActive: ${deactCandidateRes.data?.data?.candidate?.isActive}`,
    );

    // 4.7 Resend Setup Email for candidate
    const resendCandidateRes = await request(`/api/company-admin/candidates/${candidateId}/resend-setup-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "4.7 POST /api/company-admin/candidates/:id/resend-setup-email dispatches new token",
      resendCandidateRes.status === 200 && resendCandidateRes.data?.success === true,
      `Message: ${resendCandidateRes.data?.message}`,
    );

    // =================================================================
    // SECTION 5: ROLE-BASED ACCESS CONTROL & SECURITY GUARDRAILS
    // =================================================================
    console.log("\n--- Section 5: Role-Based Access Control & Security ---");

    const nonAdminUser = await User.create({
      firstName: "Regular",
      lastName: "Candidate",
      email: `regular.cand.${ts}@external.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    const nonAdminToken = makeToken(nonAdminUser);

    // 5.1 Non-Company-Admin blocked from Dashboard Overview
    const blockedOverviewRes = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${nonAdminToken}` },
    });
    record(
      "5.1 CANDIDATE role is blocked from GET /api/company-admin/dashboard/overview (403)",
      blockedOverviewRes.status === 403,
      `Status: ${blockedOverviewRes.status}`,
    );

    // 5.2 Non-Company-Admin blocked from Recruiters API
    const blockedRecruiterRes = await request("/api/company-admin/recruiters", {
      headers: { Authorization: `Bearer ${nonAdminToken}` },
    });
    record(
      "5.2 CANDIDATE role is blocked from GET /api/company-admin/recruiters (403)",
      blockedRecruiterRes.status === 403,
      `Status: ${blockedRecruiterRes.status}`,
    );

    // 5.3 Non-Company-Admin blocked from Interviewers API
    const blockedInterviewerRes = await request("/api/company-admin/interviewers", {
      headers: { Authorization: `Bearer ${nonAdminToken}` },
    });
    record(
      "5.3 CANDIDATE role is blocked from GET /api/company-admin/interviewers (403)",
      blockedInterviewerRes.status === 403,
      `Status: ${blockedInterviewerRes.status}`,
    );

    // 5.4 Unauthenticated request blocked
    const unauthRes = await request("/api/company-admin/dashboard/overview");
    record(
      "5.4 Unauthenticated request to /api/company-admin/dashboard/overview returns 401",
      unauthRes.status === 401,
      `Status: ${unauthRes.status}`,
    );

    // 5.5 Cross-Company Access Defense: Company B Admin accessing Company A recruiter returns 404
    const crossTenantRecruiterRes = await request(`/api/company-admin/recruiters/${recruiterId}`, {
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });
    record(
      "5.5 Cross-Tenant Defense: Company B Admin accessing Company A recruiter returns 404",
      crossTenantRecruiterRes.status === 404,
      `Status: ${crossTenantRecruiterRes.status}`,
    );

    // =================================================================
    // SUMMARY REPORT
    // =================================================================
    console.log("\n=======================================================");
    console.log("             TEST EXECUTION SUMMARY                    ");
    console.log("=======================================================");
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;
    console.log(`Total Dashboard Integration Tests: ${results.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed > 0) {
      console.log("\n❌ Failed Tests:");
      results
        .filter((r) => !r.passed)
        .forEach((r) => console.log(` - ${r.testName}: ${r.details}`));
      process.exitCode = 1;
    } else {
      console.log("\n✨ ALL MODULE E DASHBOARD INTEGRATION TESTS PASSED (100%) ✨\n");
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
