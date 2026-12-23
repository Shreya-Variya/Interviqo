const path = require("path");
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

async function run() {
  console.log("\n==================================================================");
  console.log("   DAY 5 — MODULE B: APPLICATION MANAGEMENT INTEGRATION TESTS   ");
  console.log("==================================================================\n");

  const ts = Date.now();
  const testPrefix = `test_app_mgmt_${ts}`;

  let companyA, companyB;
  let adminA, recruiterA, candidateA, candidateB, adminB, recruiterB;
  let tokenAdminA, tokenRecruiterA, tokenCandidateA, tokenAdminB, tokenRecruiterB;
  let categoryA;
  const createdJobIds = [];
  const createdAppIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Application Management testing.");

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
      name: `AppMgmt Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software",
      location: "San Francisco, CA",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `AppMgmt Beta Corp ${ts}`,
      email: `${testPrefix}_comp_b@beta.com`,
      status: "ACTIVE",
      industry: "Healthcare",
      location: "Boston, MA",
      companySize: "11-50",
    });

    // 4. Setup Category
    categoryA = await JobCategory.create({
      name: `AppMgmt Category ${ts}`,
      slug: `appmgmt-category-${ts}`,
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
      firstName: "Rachel",
      lastName: "Recruiter",
      email: `${testPrefix}_recruiter_a@alpha.com`,
      password: testPasswordHash,
      role: "RECRUITER",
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

    recruiterB = await User.create({
      firstName: "Bob",
      lastName: "Recruiter",
      email: `${testPrefix}_recruiter_b@beta.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    candidateA = await User.create({
      firstName: "Alice",
      lastName: "Developer",
      email: `${testPrefix}_alice@test.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
      phone: "+1-555-0101",
      location: "San Jose, CA",
      isActive: true,
      isEmailVerified: true,
    });

    candidateB = await User.create({
      firstName: "David",
      lastName: "Designer",
      email: `${testPrefix}_david@test.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
      phone: "+1-555-0102",
      location: "Austin, TX",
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
    tokenRecruiterB = createAuthToken(recruiterB);

    // 6. Setup Jobs
    // Job 1 (Company A)
    const jobA1 = await Job.create({
      title: `Senior Full Stack Architect ${ts}`,
      department: "Engineering",
      description: "Architect cloud-native web applications using React and Node.",
      responsibilities: "Lead frontend architecture and APIs.",
      requirements: "6+ years experience.",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      experienceMin: 6,
      salaryMin: 140000,
      salaryMax: 180000,
      salaryCurrency: "USD",
      requiredSkills: ["React", "Node.js", "TypeScript"],
      companyId: companyA._id,
      categoryId: categoryA._id,
      createdBy: recruiterA._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobA1._id);

    // Job 2 (Company A)
    const jobA2 = await Job.create({
      title: `UI/UX Product Designer ${ts}`,
      department: "Design",
      description: "Design intuitive interfaces and collaborate with engineering.",
      responsibilities: "Deliver high fidelity wireframes.",
      requirements: "4+ years Figma experience.",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      location: "San Francisco, CA",
      experienceMin: 4,
      salaryMin: 110000,
      salaryMax: 135000,
      salaryCurrency: "USD",
      requiredSkills: ["Figma", "UI Design", "Design Systems"],
      companyId: companyA._id,
      categoryId: categoryA._id,
      createdBy: adminA._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobA2._id);

    // Job 3 (Company B - for cross-tenant testing)
    const jobB1 = await Job.create({
      title: `Healthcare Systems Engineer ${ts}`,
      department: "Engineering",
      description: "Build clinical data pipelines.",
      responsibilities: "Maintain HL7 pipelines.",
      requirements: "Healthcare informatics background.",
      employmentType: "FULL_TIME",
      workplaceType: "ONSITE",
      location: "Boston, MA",
      experienceMin: 3,
      companyId: companyB._id,
      categoryId: categoryA._id,
      createdBy: recruiterB._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobB1._id);

    // 7. Setup Applications
    // App 1: Alice applied to Job A1 (Company A)
    const app1 = await Application.create({
      jobId: jobA1._id,
      companyId: companyA._id,
      candidateId: candidateA._id,
      resume: {
        url: "/uploads/resumes/alice_resume.pdf",
        originalName: "alice_developer_cv.pdf",
        mimeType: "application/pdf",
        size: 154200,
      },
      coverLetter: "Excited to apply for Senior Full Stack Architect!",
      applicationStatus: "APPLIED",
      appliedAt: new Date(Date.now() - 3600000), // 1 hour ago
    });
    createdAppIds.push(app1._id);

    // App 2: David applied to Job A2 (Company A)
    const app2 = await Application.create({
      jobId: jobA2._id,
      companyId: companyA._id,
      candidateId: candidateB._id,
      resume: {
        url: "/uploads/resumes/david_portfolio.pdf",
        originalName: "david_designer_cv.pdf",
        mimeType: "application/pdf",
        size: 210000,
      },
      coverLetter: "Passionate about modern UX systems.",
      applicationStatus: "UNDER_REVIEW",
      appliedAt: new Date(Date.now() - 7200000), // 2 hours ago
      internalNotes: "Portfolio looks solid, reviewing case studies.",
    });
    createdAppIds.push(app2._id);

    // App 3: Alice applied to Job B1 (Company B)
    const app3 = await Application.create({
      jobId: jobB1._id,
      companyId: companyB._id,
      candidateId: candidateA._id,
      resume: {
        url: "/uploads/resumes/alice_resume.pdf",
        originalName: "alice_developer_cv.pdf",
        mimeType: "application/pdf",
        size: 154200,
      },
      coverLetter: "Interested in healthcare systems role.",
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
    });
    createdAppIds.push(app3._id);

    console.log("Seed data prepared. Starting test execution...\n");

    // =========================================================================
    // SECTION 1: Authentication & Authorization Controls
    // =========================================================================
    console.log("--- 1. Authentication & RBAC Checks ---");

    // 1.1 Unauthenticated request returns 401
    const unauthRes = await request("/api/applications");
    record(
      "GET /api/applications rejects unauthenticated request with 401",
      unauthRes.status === 401,
      `Status: ${unauthRes.status}`
    );

    // 1.2 Candidate role is rejected with 403
    const candidateForbiddenRes = await request("/api/applications", {
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    record(
      "GET /api/applications rejects CANDIDATE role with 403 Forbidden",
      candidateForbiddenRes.status === 403,
      `Status: ${candidateForbiddenRes.status}`
    );

    // 1.3 Recruiter access succeeds with 200
    const recruiterRes = await request("/api/applications", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications allows authorized RECRUITER with 200 OK",
      recruiterRes.status === 200 && recruiterRes.data?.success === true,
      `Status: ${recruiterRes.status}`
    );

    // 1.4 Company Admin access succeeds with 200
    const adminRes = await request("/api/applications", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "GET /api/applications allows authorized COMPANY_ADMIN with 200 OK",
      adminRes.status === 200 && adminRes.data?.success === true,
      `Status: ${adminRes.status}`
    );

    // =========================================================================
    // SECTION 2: Applications Listing, Filtering & Isolation
    // =========================================================================
    console.log("\n--- 2. Applications Listing & Tenant Scoping ---");

    // 2.1 Company Isolation: Company A only sees App 1 and App 2 (total 2), App 3 from Company B is strictly excluded
    const compAListRes = await request("/api/applications", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const compAApps = compAListRes.data?.data?.applications || [];
    const hasApp1 = compAApps.some((a) => a._id.toString() === app1._id.toString());
    const hasApp2 = compAApps.some((a) => a._id.toString() === app2._id.toString());
    const hasApp3 = compAApps.some((a) => a._id.toString() === app3._id.toString());

    record(
      "GET /api/applications returns only company-scoped applications (App 1, 2 included; App 3 strictly excluded)",
      compAListRes.status === 200 && compAApps.length === 2 && hasApp1 && hasApp2 && !hasApp3,
      `Total: ${compAApps.length}, App1: ${hasApp1}, App2: ${hasApp2}, App3 (Company B leak): ${hasApp3}`
    );

    // 2.2 Company B sees only App 3
    const compBListRes = await request("/api/applications", {
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });
    const compBApps = compBListRes.data?.data?.applications || [];
    record(
      "GET /api/applications for Company B returns only Company B application (App 3)",
      compBListRes.status === 200 && compBApps.length === 1 && compBApps[0]._id.toString() === app3._id.toString(),
      `Company B applications count: ${compBApps.length}`
    );

    // 2.3 Search by Candidate Name
    const searchNameRes = await request("/api/applications?search=Alice", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const searchNameApps = searchNameRes.data?.data?.applications || [];
    record(
      "GET /api/applications?search=Alice filters by candidate first name",
      searchNameRes.status === 200 &&
        searchNameApps.length === 1 &&
        searchNameApps[0].candidateId?.firstName === "Alice",
      `Count: ${searchNameApps.length}, Candidate: ${searchNameApps[0]?.candidateId?.firstName}`
    );

    // 2.4 Search by Candidate Email
    const searchEmailRes = await request(`/api/applications?search=${candidateB.email}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const searchEmailApps = searchEmailRes.data?.data?.applications || [];
    record(
      "GET /api/applications?search=<email> filters by candidate email",
      searchEmailRes.status === 200 &&
        searchEmailApps.length === 1 &&
        searchEmailApps[0].candidateId?.email === candidateB.email,
      `Count: ${searchEmailApps.length}, Email: ${searchEmailApps[0]?.candidateId?.email}`
    );

    // 2.5 Search by Job Title
    const searchJobRes = await request("/api/applications?search=Product+Designer", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const searchJobApps = searchJobRes.data?.data?.applications || [];
    record(
      "GET /api/applications?search=<jobTitle> filters by requisition title",
      searchJobRes.status === 200 &&
        searchJobApps.length === 1 &&
        searchJobApps[0].jobId?.title.includes("Product Designer"),
      `Count: ${searchJobApps.length}, Job: ${searchJobApps[0]?.jobId?.title}`
    );

    // 2.6 Filter by specific jobId
    const filterJobRes = await request(`/api/applications?jobId=${jobA1._id}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const filterJobApps = filterJobRes.data?.data?.applications || [];
    record(
      "GET /api/applications?jobId=<id> filters by specific job requisition",
      filterJobRes.status === 200 &&
        filterJobApps.length === 1 &&
        filterJobApps[0].jobId?._id.toString() === jobA1._id.toString(),
      `Count: ${filterJobApps.length}, JobId: ${filterJobApps[0]?.jobId?._id}`
    );

    // 2.7 Filter by invalid jobId returns 400
    const invalidJobFilterRes = await request("/api/applications?jobId=not-a-valid-id", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications?jobId=invalid rejects invalid ObjectId with 400",
      invalidJobFilterRes.status === 400,
      `Status: ${invalidJobFilterRes.status}`
    );

    // 2.8 Filter by foreign company jobId returns empty list (no data leak)
    const foreignJobFilterRes = await request(`/api/applications?jobId=${jobB1._id}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications?jobId=<foreignJobId> returns empty results for unowned requisition",
      foreignJobFilterRes.status === 200 && foreignJobFilterRes.data?.data?.applications?.length === 0,
      `Count: ${foreignJobFilterRes.data?.data?.applications?.length}`
    );

    // 2.9 Filter by status (UNDER_REVIEW)
    const statusFilterRes = await request("/api/applications?status=UNDER_REVIEW", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const statusFilterApps = statusFilterRes.data?.data?.applications || [];
    record(
      "GET /api/applications?status=UNDER_REVIEW filters by application status",
      statusFilterRes.status === 200 &&
        statusFilterApps.length === 1 &&
        statusFilterApps[0].applicationStatus === "UNDER_REVIEW",
      `Count: ${statusFilterApps.length}, Status: ${statusFilterApps[0]?.applicationStatus}`
    );

    // 2.10 Pagination & Sorting
    const pageRes = await request("/api/applications?page=1&limit=1&sortBy=appliedAt&sortOrder=desc", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications supports pagination parameters (page, limit, totalPages)",
      pageRes.status === 200 &&
        pageRes.data?.data?.applications?.length === 1 &&
        pageRes.data?.data?.pagination?.totalPages === 2 &&
        pageRes.data?.data?.pagination?.total === 2,
      `Returned: ${pageRes.data?.data?.applications?.length}, Total: ${pageRes.data?.data?.pagination?.total}, TotalPages: ${pageRes.data?.data?.pagination?.totalPages}`
    );

    // =========================================================================
    // SECTION 3: Application Details & Ownership Protection
    // =========================================================================
    console.log("\n--- 3. Application Details & Cross-Company Protection ---");

    // 3.1 Recruiter A retrieves full details for App 1
    const getApp1Res = await request(`/api/applications/${app1._id}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications/:applicationId returns application details with populated candidate, job, and company",
      getApp1Res.status === 200 &&
        getApp1Res.data?.data?._id.toString() === app1._id.toString() &&
        getApp1Res.data?.data?.candidateId?.firstName === "Alice" &&
        getApp1Res.data?.data?.jobId?.title.includes("Senior Full Stack Architect") &&
        getApp1Res.data?.data?.companyId?.name.includes("Alpha Corp"),
      `Candidate: ${getApp1Res.data?.data?.candidateId?.firstName}, Job: ${getApp1Res.data?.data?.jobId?.title}`
    );

    // 3.2 Secure Resume Access
    const resumeUrl = getApp1Res.data?.data?.resume?.url;
    record(
      "Application details includes secure resume file metadata",
      Boolean(resumeUrl && resumeUrl.includes(".pdf") && getApp1Res.data?.data?.resume?.originalName),
      `Resume URL: ${resumeUrl}, Original Name: ${getApp1Res.data?.data?.resume?.originalName}`
    );

    // 3.3 Cross-company access attempt: Company B recruiter attempting to view Company A application returns 404
    const crossCompanyGetRes = await request(`/api/applications/${app1._id}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });
    record(
      "GET /api/applications/:applicationId rejects cross-company access with 404 Not Found",
      crossCompanyGetRes.status === 404,
      `Status: ${crossCompanyGetRes.status}, Message: ${crossCompanyGetRes.data?.message}`
    );

    // 3.4 Invalid application ID returns 400
    const invalidAppIdRes = await request("/api/applications/invalid-id-12345", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications/:applicationId rejects invalid ID with 400",
      invalidAppIdRes.status === 400,
      `Status: ${invalidAppIdRes.status}`
    );

    // 3.5 Nonexistent application ID returns 404
    const nonExistentId = new mongoose.Types.ObjectId();
    const nonExistentAppRes = await request(`/api/applications/${nonExistentId}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "GET /api/applications/:applicationId returns 404 for nonexistent application",
      nonExistentAppRes.status === 404,
      `Status: ${nonExistentAppRes.status}`
    );

    // =========================================================================
    // SECTION 4: Application Status Updates & Transition History
    // =========================================================================
    console.log("\n--- 4. Status Update API & Audit Trail ---");

    // 4.1 Update status from APPLIED to SHORTLISTED with transition note
    const updateStatusRes = await request(`/api/applications/${app1._id}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        status: "SHORTLISTED",
        note: "Candidate has strong architecture background. Advancing to phone screen.",
      },
    });

    record(
      "PATCH /api/applications/:applicationId/status successfully updates status to SHORTLISTED",
      updateStatusRes.status === 200 && updateStatusRes.data?.data?.applicationStatus === "SHORTLISTED",
      `Status: ${updateStatusRes.status}, New Status: ${updateStatusRes.data?.data?.applicationStatus}`
    );

    // 4.2 Verify status transition was logged in statusHistory
    const dbAppAfterStatus = await Application.findById(app1._id);
    const lastHistory = dbAppAfterStatus.statusHistory[dbAppAfterStatus.statusHistory.length - 1];
    const historyRecorded =
      lastHistory &&
      lastHistory.fromStatus === "APPLIED" &&
      lastHistory.toStatus === "SHORTLISTED" &&
      lastHistory.changedByName.includes("Rachel") &&
      lastHistory.note.includes("strong architecture");

    record(
      "Status transition creates audit entry in statusHistory with fromStatus, toStatus, changedByName, and note",
      Boolean(historyRecorded),
      `History from: ${lastHistory?.fromStatus} -> ${lastHistory?.toStatus}, by: ${lastHistory?.changedByName}`
    );

    // 4.3 Protected fields cannot be modified
    const protectedFieldAttemptRes = await request(`/api/applications/${app1._id}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        status: "INTERVIEW_SCHEDULED",
        candidateId: candidateB._id.toString(), // Tamper candidate
        companyId: companyB._id.toString(),     // Tamper company
        jobId: jobA2._id.toString(),            // Tamper job
      },
    });

    const dbAppAfterTamper = await Application.findById(app1._id);
    const candidateProtected = dbAppAfterTamper.candidateId.toString() === candidateA._id.toString();
    const companyProtected = dbAppAfterTamper.companyId.toString() === companyA._id.toString();
    const jobProtected = dbAppAfterTamper.jobId.toString() === jobA1._id.toString();

    record(
      "PATCH /api/applications/:applicationId/status prevents tampering with protected fields (candidateId, companyId, jobId remain intact)",
      protectedFieldAttemptRes.status === 200 && candidateProtected && companyProtected && jobProtected,
      `candidateId match: ${candidateProtected}, companyId match: ${companyProtected}, jobId match: ${jobProtected}`
    );

    // 4.4 Reject invalid status value with 400
    const invalidStatusRes = await request(`/api/applications/${app1._id}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { status: "BOGUS_STATUS" },
    });
    record(
      "PATCH /api/applications/:applicationId/status rejects invalid status value with 400",
      invalidStatusRes.status === 400,
      `Status: ${invalidStatusRes.status}`
    );

    // 4.5 Cross-company status update rejected with 404
    const crossCompanyStatusRes = await request(`/api/applications/${app1._id}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      body: { status: "REJECTED" },
    });
    record(
      "PATCH /api/applications/:applicationId/status rejects cross-company update with 404",
      crossCompanyStatusRes.status === 404,
      `Status: ${crossCompanyStatusRes.status}`
    );

    // 4.6 Candidate role attempting status update rejected with 403
    const candidateStatusRes = await request(`/api/applications/${app1._id}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: { status: "HIRED" },
    });
    record(
      "PATCH /api/applications/:applicationId/status rejects CANDIDATE role with 403 Forbidden",
      candidateStatusRes.status === 403,
      `Status: ${candidateStatusRes.status}`
    );

    // =========================================================================
    // SECTION 5: Internal Notes API & Collaboration
    // =========================================================================
    console.log("\n--- 5. Recruiter Internal Notes API ---");

    // 5.1 Add/Update internal notes
    const updateNotesRes = await request(`/api/applications/${app1._id}/notes`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        notes: "Completed initial 30-min recruiter screen. Candidate answered system design questions well.",
      },
    });

    const noteReturned = updateNotesRes.data?.data?.internalNotes;
    const notesArray = updateNotesRes.data?.data?.notes || [];
    const latestNote = notesArray[notesArray.length - 1];

    record(
      "PATCH /api/applications/:applicationId/notes successfully updates internal notes and appends to journal",
      updateNotesRes.status === 200 &&
        noteReturned?.includes("Completed initial 30-min") &&
        latestNote?.content?.includes("answered system design"),
      `InternalNotes: ${noteReturned?.slice(0, 40)}..., Journal count: ${notesArray.length}`
    );

    // 5.2 Company Admin can also view and edit internal notes
    const adminNotesRes = await request(`/api/applications/${app1._id}/notes`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAdminA}` },
      body: {
        notes: "Approved for final executive interview round.",
      },
    });
    record(
      "PATCH /api/applications/:applicationId/notes allows COMPANY_ADMIN to update notes",
      adminNotesRes.status === 200 && adminNotesRes.data?.data?.internalNotes?.includes("Approved for final"),
      `Admin Notes update status: ${adminNotesRes.status}`
    );

    // 5.3 Reject missing notes content with 400
    const missingNotesRes = await request(`/api/applications/${app1._id}/notes`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {},
    });
    record(
      "PATCH /api/applications/:applicationId/notes rejects missing notes body with 400",
      missingNotesRes.status === 400,
      `Status: ${missingNotesRes.status}`
    );

    // 5.4 Cross-company note update rejected with 404
    const crossCompanyNotesRes = await request(`/api/applications/${app1._id}/notes`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      body: { notes: "Sneaky competitor note" },
    });
    record(
      "PATCH /api/applications/:applicationId/notes rejects cross-company notes update with 404",
      crossCompanyNotesRes.status === 404,
      `Status: ${crossCompanyNotesRes.status}`
    );

    // 5.5 Candidate role attempting notes update rejected with 403
    const candidateNotesRes = await request(`/api/applications/${app1._id}/notes`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
      body: { notes: "Candidate attempting to tamper internal notes" },
    });
    record(
      "PATCH /api/applications/:applicationId/notes rejects CANDIDATE role with 403 Forbidden",
      candidateNotesRes.status === 403,
      `Status: ${candidateNotesRes.status}`
    );

  } catch (err) {
    console.error("Unhandled test execution error:", err);
    record("Execution Completed Without Unhandled Exception", false, err.message);
  } finally {
    console.log("\n--- Cleaning up test fixtures ---");
    // 1. Delete created applications
    if (createdAppIds.length > 0) {
      await Application.deleteMany({ _id: { $in: createdAppIds } });
      console.log(`Deleted ${createdAppIds.length} test applications.`);
    }

    // 2. Delete created jobs
    if (createdJobIds.length > 0) {
      await Job.deleteMany({ _id: { $in: createdJobIds } });
      console.log(`Deleted ${createdJobIds.length} test jobs.`);
    }

    // 3. Delete category
    if (categoryA?._id) {
      await JobCategory.deleteOne({ _id: categoryA._id });
      console.log("Deleted test category.");
    }

    // 4. Delete users
    const userIds = [adminA?._id, recruiterA?._id, candidateA?._id, candidateB?._id, adminB?._id, recruiterB?._id].filter(Boolean);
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

    // 6. Close server & mongoose connection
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
