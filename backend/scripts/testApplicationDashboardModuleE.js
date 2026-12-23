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
    ...(options.headers || {}),
  };

  if (!headers["Content-Type"] && options.body) {
    headers["Content-Type"] = "application/json";
  }

  const fetchOptions = {
    method: options.method || "GET",
    headers,
  };

  if (options.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, fetchOptions);
  let data = null;
  const contentType = res.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      data = await res.json();
    } catch (_) {}
  } else {
    try {
      data = await res.text();
    } catch (_) {}
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
    contentType,
  };
}

async function run() {
  console.log("\n==================================================================");
  console.log("  DAY 5 — MODULE E: APPLICATION DASHBOARD & ANALYTICS INTEGRATION ");
  console.log("==================================================================\n");

  const createdCompanyIds = [];
  const createdUserIds = [];
  const createdJobIds = [];
  const createdAppIds = [];
  const createdCatIds = [];

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/interviqo");
    }

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const timestamp = Date.now();
    const hashedPassword = await hashPassword("ValidPassword123!");

    // 1. Create Test Category
    const category = await JobCategory.create({
      name: `Dashboard-Cat-${timestamp}`,
      slug: `dashboard-cat-${timestamp}`,
      isActive: true,
    });
    createdCatIds.push(category._id);

    // 2. Create Companies A & B
    const companyA = await Company.create({
      name: `Analytics-Co-A-${timestamp}`,
      email: `company-a-${timestamp}@analytics.test`,
      status: "ACTIVE",
    });
    createdCompanyIds.push(companyA._id);

    const companyB = await Company.create({
      name: `Analytics-Co-B-${timestamp}`,
      email: `company-b-${timestamp}@analytics.test`,
      status: "ACTIVE",
    });
    createdCompanyIds.push(companyB._id);

    const createAuthToken = (u) =>
      generateAccessToken({
        userId: u._id.toString(),
        role: u.role,
        companyId: u.companyId ? u.companyId.toString() : null,
      });

    // 3. Create Users
    // Admin A
    const adminA = await User.create({
      firstName: "AdminA",
      lastName: "User",
      email: `admin-a-${timestamp}@analytics.test`,
      password: hashedPassword,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(adminA._id);
    const tokenAdminA = createAuthToken(adminA);

    // Recruiter A
    const recruiterA = await User.create({
      firstName: "RecruiterA",
      lastName: "User",
      email: `recruiter-a-${timestamp}@analytics.test`,
      password: hashedPassword,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(recruiterA._id);
    const tokenRecruiterA = createAuthToken(recruiterA);

    // Admin B
    const adminB = await User.create({
      firstName: "AdminB",
      lastName: "User",
      email: `admin-b-${timestamp}@analytics.test`,
      password: hashedPassword,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(adminB._id);
    const tokenAdminB = createAuthToken(adminB);

    // Recruiter B
    const recruiterB = await User.create({
      firstName: "RecruiterB",
      lastName: "User",
      email: `recruiter-b-${timestamp}@analytics.test`,
      password: hashedPassword,
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(recruiterB._id);
    const tokenRecruiterB = createAuthToken(recruiterB);

    // Candidate 1 (Alice)
    const candidate1 = await User.create({
      firstName: "Alice",
      lastName: "Candidate",
      email: `alice-${timestamp}@candidates.test`,
      password: hashedPassword,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
      resume: {
        fileUrl: "/uploads/resumes/alice.pdf",
        fileName: "alice.pdf",
        fileSize: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(),
      },
    });
    createdUserIds.push(candidate1._id);
    const tokenCandidate1 = createAuthToken(candidate1);

    // Candidate 2 (Bob)
    const candidate2 = await User.create({
      firstName: "Bob",
      lastName: "Candidate",
      email: `bob-${timestamp}@candidates.test`,
      password: hashedPassword,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
      resume: {
        fileUrl: "/uploads/resumes/bob.pdf",
        fileName: "bob.pdf",
        fileSize: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(),
      },
    });
    createdUserIds.push(candidate2._id);
    const tokenCandidate2 = createAuthToken(candidate2);

    // Candidate 3 (Charlie)
    const candidate3 = await User.create({
      firstName: "Charlie",
      lastName: "Candidate",
      email: `charlie-${timestamp}@candidates.test`,
      password: hashedPassword,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    createdUserIds.push(candidate3._id);

    // 4. Create Jobs
    const jobA1 = await Job.create({
      title: "Senior Backend Engineer",
      slug: `sr-backend-${timestamp}`,
      description: "Node.js and MongoDB backend specialist.",
      companyId: companyA._id,
      createdBy: recruiterA._id,
      category: category._id,
      department: "Engineering",
      workplaceType: "REMOTE",
      employmentType: "FULL_TIME",
      experienceMin: 4,
      experienceMax: 8,
      status: "PUBLISHED",
      publishedAt: new Date(Date.now() - 3600000 * 24),
    });
    createdJobIds.push(jobA1._id);

    const jobA2 = await Job.create({
      title: "Full Stack React Developer",
      slug: `full-stack-${timestamp}`,
      description: "Vite React and Node developer.",
      companyId: companyA._id,
      createdBy: recruiterA._id,
      category: category._id,
      department: "Product",
      workplaceType: "HYBRID",
      employmentType: "FULL_TIME",
      experienceMin: 2,
      experienceMax: 5,
      status: "PUBLISHED",
      publishedAt: new Date(Date.now() - 3600000 * 12),
    });
    createdJobIds.push(jobA2._id);

    const jobB1 = await Job.create({
      title: "DevOps Engineer",
      slug: `devops-${timestamp}`,
      description: "AWS and Kubernetes engineer.",
      companyId: companyB._id,
      createdBy: recruiterB._id,
      category: category._id,
      department: "Infrastructure",
      workplaceType: "REMOTE",
      employmentType: "FULL_TIME",
      experienceMin: 3,
      experienceMax: 6,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobB1._id);

    // 5. Create Applications
    // App 1: Job A1, Alice -> SELECTED
    const app1 = await Application.create({
      jobId: jobA1._id,
      companyId: companyA._id,
      candidateId: candidate1._id,
      resume: {
        url: "/uploads/resumes/alice.pdf",
        originalName: "alice.pdf",
        size: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(Date.now() - 3600000 * 10),
      },
      applicationStatus: "SELECTED",
      appliedAt: new Date(Date.now() - 3600000 * 10),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 8),
          note: "Strong resume",
        },
        {
          fromStatus: "UNDER_REVIEW",
          toStatus: "SHORTLISTED",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 6),
          note: "Top candidate",
        },
        {
          fromStatus: "SHORTLISTED",
          toStatus: "INTERVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 4),
          note: "Invited to live round",
        },
        {
          fromStatus: "INTERVIEW",
          toStatus: "SELECTED",
          changedBy: adminA._id,
          changedAt: new Date(Date.now() - 3600000 * 2),
          note: "Offer accepted",
        },
      ],
    });
    createdAppIds.push(app1._id);

    // App 2: Job A1, Bob -> INTERVIEW
    const app2 = await Application.create({
      jobId: jobA1._id,
      companyId: companyA._id,
      candidateId: candidate2._id,
      resume: {
        url: "/uploads/resumes/bob.pdf",
        originalName: "bob.pdf",
        size: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(Date.now() - 3600000 * 8),
      },
      applicationStatus: "INTERVIEW",
      appliedAt: new Date(Date.now() - 3600000 * 8),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 5),
          note: "Reviewing credentials",
        },
        {
          fromStatus: "UNDER_REVIEW",
          toStatus: "SHORTLISTED",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 3),
          note: "Shortlisted",
        },
        {
          fromStatus: "SHORTLISTED",
          toStatus: "INTERVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 1),
          note: "Panel interview scheduled",
        },
      ],
    });
    createdAppIds.push(app2._id);

    // App 3: Job A1, Charlie -> REJECTED
    const app3 = await Application.create({
      jobId: jobA1._id,
      companyId: companyA._id,
      candidateId: candidate3._id,
      resume: {
        url: "/uploads/resumes/charlie.pdf",
        originalName: "charlie.pdf",
        size: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(Date.now() - 3600000 * 7),
      },
      applicationStatus: "REJECTED",
      appliedAt: new Date(Date.now() - 3600000 * 7),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 4),
          note: "Reviewing profile",
        },
        {
          fromStatus: "UNDER_REVIEW",
          toStatus: "REJECTED",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 2),
          note: "Experience requirements not met",
        },
      ],
    });
    createdAppIds.push(app3._id);

    // App 4: Job A2, Alice -> UNDER_REVIEW
    const app4 = await Application.create({
      jobId: jobA2._id,
      companyId: companyA._id,
      candidateId: candidate1._id,
      resume: {
        url: "/uploads/resumes/alice.pdf",
        originalName: "alice.pdf",
        size: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(Date.now() - 3600000 * 3),
      },
      applicationStatus: "UNDER_REVIEW",
      appliedAt: new Date(Date.now() - 3600000 * 3),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(Date.now() - 3600000 * 1),
          note: "Under hiring manager review",
        },
      ],
    });
    createdAppIds.push(app4._id);

    // App 5: Job A2, Bob -> APPLIED
    const app5 = await Application.create({
      jobId: jobA2._id,
      companyId: companyA._id,
      candidateId: candidate2._id,
      resume: {
        url: "/uploads/resumes/bob.pdf",
        originalName: "bob.pdf",
        size: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(Date.now() - 3600000 * 1),
      },
      applicationStatus: "APPLIED",
      appliedAt: new Date(Date.now() - 3600000 * 1),
      statusHistory: [],
    });
    createdAppIds.push(app5._id);

    // App 6: Job B1 (Company B), Alice -> APPLIED
    const app6 = await Application.create({
      jobId: jobB1._id,
      companyId: companyB._id,
      candidateId: candidate1._id,
      resume: {
        url: "/uploads/resumes/alice.pdf",
        originalName: "alice.pdf",
        size: 10240,
        mimeType: "application/pdf",
        uploadedAt: new Date(),
      },
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
      statusHistory: [],
    });
    createdAppIds.push(app6._id);

    // -------------------------------------------------------------------------
    // SECTION 1: Company Admin Applications Overview
    // -------------------------------------------------------------------------
    console.log("\n--- SECTION 1: Company Admin Applications Overview ---");

    const resAdminOverview = await request("/api/company-admin/applications/overview", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "Company Admin gets 200 OK for applications overview",
      resAdminOverview.status === 200 && resAdminOverview.data?.success === true,
      `Status: ${resAdminOverview.status}`
    );

    const adminStats = resAdminOverview.data?.data || {};

    record(
      "Overview correctly counts Company A total applications (5 applications)",
      adminStats.totalApplications === 5,
      `totalApplications: ${adminStats.totalApplications} (expected 5)`
    );

    record(
      "Overview correctly computes active pipeline count (3 active: APPLIED, UNDER_REVIEW, INTERVIEW)",
      adminStats.activeCount === 3,
      `activeCount: ${adminStats.activeCount} (expected 3)`
    );

    record(
      "Overview correctly categorizes stage counts",
      adminStats.stages?.applied === 1 &&
        adminStats.stages?.underReview === 1 &&
        adminStats.stages?.interview === 1 &&
        adminStats.stages?.selected === 1 &&
        adminStats.stages?.rejected === 1 &&
        adminStats.stages?.withdrawn === 0,
      `Stages: ${JSON.stringify(adminStats.stages)}`
    );

    record(
      "Overview includes calculated funnel conversion rates",
      typeof adminStats.conversionRates?.appliedToUnderReview === "number" &&
        typeof adminStats.conversionRates?.overallSelectedRate === "number",
      `Rates: ${JSON.stringify(adminStats.conversionRates)}`
    );

    record(
      "Overview includes jobWiseSummary with correct job count",
      Array.isArray(adminStats.jobWiseSummary) && adminStats.jobWiseSummary.length === 2,
      `Jobs in summary: ${adminStats.jobWiseSummary?.length}`
    );

    record(
      "Overview includes recentApplications list populated with candidate and job",
      Array.isArray(adminStats.recentApplications) &&
        adminStats.recentApplications.length === 5 &&
        adminStats.recentApplications[0].candidateId?.firstName !== undefined &&
        adminStats.recentApplications[0].jobId?.title !== undefined,
      `Recent apps count: ${adminStats.recentApplications?.length}`
    );

    // Filter by jobId on Company Admin overview
    const resFilteredOverview = await request(
      `/api/company-admin/applications/overview?jobId=${jobA1._id}`,
      {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      }
    );

    const filteredStats = resFilteredOverview.data?.data || {};
    record(
      "Company Admin overview supports filtering by jobId",
      resFilteredOverview.status === 200 && filteredStats.totalApplications === 3,
      `Filtered total: ${filteredStats.totalApplications} (expected 3 for Job A1)`
    );

    // -------------------------------------------------------------------------
    // SECTION 2: Recruiter Applications Overview
    // -------------------------------------------------------------------------
    console.log("\n--- SECTION 2: Recruiter Applications Overview ---");

    const resRecruiterOverview = await request("/api/recruiter/applications/overview", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    record(
      "Recruiter gets 200 OK for applications overview",
      resRecruiterOverview.status === 200 && resRecruiterOverview.data?.success === true,
      `Status: ${resRecruiterOverview.status}`
    );

    const recruiterStats = resRecruiterOverview.data?.data || {};

    record(
      "Recruiter overview correctly reflects company applications count (5 applications)",
      recruiterStats.totalApplications === 5,
      `totalApplications: ${recruiterStats.totalApplications} (expected 5)`
    );

    record(
      "Recruiter overview includes recruitment funnel stages",
      recruiterStats.stages?.interview === 1 && recruiterStats.stages?.selected === 1,
      `Stages: ${JSON.stringify(recruiterStats.stages)}`
    );

    record(
      "Recruiter overview supports query filtering by jobId",
      (
        await request(`/api/recruiter/applications/overview?jobId=${jobA2._id}`, {
          headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        })
      ).data?.data?.totalApplications === 2,
      `Job A2 total applications: 2`
    );

    // -------------------------------------------------------------------------
    // SECTION 3: Recent Applications Endpoint (/api/applications/recent)
    // -------------------------------------------------------------------------
    console.log("\n--- SECTION 3: Recent Applications Endpoint ---");

    const resRecentDefault = await request("/api/applications/recent", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });

    record(
      "Company Admin calls GET /api/applications/recent and gets 200 OK",
      resRecentDefault.status === 200 && resRecentDefault.data?.success === true,
      `Status: ${resRecentDefault.status}`
    );

    record(
      "Recent applications returns populated candidate and job documents",
      Array.isArray(resRecentDefault.data?.data?.applications) &&
        resRecentDefault.data?.data?.applications.length === 5,
      `Count: ${resRecentDefault.data?.data?.applications?.length}`
    );

    // Test with limit=2
    const resRecentLimit = await request("/api/applications/recent?limit=2", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    record(
      "Recruiter calls GET /api/applications/recent?limit=2 and respects limit",
      resRecentLimit.status === 200 &&
        resRecentLimit.data?.data?.applications?.length === 2 &&
        resRecentLimit.data?.data?.limit === 2,
      `Returned count: ${resRecentLimit.data?.data?.applications?.length}`
    );

    // Test with jobId filter
    const resRecentJobFilter = await request(`/api/applications/recent?jobId=${jobA2._id}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    record(
      "GET /api/applications/recent?jobId=... filters strictly to specified job",
      resRecentJobFilter.status === 200 &&
        resRecentJobFilter.data?.data?.applications?.length === 2 &&
        resRecentJobFilter.data?.data?.applications.every(
          (a) => a.jobId?._id?.toString() === jobA2._id.toString()
        ),
      `Job A2 applications count: ${resRecentJobFilter.data?.data?.applications?.length}`
    );

    // -------------------------------------------------------------------------
    // SECTION 4: Candidate Applications Overview & Status Timeline
    // -------------------------------------------------------------------------
    console.log("\n--- SECTION 4: Candidate Applications Overview & Status Timeline ---");

    const resCandidate1Overview = await request("/api/candidate/applications/overview", {
      headers: { Authorization: `Bearer ${tokenCandidate1}` },
    });

    record(
      "Candidate Alice gets 200 OK for applications overview",
      resCandidate1Overview.status === 200 && resCandidate1Overview.data?.success === true,
      `Status: ${resCandidate1Overview.status}`
    );

    const c1Stats = resCandidate1Overview.data?.data || {};

    record(
      "Candidate Alice has 3 total applications across all companies",
      c1Stats.totalApplications === 3,
      `totalApplications: ${c1Stats.totalApplications} (expected 3)`
    );

    record(
      "Candidate Alice has accurate stage counts (1 selected, 1 underReview, 1 applied)",
      c1Stats.stages?.selected === 1 &&
        c1Stats.stages?.underReview === 1 &&
        c1Stats.stages?.applied === 1,
      `Stages: ${JSON.stringify(c1Stats.stages)}`
    );

    record(
      "Candidate Alice recent applications are strictly her own",
      Array.isArray(c1Stats.recentApplications) &&
        c1Stats.recentApplications.length === 3 &&
        c1Stats.recentApplications.every(
          (a) => a.candidateId?.toString() === candidate1._id.toString()
        ),
      `Recent apps count: ${c1Stats.recentApplications?.length}`
    );

    record(
      "Candidate Alice receives full status transition audit timeline across applications",
      Array.isArray(c1Stats.timeline) && c1Stats.timeline.length === 5,
      `Timeline entries: ${c1Stats.timeline?.length} (expected 4 from App1 + 1 from App4)`
    );

    record(
      "Timeline entries contain transition details and remarks",
      c1Stats.timeline[0]?.toStatus !== undefined &&
        c1Stats.timeline[0]?.jobTitle !== undefined &&
        c1Stats.timeline[0]?.companyName !== undefined,
      `First timeline entry: ${JSON.stringify(c1Stats.timeline[0])}`
    );

    // Candidate 2 (Bob) overview
    const resCandidate2Overview = await request("/api/candidate/applications/overview", {
      headers: { Authorization: `Bearer ${tokenCandidate2}` },
    });

    const c2Stats = resCandidate2Overview.data?.data || {};

    record(
      "Candidate Bob has 2 total applications strictly isolated from Alice",
      c2Stats.totalApplications === 2 &&
        c2Stats.stages?.interview === 1 &&
        c2Stats.stages?.applied === 1,
      `totalApplications: ${c2Stats.totalApplications}, stages: ${JSON.stringify(c2Stats.stages)}`
    );

    // -------------------------------------------------------------------------
    // SECTION 5: Multi-Tenant Isolation
    // -------------------------------------------------------------------------
    console.log("\n--- SECTION 5: Multi-Tenant Isolation ---");

    const resAdminBOverview = await request("/api/company-admin/applications/overview", {
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });

    const adminBStats = resAdminBOverview.data?.data || {};

    record(
      "Company Admin B sees only Company B applications (1 application)",
      resAdminBOverview.status === 200 && adminBStats.totalApplications === 1,
      `totalApplications for Company B: ${adminBStats.totalApplications}`
    );

    const resRecruiterBOverview = await request("/api/recruiter/applications/overview", {
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });

    record(
      "Recruiter B sees only Company B applications (1 application)",
      resRecruiterBOverview.status === 200 &&
        resRecruiterBOverview.data?.data?.totalApplications === 1,
      `totalApplications for Recruiter B: ${resRecruiterBOverview.data?.data?.totalApplications}`
    );

    // Cross-company recent applications
    const resRecentB = await request("/api/applications/recent", {
      headers: { Authorization: `Bearer ${tokenAdminB}` },
    });

    record(
      "Company B recent applications does not contain any Company A applications",
      resRecentB.data?.data?.applications?.length === 1 &&
        resRecentB.data?.data?.applications[0].jobId?._id?.toString() === jobB1._id.toString(),
      `Company B applications returned: ${resRecentB.data?.data?.applications?.length}`
    );

    // -------------------------------------------------------------------------
    // SECTION 6: RBAC & Security Enforcement
    // -------------------------------------------------------------------------
    console.log("\n--- SECTION 6: RBAC & Security Enforcement ---");

    // Candidate blocked from company overview
    const resCandOnAdmin = await request("/api/company-admin/applications/overview", {
      headers: { Authorization: `Bearer ${tokenCandidate1}` },
    });
    record(
      "Candidate blocked from GET /api/company-admin/applications/overview (403)",
      resCandOnAdmin.status === 403,
      `Status: ${resCandOnAdmin.status}`
    );

    // Candidate blocked from recruiter overview
    const resCandOnRecruiter = await request("/api/recruiter/applications/overview", {
      headers: { Authorization: `Bearer ${tokenCandidate1}` },
    });
    record(
      "Candidate blocked from GET /api/recruiter/applications/overview (403)",
      resCandOnRecruiter.status === 403,
      `Status: ${resCandOnRecruiter.status}`
    );

    // Candidate blocked from company recent applications
    const resCandOnRecent = await request("/api/applications/recent", {
      headers: { Authorization: `Bearer ${tokenCandidate1}` },
    });
    record(
      "Candidate blocked from GET /api/applications/recent (403)",
      resCandOnRecent.status === 403,
      `Status: ${resCandOnRecent.status}`
    );

    // Recruiter blocked from candidate overview
    const resRecruiterOnCand = await request("/api/candidate/applications/overview", {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "Recruiter blocked from GET /api/candidate/applications/overview (403)",
      resRecruiterOnCand.status === 403,
      `Status: ${resRecruiterOnCand.status}`
    );

    // Company Admin blocked from candidate overview
    const resAdminOnCand = await request("/api/candidate/applications/overview", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "Company Admin blocked from GET /api/candidate/applications/overview (403)",
      resAdminOnCand.status === 403,
      `Status: ${resAdminOnCand.status}`
    );

    // Unauthenticated requests blocked
    const resUnauthAdmin = await request("/api/company-admin/applications/overview");
    record(
      "Unauthenticated blocked from /api/company-admin/applications/overview (401)",
      resUnauthAdmin.status === 401,
      `Status: ${resUnauthAdmin.status}`
    );

    const resUnauthRecruiter = await request("/api/recruiter/applications/overview");
    record(
      "Unauthenticated blocked from /api/recruiter/applications/overview (401)",
      resUnauthRecruiter.status === 401,
      `Status: ${resUnauthRecruiter.status}`
    );

    const resUnauthRecent = await request("/api/applications/recent");
    record(
      "Unauthenticated blocked from /api/applications/recent (401)",
      resUnauthRecent.status === 401,
      `Status: ${resUnauthRecent.status}`
    );

    const resUnauthCand = await request("/api/candidate/applications/overview");
    record(
      "Unauthenticated blocked from /api/candidate/applications/overview (401)",
      resUnauthCand.status === 401,
      `Status: ${resUnauthCand.status}`
    );
  } catch (err) {
    console.error("Test execution failed:", err);
    record("Suite Execution", false, err.message);
  } finally {
    console.log("\n--- Cleaning up test records ---");
    if (createdAppIds.length) {
      await Application.deleteMany({ _id: { $in: createdAppIds } });
    }
    if (createdJobIds.length) {
      await Job.deleteMany({ _id: { $in: createdJobIds } });
    }
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (createdCompanyIds.length) {
      await Company.deleteMany({ _id: { $in: createdCompanyIds } });
    }
    if (createdCatIds.length) {
      await JobCategory.deleteMany({ _id: { $in: createdCatIds } });
    }
    console.log("Cleanup completed.");

    if (server) {
      server.close();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }

    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;

    console.log("\n==================================================================");
    console.log(`  MODULE E TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${results.length})`);
    console.log("==================================================================\n");

    if (failedCount > 0) {
      process.exit(1);
    }
  }
}

run();
