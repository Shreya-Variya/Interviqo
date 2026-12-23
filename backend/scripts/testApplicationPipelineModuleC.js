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
  console.log("  DAY 5 — MODULE C: APPLICATION STATUS & RECRUITMENT PIPELINE     ");
  console.log("==================================================================\n");

  const ts = Date.now();
  const testPrefix = `test_pipeline_${ts}`;

  let companyA, companyB;
  let adminA, recruiterA, recruiterB, candidateA, candidateB;
  let tokenAdminA, tokenRecruiterA, tokenRecruiterB, tokenCandidateA, tokenCandidateB;
  let categoryA;
  const createdJobIds = [];
  const createdAppIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Pipeline Module C tests.");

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

    // 3. Create Companies
    companyA = await Company.create({
      name: `Pipeline Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software Engineering",
      location: "San Francisco, CA",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `Pipeline Beta Corp ${ts}`,
      email: `${testPrefix}_comp_b@beta.com`,
      status: "ACTIVE",
      industry: "Fintech",
      location: "New York, NY",
      companySize: "11-50",
    });

    // 4. Create Category
    categoryA = await JobCategory.create({
      name: `Pipeline Category ${ts}`,
      slug: `pipeline-category-${ts}`,
      isActive: true,
    });

    // 5. Create Users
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
      firstName: "Rita",
      lastName: "Recruiter",
      email: `${testPrefix}_recruiter_a@alpha.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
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
      lastName: "Candidate",
      email: `${testPrefix}_candidate_a@test.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
      isActive: true,
      isEmailVerified: true,
    });

    candidateB = await User.create({
      firstName: "Bob",
      lastName: "Applicant",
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
    tokenRecruiterB = createAuthToken(recruiterB);
    tokenCandidateA = createAuthToken(candidateA);
    tokenCandidateB = createAuthToken(candidateB);

    // 6. Create Jobs
    const jobA1 = await Job.create({
      title: `Staff Backend Engineer ${ts}`,
      department: "Engineering",
      description: "Design high throughput microservices.",
      responsibilities: "Scale services and mentor developers.",
      requirements: "5+ years Node.js.",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      experienceMin: 5,
      salaryMin: 150000,
      salaryMax: 190000,
      salaryCurrency: "USD",
      requiredSkills: ["Node.js", "MongoDB", "Express"],
      companyId: companyA._id,
      categoryId: categoryA._id,
      createdBy: recruiterA._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobA1._id);

    const jobA2 = await Job.create({
      title: `Frontend Architect ${ts}`,
      department: "Engineering",
      description: "Lead frontend design system.",
      responsibilities: "Build accessible UI components.",
      requirements: "5+ years React.",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      location: "San Francisco, CA",
      experienceMin: 5,
      salaryMin: 140000,
      salaryMax: 180000,
      salaryCurrency: "USD",
      requiredSkills: ["React", "TypeScript"],
      companyId: companyA._id,
      categoryId: categoryA._id,
      createdBy: recruiterA._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobA2._id);

    const jobB1 = await Job.create({
      title: `Fintech Security Specialist ${ts}`,
      department: "Security",
      description: "Audit financial pipelines.",
      responsibilities: "Maintain PCI DSS compliance.",
      requirements: "CISSP certified.",
      employmentType: "FULL_TIME",
      workplaceType: "ONSITE",
      location: "New York, NY",
      experienceMin: 4,
      salaryMin: 130000,
      salaryMax: 170000,
      salaryCurrency: "USD",
      requiredSkills: ["Security", "PCI-DSS"],
      companyId: companyB._id,
      categoryId: categoryA._id,
      createdBy: recruiterB._id,
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdJobIds.push(jobB1._id);

    // 7. Create Initial Applications
    // App 1: Candidate A applying to Job A1 (Will test sequential advance flow)
    const app1 = await Application.create({
      jobId: jobA1._id,
      companyId: companyA._id,
      candidateId: candidateA._id,
      resume: {
        url: "/uploads/resumes/sample1.pdf",
        originalName: "alice_resume.pdf",
        mimeType: "application/pdf",
        size: 1048576,
      },
      coverLetter: "Excited to apply for Staff Backend Engineer role.",
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "APPLIED",
          changedBy: candidateA._id,
          changedAt: new Date(),
          notes: "Application submitted by candidate",
        },
      ],
    });
    createdAppIds.push(app1._id);

    // App 2: Candidate B applying to Job A1 (Will test rejection flow)
    const app2 = await Application.create({
      jobId: jobA1._id,
      companyId: companyA._id,
      candidateId: candidateB._id,
      resume: {
        url: "/uploads/resumes/sample2.pdf",
        originalName: "bob_resume.pdf",
        mimeType: "application/pdf",
        size: 1048576,
      },
      coverLetter: "Experienced applicant ready for new challenges.",
      applicationStatus: "UNDER_REVIEW",
      appliedAt: new Date(),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "APPLIED",
          changedBy: candidateB._id,
          changedAt: new Date(),
          notes: "Application submitted",
        },
        {
          fromStatus: "APPLIED",
          toStatus: "UNDER_REVIEW",
          changedBy: recruiterA._id,
          changedAt: new Date(),
          notes: "Moved to review by recruiter",
        },
      ],
    });
    createdAppIds.push(app2._id);

    // App 3: Candidate A applying to Job A2 (Will test candidate withdrawal flow)
    const app3 = await Application.create({
      jobId: jobA2._id,
      companyId: companyA._id,
      candidateId: candidateA._id,
      resume: {
        url: "/uploads/resumes/sample3.pdf",
        originalName: "alice_fe_resume.pdf",
        mimeType: "application/pdf",
        size: 1048576,
      },
      coverLetter: "Frontend passion.",
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "APPLIED",
          changedBy: candidateA._id,
          changedAt: new Date(),
          notes: "Application submitted",
        },
      ],
    });
    createdAppIds.push(app3._id);

    // App 4: Candidate B applying to Job B1 (Company B application)
    const app4 = await Application.create({
      jobId: jobB1._id,
      companyId: companyB._id,
      candidateId: candidateB._id,
      resume: {
        url: "/uploads/resumes/sample4.pdf",
        originalName: "bob_sec_resume.pdf",
        mimeType: "application/pdf",
        size: 1048576,
      },
      coverLetter: "Cybersecurity application.",
      applicationStatus: "APPLIED",
      appliedAt: new Date(),
      statusHistory: [
        {
          fromStatus: "APPLIED",
          toStatus: "APPLIED",
          changedBy: candidateB._id,
          changedAt: new Date(),
          notes: "Submitted to Company B",
        },
      ],
    });
    createdAppIds.push(app4._id);

    console.log("Test entities created. Starting test assertions...\n");

    // =================================================================
    // TEST SUITE 1: SEQUENTIAL STAGE ADVANCE (POST /api/applications/:id/advance)
    // =================================================================
    console.log("--- 1. Sequential Stage Advance ---");

    // 1.1 Advance APPLIED -> UNDER_REVIEW
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { notes: "Screening candidate profile" },
      });
      const lastHistory = res.data?.data?.statusHistory?.[res.data?.data?.statusHistory?.length - 1];
      record(
        "Advance Stage: APPLIED -> UNDER_REVIEW",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.applicationStatus === "UNDER_REVIEW" &&
          lastHistory?.fromStatus === "APPLIED" &&
          lastHistory?.toStatus === "UNDER_REVIEW",
        `status=${res.status}, newStatus=${res.data?.data?.applicationStatus}`
      );
    }

    // 1.2 Advance UNDER_REVIEW -> SHORTLISTED
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { notes: "Strong technical background, shortlisting" },
      });
      const lastHistory = res.data?.data?.statusHistory?.[res.data?.data?.statusHistory?.length - 1];
      record(
        "Advance Stage: UNDER_REVIEW -> SHORTLISTED",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.applicationStatus === "SHORTLISTED" &&
          lastHistory?.fromStatus === "UNDER_REVIEW" &&
          lastHistory?.toStatus === "SHORTLISTED",
        `status=${res.status}, newStatus=${res.data?.data?.applicationStatus}`
      );
    }

    // 1.3 Advance SHORTLISTED -> INTERVIEW
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { notes: "Invited to system design round" },
      });
      const lastHistory = res.data?.data?.statusHistory?.[res.data?.data?.statusHistory?.length - 1];
      record(
        "Advance Stage: SHORTLISTED -> INTERVIEW",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.applicationStatus === "INTERVIEW" &&
          lastHistory?.fromStatus === "SHORTLISTED" &&
          lastHistory?.toStatus === "INTERVIEW",
        `status=${res.status}, newStatus=${res.data?.data?.applicationStatus}`
      );
    }

    // 1.4 Advance INTERVIEW -> SELECTED
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { notes: "Excellent performance, final offer extended" },
      });
      const lastHistory = res.data?.data?.statusHistory?.[res.data?.data?.statusHistory?.length - 1];
      record(
        "Advance Stage: INTERVIEW -> SELECTED",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.applicationStatus === "SELECTED" &&
          lastHistory?.fromStatus === "INTERVIEW" &&
          lastHistory?.toStatus === "SELECTED",
        `status=${res.status}, newStatus=${res.data?.data?.applicationStatus}`
      );
    }

    // 1.5 Advance SELECTED -> Fail (Already in terminal/selected stage)
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Advance Stage: SELECTED -> Reject advance (already at final stage)",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // =================================================================
    // TEST SUITE 2: REJECTION WORKFLOW (POST /api/applications/:id/reject)
    // =================================================================
    console.log("\n--- 2. Rejection Workflow ---");

    // 2.1 Reject application from UNDER_REVIEW with reason
    {
      const res = await request(`/api/applications/${app2._id}/reject`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { reason: "Does not meet minimum 5 years experience requirement" },
      });
      const lastHistory = res.data?.data?.statusHistory?.[res.data?.data?.statusHistory?.length - 1];
      record(
        "Reject Application: UNDER_REVIEW -> REJECTED with reason",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.applicationStatus === "REJECTED" &&
          lastHistory?.fromStatus === "UNDER_REVIEW" &&
          lastHistory?.toStatus === "REJECTED" &&
          lastHistory?.note?.includes("Does not meet minimum"),
        `status=${res.status}, newStatus=${res.data?.data?.applicationStatus}`
      );
    }

    // 2.2 Reject already rejected application -> Fail (400)
    {
      const res = await request(`/api/applications/${app2._id}/reject`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { reason: "Attempting duplicate rejection" },
      });
      record(
        "Reject Application: Already REJECTED -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 2.3 Advance rejected application -> Fail (400)
    {
      const res = await request(`/api/applications/${app2._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Advance Stage: Rejected application cannot be advanced -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // =================================================================
    // TEST SUITE 3: STATUS TRANSITION RULES & VALIDATION (PATCH /:id/status)
    // =================================================================
    console.log("\n--- 3. Direct Status Update & Transition Matrix ---");

    // 3.1 Invalid transition: REJECTED -> APPLIED -> Fail (400)
    {
      const res = await request(`/api/applications/${app2._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { status: "APPLIED", notes: "Attempting illegal rollback" },
      });
      record(
        "Status Update: REJECTED -> APPLIED blocked by transition matrix -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 3.2 Duplicate status update: REJECTED -> REJECTED -> Fail (400)
    {
      const res = await request(`/api/applications/${app2._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { status: "REJECTED" },
      });
      record(
        "Status Update: Transition to identical status blocked -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 3.3 Invalid enum status -> Fail (400)
    {
      const res = await request(`/api/applications/${app1._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { status: "SUPER_HIRED" },
      });
      record(
        "Status Update: Unknown status enum blocked by validator -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // =================================================================
    // TEST SUITE 4: CANDIDATE WITHDRAWAL & IMMUTABILITY
    // =================================================================
    console.log("\n--- 4. Candidate Withdrawal & Immutability ---");

    // 4.1 Candidate A withdraws their own application (App 3)
    {
      const res = await request(`/api/candidate/applications/${app3._id}/withdraw`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { reason: "Accepted an offer at another company" },
      });
      record(
        "Candidate Withdraw: Candidate withdraws their own application -> 200 WITHDRAWN",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.applicationStatus === "WITHDRAWN",
        `status=${res.status}, newStatus=${res.data?.data?.applicationStatus}`
      );
    }

    // 4.2 Candidate attempts to withdraw already withdrawn application -> 400
    {
      const res = await request(`/api/candidate/applications/${app3._id}/withdraw`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { reason: "Duplicate withdrawal attempt" },
      });
      record(
        "Candidate Withdraw: Already WITHDRAWN -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 4.3 Candidate attempts to withdraw a REJECTED application -> 400
    {
      const res = await request(`/api/candidate/applications/${app2._id}/withdraw`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateB}` },
        body: { reason: "Trying to withdraw rejected" },
      });
      record(
        "Candidate Withdraw: Cannot withdraw REJECTED application -> Returns 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 4.4 Candidate B attempts to withdraw Candidate A's application -> 404
    {
      const res = await request(`/api/candidate/applications/${app1._id}/withdraw`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateB}` },
      });
      record(
        "Candidate Withdraw: Non-owner candidate withdrawal attempt -> Returns 404",
        res.status === 404 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // 4.5 Recruiter attempts to ADVANCE a withdrawn application -> 400
    {
      const res = await request(`/api/applications/${app3._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Withdrawn Immutability: Recruiter cannot advance withdrawn application -> Returns 400",
        res.status === 400 &&
          res.data?.success === false &&
          res.data?.message?.toLowerCase().includes("withdrawn"),
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 4.6 Recruiter attempts to REJECT a withdrawn application -> 400
    {
      const res = await request(`/api/applications/${app3._id}/reject`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { reason: "Rejecting withdrawn" },
      });
      record(
        "Withdrawn Immutability: Recruiter cannot reject withdrawn application -> Returns 400",
        res.status === 400 &&
          res.data?.success === false &&
          res.data?.message?.toLowerCase().includes("withdrawn"),
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 4.7 Recruiter attempts to PATCH status of a withdrawn application -> 400
    {
      const res = await request(`/api/applications/${app3._id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { status: "SHORTLISTED" },
      });
      record(
        "Withdrawn Immutability: Recruiter cannot update status of withdrawn application -> Returns 400",
        res.status === 400 &&
          res.data?.success === false &&
          res.data?.message?.toLowerCase().includes("withdrawn"),
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // =================================================================
    // TEST SUITE 5: STATUS HISTORY AUDIT LOG (GET /:id/history)
    // =================================================================
    console.log("\n--- 5. Status History Audit Trail ---");

    {
      const res = await request(`/api/applications/${app1._id}/history`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const history = res.data?.data?.statusHistory || [];
      const hasTransitions =
        history.length >= 4 &&
        history.some((h) => h.toStatus === "UNDER_REVIEW") &&
        history.some((h) => h.toStatus === "SHORTLISTED") &&
        history.some((h) => h.toStatus === "INTERVIEW") &&
        history.some((h) => h.toStatus === "SELECTED");

      const hasAuthorPopulated = history.some(
        (h) => h.changedBy && (h.changedBy.firstName === "Rita" || h.changedByName === "Rita Recruiter")
      );

      record(
        "Status History: Full audit trail returned with populated user info",
        res.status === 200 && res.data?.success === true && hasTransitions && hasAuthorPopulated,
        `status=${res.status}, historyCount=${history.length}, authorPopulated=${hasAuthorPopulated}`
      );
    }

    // =================================================================
    // TEST SUITE 6: PIPELINE ANALYTICS (GET /api/applications/pipeline)
    // =================================================================
    console.log("\n--- 6. Pipeline Analytics & Funnel Statistics ---");

    // 6.1 Company A Pipeline Stats (Total Company Overview)
    {
      const res = await request(`/api/applications/pipeline`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const data = res.data?.data;
      const stages = data?.stages || {};
      const rates = data?.conversionRates || {};

      record(
        "Pipeline Analytics: Aggregated stage counts & conversion rates",
        res.status === 200 &&
          res.data?.success === true &&
          typeof stages.APPLIED === "number" &&
          typeof stages.SELECTED === "number" &&
          typeof stages.REJECTED === "number" &&
          typeof stages.WITHDRAWN === "number" &&
          rates.appliedToReview !== undefined &&
          rates.overallSelectedRate !== undefined,
        `status=${res.status}, applied=${stages.APPLIED}, selected=${stages.SELECTED}, rejected=${stages.REJECTED}, withdrawn=${stages.WITHDRAWN}`
      );
    }

    // 6.2 Pipeline Stats filtered by Job
    {
      const res = await request(`/api/applications/pipeline?jobId=${jobA1._id}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const data = res.data?.data;
      record(
        "Pipeline Analytics: Scoped to specific jobId",
        res.status === 200 &&
          res.data?.success === true &&
          data.total === 2, // App 1 and App 2
        `status=${res.status}, totalForJobA1=${data?.total}`
      );
    }

    // =================================================================
    // TEST SUITE 7: ROLE & CROSS-COMPANY AUTHORIZATION BOUNDARIES
    // =================================================================
    console.log("\n--- 7. Security & Authorization Boundaries ---");

    // 7.1 Candidate blocked from accessing pipeline stats -> 403
    {
      const res = await request(`/api/applications/pipeline`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "Access Control: Candidate blocked from pipeline analytics -> Returns 403",
        res.status === 403,
        `status=${res.status}`
      );
    }

    // 7.2 Candidate blocked from advancing application -> 403
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "Access Control: Candidate blocked from stage advancement -> Returns 403",
        res.status === 403,
        `status=${res.status}`
      );
    }

    // 7.3 Unauthenticated access blocked -> 401
    {
      const res = await request(`/api/applications/pipeline`);
      record(
        "Access Control: Unauthenticated request blocked -> Returns 401",
        res.status === 401,
        `status=${res.status}`
      );
    }

    // 7.4 Cross-Company Recruiter B blocked from advancing Company A application -> 404
    {
      const res = await request(`/api/applications/${app1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      });
      record(
        "Access Control: Cross-company recruiter blocked from advancing -> Returns 404",
        res.status === 404,
        `status=${res.status}`
      );
    }

    // 7.5 Cross-Company Recruiter B blocked from rejecting Company A application -> 404
    {
      const res = await request(`/api/applications/${app1._id}/reject`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterB}` },
        body: { reason: "Unauthorized reject attempt" },
      });
      record(
        "Access Control: Cross-company recruiter blocked from rejecting -> Returns 404",
        res.status === 404,
        `status=${res.status}`
      );
    }

    // 7.6 Cross-Company Recruiter B blocked from viewing Company A application history -> 404
    {
      const res = await request(`/api/applications/${app1._id}/history`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      });
      record(
        "Access Control: Cross-company recruiter blocked from reading history -> Returns 404",
        res.status === 404,
        `status=${res.status}`
      );
    }

    // =================================================================
    // SUMMARY
    // =================================================================
    console.log("\n==================================================================");
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;
    console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passed} | FAILED: ${failed}`);
    console.log("==================================================================\n");

    if (failed > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error("Test execution failed with unhandled exception:", err);
    process.exitCode = 1;
  } finally {
    // Clean up created entities
    console.log("Cleaning up test records from database...");
    try {
      if (createdAppIds.length > 0) {
        await Application.deleteMany({ _id: { $in: createdAppIds } });
      }
      if (createdJobIds.length > 0) {
        await Job.deleteMany({ _id: { $in: createdJobIds } });
      }
      if (categoryA) {
        await JobCategory.deleteOne({ _id: categoryA._id });
      }
      await User.deleteMany({ email: { $regex: `^${testPrefix}` } });
      if (companyA) await Company.deleteOne({ _id: companyA._id });
      if (companyB) await Company.deleteOne({ _id: companyB._id });
      console.log("Cleanup complete.");
    } catch (cleanErr) {
      console.error("Cleanup error:", cleanErr);
    }

    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

run();
