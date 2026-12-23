const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const { generateAccessToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");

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
  console.log("   DAY 4 — MODULE C: JOB PUBLISHING & STATUS TESTS     ");
  console.log("=======================================================\n");

  const ts = Date.now();
  const testPrefix = `test_status_${ts}`;

  let companyA, companyB;
  let adminA, recruiterA, candidateA, adminB;
  let tokenAdminA, tokenRecruiterA, tokenCandidateA, tokenAdminB;
  const createdJobIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Job Status Management testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Job Status Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPasswordHash = await hashPassword("Password123!");

    // 3. Setup Companies
    companyA = await Company.create({
      name: `Status Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `Status Beta Corp ${ts}`,
      email: `${testPrefix}_comp_b@beta.com`,
      status: "ACTIVE",
      industry: "Finance",
      companySize: "11-50",
    });

    // 4. Setup Users
    adminA = await User.create({
      firstName: "Admin",
      lastName: "Alpha",
      email: `${testPrefix}_admin_a@alpha.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      email: `${testPrefix}_recruiter_a@alpha.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    candidateA = await User.create({
      firstName: "Candidate",
      lastName: "User",
      email: `${testPrefix}_cand@candidate.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    adminB = await User.create({
      firstName: "Admin",
      lastName: "Beta",
      email: `${testPrefix}_admin_b@beta.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    const createAuthToken = (u) =>
      generateAccessToken({
        userId: u._id.toString(),
        role: u.role,
        companyId: u.companyId ? u.companyId.toString() : null,
      });

    tokenAdminA = createAuthToken(adminA);
    tokenRecruiterA = createAuthToken(recruiterA);
    tokenCandidateA = createAuthToken(candidateA);
    tokenAdminB = createAuthToken(adminB);

    // 5. Seed Test Jobs
    // Complete Job 1 (Draft)
    const completeJob = await Job.create({
      title: "Senior Full-Stack Engineer",
      description: "Build robust full-stack features using React, Node.js, and MongoDB.",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "Remote",
      experienceMin: 4,
      experienceMax: 8,
      salaryMin: 100000,
      salaryMax: 140000,
      requiredSkills: ["React", "Node.js", "MongoDB"],
      preferredSkills: ["TypeScript", "Docker"],
      status: "DRAFT",
      companyId: companyA._id,
      createdBy: adminA._id,
    });
    createdJobIds.push(completeJob._id);

    // Incomplete Job 2 (Draft - missing requiredSkills)
    const incompleteJob = await Job.create({
      title: "Incomplete Job Posting",
      description: "Short draft that lacks skills specification.",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "ONSITE",
      location: "Bengaluru",
      experienceMin: 1,
      requiredSkills: [], // Incomplete!
      status: "DRAFT",
      companyId: companyA._id,
      createdBy: adminA._id,
    });
    createdJobIds.push(incompleteJob._id);

    // Company B Job
    const companyBJob = await Job.create({
      title: "Company B Confidential Role",
      description: "Company B requisition for multi-tenant isolation testing.",
      department: "Finance",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      location: "New York",
      requiredSkills: ["Financial Analysis"],
      status: "DRAFT",
      companyId: companyB._id,
      createdBy: adminB._id,
    });
    createdJobIds.push(companyBJob._id);

    console.log(`Seeded test jobs: completeJob=${completeJob._id}, incompleteJob=${incompleteJob._id}, companyBJob=${companyBJob._id}\n`);

    // =========================================================================
    // TEST 1: Publishing Incomplete Job Requisition Fails
    // =========================================================================
    console.log("--- TEST 1: Incomplete Job Publishing Validation ---");
    {
      const res = await request(`/api/jobs/${incompleteJob._id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const passed =
        res.status === 400 &&
        res.data?.success === false &&
        res.data?.message?.includes("incomplete");

      record("Publishing incomplete job fails with 400 Validation Error", passed, res.data?.message);

      // Verify DB status remained DRAFT
      const freshJob = await Job.findById(incompleteJob._id);
      record("Job status remains DRAFT after failed publish attempt", freshJob.status === "DRAFT", `Status: ${freshJob.status}`);
    }

    // =========================================================================
    // TEST 2: Publishing Valid Draft Job Requisition (DRAFT -> PUBLISHED)
    // =========================================================================
    console.log("\n--- TEST 2: Valid Job Publishing ---");
    let originalPublishedAt;
    {
      const res = await request(`/api/jobs/${completeJob._id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        res.data?.data?.status === "PUBLISHED" &&
        Boolean(res.data?.data?.publishedAt);

      originalPublishedAt = res.data?.data?.publishedAt;

      record("POST /api/jobs/:jobId/publish transitions DRAFT to PUBLISHED", passed, `publishedAt: ${originalPublishedAt}`);

      // Verify in MongoDB
      const freshJob = await Job.findById(completeJob._id);
      record("MongoDB confirms status is PUBLISHED with publishedAt timestamp", freshJob.status === "PUBLISHED" && Boolean(freshJob.publishedAt));
    }

    // =========================================================================
    // TEST 3: Closing an Active Requisition (PUBLISHED -> CLOSED)
    // =========================================================================
    console.log("\n--- TEST 3: Closing an Active Requisition ---");
    {
      const res = await request(`/api/jobs/${completeJob._id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` }, // Tested with Recruiter role
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        res.data?.data?.status === "CLOSED";

      record("POST /api/jobs/:jobId/close transitions PUBLISHED to CLOSED (Recruiter)", passed, `Status: ${res.data?.data?.status}`);

      const freshJob = await Job.findById(completeJob._id);
      record("MongoDB confirms status is CLOSED", freshJob.status === "CLOSED");
    }

    // =========================================================================
    // TEST 4: Reopening a Closed Requisition (CLOSED -> PUBLISHED) & Preserving Date
    // =========================================================================
    console.log("\n--- TEST 4: Reopening Closed Requisition ---");
    {
      const res = await request(`/api/jobs/${completeJob._id}/reopen`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const passed =
        res.status === 200 &&
        res.data?.success === true &&
        res.data?.data?.status === "PUBLISHED" &&
        new Date(res.data?.data?.publishedAt).getTime() === new Date(originalPublishedAt).getTime();

      record("POST /api/jobs/:jobId/reopen transitions CLOSED to PUBLISHED", passed, `Status: ${res.data?.data?.status}`);
      record("Original publishedAt date is strictly preserved upon reopening", passed, `Original: ${originalPublishedAt}, Reopened: ${res.data?.data?.publishedAt}`);
    }

    // =========================================================================
    // TEST 5: Archiving a Requisition (CLOSED -> ARCHIVED & DRAFT -> ARCHIVED)
    // =========================================================================
    console.log("\n--- TEST 5: Archiving Requisitions ---");
    {
      // First close completeJob again so it's in CLOSED state
      await request(`/api/jobs/${completeJob._id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      // Archive from CLOSED
      const resArchiveClosed = await request(`/api/jobs/${completeJob._id}/archive`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const passedClosedToArchived =
        resArchiveClosed.status === 200 &&
        resArchiveClosed.data?.data?.status === "ARCHIVED";

      record("POST /api/jobs/:jobId/archive transitions CLOSED to ARCHIVED", passedClosedToArchived, `Status: ${resArchiveClosed.data?.data?.status}`);

      // Seed another draft job to test DRAFT -> ARCHIVED
      const draftToArchive = await Job.create({
        title: "Draft Requisition for Archiving",
        description: "Requisition drafted but canceled before publishing.",
        department: "Marketing",
        employmentType: "FULL_TIME",
        workplaceType: "REMOTE",
        location: "Remote",
        requiredSkills: ["SEO"],
        status: "DRAFT",
        companyId: companyA._id,
        createdBy: adminA._id,
      });
      createdJobIds.push(draftToArchive._id);

      const resArchiveDraft = await request(`/api/jobs/${draftToArchive._id}/archive`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const passedDraftToArchived =
        resArchiveDraft.status === 200 &&
        resArchiveDraft.data?.data?.status === "ARCHIVED";

      record("POST /api/jobs/:jobId/archive transitions DRAFT to ARCHIVED", passedDraftToArchived, `Status: ${resArchiveDraft.data?.data?.status}`);
    }

    // =========================================================================
    // TEST 6: Archived Job Restrictions (Locked Terminal State)
    // =========================================================================
    console.log("\n--- TEST 6: Archived Job Restrictions ---");
    {
      // Attempt to publish an archived job
      const resPubArchived = await request(`/api/jobs/${completeJob._id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Archived job cannot be published (returns 400)", resPubArchived.status === 400, resPubArchived.data?.message);

      // Attempt to reopen an archived job
      const resReopenArchived = await request(`/api/jobs/${completeJob._id}/reopen`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Archived job cannot be reopened (returns 400)", resReopenArchived.status === 400, resReopenArchived.data?.message);

      // Attempt status change via PATCH
      const resPatchArchived = await request(`/api/jobs/${completeJob._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { status: "PUBLISHED" },
      });
      record("PATCH /api/jobs/:jobId/status rejects transitions out of ARCHIVED", resPatchArchived.status === 400, resPatchArchived.data?.message);
    }

    // =========================================================================
    // TEST 7: Invalid Status Transitions
    // =========================================================================
    console.log("\n--- TEST 7: Invalid Transition Matrix Violations ---");
    {
      // 1. Direct DRAFT -> CLOSED is prohibited
      const resDraftClose = await request(`/api/jobs/${incompleteJob._id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("DRAFT cannot be directly CLOSED (returns 400)", resDraftClose.status === 400, resDraftClose.data?.message);

      // 2. Direct PUBLISHED -> ARCHIVED is prohibited (must be closed first)
      // Create a published job for testing
      const activePubJob = await Job.create({
        title: "Active Published Role",
        description: "Active job testing direct archive prohibition.",
        department: "Engineering",
        employmentType: "FULL_TIME",
        workplaceType: "REMOTE",
        location: "Remote",
        requiredSkills: ["Go"],
        status: "PUBLISHED",
        publishedAt: new Date(),
        companyId: companyA._id,
        createdBy: adminA._id,
      });
      createdJobIds.push(activePubJob._id);

      const resPubArchive = await request(`/api/jobs/${activePubJob._id}/archive`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("PUBLISHED cannot be directly ARCHIVED without closing first (returns 400)", resPubArchive.status === 400, resPubArchive.data?.message);

      // 3. Same status transition (PUBLISHED -> PUBLISHED) is prohibited
      const resSameStatus = await request(`/api/jobs/${activePubJob._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { status: "PUBLISHED" },
      });
      record("Same status transition (no-op) returns 400 Bad Request", resSameStatus.status === 400, resSameStatus.data?.message);
    }

    // =========================================================================
    // TEST 8: PATCH /api/jobs/:jobId/status Endpoint Verification
    // =========================================================================
    console.log("\n--- TEST 8: PATCH /api/jobs/:jobId/status Validation ---");
    {
      // Valid transition via PATCH: CLOSED -> PUBLISHED
      const closedJob = await Job.create({
        title: "Closed Role for PATCH Test",
        description: "Closed job testing PATCH status route.",
        department: "Sales",
        employmentType: "FULL_TIME",
        workplaceType: "ONSITE",
        location: "Chicago",
        requiredSkills: ["B2B Sales"],
        status: "CLOSED",
        publishedAt: new Date(Date.now() - 100000),
        companyId: companyA._id,
        createdBy: adminA._id,
      });
      createdJobIds.push(closedJob._id);

      const resPatchValid = await request(`/api/jobs/${closedJob._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { status: "PUBLISHED" },
      });
      record("PATCH /api/jobs/:jobId/status successfully updates status", resPatchValid.status === 200 && resPatchValid.data?.data?.status === "PUBLISHED", `New status: ${resPatchValid.data?.data?.status}`);

      // Invalid status enum in body
      const resPatchInvalidEnum = await request(`/api/jobs/${closedJob._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { status: "INVALID_STATUS_STRING" },
      });
      record("PATCH /api/jobs/:jobId/status with invalid enum returns 400", resPatchInvalidEnum.status === 400, resPatchInvalidEnum.data?.message);
    }

    // =========================================================================
    // TEST 9: Multi-Tenant Cross-Company Access Defense
    // =========================================================================
    console.log("\n--- TEST 9: Cross-Company Access Isolation ---");
    {
      // Company B Admin tries to publish Company A's job
      const resCrossPublish = await request(`/api/jobs/${incompleteJob._id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminB}` },
      });
      record("Cross-tenant: Company B cannot publish Company A job (returns 404)", resCrossPublish.status === 404, `Status: ${resCrossPublish.status}`);

      // Company B Admin tries to close Company A's job
      const resCrossClose = await request(`/api/jobs/${incompleteJob._id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminB}` },
      });
      record("Cross-tenant: Company B cannot close Company A job (returns 404)", resCrossClose.status === 404, `Status: ${resCrossClose.status}`);

      // Company B Admin tries PATCH status on Company A's job
      const resCrossPatch = await request(`/api/jobs/${incompleteJob._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenAdminB}` },
        body: { status: "PUBLISHED" },
      });
      record("Cross-tenant: Company B cannot PATCH status of Company A job (returns 404)", resCrossPatch.status === 404, `Status: ${resCrossPatch.status}`);
    }

    // =========================================================================
    // TEST 10: Role-Based Authorization Guardrails
    // =========================================================================
    console.log("\n--- TEST 10: Role-Based Authorization Guardrails ---");
    {
      // Unauthenticated request
      const resNoAuth = await request(`/api/jobs/${incompleteJob._id}/publish`, {
        method: "POST",
      });
      record("Unauthenticated request returns 401 Unauthorized", resNoAuth.status === 401, `Status: ${resNoAuth.status}`);

      // Candidate role request
      const resCandAuth = await request(`/api/jobs/${incompleteJob._id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record("CANDIDATE role cannot publish jobs (returns 403 Forbidden)", resCandAuth.status === 403, `Status: ${resCandAuth.status}`);
    }

    // =========================================================================
    // TEST 11: Invalid / Nonexistent Job IDs
    // =========================================================================
    console.log("\n--- TEST 11: Invalid and Nonexistent Job IDs ---");
    {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res404 = await request(`/api/jobs/${nonExistentId}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Nonexistent valid job ID returns 404", res404.status === 404, `Status: ${res404.status}`);

      const res400 = await request("/api/jobs/invalid-id-format/publish", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Malformed job ID returns 400", res400.status === 400, `Status: ${res400.status}`);
    }

  } catch (err) {
    console.error("Test execution error:", err);
    record("Execution harness error", false, err.message);
  } finally {
    // 6. Complete Clean-up: purge all seeded test jobs, users, and companies
    console.log("\n--- Cleaning up Test Fixtures from Database ---");
    try {
      if (createdJobIds.length > 0) {
        const deletedJobs = await Job.deleteMany({ _id: { $in: createdJobIds } });
        console.log(`Deleted ${deletedJobs.deletedCount} test jobs.`);
      }
      if (adminA) await User.deleteOne({ _id: adminA._id });
      if (recruiterA) await User.deleteOne({ _id: recruiterA._id });
      if (candidateA) await User.deleteOne({ _id: candidateA._id });
      if (adminB) await User.deleteOne({ _id: adminB._id });
      if (companyA) await Company.deleteOne({ _id: companyA._id });
      if (companyB) await Company.deleteOne({ _id: companyB._id });
      console.log("Deleted test users and companies.");
    } catch (cleanErr) {
      console.error("Error during cleanup:", cleanErr);
    }

    if (server) {
      server.close();
    }
    await mongoose.disconnect();
    console.log("Database disconnected. Server closed.\n");

    // Print Summary
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    console.log("=======================================================");
    console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${results.length})`);
    console.log("=======================================================\n");

    if (failedCount > 0) {
      process.exit(1);
    }
  }
}

run();
