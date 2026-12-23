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
  console.log("   DAY 4 — MODULE A: JOB CREATION & MANAGEMENT TESTS   ");
  console.log("=======================================================\n");

  const ts = Date.now();
  const testPrefix = `test_job_${ts}`;

  let companyA, companyB;
  let adminA, recruiterA, candidateA, interviewerA, adminB;
  let tokenAdminA, tokenRecruiterA, tokenCandidateA, tokenInterviewerA, tokenAdminB;
  let createdJobId;

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Job Management testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Job Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPasswordHash = await hashPassword("Password123!");

    // 3. Setup Multi-Tenant Fixtures
    console.log("--- Setting up Multi-Tenant Fixtures ---");

    companyA = await Company.create({
      name: `Acme Corp ${ts}`,
      email: `${testPrefix}_company_a@acme.com`,
      status: "ACTIVE",
      industry: "Software",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `Globex Corp ${ts}`,
      email: `${testPrefix}_company_b@globex.com`,
      status: "ACTIVE",
      industry: "Finance",
      companySize: "11-50",
    });

    // Company A: Admin
    adminA = await User.create({
      firstName: "Alice",
      lastName: "AdminA",
      email: `${testPrefix}_admin_a@acme.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Company A: Recruiter
    recruiterA = await User.create({
      firstName: "Rachel",
      lastName: "RecruiterA",
      email: `${testPrefix}_recruiter_a@acme.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Company A: Interviewer
    interviewerA = await User.create({
      firstName: "Ian",
      lastName: "InterviewerA",
      email: `${testPrefix}_interviewer_a@acme.com`,
      password: testPasswordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Candidate
    candidateA = await User.create({
      firstName: "Charlie",
      lastName: "CandidateA",
      email: `${testPrefix}_candidate_a@gmail.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Company B: Admin
    adminB = await User.create({
      firstName: "Bob",
      lastName: "AdminB",
      email: `${testPrefix}_admin_b@globex.com`,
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
    tokenInterviewerA = createAuthToken(interviewerA);
    tokenCandidateA = createAuthToken(candidateA);
    tokenAdminB = createAuthToken(adminB);

    console.log("Fixtures generated successfully.\n");

    // =================================================================
    // SUITE 1: JOB CREATION & DEFAULTS
    // =================================================================
    console.log("--- SUITE 1: Job Creation & Defaults ---");

    // 1.1 Company Admin can create a job
    const createRes1 = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "Senior Backend Engineer",
        department: "Core Engineering",
        employmentType: "FULL_TIME",
        workplaceType: "REMOTE",
        location: "Remote - US",
        experienceMin: 3,
        experienceMax: 6,
        salaryMin: 90000,
        salaryMax: 130000,
        requiredSkills: ["Node.js", "Express", "MongoDB"],
        preferredSkills: ["Docker", "Kubernetes"],
        description: "We are seeking an experienced backend engineer to architect scalable services.",
        responsibilities: "Build high-throughput REST APIs.",
        requirements: "3+ years production Node.js experience.",
      },
    });

    record(
      "1.1 Company Admin can create a job requisition",
      createRes1.status === 201 && createRes1.data?.success === true,
      `Status: ${createRes1.status}`
    );

    createdJobId = createRes1.data?.data?._id;

    // 1.2 Default status is DRAFT
    record(
      "1.2 Newly created job defaults to DRAFT status",
      createRes1.data?.data?.status === "DRAFT",
      `Status value: ${createRes1.data?.data?.status}`
    );

    // 1.3 companyId & createdBy derived strictly from auth context
    record(
      "1.3 companyId and createdBy are assigned from authenticated user context",
      createRes1.data?.data?.companyId?.toString() === companyA._id.toString() &&
        createRes1.data?.data?.createdBy?._id?.toString() === adminA._id.toString(),
      `Co: ${createRes1.data?.data?.companyId}, Creator: ${createRes1.data?.data?.createdBy?._id}`
    );

    // 1.4 Recruiter can create a job
    const createRes2 = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        title: "Frontend React Developer",
        department: "Product UI",
        employmentType: "CONTRACT",
        workplaceType: "HYBRID",
        location: "New York, NY",
        experienceMin: 2,
        experienceMax: 4,
        requiredSkills: ["React", "JavaScript", "CSS3"],
        description: "Join our UI design systems squad to deliver world-class client interfaces.",
      },
    });

    record(
      "1.4 Recruiter can create a job requisition",
      createRes2.status === 201 && createRes2.data?.data?.createdBy?._id?.toString() === recruiterA._id.toString(),
      `Status: ${createRes2.status}`
    );

    // =================================================================
    // SUITE 2: LISTING, SEARCH, FILTERS & VIEW
    // =================================================================
    console.log("\n--- SUITE 2: Listing, Search, Filters & View ---");

    // 2.1 List jobs for Company A
    const listRes = await request("/api/jobs", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "2.1 List jobs returns paginated array for authenticated company",
      listRes.status === 200 && Array.isArray(listRes.data?.data) && listRes.data?.data?.length >= 2,
      `Count: ${listRes.data?.data?.length}, Total: ${listRes.data?.pagination?.total}`
    );

    // 2.2 Search jobs by keyword
    const searchRes = await request("/api/jobs?search=Backend", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "2.2 Search filter matches title keywords",
      searchRes.status === 200 &&
        searchRes.data?.data?.length === 1 &&
        searchRes.data?.data[0]?.title.includes("Backend"),
      `Found: ${searchRes.data?.data?.length}`
    );

    // 2.3 Status filter
    const statusRes = await request("/api/jobs?status=DRAFT", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "2.3 Status filter returns matching status records",
      statusRes.status === 200 && statusRes.data?.data?.every((j) => j.status === "DRAFT"),
      `Count: ${statusRes.data?.data?.length}`
    );

    // 2.4 Get single job details
    const getRes = await request(`/api/jobs/${createdJobId}`, {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "2.4 Retrieve single job details by ID",
      getRes.status === 200 && getRes.data?.data?.title === "Senior Backend Engineer",
      `Title: ${getRes.data?.data?.title}`
    );

    // =================================================================
    // SUITE 3: UPDATE & STATUS TRANSITIONS
    // =================================================================
    console.log("\n--- SUITE 3: Update & Status Transitions ---");

    // 3.1 Update permitted fields
    const updateRes = await request(`/api/jobs/${createdJobId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "Staff Backend Architect",
        salaryMax: 150000,
        status: "PUBLISHED",
      },
    });

    record(
      "3.1 Company Admin can update permitted fields",
      updateRes.status === 200 &&
        updateRes.data?.data?.title === "Staff Backend Architect" &&
        updateRes.data?.data?.salaryMax === 150000,
      `Title: ${updateRes.data?.data?.title}, SalaryMax: ${updateRes.data?.data?.salaryMax}`
    );

    // 3.2 Transitioning to PUBLISHED sets publishedAt timestamp
    record(
      "3.2 Status transition to PUBLISHED sets publishedAt date",
      updateRes.data?.data?.status === "PUBLISHED" && !!updateRes.data?.data?.publishedAt,
      `publishedAt: ${updateRes.data?.data?.publishedAt}`
    );

    // 3.3 Recruiter can update permitted fields
    const recruiterUpdateRes = await request(`/api/jobs/${createdJobId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        location: "Remote - North America",
      },
    });

    record(
      "3.3 Recruiter can update permitted job fields",
      recruiterUpdateRes.status === 200 &&
        recruiterUpdateRes.data?.data?.location === "Remote - North America",
      `Location: ${recruiterUpdateRes.data?.data?.location}`
    );

    // =================================================================
    // SUITE 4: VALIDATION & ERROR HANDLING
    // =================================================================
    console.log("\n--- SUITE 4: Validation & Error Handling ---");

    // 4.1 Missing title returns 400
    const errMissingTitle = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        description: "Valid description but missing title completely.",
      },
    });

    record(
      "4.1 Missing job title returns 400 Validation Error",
      errMissingTitle.status === 400 && errMissingTitle.data?.success === false,
      `Status: ${errMissingTitle.status}`
    );

    // 4.2 Title too short (< 3 chars) returns 400
    const errShortTitle = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "AB",
        description: "Valid description for short title test.",
      },
    });

    record(
      "4.2 Short title (< 3 chars) returns 400 Validation Error",
      errShortTitle.status === 400,
      `Status: ${errShortTitle.status}`
    );

    // 4.3 Description too short (< 10 chars) returns 400
    const errShortDesc = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "Quality Assurance Lead",
        description: "Too short",
      },
    });

    record(
      "4.3 Short description (< 10 chars) returns 400 Validation Error",
      errShortDesc.status === 400,
      `Status: ${errShortDesc.status}`
    );

    // 4.4 Invalid employmentType enum returns 400
    const errInvalidEnum = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "Quality Assurance Lead",
        description: "Valid description of reasonable length.",
        employmentType: "FREELANCE_GIG",
      },
    });

    record(
      "4.4 Invalid employmentType enum returns 400",
      errInvalidEnum.status === 400,
      `Status: ${errInvalidEnum.status}`
    );

    // 4.5 experienceMin > experienceMax returns 400
    const errExperienceRange = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "DevOps Engineer",
        description: "Valid description for cloud engineering.",
        experienceMin: 5,
        experienceMax: 2,
      },
    });

    record(
      "4.5 experienceMin > experienceMax returns 400",
      errExperienceRange.status === 400,
      `Status: ${errExperienceRange.status}`
    );

    // 4.6 salaryMin > salaryMax returns 400
    const errSalaryRange = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "DevOps Engineer",
        description: "Valid description for cloud engineering.",
        salaryMin: 120000,
        salaryMax: 80000,
      },
    });

    record(
      "4.6 salaryMin > salaryMax returns 400",
      errSalaryRange.status === 400,
      `Status: ${errSalaryRange.status}`
    );

    // 4.7 Malformed ObjectId returns 400
    const errMalformedId = await request("/api/jobs/invalid-hex-id-123", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "4.7 Malformed job ID returns 400",
      errMalformedId.status === 400,
      `Status: ${errMalformedId.status}`
    );

    // 4.8 Nonexistent ObjectId returns 404
    const nonExistentId = new mongoose.Types.ObjectId();
    const errNonExistent = await request(`/api/jobs/${nonExistentId}`, {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "4.8 Nonexistent valid job ID returns 404",
      errNonExistent.status === 404,
      `Status: ${errNonExistent.status}`
    );

    // =================================================================
    // SUITE 5: RBAC & MULTI-TENANT ISOLATION
    // =================================================================
    console.log("\n--- SUITE 5: RBAC & Multi-Tenant Isolation ---");

    // 5.1 Unauthenticated request returns 401
    const errUnauth = await request("/api/jobs");
    record(
      "5.1 Unauthenticated request returns 401 Unauthorized",
      errUnauth.status === 401,
      `Status: ${errUnauth.status}`
    );

    // 5.2 Candidate role cannot create a job (403)
    const errCandidateCreate = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: {
        title: "Unauthorized Job Posting",
        description: "Candidate trying to post job illegally.",
      },
    });

    record(
      "5.2 CANDIDATE role is blocked from job creation (403 Forbidden)",
      errCandidateCreate.status === 403,
      `Status: ${errCandidateCreate.status}`
    );

    // 5.3 Interviewer role cannot create a job (403)
    const errInterviewerCreate = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {
        title: "Interviewer Job Posting",
        description: "Interviewer trying to post job without authorization.",
      },
    });

    record(
      "5.3 INTERVIEWER role is blocked from job creation (403 Forbidden)",
      errInterviewerCreate.status === 403,
      `Status: ${errInterviewerCreate.status}`
    );

    // 5.4 Cross-Tenant Isolation: Company B Admin accessing Company A job returns 404
    const crossTenantGet = await request(`/api/jobs/${createdJobId}`, {
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });

    record(
      "5.4 Cross-Tenant Defense: Company B cannot read Company A job (returns 404)",
      crossTenantGet.status === 404,
      `Status: ${crossTenantGet.status}`
    );

    // 5.5 Cross-Tenant Isolation: Company B Admin updating Company A job returns 404
    const crossTenantUpdate = await request(`/api/jobs/${createdJobId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminB}` },
      body: { title: "Malicious Cross-Tenant Tamper" },
    });

    record(
      "5.5 Cross-Tenant Defense: Company B cannot update Company A job (returns 404)",
      crossTenantUpdate.status === 404,
      `Status: ${crossTenantUpdate.status}`
    );

    // 5.6 Cross-Tenant Isolation: Company B Admin deleting Company A job returns 404
    const crossTenantDelete = await request(`/api/jobs/${createdJobId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });

    record(
      "5.6 Cross-Tenant Defense: Company B cannot delete Company A job (returns 404)",
      crossTenantDelete.status === 404,
      `Status: ${crossTenantDelete.status}`
    );

    // 5.7 Parameter Tampering: Client passes forged companyId in body
    const forgedCompanyRes = await request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        title: "Tampered Company Requisition",
        description: "Attempting to assign job to Company B through payload.",
        companyId: companyB._id.toString(),
      },
    });

    record(
      "5.7 Parameter Tampering Defense: Client-supplied companyId is stripped and ignored",
      forgedCompanyRes.status === 201 &&
        forgedCompanyRes.data?.data?.companyId?.toString() === companyA._id.toString(),
      `Saved companyId: ${forgedCompanyRes.data?.data?.companyId}`
    );

    const forgedJobId = forgedCompanyRes.data?.data?._id;

    // 5.8 Parameter Tampering: Client attempts to update companyId or createdBy
    const forgedUpdateRes = await request(`/api/jobs/${createdJobId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        companyId: companyB._id.toString(),
        createdBy: candidateA._id.toString(),
      },
    });

    const verifyJobInDb = await Job.findById(createdJobId);
    record(
      "5.8 Parameter Tampering Defense: PATCH cannot reassign companyId or createdBy",
      verifyJobInDb.companyId.toString() === companyA._id.toString() &&
        verifyJobInDb.createdBy.toString() === adminA._id.toString(),
      `DB companyId: ${verifyJobInDb.companyId}, DB createdBy: ${verifyJobInDb.createdBy}`
    );

    // =================================================================
    // SUITE 6: DELETE & BUSINESS RULES
    // =================================================================
    console.log("\n--- SUITE 6: Delete & Business Rules ---");

    // 6.1 Delete permitted job
    const deleteRes = await request(`/api/jobs/${forgedJobId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "6.1 Company Admin can successfully delete a job requisition",
      deleteRes.status === 200 && deleteRes.data?.success === true,
      `Status: ${deleteRes.status}`
    );

    // 6.2 Verify deletion from database
    const verifyDeleted = await Job.findById(forgedJobId);
    record(
      "6.2 Deleted job is completely removed from database",
      verifyDeleted === null,
      `DB find: ${verifyDeleted}`
    );

    // =================================================================
    // SUMMARY REPORT
    // =================================================================
    console.log("\n=======================================================");
    console.log("             TEST EXECUTION SUMMARY                    ");
    console.log("=======================================================");
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;
    console.log(`Total Job Management Tests: ${results.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed > 0) {
      console.log("\n❌ Failed Tests:");
      results
        .filter((r) => !r.passed)
        .forEach((r) => console.log(` - ${r.testName}: ${r.details}`));
      process.exitCode = 1;
    } else {
      console.log("\n✨ ALL MODULE A JOB MANAGEMENT TESTS PASSED (100%) ✨\n");
    }
  } catch (error) {
    console.error("Test execution failed with error:", error);
    process.exitCode = 1;
  } finally {
    // Clean up all fixtures created in this run
    try {
      console.log("--- Cleaning Up Test Fixtures ---");
      await Job.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await User.deleteMany({ email: new RegExp(testPrefix, "i") });
      await Company.deleteMany({ email: new RegExp(testPrefix, "i") });
      console.log("All test fixtures cleaned up cleanly.");
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

run();
