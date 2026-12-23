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
  console.log("   DAY 4 — MODULE B: JOB SEARCH & FILTERING TESTS      ");
  console.log("=======================================================\n");

  const ts = Date.now();
  const testPrefix = `test_search_${ts}`;

  let companyA, companyB;
  let adminA, candidateA, adminB;
  let tokenAdminA, tokenCandidateA, tokenAdminB;
  const createdJobIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Job Search & Filter testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Job Search Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPasswordHash = await hashPassword("Password123!");

    // 3. Setup Companies
    companyA = await Company.create({
      name: `Search Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software",
      companySize: "51-200",
    });

    companyB = await Company.create({
      name: `Search Beta Corp ${ts}`,
      email: `${testPrefix}_comp_b@beta.com`,
      status: "ACTIVE",
      industry: "Healthcare",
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
    tokenCandidateA = createAuthToken(candidateA);
    tokenAdminB = createAuthToken(adminB);

    // 5. Seed Test Jobs for Company A
    const jobsCompanyA = [
      {
        title: "Senior Frontend React Architect",
        description: "Build cutting-edge responsive web applications with micro-frontends.",
        department: "Engineering",
        employmentType: "FULL_TIME",
        workplaceType: "REMOTE",
        location: "Remote",
        experienceMin: 5,
        experienceMax: 8,
        salaryMin: 120000,
        salaryMax: 160000,
        requiredSkills: ["React", "TypeScript", "Redux"],
        preferredSkills: ["GraphQL", "Next.js"],
        status: "PUBLISHED",
        companyId: companyA._id,
        createdBy: adminA._id,
        publishedAt: new Date(Date.now() - 3600000),
      },
      {
        title: "Backend Node.js Microservices Lead",
        description: "Scale high-throughput distributed microservices with Express and MongoDB.",
        department: "Engineering",
        employmentType: "FULL_TIME",
        workplaceType: "REMOTE",
        location: "Remote",
        experienceMin: 4,
        experienceMax: 7,
        salaryMin: 110000,
        salaryMax: 150000,
        requiredSkills: ["Node.js", "MongoDB", "Docker"],
        preferredSkills: ["Kubernetes", "AWS"],
        status: "PUBLISHED",
        companyId: companyA._id,
        createdBy: adminA._id,
        publishedAt: new Date(Date.now() - 7200000),
      },
      {
        title: "Junior UI/UX Product Designer",
        description: "Design clean Figma prototypes and interview design systems.",
        department: "Design",
        employmentType: "FULL_TIME",
        workplaceType: "HYBRID",
        location: "Bengaluru",
        experienceMin: 1,
        experienceMax: 3,
        salaryMin: 45000,
        salaryMax: 65000,
        requiredSkills: ["Figma", "UI Design", "Wireframing"],
        preferredSkills: ["CSS", "Design Systems"],
        status: "DRAFT",
        companyId: companyA._id,
        createdBy: adminA._id,
      },
      {
        title: "Contract Technical Recruiter",
        description: "Source top tier engineering and product talent for fast growing teams.",
        department: "Human Resources",
        employmentType: "CONTRACT",
        workplaceType: "ONSITE",
        location: "New York",
        experienceMin: 2,
        experienceMax: 4,
        salaryMin: 60000,
        salaryMax: 80000,
        requiredSkills: ["Technical Sourcing", "Interviewing"],
        preferredSkills: ["ATS", "LinkedIn Recruiter"],
        status: "CLOSED",
        companyId: companyA._id,
        createdBy: adminA._id,
      },
      {
        title: "AI Prompt & Machine Learning Intern",
        description: "Research LLM evaluations and generative UI workflows.",
        department: "Engineering",
        employmentType: "INTERNSHIP",
        workplaceType: "REMOTE",
        location: "Remote",
        experienceMin: 0,
        experienceMax: 1,
        salaryMin: 30000,
        salaryMax: 40000,
        requiredSkills: ["Python", "Machine Learning"],
        preferredSkills: ["PyTorch", "Prompt Engineering"],
        status: "ARCHIVED",
        companyId: companyA._id,
        createdBy: adminA._id,
      },
      {
        title: "Staff C++ Infrastructure Specialist",
        description: "Optimize low-latency core network drivers and real-time streaming engines.",
        department: "Engineering",
        employmentType: "FULL_TIME",
        workplaceType: "HYBRID",
        location: "San Francisco",
        experienceMin: 7,
        experienceMax: 12,
        salaryMin: 180000,
        salaryMax: 240000,
        requiredSkills: ["C++", "Networking", "Linux"],
        preferredSkills: ["WebRTC", "Assembly"],
        status: "PUBLISHED",
        companyId: companyA._id,
        createdBy: adminA._id,
        publishedAt: new Date(),
      },
    ];

    const seededA = await Job.insertMany(jobsCompanyA);
    seededA.forEach((j) => createdJobIds.push(j._id));

    // Seed 1 Job for Company B (to test isolation)
    const seededB = await Job.create({
      title: "Senior Frontend React Architect",
      description: "Company B version of frontend architect requisition.",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "Remote",
      experienceMin: 5,
      experienceMax: 8,
      salaryMin: 120000,
      salaryMax: 160000,
      requiredSkills: ["React", "TypeScript"],
      status: "PUBLISHED",
      companyId: companyB._id,
      createdBy: adminB._id,
    });
    createdJobIds.push(seededB._id);

    console.log(`Successfully seeded ${seededA.length} jobs for Company A and 1 job for Company B.\n`);

    // =========================================================================
    // TEST 1: Default Listing & Response Envelope
    // =========================================================================
    console.log("--- TEST 1: Default Listing & Envelope Structure ---");
    {
      const res = await request("/api/jobs", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const hasEnvelope =
        res.status === 200 &&
        res.data?.success === true &&
        Array.isArray(res.data?.jobs) &&
        typeof res.data?.total === "number" &&
        typeof res.data?.page === "number" &&
        typeof res.data?.limit === "number" &&
        typeof res.data?.totalPages === "number" &&
        res.data.total === 6;

      record("GET /api/jobs default response envelope conforms to specification", hasEnvelope, `Total: ${res.data?.total}`);
    }

    // =========================================================================
    // TEST 2: Free-Text Search across Title and Description
    // =========================================================================
    console.log("\n--- TEST 2: Keyword Search across Title & Description ---");
    {
      // Search by title keyword
      const resTitle = await request("/api/jobs?search=Frontend", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedTitle =
        resTitle.status === 200 &&
        resTitle.data.jobs.length === 1 &&
        resTitle.data.jobs[0].title.includes("Frontend");
      record("Search by title keyword ('Frontend')", passedTitle, `Matched ${resTitle.data?.jobs?.length} job(s)`);

      // Search by description keyword
      const resDesc = await request("/api/jobs?search=microservices", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedDesc =
        resDesc.status === 200 &&
        resDesc.data.jobs.length === 1 &&
        resDesc.data.jobs[0].title.includes("Backend");
      record("Search by description keyword ('microservices')", passedDesc, `Matched ${resDesc.data?.jobs?.length} job(s)`);
    }

    // =========================================================================
    // TEST 3: Safe Regex Character Escaping (ReDoS & injection prevention)
    // =========================================================================
    console.log("\n--- TEST 3: Safe Regex Character Escaping ---");
    {
      // Search for C++ with URL-encoded plus signs (%2B%2B)
      const resCpp = await request(`/api/jobs?search=${encodeURIComponent("C++")}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedCpp =
        resCpp.status === 200 &&
        resCpp.data.jobs.length === 1 &&
        resCpp.data.jobs[0].title.includes("C++");
      record("Safe regex search with special characters ('C++')", passedCpp, `Matched: ${resCpp.data?.jobs?.[0]?.title}`);

      // Search for wildcards that would match everything if not escaped
      const resWildcard = await request(`/api/jobs?search=${encodeURIComponent(".*")}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedWildcard = resWildcard.status === 200 && resWildcard.data.jobs.length === 0;
      record("Regex wildcards ('.*') are treated as literal characters without ReDoS", passedWildcard, `Matched: ${resWildcard.data?.jobs?.length}`);
    }

    // =========================================================================
    // TEST 4: Status Filtering (Single and Comma-Separated)
    // =========================================================================
    console.log("\n--- TEST 4: Status Filtering ---");
    {
      // Single status filter
      const resPublished = await request("/api/jobs?status=PUBLISHED", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedPublished =
        resPublished.status === 200 &&
        resPublished.data.jobs.length === 3 &&
        resPublished.data.jobs.every((j) => j.status === "PUBLISHED");
      record("Filter by single status ('PUBLISHED')", passedPublished, `Count: ${resPublished.data?.jobs?.length}`);

      // Comma-separated status filter
      const resMultiStatus = await request("/api/jobs?status=PUBLISHED,DRAFT", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedMulti =
        resMultiStatus.status === 200 &&
        resMultiStatus.data.jobs.length === 4 &&
        resMultiStatus.data.jobs.every((j) => ["PUBLISHED", "DRAFT"].includes(j.status));
      record("Filter by comma-separated status ('PUBLISHED,DRAFT')", passedMulti, `Count: ${resMultiStatus.data?.jobs?.length}`);
    }

    // =========================================================================
    // TEST 5: Department Filtering
    // =========================================================================
    console.log("\n--- TEST 5: Department Filtering ---");
    {
      const resDept = await request("/api/jobs?department=Design", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedDept =
        resDept.status === 200 &&
        resDept.data.jobs.length === 1 &&
        resDept.data.jobs[0].department === "Design";
      record("Filter by department ('Design')", passedDept, `Matched: ${resDept.data?.jobs?.[0]?.title}`);
    }

    // =========================================================================
    // TEST 6: Employment Type & Workplace Type Filtering
    // =========================================================================
    console.log("\n--- TEST 6: Employment & Workplace Type Filtering ---");
    {
      const resContract = await request("/api/jobs?employmentType=CONTRACT", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedContract =
        resContract.status === 200 &&
        resContract.data.jobs.length === 1 &&
        resContract.data.jobs[0].employmentType === "CONTRACT";
      record("Filter by employmentType ('CONTRACT')", passedContract, `Count: ${resContract.data?.jobs?.length}`);

      const resRemote = await request("/api/jobs?workplaceType=REMOTE", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedRemote =
        resRemote.status === 200 &&
        resRemote.data.jobs.length === 3 &&
        resRemote.data.jobs.every((j) => j.workplaceType === "REMOTE");
      record("Filter by workplaceType ('REMOTE')", passedRemote, `Count: ${resRemote.data?.jobs?.length}`);
    }

    // =========================================================================
    // TEST 7: Location & Skills Filtering
    // =========================================================================
    console.log("\n--- TEST 7: Location & Skills Filtering ---");
    {
      const resLocation = await request("/api/jobs?location=Bengaluru", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedLocation =
        resLocation.status === 200 &&
        resLocation.data.jobs.length === 1 &&
        resLocation.data.jobs[0].location === "Bengaluru";
      record("Filter by location ('Bengaluru')", passedLocation, `Matched: ${resLocation.data?.jobs?.[0]?.title}`);

      const resSkills = await request("/api/jobs?skills=Python", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedSkills =
        resSkills.status === 200 &&
        resSkills.data.jobs.length === 1 &&
        resSkills.data.jobs[0].requiredSkills.includes("Python");
      record("Filter by required skill ('Python')", passedSkills, `Matched: ${resSkills.data?.jobs?.[0]?.title}`);
    }

    // =========================================================================
    // TEST 8: Experience & Salary Range Filtering
    // =========================================================================
    console.log("\n--- TEST 8: Experience & Salary Range Filtering ---");
    {
      // Experience min filter (>= 5 years)
      const resExpMin = await request("/api/jobs?experienceMin=5", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedExpMin =
        resExpMin.status === 200 &&
        resExpMin.data.jobs.length === 2 &&
        resExpMin.data.jobs.every((j) => j.experienceMin >= 5);
      record("Filter by experienceMin (>= 5 yrs)", passedExpMin, `Count: ${resExpMin.data?.jobs?.length}`);

      // Salary max filter (<= 70000)
      const resSalMax = await request("/api/jobs?salaryMax=70000", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedSalMax =
        resSalMax.status === 200 &&
        resSalMax.data.jobs.length === 2 &&
        resSalMax.data.jobs.every((j) => j.salaryMax <= 70000);
      record("Filter by salaryMax (<= $70,000)", passedSalMax, `Count: ${resSalMax.data?.jobs?.length}`);
    }

    // =========================================================================
    // TEST 9: Sorting
    // =========================================================================
    console.log("\n--- TEST 9: Sorting Capabilities ---");
    {
      // Sort by title ascending
      const resSortTitle = await request("/api/jobs?sortBy=title&sortOrder=asc", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const titles = resSortTitle.data?.jobs?.map((j) => j.title) || [];
      const isSortedAsc = titles.slice(1).every((item, i) => titles[i].localeCompare(item) <= 0);
      record("Sort by title ascending", resSortTitle.status === 200 && isSortedAsc, `First: '${titles[0]}'`);

      // Sort by experienceMin descending
      const resSortExp = await request("/api/jobs?sortBy=experienceMin&sortOrder=desc", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const exps = resSortExp.data?.jobs?.map((j) => j.experienceMin) || [];
      const isSortedExpDesc = exps.slice(1).every((item, i) => exps[i] >= item);
      record("Sort by experienceMin descending", resSortExp.status === 200 && isSortedExpDesc, `Order: ${exps.join(", ")}`);
    }

    // =========================================================================
    // TEST 10: Pagination
    // =========================================================================
    console.log("\n--- TEST 10: Pagination Controls & Caps ---");
    {
      // Page 1, limit 2
      const resPage1 = await request("/api/jobs?page=1&limit=2", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedPage1 =
        resPage1.status === 200 &&
        resPage1.data.jobs.length === 2 &&
        resPage1.data.total === 6 &&
        resPage1.data.page === 1 &&
        resPage1.data.limit === 2 &&
        resPage1.data.totalPages === 3;
      record("Pagination page=1, limit=2 returns correct metadata", passedPage1, `Page ${resPage1.data?.page} of ${resPage1.data?.totalPages}`);

      // Page 2, limit 2
      const resPage2 = await request("/api/jobs?page=2&limit=2", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedPage2 =
        resPage2.status === 200 &&
        resPage2.data.jobs.length === 2 &&
        resPage2.data.page === 2 &&
        resPage2.data.jobs[0]._id !== resPage1.data.jobs[0]._id;
      record("Pagination page=2 returns distinct records", passedPage2, `Different first ID: ${resPage2.data?.jobs?.[0]?._id !== resPage1.data?.jobs?.[0]?._id}`);

      // Max limit cap
      const resOverLimit = await request("/api/jobs?limit=150", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Limit > 100 is rejected with 400 validation error", resOverLimit.status === 400, `Status: ${resOverLimit.status}`);
    }

    // =========================================================================
    // TEST 11: Combined Multi-Parameter Request
    // =========================================================================
    console.log("\n--- TEST 11: Combined Multi-Parameter Request ---");
    {
      // Search=Engineer & status=PUBLISHED & employmentType=FULL_TIME & workplaceType=REMOTE
      const resCombined = await request(
        "/api/jobs?search=Engineer&status=PUBLISHED&employmentType=FULL_TIME&workplaceType=REMOTE&page=1&limit=10&sortBy=createdAt&sortOrder=desc",
        {
          headers: { Authorization: `Bearer ${tokenAdminA}` },
        }
      );

      const passedCombined =
        resCombined.status === 200 &&
        resCombined.data.jobs.length === 2 &&
        resCombined.data.jobs.every(
          (j) =>
            j.status === "PUBLISHED" &&
            j.employmentType === "FULL_TIME" &&
            j.workplaceType === "REMOTE" &&
            (j.title.includes("Engineer") || j.description.includes("Engineer") || j.department.includes("Engineer"))
        );
      record("Combined multi-filter query returns exact subset", passedCombined, `Matched: ${resCombined.data?.jobs?.length} job(s)`);
    }

    // =========================================================================
    // TEST 12: Empty Search & No Matches
    // =========================================================================
    console.log("\n--- TEST 12: Empty Search / Zero Results ---");
    {
      const resEmpty = await request("/api/jobs?search=CompletelyNonExistentRoleXYZ", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const passedEmpty =
        resEmpty.status === 200 &&
        resEmpty.data.jobs.length === 0 &&
        resEmpty.data.total === 0 &&
        resEmpty.data.totalPages === 1;
      record("Unmatched search query returns clean empty result set", passedEmpty, `Total: ${resEmpty.data?.total}`);
    }

    // =========================================================================
    // TEST 13: Multi-Tenant Cross-Company Isolation
    // =========================================================================
    console.log("\n--- TEST 13: Strict Multi-Tenant Isolation ---");
    {
      // Admin B searches with identical parameters as Company A
      const resAdminB = await request("/api/jobs?search=Frontend", {
        headers: { Authorization: `Bearer ${tokenAdminB}` },
      });

      const passedIsolation =
        resAdminB.status === 200 &&
        resAdminB.data.jobs.length === 1 &&
        String(resAdminB.data.jobs[0].companyId) === String(companyB._id) &&
        resAdminB.data.jobs[0].description.includes("Company B version");

      record("Company B query does not bleed or return Company A jobs", passedIsolation, `CompanyId: ${resAdminB.data?.jobs?.[0]?.companyId}`);
    }

    // =========================================================================
    // TEST 14: Authentication & Authorization Security Checks
    // =========================================================================
    console.log("\n--- TEST 14: Security & Validation Guardrails ---");
    {
      // No token
      const resNoToken = await request("/api/jobs");
      record("Missing token returns 401 Unauthorized", resNoToken.status === 401, `Status: ${resNoToken.status}`);

      // Candidate role (forbidden for company job management)
      const resCand = await request("/api/jobs", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record("Candidate role returns 403 Forbidden", resCand.status === 403, `Status: ${resCand.status}`);

      // Invalid query: experienceMin > experienceMax
      const resInvalidRange = await request("/api/jobs?experienceMin=10&experienceMax=2", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      record("Inverted experience range returns 400 Validation Error", resInvalidRange.status === 400, `Status: ${resInvalidRange.status}`);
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
