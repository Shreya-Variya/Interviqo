const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const JobCategory = require("../src/models/JobCategory");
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
  const headers = { ...(options.headers || {}) };

  const fetchOptions = {
    method: options.method || "GET",
    headers,
  };

  if (options.body) {
    if (options.isFormData) {
      fetchOptions.body = options.body;
      // Let browser/fetch set boundary automatically
      delete headers["Content-Type"];
    } else {
      headers["Content-Type"] = "application/json";
      fetchOptions.body = JSON.stringify(options.body);
    }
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

async function run() {
  console.log("\n==================================================================");
  console.log("   DAY 5 — MODULE A: CANDIDATE JOB APPLICATION TESTS             ");
  console.log("==================================================================\n");

  const ts = Date.now();
  const testPrefix = `test_cand_app_${ts}`;

  let companyA, companyB;
  let adminA, recruiterA, candidateA, candidateB;
  let tokenAdminA, tokenRecruiterA, tokenCandidateA, tokenCandidateB;
  let testCategory;
  const createdJobIds = [];
  const createdAppIds = [];
  const filesToCleanup = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Candidate Application testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPasswordHash = await hashPassword("Password123!");

    // 3. Setup Companies
    companyA = await Company.create({
      name: `Candidate Test Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software",
      location: "San Francisco, CA",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `Candidate Test Beta Corp ${ts}`,
      email: `${testPrefix}_comp_b@beta.com`,
      status: "ACTIVE",
      industry: "Finance",
      location: "New York, NY",
      companySize: "11-50",
    });

    // 4. Setup Category
    testCategory = await JobCategory.create({
      name: `Test Engineering ${ts}`,
      slug: `test-engineering-${ts}`,
      isActive: true,
    });

    // 5. Setup Users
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
      firstName: "John",
      lastName: "Candidate",
      email: `${testPrefix}_candidate_a@test.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
      isActive: true,
      isEmailVerified: true,
    });

    candidateB = await User.create({
      firstName: "Jane",
      lastName: "Candidate",
      email: `${testPrefix}_candidate_b@test.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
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
    tokenCandidateB = createAuthToken(candidateB);

    // 6. Setup Jobs
    // Job 1: Published in Company A
    const jobPub1 = await Job.create({
      title: `Full Stack Engineer ${ts}`,
      department: "Engineering",
      description: "Build exceptional user experiences with React and Node.js.",
      responsibilities: "Deliver high quality features.",
      requirements: "3+ years full stack experience.",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      experienceMin: 3,
      experienceMax: 6,
      salaryMin: 120000,
      salaryMax: 150000,
      salaryCurrency: "USD",
      requiredSkills: ["JavaScript", "React", "Node.js"],
      companyId: companyA._id,
      categoryId: testCategory._id,
      createdBy: recruiterA._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobPub1._id);

    // Job 2: Published in Company A
    const jobPub2 = await Job.create({
      title: `QA Automation Lead ${ts}`,
      department: "Quality Assurance",
      description: "Design automated test suites with Cypress and Jest.",
      responsibilities: "Lead QA operations.",
      requirements: "5+ years QA experience.",
      employmentType: "CONTRACT",
      workplaceType: "HYBRID",
      location: "New York, NY",
      experienceMin: 5,
      experienceMax: 8,
      salaryMin: 90000,
      salaryMax: 110000,
      salaryCurrency: "USD",
      requiredSkills: ["Cypress", "Selenium", "JavaScript"],
      companyId: companyA._id,
      categoryId: testCategory._id,
      createdBy: recruiterA._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobPub2._id);

    // Job 3: Draft job (Company A)
    const jobDraft = await Job.create({
      title: `Draft Product Manager ${ts}`,
      department: "Product",
      description: "Drafting PM requisition.",
      responsibilities: "Define roadmap.",
      requirements: "Product management background.",
      employmentType: "FULL_TIME",
      workplaceType: "ONSITE",
      location: "San Francisco, CA",
      experienceMin: 2,
      experienceMax: 5,
      companyId: companyA._id,
      categoryId: testCategory._id,
      createdBy: recruiterA._id,
      status: "DRAFT",
    });
    createdJobIds.push(jobDraft._id);

    // Job 4: Closed job (Company A)
    const jobClosed = await Job.create({
      title: `Closed Designer Role ${ts}`,
      department: "Design",
      description: "Old designer requisition.",
      responsibilities: "UI/UX design.",
      requirements: "Figma master.",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "Remote",
      experienceMin: 2,
      experienceMax: 4,
      companyId: companyA._id,
      categoryId: testCategory._id,
      createdBy: recruiterA._id,
      status: "CLOSED",
      publishedAt: new Date(Date.now() - 86400000),
      closedAt: new Date(),
    });
    createdJobIds.push(jobClosed._id);

    console.log("Seed data prepared. Starting test cases...\n");

    // =========================================================================
    // SECTION 1: GET /api/candidate/jobs (List Published Jobs)
    // =========================================================================
    console.log("--- 1. Candidate Jobs Browsing API ---");

    // 1.1 List published jobs without auth (public access)
    const listPublicRes = await request("/api/candidate/jobs");
    const foundPub1 = (listPublicRes.data?.data?.jobs || []).some((j) => j._id.toString() === jobPub1._id.toString());
    const foundDraft = (listPublicRes.data?.data?.jobs || []).some((j) => j._id.toString() === jobDraft._id.toString());
    const foundClosed = (listPublicRes.data?.data?.jobs || []).some((j) => j._id.toString() === jobClosed._id.toString());
    record(
      "GET /api/candidate/jobs returns only PUBLISHED jobs (omits DRAFT & CLOSED)",
      listPublicRes.status === 200 && foundPub1 && !foundDraft && !foundClosed,
      `Status: ${listPublicRes.status}, Pub1 found: ${foundPub1}, Draft found: ${foundDraft}, Closed found: ${foundClosed}`
    );

    // 1.2 Search filter
    const searchRes = await request(`/api/candidate/jobs?search=Automation`);
    const searchMatches = (searchRes.data?.data?.jobs || []).map((j) => j.title);
    record(
      "GET /api/candidate/jobs respects keyword search",
      searchRes.status === 200 && searchMatches.some((t) => t.includes("Automation Lead")),
      `Matched titles: ${searchMatches.join(", ")}`
    );

    // 1.3 Department filter
    const deptRes = await request(`/api/candidate/jobs?department=Engineering`);
    const engineeringJobs = deptRes.data?.data?.jobs || [];
    const allEngineering = engineeringJobs.length > 0 && engineeringJobs.every((j) => j.department === "Engineering");
    record(
      "GET /api/candidate/jobs respects department filter",
      deptRes.status === 200 && allEngineering,
      `Count: ${engineeringJobs.length}, All engineering: ${allEngineering}`
    );

    // 1.4 Category filter
    const catRes = await request(`/api/candidate/jobs?categoryId=${testCategory._id}`);
    const catJobs = catRes.data?.data?.jobs || [];
    record(
      "GET /api/candidate/jobs respects categoryId filter",
      catRes.status === 200 && catJobs.length >= 2,
      `Matched jobs: ${catJobs.length}`
    );

    // 1.5 Authenticated candidate browsing includes hasApplied: false
    const candBrowseRes = await request("/api/candidate/jobs", {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    const candJob = (candBrowseRes.data?.data?.jobs || []).find((j) => j._id.toString() === jobPub1._id.toString());
    record(
      "GET /api/candidate/jobs with candidate auth includes hasApplied: false before applying",
      candBrowseRes.status === 200 && candJob && candJob.hasApplied === false,
      `hasApplied: ${candJob?.hasApplied}`
    );

    // =========================================================================
    // SECTION 2: GET /api/candidate/jobs/:jobId (Job Details)
    // =========================================================================
    console.log("\n--- 2. Candidate Job Details API ---");

    // 2.1 Get published job details
    const getJobRes = await request(`/api/candidate/jobs/${jobPub1._id}`);
    record(
      "GET /api/candidate/jobs/:jobId returns published job details with populated company and category",
      getJobRes.status === 200 &&
        getJobRes.data?.data?._id.toString() === jobPub1._id.toString() &&
        getJobRes.data?.data?.companyId?.name.includes("Alpha Corp") &&
        getJobRes.data?.data?.categoryId?.slug === testCategory.slug,
      `Company: ${getJobRes.data?.data?.companyId?.name}, Category: ${getJobRes.data?.data?.categoryId?.slug}`
    );

    // 2.2 Rejects draft job
    const getDraftRes = await request(`/api/candidate/jobs/${jobDraft._id}`);
    record(
      "GET /api/candidate/jobs/:jobId rejects DRAFT job with 400 Bad Request",
      getDraftRes.status === 400 && getDraftRes.data?.success === false,
      `Status: ${getDraftRes.status}, Message: ${getDraftRes.data?.message}`
    );

    // 2.3 Rejects closed job
    const getClosedRes = await request(`/api/candidate/jobs/${jobClosed._id}`);
    record(
      "GET /api/candidate/jobs/:jobId rejects CLOSED job with 400 Bad Request",
      getClosedRes.status === 400 && getClosedRes.data?.success === false,
      `Status: ${getClosedRes.status}, Message: ${getClosedRes.data?.message}`
    );

    // 2.4 Rejects invalid ObjectId
    const getInvalidIdRes = await request("/api/candidate/jobs/invalid-id-12345");
    record(
      "GET /api/candidate/jobs/:jobId rejects invalid ObjectId with 400",
      getInvalidIdRes.status === 400,
      `Status: ${getInvalidIdRes.status}`
    );

    // 2.5 Rejects nonexistent ObjectId with 404
    const nonExistentId = new mongoose.Types.ObjectId();
    const getNonExistentRes = await request(`/api/candidate/jobs/${nonExistentId}`);
    record(
      "GET /api/candidate/jobs/:jobId returns 404 for nonexistent job requisition",
      getNonExistentRes.status === 404,
      `Status: ${getNonExistentRes.status}`
    );

    // =========================================================================
    // SECTION 3: POST /api/candidate/jobs/:jobId/apply (Submit Application)
    // =========================================================================
    console.log("\n--- 3. Candidate Application Submission API ---");

    // 3.1 Unauthenticated application submission rejected
    const unauthApplyRes = await request(`/api/candidate/jobs/${jobPub1._id}/apply`, {
      method: "POST",
      body: {
        coverLetter: "I want to apply without logging in",
        resume: { url: "/uploads/resumes/dummy.pdf", originalName: "dummy.pdf" },
      },
    });
    record(
      "POST /api/candidate/jobs/:jobId/apply rejects unauthenticated request with 401",
      unauthApplyRes.status === 401,
      `Status: ${unauthApplyRes.status}`
    );

    // 3.2 Non-CANDIDATE role rejected (e.g. COMPANY_ADMIN)
    const adminApplyRes = await request(`/api/candidate/jobs/${jobPub1._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        coverLetter: "Admin applying",
        resume: { url: "/uploads/resumes/dummy.pdf", originalName: "dummy.pdf" },
      },
    });
    record(
      "POST /api/candidate/jobs/:jobId/apply rejects non-CANDIDATE role with 403 Forbidden",
      adminApplyRes.status === 403,
      `Status: ${adminApplyRes.status}, Message: ${adminApplyRes.data?.message}`
    );

    // 3.3 Missing resume rejected
    const noResumeApplyRes = await request(`/api/candidate/jobs/${jobPub1._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: {
        coverLetter: "Application with no resume file attached",
      },
    });
    record(
      "POST /api/candidate/jobs/:jobId/apply rejects application without resume with 400",
      noResumeApplyRes.status === 400 && noResumeApplyRes.data?.message?.includes("Resume is required"),
      `Status: ${noResumeApplyRes.status}, Message: ${noResumeApplyRes.data?.message}`
    );

    // 3.4 Applying to DRAFT job rejected
    const applyDraftRes = await request(`/api/candidate/jobs/${jobDraft._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: {
        coverLetter: "Applying to draft job",
        resume: { url: "/uploads/resumes/sample.pdf", originalName: "sample.pdf" },
      },
    });
    record(
      "POST /api/candidate/jobs/:jobId/apply rejects applying to DRAFT job with 400",
      applyDraftRes.status === 400,
      `Status: ${applyDraftRes.status}, Message: ${applyDraftRes.data?.message}`
    );

    // 3.5 Applying to CLOSED job rejected
    const applyClosedRes = await request(`/api/candidate/jobs/${jobClosed._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: {
        coverLetter: "Applying to closed job",
        resume: { url: "/uploads/resumes/sample.pdf", originalName: "sample.pdf" },
      },
    });
    record(
      "POST /api/candidate/jobs/:jobId/apply rejects applying to CLOSED job with 400",
      applyClosedRes.status === 400,
      `Status: ${applyClosedRes.status}, Message: ${applyClosedRes.data?.message}`
    );

    // 3.6 Successful application submission with Multipart FormData (uploading real file)
    const testResumePath = path.join(__dirname, `test_resume_${ts}.pdf`);
    fs.writeFileSync(testResumePath, "%PDF-1.4 Mock Candidate Resume Content for Interviqo Testing");
    filesToCleanup.push(testResumePath);

    const formData = new FormData();
    const resumeBlob = new Blob([fs.readFileSync(testResumePath)], { type: "application/pdf" });
    formData.append("resume", resumeBlob, "john_candidate_resume.pdf");
    formData.append("coverLetter", "I am very excited about the Full Stack Engineer role at Interviqo!");
    // Attempt client spoofing: supply a fake companyId and candidateId
    formData.append("companyId", companyB._id.toString());
    formData.append("candidateId", candidateB._id.toString());

    const submitRes = await request(`/api/candidate/jobs/${jobPub1._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: formData,
      isFormData: true,
    });

    const createdApp1 = submitRes.data?.data;
    if (createdApp1?._id) createdAppIds.push(createdApp1._id);

    // Also track the uploaded file in backend/uploads/resumes/ for cleanup
    if (createdApp1?.resume?.url) {
      const serverFilePath = path.join(__dirname, "..", createdApp1.resume.url);
      filesToCleanup.push(serverFilePath);
    }

    record(
      "POST /api/candidate/jobs/:jobId/apply successfully creates application with resume file and 201 status",
      submitRes.status === 201 &&
        createdApp1?._id &&
        createdApp1?.applicationStatus === "APPLIED",
      `Status: ${submitRes.status}, AppId: ${createdApp1?._id}, AppStatus: ${createdApp1?.applicationStatus}`
    );

    // 3.7 Verify Derived Security: candidateId & companyId derived strictly from auth user and job
    const dbApp1 = await Application.findById(createdApp1._id);
    const candidateMatches = dbApp1.candidateId.toString() === candidateA._id.toString();
    const candidateIgnoredSpoof = dbApp1.candidateId.toString() !== candidateB._id.toString();
    const companyMatchesJob = dbApp1.companyId.toString() === jobPub1.companyId.toString();
    const companyIgnoredSpoof = dbApp1.companyId.toString() !== companyB._id.toString();

    record(
      "POST /api/candidate/jobs/:jobId/apply strictly derives candidateId from req.user and companyId from Job (ignores client spoofing)",
      candidateMatches && candidateIgnoredSpoof && companyMatchesJob && companyIgnoredSpoof,
      `dbCandidate: ${dbApp1.candidateId} (expected ${candidateA._id}), dbCompany: ${dbApp1.companyId} (expected ${jobPub1.companyId})`
    );

    // 3.8 Duplicate application prevention (Service level check)
    const duplicateRes = await request(`/api/candidate/jobs/${jobPub1._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: {
        coverLetter: "Duplicate attempt",
        resume: { url: "/uploads/resumes/sample.pdf", originalName: "sample.pdf" },
      },
    });
    record(
      "POST /api/candidate/jobs/:jobId/apply rejects duplicate application with 409 Conflict",
      duplicateRes.status === 409 && duplicateRes.data?.message?.includes("already submitted an application"),
      `Status: ${duplicateRes.status}, Message: ${duplicateRes.data?.message}`
    );

    // 3.9 Database compound unique index check
    let directDbDuplicateFailed = false;
    try {
      await Application.create({
        jobId: jobPub1._id,
        candidateId: candidateA._id,
        companyId: jobPub1.companyId,
        resume: { url: "/uploads/resumes/direct.pdf", originalName: "direct.pdf" },
        applicationStatus: "APPLIED",
      });
    } catch (err) {
      if (err.code === 11000) {
        directDbDuplicateFailed = true;
      }
    }
    record(
      "Application Model compound unique index { jobId: 1, candidateId: 1 } strictly blocks duplicate insert at DB layer (code 11000)",
      directDbDuplicateFailed,
      `Code 11000 caught: ${directDbDuplicateFailed}`
    );

    // 3.10 Candidate B applying to Job 1 succeeds (different candidate for same job)
    const candBApplyRes = await request(`/api/candidate/jobs/${jobPub1._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateB}` },
      body: {
        coverLetter: "Jane Candidate cover letter",
        resume: { url: "/uploads/resumes/jane_resume.pdf", originalName: "jane_resume.pdf" },
      },
    });
    if (candBApplyRes.data?.data?._id) createdAppIds.push(candBApplyRes.data?.data._id);
    record(
      "POST /api/candidate/jobs/:jobId/apply allows different candidate (Candidate B) to apply for Job 1",
      candBApplyRes.status === 201,
      `Status: ${candBApplyRes.status}`
    );

    // 3.11 Candidate A applying to Job 2 succeeds (same candidate for different job)
    const candAJob2Res = await request(`/api/candidate/jobs/${jobPub2._id}/apply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: {
        coverLetter: "Applying for QA role as well",
        resume: { url: "/uploads/resumes/john_qa_resume.pdf", originalName: "john_qa_resume.pdf" },
      },
    });
    if (candAJob2Res.data?.data?._id) createdAppIds.push(candAJob2Res.data?.data._id);
    record(
      "POST /api/candidate/jobs/:jobId/apply allows candidate A to apply for Job 2",
      candAJob2Res.status === 201,
      `Status: ${candAJob2Res.status}`
    );

    // 3.12 Check Candidate Jobs listing now returns hasApplied: true for applied job
    const candBrowseAfterRes = await request("/api/candidate/jobs", {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    const candJob1After = (candBrowseAfterRes.data?.data?.jobs || []).find((j) => j._id.toString() === jobPub1._id.toString());
    record(
      "GET /api/candidate/jobs reflects hasApplied: true after candidate applies",
      candBrowseAfterRes.status === 200 && candJob1After?.hasApplied === true,
      `hasApplied: ${candJob1After?.hasApplied}`
    );

    // =========================================================================
    // SECTION 4: GET /api/candidate/applications (Candidate Applications List)
    // =========================================================================
    console.log("\n--- 4. Candidate Applications List API ---");

    // 4.1 Unauthenticated rejected
    const unauthListAppRes = await request("/api/candidate/applications");
    record(
      "GET /api/candidate/applications rejects unauthenticated request with 401",
      unauthListAppRes.status === 401,
      `Status: ${unauthListAppRes.status}`
    );

    // 4.2 Non-candidate rejected
    const recruiterListAppRes = await request("/api/candidate/applications", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/candidate/applications rejects non-CANDIDATE role with 403 Forbidden",
      recruiterListAppRes.status === 403,
      `Status: ${recruiterListAppRes.status}`
    );

    // 4.3 Candidate A sees only Candidate A's applications (Job 1 & Job 2 -> total 2)
    const candAListRes = await request("/api/candidate/applications", {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    const candAApps = candAListRes.data?.data?.applications || [];
    const allCandAOwner = candAApps.every(
      (a) => a.jobId && (a.jobId._id.toString() === jobPub1._id.toString() || a.jobId._id.toString() === jobPub2._id.toString())
    );
    record(
      "GET /api/candidate/applications returns candidate A's applications with pagination",
      candAListRes.status === 200 && candAApps.length === 2 && allCandAOwner,
      `Count: ${candAApps.length}, Total in pagination: ${candAListRes.data?.data?.pagination?.total}`
    );

    // 4.4 Candidate B sees only Candidate B's applications (Job 1 -> total 1)
    const candBListRes = await request("/api/candidate/applications", {
      headers: { Authorization: `Bearer ${tokenCandidateB}` },
    });
    const candBApps = candBListRes.data?.data?.applications || [];
    record(
      "GET /api/candidate/applications isolates Candidate B applications from Candidate A",
      candBListRes.status === 200 && candBApps.length === 1,
      `Candidate B application count: ${candBApps.length}`
    );

    // 4.5 Status filtering
    const statusFilterRes = await request("/api/candidate/applications?status=APPLIED", {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    record(
      "GET /api/candidate/applications supports status filter",
      statusFilterRes.status === 200 && statusFilterRes.data?.data?.applications?.length === 2,
      `Applications matching APPLIED: ${statusFilterRes.data?.data?.applications?.length}`
    );

    // =========================================================================
    // SECTION 5: GET /api/candidate/applications/:applicationId (Application Details)
    // =========================================================================
    console.log("\n--- 5. Candidate Application Details API ---");

    // 5.1 Candidate A retrieves their own application
    const getAppRes = await request(`/api/candidate/applications/${createdApp1._id}`, {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    record(
      "GET /api/candidate/applications/:applicationId returns application details with populated job and company",
      getAppRes.status === 200 &&
        getAppRes.data?.data?._id.toString() === createdApp1._id.toString() &&
        getAppRes.data?.data?.jobId?.title.includes("Full Stack Engineer") &&
        getAppRes.data?.data?.companyId?.name.includes("Alpha Corp"),
      `Job Title: ${getAppRes.data?.data?.jobId?.title}, Company: ${getAppRes.data?.data?.companyId?.name}`
    );

    // 5.2 Ownership Protection: Candidate B trying to view Candidate A's application returns 404
    const candidateBTamperRes = await request(`/api/candidate/applications/${createdApp1._id}`, {
      headers: { Authorization: `Bearer ${tokenCandidateB}` },
    });
    record(
      "GET /api/candidate/applications/:applicationId enforces strict ownership protection (Candidate B receives 404 for Candidate A's application)",
      candidateBTamperRes.status === 404,
      `Status: ${candidateBTamperRes.status}, Message: ${candidateBTamperRes.data?.message}`
    );

    // 5.3 Invalid application ID returns 400
    const invalidAppIdRes = await request("/api/candidate/applications/invalid-id-xyz", {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    record(
      "GET /api/candidate/applications/:applicationId rejects invalid ID with 400",
      invalidAppIdRes.status === 400,
      `Status: ${invalidAppIdRes.status}`
    );

    // 5.4 Nonexistent application ID returns 404
    const nonExistentAppId = new mongoose.Types.ObjectId();
    const nonExistentAppRes = await request(`/api/candidate/applications/${nonExistentAppId}`, {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    record(
      "GET /api/candidate/applications/:applicationId returns 404 for nonexistent application",
      nonExistentAppRes.status === 404,
      `Status: ${nonExistentAppRes.status}`
    );

  } catch (err) {
    console.error("Unhandled test execution error:", err);
    record("Execution Completed Without Unhandled Exception", false, err.message);
  } finally {
    console.log("\n--- Cleaning up test records ---");
    // 1. Delete created applications
    if (createdAppIds.length > 0) {
      await Application.deleteMany({ _id: { $in: createdAppIds } });
      console.log(`Deleted ${createdAppIds.length} test applications.`);
    }
    // Delete any applications created during direct DB tests
    if (createdJobIds.length > 0) {
      await Application.deleteMany({ jobId: { $in: createdJobIds } });
    }

    // 2. Delete created jobs
    if (createdJobIds.length > 0) {
      await Job.deleteMany({ _id: { $in: createdJobIds } });
      console.log(`Deleted ${createdJobIds.length} test jobs.`);
    }

    // 3. Delete category
    if (testCategory?._id) {
      await JobCategory.deleteOne({ _id: testCategory._id });
      console.log("Deleted test category.");
    }

    // 4. Delete users
    const userIds = [adminA?._id, recruiterA?._id, candidateA?._id, candidateB?._id].filter(Boolean);
    if (userIds.length > 0) {
      await User.deleteMany({ _id: { $in: userIds } });
      console.log(`Deleted ${userIds.length} test users.`);
    }

    // 5. Delete companies
    const compIds = [companyA?._id, companyB?._id].filter(Boolean);
    if (compIds.length > 0) {
      await Company.deleteMany({ _id: { $in: compIds } });
      console.log(`Deleted ${compIds.length} test companies.`);
    }

    // 6. Delete temporary files
    for (const filePath of filesToCleanup) {
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (_) {}
    }

    // 7. Close server & mongoose connection
    if (server) {
      await new Promise((res) => server.close(res));
    }
    await mongoose.disconnect();
    console.log("Closed test server and disconnected MongoDB.\n");

    // Print summary
    console.log("==================================================================");
    console.log("                      TEST RESULTS SUMMARY                        ");
    console.log("==================================================================");
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    console.log(`TOTAL: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
    console.log("==================================================================\n");

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

run();
