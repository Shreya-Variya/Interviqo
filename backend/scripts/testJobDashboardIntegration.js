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
  console.log("   DAY 4 — MODULE E: JOB MANAGEMENT DASHBOARD INTEGRATION TESTS   ");
  console.log("==================================================================\n");

  const ts = Date.now();
  const testPrefix = `test_dash_${ts}`;

  let companyA, companyB;
  let adminA, recruiterA, candidateA, interviewerA, adminB, recruiterB;
  let tokenAdminA, tokenRecruiterA, tokenCandidateA, tokenInterviewerA, tokenAdminB, tokenRecruiterB;
  const createdJobIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Dashboard Integration testing.");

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
      name: `Dashboard Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `Dashboard Beta Corp ${ts}`,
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
      lastName: "Alpha",
      email: `${testPrefix}_cand@alpha.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    interviewerA = await User.create({
      firstName: "Interviewer",
      lastName: "Alpha",
      email: `${testPrefix}_int@alpha.com`,
      password: testPasswordHash,
      role: "INTERVIEWER",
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
      firstName: "Recruiter",
      lastName: "Beta",
      email: `${testPrefix}_recruiter_b@beta.com`,
      password: testPasswordHash,
      role: "RECRUITER",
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
    tokenInterviewerA = createAuthToken(interviewerA);
    tokenAdminB = createAuthToken(adminB);
    tokenRecruiterB = createAuthToken(recruiterB);

    // =========================================================================
    // SECTION 1: AUTHENTICATION & RBAC FOR OVERVIEW ENDPOINTS
    // =========================================================================
    console.log("--- Section 1: Authentication & RBAC for Overview Endpoints ---");

    // 1.1 Unauthenticated access to /api/company-admin/jobs/overview should return 401
    {
      const res = await request("/api/company-admin/jobs/overview");
      record("Unauthenticated request to company-admin overview returns 401", res.status === 401, `Status: ${res.status}`);
    }

    // 1.2 Unauthenticated access to /api/recruiter/jobs/overview should return 401
    {
      const res = await request("/api/recruiter/jobs/overview");
      record("Unauthenticated request to recruiter overview returns 401", res.status === 401, `Status: ${res.status}`);
    }

    // 1.3 Unauthenticated access to /api/jobs/overview should return 401
    {
      const res = await request("/api/jobs/overview");
      record("Unauthenticated request to shared jobs overview returns 401", res.status === 401, `Status: ${res.status}`);
    }

    // 1.4 CANDIDATE access to /api/company-admin/jobs/overview should return 403
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record("CANDIDATE access to company-admin jobs overview returns 403", res.status === 403, `Status: ${res.status}`);
    }

    // 1.5 INTERVIEWER access to /api/recruiter/jobs/overview should return 403
    {
      const res = await request("/api/recruiter/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      });
      record("INTERVIEWER access to recruiter jobs overview returns 403", res.status === 403, `Status: ${res.status}`);
    }

    // 1.6 RECRUITER access to /api/company-admin/jobs/overview should return 403
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record("RECRUITER access to company-admin jobs overview returns 403", res.status === 403, `Status: ${res.status}`);
    }

    // 1.7 COMPANY_ADMIN access to /api/recruiter/jobs/overview should return 403
    {
      const res = await request("/api/recruiter/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("COMPANY_ADMIN access to recruiter jobs overview returns 403", res.status === 403, `Status: ${res.status}`);
    }

    // =========================================================================
    // SECTION 2: INITIAL EMPTY STATE METRICS
    // =========================================================================
    console.log("\n--- Section 2: Initial Empty State Metrics ---");

    // 2.1 COMPANY_ADMIN receives clean zero counts
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass =
        res.status === 200 &&
        ov &&
        ov.total === 0 &&
        ov.draft === 0 &&
        ov.published === 0 &&
        ov.closed === 0 &&
        ov.archived === 0 &&
        Array.isArray(ov.recentJobs) &&
        ov.recentJobs.length === 0;
      record("Company Admin gets 200 and zero initial stats", pass, `Total: ${ov?.total}, Recent: ${ov?.recentJobs?.length}`);
    }

    // 2.2 RECRUITER receives clean zero counts
    {
      const res = await request("/api/recruiter/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass =
        res.status === 200 &&
        ov &&
        ov.total === 0 &&
        ov.draft === 0 &&
        ov.published === 0 &&
        ov.closed === 0 &&
        ov.archived === 0;
      record("Recruiter gets 200 and zero initial stats", pass, `Total: ${ov?.total}`);
    }

    // 2.3 Shared endpoint /api/jobs/overview works for both COMPANY_ADMIN and RECRUITER
    {
      const resAdmin = await request("/api/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const resRecruiter = await request("/api/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const ovAdmin = resAdmin.data?.data?.overview || resAdmin.data?.data;
      const ovRecruiter = resRecruiter.data?.data?.overview || resRecruiter.data?.data;
      const pass =
        resAdmin.status === 200 &&
        resRecruiter.status === 200 &&
        ovAdmin?.total === 0 &&
        ovRecruiter?.total === 0;
      record("Shared /api/jobs/overview accessible by COMPANY_ADMIN and RECRUITER", pass, `Admin: ${resAdmin.status}, Rec: ${resRecruiter.status}`);
    }

    // 2.4 Existing Company Admin Dashboard Overview includes jobs stats
    {
      const res = await request("/api/company-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const stats = res.data?.data?.stats;
      const pass =
        res.status === 200 &&
        stats &&
        typeof stats.jobsCount === "number" &&
        stats.jobs &&
        stats.jobs.total === 0 &&
        stats.jobs.published === 0;
      record("Company Admin Dashboard Overview (/dashboard/overview) embeds jobs stats", pass, `jobsCount: ${stats?.jobsCount}`);
    }

    // =========================================================================
    // SECTION 3: REAL DATA ACCURACY & STATS AGGREGATION
    // =========================================================================
    console.log("\n--- Section 3: Real Data Accuracy & Stats Aggregation ---");

    // Create 4 distinct jobs in Company A:
    // 1. DRAFT job
    const jobA1 = await Job.create({
      title: "Draft Senior Frontend Engineer",
      description: "Building responsive next-gen web applications",
      responsibilities: "Lead React architecture, mentor junior devs",
      requirements: "5+ years React, TypeScript, HTML5/CSS3",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      experienceMin: 5,
      experienceMax: 8,
      requiredSkills: ["React", "JavaScript", "TypeScript"],
      preferredSkills: ["Next.js", "Tailwind CSS"],
      salaryMin: 140000,
      salaryMax: 180000,
      status: "DRAFT",
      companyId: companyA._id,
      createdBy: adminA._id,
    });
    createdJobIds.push(jobA1._id);

    // 2. PUBLISHED job
    const jobA2 = await Job.create({
      title: "Published Backend Go Specialist",
      description: "Distributed microservices platform engineer",
      responsibilities: "Develop scalable APIs, optimize MongoDB indexes",
      requirements: "Go, distributed systems, Docker",
      department: "Infrastructure",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      location: "New York, NY",
      experienceMin: 4,
      experienceMax: 7,
      requiredSkills: ["Go", "Microservices", "Docker"],
      status: "PUBLISHED",
      publishedAt: new Date(),
      companyId: companyA._id,
      createdBy: recruiterA._id,
    });
    createdJobIds.push(jobA2._id);

    // 3. CLOSED job
    const jobA3 = await Job.create({
      title: "Closed QA Lead Engineer",
      description: "Automated end-to-end testing pipeline lead",
      responsibilities: "Design Cypress and Playwright tests",
      requirements: "Test automation, CI/CD",
      department: "Quality Assurance",
      employmentType: "CONTRACT",
      workplaceType: "REMOTE",
      location: "Austin, TX",
      experienceMin: 3,
      experienceMax: 6,
      requiredSkills: ["Playwright", "Jest"],
      status: "CLOSED",
      companyId: companyA._id,
      createdBy: adminA._id,
    });
    createdJobIds.push(jobA3._id);

    // 4. ARCHIVED job
    const jobA4 = await Job.create({
      title: "Archived Summer Intern",
      description: "Summer software engineering internship program",
      responsibilities: "Build internal tooling",
      requirements: "CS student",
      department: "Engineering",
      employmentType: "INTERNSHIP",
      workplaceType: "ONSITE",
      location: "San Francisco, CA",
      experienceMin: 0,
      experienceMax: 1,
      requiredSkills: ["Python", "Git"],
      status: "ARCHIVED",
      companyId: companyA._id,
      createdBy: adminA._id,
    });
    createdJobIds.push(jobA4._id);

    // 3.1 Verify overview counts reflect all 4 statuses accurately
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass =
        res.status === 200 &&
        ov &&
        ov.total === 4 &&
        ov.draft === 1 &&
        ov.published === 1 &&
        ov.closed === 1 &&
        ov.archived === 1;
      record(
        "Company Admin overview reflects correct status counts (1 Draft, 1 Published, 1 Closed, 1 Archived, 4 Total)",
        pass,
        `Total: ${ov?.total}, Draft: ${ov?.draft}, Pub: ${ov?.published}, Closed: ${ov?.closed}, Arch: ${ov?.archived}`
      );
    }

    // 3.2 Verify Recruiter overview reflects identical company counts
    {
      const res = await request("/api/recruiter/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass =
        res.status === 200 &&
        ov &&
        ov.total === 4 &&
        ov.draft === 1 &&
        ov.published === 1 &&
        ov.closed === 1 &&
        ov.archived === 1;
      record(
        "Recruiter overview reflects identical company counts",
        pass,
        `Total: ${ov?.total}, Published: ${ov?.published}`
      );
    }

    // 3.3 Verify byWorkplaceType and byEmploymentType aggregations
    {
      const res = await request("/api/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const wp = ov?.byWorkplaceType || {};
      const et = ov?.byEmploymentType || {};
      const pass =
        wp.REMOTE === 2 && // Frontend + QA
        wp.HYBRID === 1 && // Backend
        wp.ONSITE === 1 && // Intern
        et.FULL_TIME === 2 &&
        et.CONTRACT === 1 &&
        et.INTERNSHIP === 1;
      record(
        "Workplace & Employment type distributions computed accurately",
        pass,
        `Remote: ${wp.REMOTE}, Hybrid: ${wp.HYBRID}, Onsite: ${wp.ONSITE}, FullTime: ${et.FULL_TIME}`
      );
    }

    // 3.4 Verify recentJobs contains populated jobs sorted newest first
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const recent = ov?.recentJobs || [];
      const pass =
        recent.length === 4 &&
        recent[0]._id === jobA4._id.toString() &&
        recent[0].title === "Archived Summer Intern";
      record(
        "recentJobs list returns up to 5 jobs sorted newest first",
        pass,
        `Count: ${recent.length}, Top Job: ${recent[0]?.title}`
      );
    }

    // 3.5 Verify /api/company-admin/dashboard/overview stats dynamically updated
    {
      const res = await request("/api/company-admin/dashboard/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const stats = res.data?.data?.stats;
      const pass =
        res.status === 200 &&
        stats?.jobsCount === 4 &&
        stats?.jobs?.total === 4 &&
        stats?.jobs?.published === 1 &&
        stats?.jobs?.draft === 1;
      record(
        "Company Admin Dashboard Overview (/dashboard/overview) reflects updated job counts",
        pass,
        `jobsCount: ${stats?.jobsCount}, published: ${stats?.jobs?.published}`
      );
    }

    // =========================================================================
    // SECTION 4: TENANT ISOLATION & CROSS-TENANT DATA PROTECTION
    // =========================================================================
    console.log("\n--- Section 4: Tenant Isolation & Protection ---");

    // Create 2 jobs for Company B:
    const jobB1 = await Job.create({
      title: "Company B Machine Learning Engineer",
      description: "Python PyTorch LLM development",
      department: "Data Science",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      status: "PUBLISHED",
      companyId: companyB._id,
      createdBy: adminB._id,
    });
    createdJobIds.push(jobB1._id);

    const jobB2 = await Job.create({
      title: "Company B Product Manager",
      description: "Lead roadmap and feature delivery",
      department: "Product",
      employmentType: "FULL_TIME",
      workplaceType: "ONSITE",
      status: "DRAFT",
      companyId: companyB._id,
      createdBy: recruiterB._id,
    });
    createdJobIds.push(jobB2._id);

    // 4.1 Company B overview only counts Company B jobs (Total: 2, Published: 1, Draft: 1)
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminB}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass =
        res.status === 200 &&
        ov?.total === 2 &&
        ov?.published === 1 &&
        ov?.draft === 1 &&
        ov?.closed === 0 &&
        ov?.archived === 0;
      record(
        "Company B Admin overview strictly isolated to Company B jobs (Total: 2, Published: 1, Draft: 1)",
        pass,
        `Total: ${ov?.total}, Published: ${ov?.published}`
      );
    }

    // 4.2 Company B Recruiter overview only counts Company B jobs
    {
      const res = await request("/api/recruiter/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass =
        res.status === 200 &&
        ov?.total === 2 &&
        ov?.published === 1 &&
        ov?.draft === 1;
      record(
        "Company B Recruiter overview strictly isolated to Company B jobs",
        pass,
        `Total: ${ov?.total}`
      );
    }

    // 4.3 Company A overview counts did NOT leak Company B jobs (still 4)
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass = res.status === 200 && ov?.total === 4 && ov?.published === 1;
      record("Company A overview remains completely unaffected by Company B jobs", pass, `Total: ${ov?.total}`);
    }

    // 4.4 Company A recentJobs does NOT contain any Company B job
    {
      const res = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const recent = ov?.recentJobs || [];
      const hasJobB = recent.some(
        (j) => j._id === jobB1._id.toString() || j._id === jobB2._id.toString()
      );
      record("Company A recentJobs contains zero Company B jobs", !hasJobB && recent.length === 4, `Has Leak: ${hasJobB}`);
    }

    // 4.5 Attempting to spoof companyId via query parameter fails to alter tenant scope
    {
      const res = await request(`/api/company-admin/jobs/overview?companyId=${companyB._id}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = res.data?.data?.overview || res.data?.data;
      const pass = res.status === 200 && ov?.total === 4;
      record(
        "Client-supplied companyId query parameter is ignored; companyId derived safely from req.user",
        pass,
        `Observed Total: ${ov?.total}`
      );
    }

    // =========================================================================
    // SECTION 5: DYNAMIC UPDATES ON MUTATIONS (PUBLISH / CLOSE / DELETE)
    // =========================================================================
    console.log("\n--- Section 5: Dynamic Updates on Mutations ---");

    // 5.1 Publish the DRAFT job in Company A (jobA1)
    {
      const pubRes = await request(`/api/jobs/${jobA1._id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Publish draft job via POST /api/jobs/:jobId/publish", pubRes.status === 200, `Status: ${pubRes.status}`);

      // Overview now should have: draft 0, published 2, total 4
      const ovRes = await request("/api/company-admin/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const ov = ovRes.data?.data?.overview || ovRes.data?.data;
      const pass = ov?.total === 4 && ov?.draft === 0 && ov?.published === 2;
      record(
        "Overview dynamically updates after job publish: draft decreases to 0, published increases to 2",
        pass,
        `Draft: ${ov?.draft}, Published: ${ov?.published}`
      );
    }

    // 5.2 Close the newly published job (jobA1)
    {
      const closeRes = await request(`/api/jobs/${jobA1._id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Close job via POST /api/jobs/:jobId/close", closeRes.status === 200, `Status: ${closeRes.status}`);

      // Overview now should have: published 1, closed 2, total 4
      const ovRes = await request("/api/recruiter/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const ov = ovRes.data?.data?.overview || ovRes.data?.data;
      const pass = ov?.total === 4 && ov?.published === 1 && ov?.closed === 2;
      record(
        "Overview dynamically updates after job close: published decreases to 1, closed increases to 2",
        pass,
        `Published: ${ov?.published}, Closed: ${ov?.closed}`
      );
    }

    // 5.3 Create another draft job and delete it
    {
      const tempJob = await Job.create({
        title: "Temporary Draft Job To Delete",
        description: "Will be deleted immediately",
        department: "Marketing",
        employmentType: "PART_TIME",
        workplaceType: "REMOTE",
        status: "DRAFT",
        companyId: companyA._id,
        createdBy: recruiterA._id,
      });

      // Overview should briefly show total 5, draft 1
      const preOv = await request("/api/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const preOvData = preOv.data?.data?.overview || preOv.data?.data;
      const preCount = preOvData?.total;

      const delRes = await request(`/api/jobs/${tempJob._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Delete temporary draft job via DELETE /api/jobs/:jobId", delRes.status === 200, `Status: ${delRes.status}`);

      const postOv = await request("/api/jobs/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const postOvData = postOv.data?.data?.overview || postOv.data?.data;
      const postCount = postOvData?.total;
      const pass = preCount === 5 && postCount === 4;
      record(
        "Overview dynamically decrements after job deletion (5 -> 4)",
        pass,
        `Pre: ${preCount}, Post: ${postCount}`
      );
    }
  } catch (err) {
    console.error("Test execution failed with error:", err);
    record("Test run without unhandled exceptions", false, err.message);
  } finally {
    console.log("\n--- Cleaning up test fixtures ---");
    try {
      if (createdJobIds.length > 0) {
        await Job.deleteMany({ _id: { $in: createdJobIds } });
        console.log(`Deleted ${createdJobIds.length} test jobs.`);
      }
      await Job.deleteMany({ title: { $regex: /Temporary Draft Job/ } });
      if (companyA) await Company.deleteOne({ _id: companyA._id });
      if (companyB) await Company.deleteOne({ _id: companyB._id });
      await User.deleteMany({ email: { $regex: new RegExp(testPrefix) } });
      console.log("Deleted test companies and users.");
    } catch (cleanErr) {
      console.error("Error during cleanup:", cleanErr);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
      console.log("Test HTTP server closed.");
    }
    await mongoose.disconnect();
    console.log("Mongoose disconnected.");
  }

  // Final summary
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  console.log("\n=======================================================");
  console.log(`   TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run();
