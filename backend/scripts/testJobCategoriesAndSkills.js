const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const JobCategory = require("../src/models/JobCategory");
const Skill = require("../src/models/Skill");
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
  console.log("   DAY 4 — MODULE D: JOB CATEGORIES & SKILLS TESTS     ");
  console.log("=======================================================\n");

  const ts = Date.now();
  const testPrefix = `test_cat_skill_${ts}`;

  let companyA;
  let superAdmin, adminA, recruiterA, candidateA;
  let tokenSuperAdmin, tokenAdminA, tokenRecruiterA, tokenCandidateA;
  const createdCategoryIds = [];
  const createdSkillIds = [];
  const createdJobIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Category & Skill testing.");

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

    // 3. Setup Test Company
    companyA = await Company.create({
      name: `Category Test Corp ${ts}`,
      email: `${testPrefix}_comp@example.com`,
      status: "ACTIVE",
      industry: "Technology",
      companySize: "51-200",
    });

    // 4. Setup Test Users
    superAdmin = await User.create({
      firstName: "Platform",
      lastName: "SuperAdmin",
      email: `${testPrefix}_super@example.com`,
      password: testPasswordHash,
      role: "SUPER_ADMIN",
      isActive: true,
      isEmailVerified: true,
    });
    tokenSuperAdmin = generateAccessToken({
      userId: superAdmin._id.toString(),
      role: "SUPER_ADMIN",
    });

    adminA = await User.create({
      firstName: "Admin",
      lastName: "Alpha",
      email: `${testPrefix}_admin@example.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    tokenAdminA = generateAccessToken({
      userId: adminA._id.toString(),
      role: "COMPANY_ADMIN",
      companyId: companyA._id.toString(),
    });

    recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      email: `${testPrefix}_recruiter@example.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    tokenRecruiterA = generateAccessToken({
      userId: recruiterA._id.toString(),
      role: "RECRUITER",
      companyId: companyA._id.toString(),
    });

    candidateA = await User.create({
      firstName: "Candidate",
      lastName: "Alpha",
      email: `${testPrefix}_candidate@example.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    tokenCandidateA = generateAccessToken({
      userId: candidateA._id.toString(),
      role: "CANDIDATE",
    });

    console.log("Test fixtures initialized successfully. Running tests...\n");

    // =========================================================================
    // SECTION 1: JOB CATEGORIES CRUD & VALIDATION
    // =========================================================================
    console.log("--- Section 1: Job Categories CRUD & Validation ---");

    let catEngineeringId;
    let catProductDesignId;
    let catTempId;

    // 1.1: Create Category (SUPER_ADMIN)
    {
      const res = await request("/api/job-categories", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `Software Engineering ${ts}`,
          description: "Technical, engineering, and software architecture positions",
        },
      });

      const pass = res.status === 201 && res.data?.success && res.data?.data?._id && res.data?.data?.slug;
      if (pass) {
        catEngineeringId = res.data.data._id;
        createdCategoryIds.push(catEngineeringId);
      }
      record(
        "1.1 POST /api/job-categories creates category (SUPER_ADMIN)",
        pass,
        `Status: ${res.status}, Name: ${res.data?.data?.name}, Slug: ${res.data?.data?.slug}`
      );
    }

    // 1.2: Duplicate Name Rejection (case-insensitive)
    {
      const res = await request("/api/job-categories", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `software engineering ${ts}`, // lowercase duplicate
          description: "Duplicate attempt",
        },
      });

      const pass = res.status === 409 && res.data?.success === false;
      record(
        "1.2 POST /api/job-categories rejects case-insensitive duplicate name with 409",
        pass,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }

    // 1.3: Validation Rejection (Name too short)
    {
      const res = await request("/api/job-categories", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: "A",
          description: "Invalid short name",
        },
      });

      const pass = res.status === 400 && res.data?.success === false;
      record(
        "1.3 POST /api/job-categories validates min length (>= 2 chars) with 400",
        pass,
        `Status: ${res.status}, Errors: ${JSON.stringify(res.data?.errors || res.data?.message)}`
      );
    }

    // Create a 2nd category for testing
    {
      const res = await request("/api/job-categories", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `Product Design ${ts}`,
          description: "UI/UX and product design roles",
        },
      });
      catProductDesignId = res.data?.data?._id;
      if (catProductDesignId) createdCategoryIds.push(catProductDesignId);
    }

    // 1.4: List Categories (Unauthenticated -> 401)
    {
      const res = await request("/api/job-categories");
      const pass = res.status === 401;
      record(
        "1.4 GET /api/job-categories requires authentication (401)",
        pass,
        `Status: ${res.status}`
      );
    }

    // 1.5: List Categories (Authenticated -> 200)
    {
      const res = await request("/api/job-categories", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const categories = res.data?.categories || (Array.isArray(res.data?.data) ? res.data.data : res.data?.data?.categories) || [];
      const pass = res.status === 200 && Array.isArray(categories) && categories.length >= 2;
      record(
        "1.5 GET /api/job-categories returns category list for authenticated users",
        pass,
        `Status: ${res.status}, Count: ${categories.length}`
      );
    }

    // 1.6: Search Categories (?search=Engineering)
    {
      const res = await request(`/api/job-categories?search=Engineering%20${ts}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const categories = res.data?.categories || (Array.isArray(res.data?.data) ? res.data.data : res.data?.data?.categories) || [];
      const pass = res.status === 200 && categories.some((c) => c._id === catEngineeringId);
      record(
        "1.6 GET /api/job-categories?search=... filters by search term",
        pass,
        `Status: ${res.status}, Matched: ${categories.length}`
      );
    }

    // 1.7: Filter Categories (?isActive=true)
    {
      const res = await request("/api/job-categories?isActive=true", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      const categories = res.data?.categories || (Array.isArray(res.data?.data) ? res.data.data : res.data?.data?.categories) || [];
      const pass = res.status === 200 && categories.every((c) => c.isActive === true);
      record(
        "1.7 GET /api/job-categories?isActive=true filters by active status",
        pass,
        `Status: ${res.status}, Active Count: ${categories.length}`
      );
    }

    // 1.8: Get Category by ID
    {
      const res = await request(`/api/job-categories/${catEngineeringId}`, {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const pass = res.status === 200 && res.data?.data?._id === catEngineeringId;
      record(
        "1.8 GET /api/job-categories/:id retrieves single category",
        pass,
        `Status: ${res.status}, Name: ${res.data?.data?.name}`
      );
    }

    // 1.9: Get Category with Invalid ID format (400)
    {
      const res = await request("/api/job-categories/invalid-mongo-id", {
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
      });
      const pass = res.status === 400;
      record(
        "1.9 GET /api/job-categories/:id rejects invalid ObjectId format with 400",
        pass,
        `Status: ${res.status}`
      );
    }

    // 1.10: Get Category with Non-Existent ID (404)
    {
      const nonExistentId = new mongoose.Types.ObjectId().toString();
      const res = await request(`/api/job-categories/${nonExistentId}`, {
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
      });
      const pass = res.status === 404;
      record(
        "1.10 GET /api/job-categories/:id returns 404 for non-existent category",
        pass,
        `Status: ${res.status}`
      );
    }

    // 1.11: Update Category (SUPER_ADMIN)
    {
      const res = await request(`/api/job-categories/${catEngineeringId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          description: "Updated software engineering and cloud systems position",
        },
      });
      const pass = res.status === 200 && res.data?.data?.description?.includes("Updated software engineering");
      record(
        "1.11 PATCH /api/job-categories/:id updates category details",
        pass,
        `Status: ${res.status}, Description: ${res.data?.data?.description}`
      );
    }

    // 1.12: Update Category Duplicate Name Check (409)
    {
      const res = await request(`/api/job-categories/${catEngineeringId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `Product Design ${ts}`, // Name of catProductDesignId
        },
      });
      const pass = res.status === 409;
      record(
        "1.12 PATCH /api/job-categories/:id rejects rename to existing name with 409",
        pass,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }

    // =========================================================================
    // SECTION 2: ROLE-BASED ACCESS CONTROL (RBAC) ON CATEGORIES
    // =========================================================================
    console.log("\n--- Section 2: RBAC on Job Categories ---");

    // 2.1: COMPANY_ADMIN cannot create category (403)
    {
      const res = await request("/api/job-categories", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { name: `Admin Category ${ts}` },
      });
      const pass = res.status === 403;
      record(
        "2.1 POST /api/job-categories rejects COMPANY_ADMIN with 403 Forbidden",
        pass,
        `Status: ${res.status}`
      );
    }

    // 2.2: RECRUITER cannot update category (403)
    {
      const res = await request(`/api/job-categories/${catEngineeringId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { description: "Recruiter unauthorized edit" },
      });
      const pass = res.status === 403;
      record(
        "2.2 PATCH /api/job-categories/:id rejects RECRUITER with 403 Forbidden",
        pass,
        `Status: ${res.status}`
      );
    }

    // 2.3: CANDIDATE cannot delete category (403)
    {
      const res = await request(`/api/job-categories/${catEngineeringId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      const pass = res.status === 403;
      record(
        "2.3 DELETE /api/job-categories/:id rejects CANDIDATE with 403 Forbidden",
        pass,
        `Status: ${res.status}`
      );
    }

    // =========================================================================
    // SECTION 3: SKILLS MANAGEMENT CRUD & VALIDATION
    // =========================================================================
    console.log("\n--- Section 3: Platform Skills Management ---");

    let skillReactId;
    let skillNodeId;
    let skillFigmaId;

    // 3.1: Create Skill (SUPER_ADMIN)
    {
      const res = await request("/api/skills", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `React.js ${ts}`,
          category: catEngineeringId,
          description: "Declarative UI component library",
        },
      });

      const pass = res.status === 201 && res.data?.success && res.data?.data?._id && res.data?.data?.slug;
      if (pass) {
        skillReactId = res.data.data._id;
        createdSkillIds.push(skillReactId);
      }
      record(
        "3.1 POST /api/skills creates skill with category link (SUPER_ADMIN)",
        pass,
        `Status: ${res.status}, Name: ${res.data?.data?.name}, Slug: ${res.data?.data?.slug}`
      );
    }

    // 3.2: Duplicate Skill Name Rejection (409)
    {
      const res = await request("/api/skills", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `react.js ${ts}`, // lowercase duplicate
        },
      });
      const pass = res.status === 409;
      record(
        "3.2 POST /api/skills rejects case-insensitive duplicate skill with 409",
        pass,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }

    // 3.3: Invalid Category ID Rejection (400)
    {
      const nonExistentCatId = new mongoose.Types.ObjectId().toString();
      const res = await request("/api/skills", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `Node.js ${ts}`,
          category: nonExistentCatId,
        },
      });
      const pass = res.status === 400 && res.data?.success === false;
      record(
        "3.3 POST /api/skills rejects non-existent category reference with 400",
        pass,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }

    // Create 2nd and 3rd skill
    {
      const resNode = await request("/api/skills", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `Node.js ${ts}`,
          category: catEngineeringId,
          description: "Server-side JavaScript runtime",
        },
      });
      skillNodeId = resNode.data?.data?._id;
      if (skillNodeId) createdSkillIds.push(skillNodeId);

      const resFigma = await request("/api/skills", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          name: `Figma ${ts}`,
          category: catProductDesignId,
          description: "Collaborative interface design tool",
        },
      });
      skillFigmaId = resFigma.data?.data?._id;
      if (skillFigmaId) createdSkillIds.push(skillFigmaId);
    }

    // 3.4: List Skills with Pagination
    {
      const res = await request("/api/skills?page=1&limit=2", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const skills = res.data?.skills || (Array.isArray(res.data?.data) ? res.data.data : res.data?.data?.skills) || [];
      const pagination = res.data?.pagination || res.data?.data?.pagination;
      const pass =
        res.status === 200 &&
        skills.length <= 2 &&
        pagination?.page === 1 &&
        pagination?.total >= 3;
      record(
        "3.4 GET /api/skills supports pagination (page, limit, total)",
        pass,
        `Status: ${res.status}, Total: ${pagination?.total}, Returned: ${skills.length}`
      );
    }

    // 3.5: Search Skills by Name
    {
      const res = await request(`/api/skills?search=React.js%20${ts}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });
      const skills = res.data?.skills || (Array.isArray(res.data?.data) ? res.data.data : res.data?.data?.skills) || [];
      const pass = res.status === 200 && skills.some((s) => s._id === skillReactId);
      record(
        "3.5 GET /api/skills?search=... filters skills by name",
        pass,
        `Status: ${res.status}, Matched: ${skills.length}`
      );
    }

    // 3.6: Filter Skills by Category
    {
      const res = await request(`/api/skills?category=${catEngineeringId}`, {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const skills = res.data?.skills || (Array.isArray(res.data?.data) ? res.data.data : res.data?.data?.skills) || [];
      const pass =
        res.status === 200 &&
        skills.every((s) => s.category?._id === catEngineeringId || s.category === catEngineeringId);
      record(
        "3.6 GET /api/skills?category=... filters skills by category",
        pass,
        `Status: ${res.status}, Engineering Skills: ${skills.length}`
      );
    }

    // 3.7: Get Skill by ID
    {
      const res = await request(`/api/skills/${skillReactId}`, {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      const pass = res.status === 200 && res.data?.data?._id === skillReactId;
      record(
        "3.7 GET /api/skills/:id retrieves single skill",
        pass,
        `Status: ${res.status}, Name: ${res.data?.data?.name}`
      );
    }

    // 3.8: Update Skill (SUPER_ADMIN)
    {
      const res = await request(`/api/skills/${skillReactId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: {
          description: "Updated modern React library with hooks & concurrency",
        },
      });
      const pass = res.status === 200 && res.data?.data?.description?.includes("hooks & concurrency");
      record(
        "3.8 PATCH /api/skills/:id updates skill details",
        pass,
        `Status: ${res.status}, Description: ${res.data?.data?.description}`
      );
    }

    // 3.9: Soft-Deactivate Skill (SUPER_ADMIN)
    {
      const res = await request(`/api/skills/${skillFigmaId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
      });
      const pass = res.status === 200 && res.data?.data?.isActive === false;
      record(
        "3.9 DELETE /api/skills/:id soft-deactivates skill (isActive: false)",
        pass,
        `Status: ${res.status}, isActive: ${res.data?.data?.isActive}`
      );
    }

    // =========================================================================
    // SECTION 4: RBAC ON SKILLS
    // =========================================================================
    console.log("\n--- Section 4: RBAC on Skills ---");

    // 4.1: COMPANY_ADMIN cannot create skill (403)
    {
      const res = await request("/api/skills", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAdminA}` },
        body: { name: `Admin Skill ${ts}` },
      });
      const pass = res.status === 403;
      record(
        "4.1 POST /api/skills rejects COMPANY_ADMIN with 403 Forbidden",
        pass,
        `Status: ${res.status}`
      );
    }

    // 4.2: RECRUITER cannot update skill (403)
    {
      const res = await request(`/api/skills/${skillReactId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { description: "Recruiter unauthorized edit" },
      });
      const pass = res.status === 403;
      record(
        "4.2 PATCH /api/skills/:id rejects RECRUITER with 403 Forbidden",
        pass,
        `Status: ${res.status}`
      );
    }

    // 4.3: CANDIDATE cannot delete skill (403)
    {
      const res = await request(`/api/skills/${skillReactId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      const pass = res.status === 403;
      record(
        "4.3 DELETE /api/skills/:id rejects CANDIDATE with 403 Forbidden",
        pass,
        `Status: ${res.status}`
      );
    }

    // =========================================================================
    // SECTION 5: JOB INTEGRATION & REFERENTIAL INTEGRITY
    // =========================================================================
    console.log("\n--- Section 5: Job Integration & Referential Integrity ---");

    let testJob1Id;

    // 5.1: Create Job with valid categoryId & skills
    {
      const res = await request("/api/jobs", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: {
          title: `Full-Stack Architect ${ts}`,
          categoryId: catEngineeringId,
          department: "Platform Engineering",
          employmentType: "FULL_TIME",
          workplaceType: "REMOTE",
          location: "San Francisco, CA",
          experienceMin: 5,
          experienceMax: 10,
          salaryMin: 140000,
          salaryMax: 190000,
          requiredSkills: [`React.js ${ts}`, `Node.js ${ts}`],
          preferredSkills: ["GraphQL", "Docker", "AWS"],
          description: "Lead full-stack engineering across distributed systems.",
          responsibilities: "Architect scalable APIs, mentor engineering teams.",
          requirements: "5+ years full-stack JavaScript experience.",
        },
      });

      const pass =
        res.status === 201 &&
        res.data?.success &&
        res.data?.data?._id &&
        (res.data?.data?.categoryId?._id === catEngineeringId || res.data?.data?.categoryId === catEngineeringId);
      if (pass) {
        testJob1Id = res.data.data._id;
        createdJobIds.push(testJob1Id);
      }
      record(
        "5.1 POST /api/jobs associates categoryId and stores skills",
        pass,
        `Status: ${res.status}, JobId: ${testJob1Id}, Category: ${res.data?.data?.categoryId?.name || res.data?.data?.categoryId}`
      );
    }

    // 5.2: Create Job with Non-Existent Category ID (400)
    {
      const nonExistentCatId = new mongoose.Types.ObjectId().toString();
      const res = await request("/api/jobs", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: {
          title: `Invalid Category Job ${ts}`,
          categoryId: nonExistentCatId,
          department: "Engineering",
          employmentType: "FULL_TIME",
          workplaceType: "REMOTE",
          location: "Remote",
          description: "Should fail due to invalid category ID.",
        },
      });

      const pass = res.status === 400 && res.data?.message?.includes("Selected job category does not exist");
      record(
        "5.2 POST /api/jobs rejects non-existent category reference with 400",
        pass,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }

    // 5.3: Retrieve Job by ID with Populated Category
    {
      const res = await request(`/api/jobs/${testJob1Id}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const pass =
        res.status === 200 &&
        res.data?.data?.categoryId?._id === catEngineeringId &&
        res.data?.data?.categoryId?.name?.includes("Software Engineering");
      record(
        "5.3 GET /api/jobs/:id populates category details (id, name, slug)",
        pass,
        `Status: ${res.status}, Category: ${res.data?.data?.categoryId?.name}`
      );
    }

    // 5.4: List Jobs Filtered by categoryId
    {
      const res = await request(`/api/jobs?categoryId=${catEngineeringId}`, {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      const jobs = res.data?.data?.jobs || res.data?.jobs || [];
      const pass =
        res.status === 200 &&
        jobs.length >= 1 &&
        jobs.every((j) => (j.categoryId?._id || j.categoryId) === catEngineeringId);
      record(
        "5.4 GET /api/jobs?categoryId=... filters company jobs by category",
        pass,
        `Status: ${res.status}, Matched Jobs: ${jobs.length}`
      );
    }

    // 5.5: Update Job's Category via PATCH /api/jobs/:id
    {
      const res = await request(`/api/jobs/${testJob1Id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: {
          categoryId: catProductDesignId,
        },
      });

      const pass =
        res.status === 200 &&
        (res.data?.data?.categoryId?._id === catProductDesignId ||
          res.data?.data?.categoryId === catProductDesignId);
      record(
        "5.5 PATCH /api/jobs/:id updates job's categoryId",
        pass,
        `Status: ${res.status}, New Category: ${res.data?.data?.categoryId?.name || res.data?.data?.categoryId}`
      );
    }

    // 5.6: Safe Category Deactivation when Referenced by Jobs
    {
      // Attempt to delete catProductDesignId which is currently referenced by testJob1Id
      const res = await request(`/api/job-categories/${catProductDesignId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
      });

      const pass =
        res.status === 200 &&
        (res.data?.isDeactivated === true || res.data?.action === "deactivated") &&
        res.data?.data?.isActive === false;
      record(
        "5.6 DELETE /api/job-categories/:id soft-deactivates category if referenced by jobs",
        pass,
        `Status: ${res.status}, isDeactivated: ${res.data?.isDeactivated}, Message: ${res.data?.message}`
      );
    }

    // 5.7: Verify the referenced Job remains intact and populated
    {
      const res = await request(`/api/jobs/${testJob1Id}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const pass =
        res.status === 200 &&
        res.data?.data?.categoryId?._id === catProductDesignId &&
        res.data?.data?.categoryId?.isActive === false;
      record(
        "5.7 Verify referenced job preserves deactivated category without dangling pointers",
        pass,
        `Status: ${res.status}, Category Active: ${res.data?.data?.categoryId?.isActive}`
      );
    }

    // 5.8: Hard delete an unreferenced category
    {
      // Create a temporary category not referenced by any job
      const resTemp = await request("/api/job-categories", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
        body: { name: `Temp Category ${ts}` },
      });
      catTempId = resTemp.data?.data?._id;

      const resDel = await request(`/api/job-categories/${catTempId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenSuperAdmin}` },
      });

      const dbCheck = await JobCategory.findById(catTempId);
      const pass = resDel.status === 200 && dbCheck === null;
      record(
        "5.8 DELETE /api/job-categories/:id permanently deletes category if unreferenced",
        pass,
        `Status: ${resDel.status}, DB Exists: ${Boolean(dbCheck)}`
      );
    }

    // =========================================================================
    // SECTION 6: TEARDOWN & DATABASE CLEANLINESS
    // =========================================================================
    console.log("\n--- Section 6: Cleanup & Database Cleanliness ---");

    if (createdJobIds.length > 0) {
      await Job.deleteMany({ _id: { $in: createdJobIds } });
    }
    if (createdCategoryIds.length > 0) {
      await JobCategory.deleteMany({ _id: { $in: createdCategoryIds } });
    }
    if (catTempId) {
      await JobCategory.findByIdAndDelete(catTempId);
    }
    if (createdSkillIds.length > 0) {
      await Skill.deleteMany({ _id: { $in: createdSkillIds } });
    }
    await User.deleteMany({ email: { $regex: testPrefix } });
    await Company.deleteMany({ email: { $regex: testPrefix } });

    console.log("All test fixtures cleaned up thoroughly.\n");

  } catch (err) {
    console.error("Unhandled error in test runner:", err);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    console.log("Disconnected from MongoDB and closed server.\n");

    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;

    console.log("=======================================================");
    console.log(`   TOTAL TESTS: ${results.length}`);
    console.log(`   PASSED:      ${passedCount}`);
    console.log(`   FAILED:      ${failedCount}`);
    console.log("=======================================================\n");

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

run();
