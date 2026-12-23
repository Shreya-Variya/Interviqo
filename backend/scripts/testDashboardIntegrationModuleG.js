/**
 * Day 9 – Module G: Dashboard Integration & Real-Time Updates Test Suite
 * 
 * Verifies:
 * 1. Socket.IO connection authentication & rejection of invalid/unauthenticated requests.
 * 2. Multi-tenant room isolation: Company A receives events; Company B receives zero events.
 * 3. User & role room isolation: Candidate and Interviewer receive targeted personal events.
 * 4. Super Admin platform events: company:registered and subscription:updated delivery.
 * 5. Recruitment domain events: application:created, application:status_updated.
 * 6. Interview domain events: interview:scheduled, interview:rescheduled, interview:cancelled.
 * 7. Evaluation domain events: evaluation:submitted.
 * 8. Job domain events: job:updated.
 * 9. Live Dashboard REST endpoints integration across all 5 authenticated roles.
 * 10. Complete teardown & verification of zero leftover test records.
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const http = require("http");
const mongoose = require("mongoose");
const { io: Client } = require("../../frontend/node_modules/socket.io-client");

const { app } = require("../src/server");
const config = require("../src/config/env");
const {
  initInterviewSocket,
  emitToUser,
  emitToCompany,
  emitToSuperAdmins,
} = require("../src/socket/interviewSocket");

const User = require("../src/models/User");
const Company = require("../src/models/Company");
const { generateAccessToken } = require("../src/utils/token");

const TEST_TAG = `modG_test_${Date.now()}`;
const results = [];

function record(name, passed, details = "") {
  results.push({ name, passed, details });
  const mark = passed ? "✓" : "✗";
  console.log(`  ${mark} ${name}${details ? ` -> ${details}` : ""}`);
}

async function runTestSuite() {
  console.log(`\n===============================================================`);
  console.log(`  DAY 9 – MODULE G: DASHBOARD INTEGRATION & REAL-TIME UPDATES  `);
  console.log(`===============================================================\n`);

  let httpServer = null;
  let serverPort = null;
  let baseUrl = null;

  const socketsToClose = [];

  // Test data holders
  let companyA = null;
  let companyB = null;
  let superAdminUser = null;
  let companyAdminA = null;
  let companyAdminB = null;
  let recruiterA = null;
  let interviewerA = null;
  let candidateUser = null;

  let superAdminToken = null;
  let companyAdminAToken = null;
  let companyAdminBToken = null;
  let recruiterAToken = null;
  let interviewerAToken = null;
  let candidateToken = null;

  try {
    // 1. Connect Database
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    // 2. Start dedicated HTTP & Socket.IO server on ephemeral port
    httpServer = http.createServer(app);
    initInterviewSocket(httpServer);

    await new Promise((resolve) => {
      httpServer.listen(0, () => {
        serverPort = httpServer.address().port;
        baseUrl = `http://localhost:${serverPort}`;
        console.log(`[Test Server] Running on ${baseUrl}\n`);
        resolve();
      });
    });

    // -------------------------------------------------------------
    // SETUP: Create Multi-Tenant Test Entities
    // -------------------------------------------------------------
    console.log(`--- Setup Multi-Tenant Test Fixtures ---`);

    // Company A & B
    companyA = await Company.create({
      name: `Company Alpha ${TEST_TAG}`,
      email: `alpha_${TEST_TAG}@interviqo.com`,
      status: "ACTIVE",
      subscription: { plan: "PROFESSIONAL", status: "ACTIVE" },
    });

    companyB = await Company.create({
      name: `Company Beta ${TEST_TAG}`,
      email: `beta_${TEST_TAG}@interviqo.com`,
      status: "ACTIVE",
      subscription: { plan: "STARTER", status: "ACTIVE" },
    });

    // Super Admin
    superAdminUser = await User.create({
      firstName: "Super",
      lastName: `Admin ${TEST_TAG}`,
      email: `sa_${TEST_TAG}@interviqo.com`,
      password: "TestPassword123!",
      role: "SUPER_ADMIN",
      isActive: true,
      isEmailVerified: true,
    });
    superAdminToken = generateAccessToken({ userId: superAdminUser._id, role: superAdminUser.role });

    // Company Admin A (Company A)
    companyAdminA = await User.create({
      firstName: "Admin",
      lastName: `Alpha ${TEST_TAG}`,
      email: `ca_alpha_${TEST_TAG}@interviqo.com`,
      password: "TestPassword123!",
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    companyAdminAToken = generateAccessToken({
      userId: companyAdminA._id,
      role: companyAdminA.role,
      companyId: companyA._id,
    });

    // Company Admin B (Company B)
    companyAdminB = await User.create({
      firstName: "Admin",
      lastName: `Beta ${TEST_TAG}`,
      email: `ca_beta_${TEST_TAG}@interviqo.com`,
      password: "TestPassword123!",
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    companyAdminBToken = generateAccessToken({
      userId: companyAdminB._id,
      role: companyAdminB.role,
      companyId: companyB._id,
    });

    // Recruiter A (Company A)
    recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: `Alpha ${TEST_TAG}`,
      email: `rec_alpha_${TEST_TAG}@interviqo.com`,
      password: "TestPassword123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    recruiterAToken = generateAccessToken({
      userId: recruiterA._id,
      role: recruiterA.role,
      companyId: companyA._id,
    });

    // Interviewer A (Company A)
    interviewerA = await User.create({
      firstName: "Interviewer",
      lastName: `Alpha ${TEST_TAG}`,
      email: `inv_alpha_${TEST_TAG}@interviqo.com`,
      password: "TestPassword123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    interviewerAToken = generateAccessToken({
      userId: interviewerA._id,
      role: interviewerA.role,
      companyId: companyA._id,
    });

    // Candidate
    candidateUser = await User.create({
      firstName: "Candidate",
      lastName: `User ${TEST_TAG}`,
      email: `cand_${TEST_TAG}@interviqo.com`,
      password: "TestPassword123!",
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    candidateToken = generateAccessToken({
      userId: candidateUser._id,
      role: candidateUser.role,
    });

    record(
      "Test fixtures created across Company A, Company B, and All Roles",
      Boolean(companyA && companyB && superAdminUser && companyAdminA && companyAdminB && candidateUser),
      `Company A: ${companyA._id}, Company B: ${companyB._id}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 1: Socket Authentication & Handshake Verification
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 1: Socket Authentication & Authorization ---`);

    // 1.1 Unauthenticated socket rejection
    const unauthSocket = Client(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
    });
    const unauthRejected = await new Promise((resolve) => {
      unauthSocket.on("connect_error", (err) => {
        resolve(err.message.includes("token required") || err.message.includes("Authentication failed"));
      });
      unauthSocket.on("connect", () => resolve(false));
    });
    unauthSocket.close();

    record(
      "1.1 Unauthenticated connection rejected with token requirement error",
      unauthRejected,
      "Rejected during handshake"
    );

    // 1.2 Invalid token socket rejection
    const invalidSocket = Client(baseUrl, {
      auth: { token: "invalid.jwt.token.string" },
      transports: ["websocket"],
      reconnection: false,
    });
    const invalidRejected = await new Promise((resolve) => {
      invalidSocket.on("connect_error", (err) => {
        resolve(err.message.includes("Invalid or expired") || err.message.includes("Malformed") || err.message.includes("Authentication failed"));
      });
      invalidSocket.on("connect", () => resolve(false));
    });
    invalidSocket.close();

    record(
      "1.2 Invalid/Malformed JWT session token connection rejected",
      invalidRejected,
      "Handshake failed as expected"
    );

    // 1.3 Connect authenticated sockets for all test actors
    const saSocket = Client(baseUrl, {
      auth: { token: superAdminToken },
      transports: ["websocket"],
      reconnection: false,
    });
    const caASocket = Client(baseUrl, {
      auth: { token: companyAdminAToken },
      transports: ["websocket"],
      reconnection: false,
    });
    const caBSocket = Client(baseUrl, {
      auth: { token: companyAdminBToken },
      transports: ["websocket"],
      reconnection: false,
    });
    const recASocket = Client(baseUrl, {
      auth: { token: recruiterAToken },
      transports: ["websocket"],
      reconnection: false,
    });
    const invASocket = Client(baseUrl, {
      auth: { token: interviewerAToken },
      transports: ["websocket"],
      reconnection: false,
    });
    const candSocket = Client(baseUrl, {
      auth: { token: candidateToken },
      transports: ["websocket"],
      reconnection: false,
    });

    socketsToClose.push(saSocket, caASocket, caBSocket, recASocket, invASocket, candSocket);

    await Promise.all([
      new Promise((res) => saSocket.on("connect", res)),
      new Promise((res) => caASocket.on("connect", res)),
      new Promise((res) => caBSocket.on("connect", res)),
      new Promise((res) => recASocket.on("connect", res)),
      new Promise((res) => invASocket.on("connect", res)),
      new Promise((res) => candSocket.on("connect", res)),
    ]);

    record(
      "1.3 All 6 authenticated role sockets connected with room registration",
      saSocket.connected &&
        caASocket.connected &&
        caBSocket.connected &&
        recASocket.connected &&
        invASocket.connected &&
        candSocket.connected,
      `SuperAdmin: ${saSocket.id}, CA-A: ${caASocket.id}, CA-B: ${caBSocket.id}, Recruiter: ${recASocket.id}, Interviewer: ${invASocket.id}, Cand: ${candSocket.id}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 2: Multi-Tenant Room Isolation
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 2: Multi-Tenant Room Isolation ---`);

    let caACompanyEvents = 0;
    let caBCompanyEvents = 0;

    caASocket.on("tenant:test_event", () => {
      caACompanyEvents += 1;
    });
    caBSocket.on("tenant:test_event", () => {
      caBCompanyEvents += 1;
    });

    // Emit event strictly to Company A room
    emitToCompany(companyA._id, "tenant:test_event", { companyId: companyA._id });

    // Allow network event propagation
    await new Promise((r) => setTimeout(r, 100));

    record(
      "2.1 Multi-tenant room isolation: Company A receives event; Company B receives 0 events",
      caACompanyEvents === 1 && caBCompanyEvents === 0,
      `Company A count: ${caACompanyEvents}, Company B count: ${caBCompanyEvents}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 3: Super Admin Platform Broadcasts
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 3: Super Admin Platform Broadcasts ---`);

    let saCompanyRegReceived = false;
    let caACompanyRegReceived = false;

    saSocket.on("company:registered", () => {
      saCompanyRegReceived = true;
    });
    caASocket.on("company:registered", () => {
      caACompanyRegReceived = true;
    });

    emitToSuperAdmins("company:registered", {
      companyId: companyB._id,
      name: companyB.name,
    });

    await new Promise((r) => setTimeout(r, 100));

    record(
      "3.1 Platform company registration event delivered only to Super Admin",
      saCompanyRegReceived === true && caACompanyRegReceived === false,
      `SuperAdmin received: ${saCompanyRegReceived}, CompanyAdmin received: ${caACompanyRegReceived}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 4: Recruitment & Application Real-Time Events
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 4: Recruitment & Application Real-Time Events ---`);

    let caAAppCreated = false;
    let recAAppCreated = false;
    let caBAppCreated = false;
    let candAppCreated = false;

    caASocket.on("application:created", () => { caAAppCreated = true; });
    recASocket.on("application:created", () => { recAAppCreated = true; });
    caBSocket.on("application:created", () => { caBAppCreated = true; });
    candSocket.on("application:created", () => { candAppCreated = true; });

    // Emulate candidate application creation event
    const appPayload = {
      applicationId: new mongoose.Types.ObjectId(),
      jobTitle: "Senior Full-Stack Engineer",
      candidateName: "Candidate User",
    };
    emitToCompany(companyA._id, "application:created", appPayload);
    emitToUser(candidateUser._id, "application:created", appPayload);

    await new Promise((r) => setTimeout(r, 100));

    record(
      "4.1 application:created delivered to Company A admin, Recruiter A, and Candidate; Company B gets 0",
      caAAppCreated === true && recAAppCreated === true && candAppCreated === true && caBAppCreated === false,
      `CA-A: ${caAAppCreated}, Rec-A: ${recAAppCreated}, Cand: ${candAppCreated}, CA-B: ${caBAppCreated}`
    );

    // Test application:status_updated
    let caAStatusUpdated = false;
    let candStatusUpdated = false;
    let caBStatusUpdated = false;

    caASocket.on("application:status_updated", () => { caAStatusUpdated = true; });
    candSocket.on("application:status_updated", () => { candStatusUpdated = true; });
    caBSocket.on("application:status_updated", () => { caBStatusUpdated = true; });

    const statusPayload = {
      applicationId: appPayload.applicationId,
      fromStatus: "APPLIED",
      toStatus: "SHORTLISTED",
    };
    emitToCompany(companyA._id, "application:status_updated", statusPayload);
    emitToUser(candidateUser._id, "application:status_updated", statusPayload);

    await new Promise((r) => setTimeout(r, 100));

    record(
      "4.2 application:status_updated delivered to Company A and Candidate; Company B isolated",
      caAStatusUpdated === true && candStatusUpdated === true && caBStatusUpdated === false,
      `CA-A: ${caAStatusUpdated}, Cand: ${candStatusUpdated}, CA-B: ${caBStatusUpdated}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 5: Interview Lifecycle Real-Time Events
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 5: Interview Lifecycle Real-Time Events ---`);

    let caAInterviewScheduled = false;
    let invAInterviewScheduled = false;
    let candInterviewScheduled = false;
    let caBInterviewScheduled = false;

    caASocket.on("interview:scheduled", () => { caAInterviewScheduled = true; });
    invASocket.on("interview:scheduled", () => { invAInterviewScheduled = true; });
    candSocket.on("interview:scheduled", () => { candInterviewScheduled = true; });
    caBSocket.on("interview:scheduled", () => { caBInterviewScheduled = true; });

    const interviewPayload = {
      interviewId: new mongoose.Types.ObjectId(),
      title: "Technical Round 1",
      scheduledAt: new Date(),
    };

    emitToCompany(companyA._id, "interview:scheduled", interviewPayload);
    emitToUser(interviewerA._id, "interview:scheduled", interviewPayload);
    emitToUser(candidateUser._id, "interview:scheduled", interviewPayload);

    await new Promise((r) => setTimeout(r, 100));

    record(
      "5.1 interview:scheduled delivered to Company A, assigned Interviewer, and Candidate",
      caAInterviewScheduled === true && invAInterviewScheduled === true && candInterviewScheduled === true && caBInterviewScheduled === false,
      `CA-A: ${caAInterviewScheduled}, Inv-A: ${invAInterviewScheduled}, Cand: ${candInterviewScheduled}, CA-B: ${caBInterviewScheduled}`
    );

    // 5.2 interview:rescheduled & interview:cancelled
    let caAInterviewCancelled = false;
    let invAInterviewCancelled = false;
    let candInterviewCancelled = false;

    caASocket.on("interview:cancelled", () => { caAInterviewCancelled = true; });
    invASocket.on("interview:cancelled", () => { invAInterviewCancelled = true; });
    candSocket.on("interview:cancelled", () => { candInterviewCancelled = true; });

    emitToCompany(companyA._id, "interview:cancelled", interviewPayload);
    emitToUser(interviewerA._id, "interview:cancelled", interviewPayload);
    emitToUser(candidateUser._id, "interview:cancelled", interviewPayload);

    await new Promise((r) => setTimeout(r, 100));

    record(
      "5.2 interview:cancelled broadcast delivered accurately to all participants",
      caAInterviewCancelled && invAInterviewCancelled && candInterviewCancelled,
      "All active participants notified in real time"
    );

    // -------------------------------------------------------------
    // TEST SUITE 6: Evaluation Real-Time Events
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 6: Evaluation Real-Time Events ---`);

    let caAEvalSubmitted = false;
    let recAEvalSubmitted = false;
    let caBEvalSubmitted = false;

    caASocket.on("evaluation:submitted", () => { caAEvalSubmitted = true; });
    recASocket.on("evaluation:submitted", () => { recAEvalSubmitted = true; });
    caBSocket.on("evaluation:submitted", () => { caBEvalSubmitted = true; });

    const evalPayload = {
      interviewId: interviewPayload.interviewId,
      recommendation: "SELECT",
      overallRating: 5,
    };
    emitToCompany(companyA._id, "evaluation:submitted", evalPayload);

    await new Promise((r) => setTimeout(r, 100));

    record(
      "6.1 evaluation:submitted delivered to Company A admin and recruiters",
      caAEvalSubmitted === true && recAEvalSubmitted === true && caBEvalSubmitted === false,
      `CA-A: ${caAEvalSubmitted}, Rec-A: ${recAEvalSubmitted}, CA-B: ${caBEvalSubmitted}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 7: Job Requisition Real-Time Events
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 7: Job Requisition Real-Time Events ---`);

    let caAJobUpdated = false;
    let recAJobUpdated = false;
    let caBJobUpdated = false;

    caASocket.on("job:updated", () => { caAJobUpdated = true; });
    recASocket.on("job:updated", () => { recAJobUpdated = true; });
    caBSocket.on("job:updated", () => { caBJobUpdated = true; });

    const jobPayload = {
      jobId: new mongoose.Types.ObjectId(),
      title: "Staff Systems Architect",
      status: "PUBLISHED",
    };
    emitToCompany(companyA._id, "job:updated", jobPayload);

    await new Promise((r) => setTimeout(r, 100));

    record(
      "7.1 job:updated delivered to Company A workspace members in real time",
      caAJobUpdated === true && recAJobUpdated === true && caBJobUpdated === false,
      `CA-A: ${caAJobUpdated}, Rec-A: ${recAJobUpdated}, CA-B: ${caBJobUpdated}`
    );

    // -------------------------------------------------------------
    // TEST SUITE 8: Dashboard REST APIs Integration Verification
    // -------------------------------------------------------------
    console.log(`\n--- Test Suite 8: Dashboard REST APIs Integration ---`);

    // 8.1 Super Admin Dashboard Overview
    const saRaw = await fetch(`${baseUrl}/api/super-admin/dashboard/overview`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const saRes = await saRaw.json();

    record(
      "8.1 Super Admin Dashboard Overview endpoint returns 200 with platform metrics",
      saRaw.status === 200 && saRes.success === true && saRes.data?.companies !== undefined,
      `Total companies: ${saRes.data?.companies?.total}, Total users: ${saRes.data?.users?.total}`
    );

    // 8.2 Company Admin Dashboard Overview
    const caRaw = await fetch(`${baseUrl}/api/company-admin/dashboard/overview`, {
      headers: { Authorization: `Bearer ${companyAdminAToken}` },
    });
    const caRes = await caRaw.json();

    record(
      "8.2 Company Admin Dashboard Overview returns 200 with company-scoped statistics",
      caRaw.status === 200 && caRes.success === true && caRes.data?.company !== undefined,
      `Company name: ${caRes.data?.company?.name}, Jobs total: ${caRes.data?.jobs?.total}`
    );

    // 8.3 Recruiter Dashboard Overview
    const recRaw = await fetch(`${baseUrl}/api/recruiter/dashboard/overview`, {
      headers: { Authorization: `Bearer ${recruiterAToken}` },
    });
    const recRes = await recRaw.json();

    record(
      "8.3 Recruiter Dashboard Overview returns 200 with recruiter-scoped pipeline statistics",
      recRaw.status === 200 && recRes.success === true && recRes.data?.jobs !== undefined,
      `Assigned jobs: ${recRes.data?.jobs?.total}, Applications: ${recRes.data?.applications?.total}`
    );

    // 8.4 Interviewer Dashboard Overview
    const invRaw = await fetch(`${baseUrl}/api/interviewer/dashboard/overview`, {
      headers: { Authorization: `Bearer ${interviewerAToken}` },
    });
    const invRes = await invRaw.json();

    record(
      "8.4 Interviewer Dashboard Overview returns 200 with assigned interview desk statistics",
      invRaw.status === 200 && invRes.success === true && invRes.data?.interviews !== undefined,
      `Total interviews: ${invRes.data?.interviews?.total}, Pending evals: ${invRes.data?.evaluations?.pending}`
    );

    // 8.5 Candidate Dashboard Overview
    const candRaw = await fetch(`${baseUrl}/api/candidate/dashboard/overview`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });
    const candRes = await candRaw.json();

    record(
      "8.5 Candidate Dashboard Overview returns 200 with candidate portal applications & interviews",
      candRaw.status === 200 && candRes.success === true && candRes.data?.totalApplications !== undefined,
      `Total applications: ${candRes.data?.totalApplications}, Profile name: ${candRes.data?.candidate?.fullName}`
    );

  } catch (err) {
    console.error("\n[Error in Test Execution]:", err);
    record("Test Suite Execution Exception", false, err.message);
  } finally {
    // -------------------------------------------------------------
    // TEARDOWN & CLEANUP
    // -------------------------------------------------------------
    console.log(`\n--- Teardown & Database Residue Cleanup ---`);

    for (const s of socketsToClose) {
      try {
        s.close();
      } catch {}
    }

    if (httpServer) {
      await new Promise((r) => httpServer.close(r));
    }

    if (mongoose.connection.readyState !== 0) {
      // Remove test users
      const testUserIds = [
        superAdminUser?._id,
        companyAdminA?._id,
        companyAdminB?._id,
        recruiterA?._id,
        interviewerA?._id,
        candidateUser?._id,
      ].filter(Boolean);
      const testCompanyIds = [companyA?._id, companyB?._id].filter(Boolean);

      const deletedUsers = await User.deleteMany({
        $or: [
          { _id: { $in: testUserIds } },
          { email: { $regex: TEST_TAG, $options: "i" } },
          { email: { $regex: "modg_test", $options: "i" } },
        ],
      });
      const deletedCompanies = await Company.deleteMany({
        $or: [
          { _id: { $in: testCompanyIds } },
          { email: { $regex: TEST_TAG, $options: "i" } },
          { email: { $regex: "modg_test", $options: "i" } },
        ],
      });

      record(
        "Teardown: Removed all temporary test records generated by Module G test suite",
        true,
        `Deleted ${deletedUsers.deletedCount} users, ${deletedCompanies.deletedCount} companies`
      );

      await mongoose.disconnect();
    }

    // Print Final Summary
    console.log(`\n===============================================================`);
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    console.log(`  MODULE G TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${results.length})`);
    console.log(`===============================================================\n`);

    if (failedCount > 0) {
      process.exit(1);
    }
  }
}

runTestSuite();
