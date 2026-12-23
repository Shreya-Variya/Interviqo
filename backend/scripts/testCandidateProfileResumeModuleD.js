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
const { resumesDirectory } = require("../src/middleware/upload");

let server;
let baseUrl;
const results = [];
const createdFilesOnDisk = [];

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

  const isFormData = options.body instanceof FormData;
  if (!isFormData && !headers["Content-Type"] && options.body) {
    headers["Content-Type"] = "application/json";
  }

  const fetchOptions = {
    method: options.method || "GET",
    headers,
  };

  if (options.body) {
    fetchOptions.body = isFormData ? options.body : JSON.stringify(options.body);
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
  console.log("  DAY 5 — MODULE D: RESUME & CANDIDATE PROFILE MANAGEMENT TESTS   ");
  console.log("==================================================================\n");

  const ts = Date.now();
  const testPrefix = `test_profile_${ts}`;

  let companyA, companyB;
  let recruiterA, recruiterB, candidateA, candidateB;
  let tokenRecruiterA, tokenRecruiterB, tokenCandidateA, tokenCandidateB;
  let categoryA;
  const createdJobIds = [];
  const createdAppIds = [];

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for Module D tests.");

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
      name: `Profile Test Alpha Corp ${ts}`,
      email: `${testPrefix}_comp_a@alpha.com`,
      status: "ACTIVE",
      industry: "Software",
      location: "San Francisco, CA",
    });

    companyB = await Company.create({
      name: `Profile Test Beta Corp ${ts}`,
      email: `${testPrefix}_comp_b@beta.com`,
      status: "ACTIVE",
      industry: "Healthcare",
      location: "Boston, MA",
    });

    // 4. Create Category
    categoryA = await JobCategory.create({
      name: `Engineering ${ts}`,
      slug: `engineering-${ts}`,
      isActive: true,
    });

    // 5. Create Users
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
      firstName: "Shruti",
      lastName: "Vora",
      email: `${testPrefix}_candidate_a@test.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
      phone: "+1-555-0101",
      location: "San Francisco, CA",
      headline: "Senior Frontend Engineer",
      summary: "Passionate about modern web standards and React.",
      skills: ["React", "JavaScript", "CSS"],
      experience: [
        {
          title: "Frontend Developer",
          company: "Tech Start",
          location: "San Francisco, CA",
          startDate: new Date("2021-01-01"),
          endDate: null,
          current: true,
          description: "Building responsive web interfaces.",
        },
      ],
      education: [
        {
          institution: "State University",
          degree: "Bachelor of Science",
          fieldOfStudy: "Computer Science",
          startDate: new Date("2016-09-01"),
          endDate: new Date("2020-05-15"),
          grade: "3.8 GPA",
          description: "Graduated with honors.",
        },
      ],
      isActive: true,
      isEmailVerified: true,
    });

    candidateB = await User.create({
      firstName: "Diya",
      lastName: "Variya",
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

    tokenRecruiterA = createAuthToken(recruiterA);
    tokenRecruiterB = createAuthToken(recruiterB);
    tokenCandidateA = createAuthToken(candidateA);
    tokenCandidateB = createAuthToken(candidateB);

    // 6. Create Job under Company A
    const jobA1 = await Job.create({
      title: `Staff Web Platform Engineer ${ts}`,
      department: "Engineering",
      description: "Build robust web experiences.",
      responsibilities: "Deliver frontend components.",
      requirements: "5+ years experience.",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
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
    createdJobIds.push(jobA1._id);

    console.log("Seed data prepared. Starting test execution...\n");

    // =================================================================
    // SUITE 1: CANDIDATE PROFILE RETRIEVAL (GET /api/candidate/profile)
    // =================================================================
    console.log("--- 1. Candidate Profile Retrieval ---");

    {
      const res = await request("/api/candidate/profile", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      const p = res.data?.data?.profile;
      record(
        "GET /api/candidate/profile returns candidate profile with full fields",
        res.status === 200 &&
          res.data?.success === true &&
          p?.firstName === "Shruti" &&
          p?.lastName === "Vora" &&
          p?.headline === "Senior Frontend Engineer" &&
          Array.isArray(p?.skills) &&
          p?.skills.includes("React") &&
          Array.isArray(p?.experience) &&
          p?.experience.length === 1 &&
          Array.isArray(p?.education) &&
          p?.education.length === 1 &&
          p?.password === undefined,
        `status=${res.status}, name=${p?.firstName} ${p?.lastName}, skillsCount=${p?.skills?.length}`
      );
    }

    // =================================================================
    // SUITE 2: CANDIDATE PROFILE UPDATE (PATCH /api/candidate/profile)
    // =================================================================
    console.log("\n--- 2. Candidate Profile Update ---");

    {
      const updatePayload = {
        firstName: "Shruti",
        lastName: "Vora-Patel",
        phone: "+1-555-9988",
        location: "Oakland, CA",
        headline: "Lead Frontend Architect",
        summary: "Specialist in large-scale modern design systems and performance.",
        skills: ["React", "TypeScript", "Next.js", "GraphQL"],
        experience: [
          {
            title: "Lead Frontend Engineer",
            company: "Tech Scale Inc",
            location: "Remote",
            startDate: "2023-01-01",
            current: true,
            description: "Leading frontend architectural migration.",
          },
        ],
      };

      const res = await request("/api/candidate/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: updatePayload,
      });

      const p = res.data?.data?.profile;
      record(
        "PATCH /api/candidate/profile updates permitted candidate fields",
        res.status === 200 &&
          res.data?.success === true &&
          p?.lastName === "Vora-Patel" &&
          p?.headline === "Lead Frontend Architect" &&
          p?.skills?.includes("Next.js") &&
          p?.location === "Oakland, CA",
        `status=${res.status}, lastName=${p?.lastName}, headline=${p?.headline}`
      );
    }

    // =================================================================
    // SUITE 3: PROTECTED FIELDS MODIFICATION PROTECTION
    // =================================================================
    console.log("\n--- 3. Protected Fields Modification Protection ---");

    // 3.1 Attempting to alter role
    {
      const res = await request("/api/candidate/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { role: "SUPER_ADMIN" },
      });
      record(
        "PATCH /api/candidate/profile rejects role modification with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // 3.2 Attempting to alter companyId
    {
      const res = await request("/api/candidate/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { companyId: companyA._id.toString() },
      });
      record(
        "PATCH /api/candidate/profile rejects companyId modification with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // 3.3 Attempting to alter isActive
    {
      const res = await request("/api/candidate/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { isActive: false },
      });
      record(
        "PATCH /api/candidate/profile rejects isActive modification with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // 3.4 Attempting to alter email
    {
      const res = await request("/api/candidate/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { email: "malicious@test.com" },
      });
      record(
        "PATCH /api/candidate/profile rejects email modification with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // 3.5 Attempting to alter password
    {
      const res = await request("/api/candidate/profile", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: { password: "NewHackedPassword123!" },
      });
      record(
        "PATCH /api/candidate/profile rejects password modification via profile with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}`
      );
    }

    // =================================================================
    // SUITE 4: RESUME MANAGEMENT (METADATA & UPLOAD)
    // =================================================================
    console.log("\n--- 4. Resume Management (GET & POST /api/candidate/resume) ---");

    // 4.1 Check initial resume state (Candidate B has no resume)
    {
      const res = await request("/api/candidate/resume", {
        headers: { Authorization: `Bearer ${tokenCandidateB}` },
      });
      record(
        "GET /api/candidate/resume returns hasResume: false for candidate with no resume",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.hasResume === false &&
          res.data?.data?.resume === null,
        `status=${res.status}, hasResume=${res.data?.data?.hasResume}`
      );
    }

    let uploadedResumeUrl1 = null;
    let uploadedDiskFileName1 = null;

    // 4.2 Upload first resume (PDF) for Candidate A
    {
      const pdfContent = "%PDF-1.4 Mock PDF Content for Candidate A Resume Initial Upload";
      const formData = new FormData();
      formData.append(
        "resume",
        new Blob([pdfContent], { type: "application/pdf" }),
        "shruti_vora_cv_v1.pdf"
      );

      const res = await request("/api/candidate/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: formData,
      });

      const resumeData = res.data?.data?.resume;
      uploadedResumeUrl1 = resumeData?.url;
      if (uploadedResumeUrl1) {
        uploadedDiskFileName1 = path.basename(uploadedResumeUrl1);
        createdFilesOnDisk.push(path.join(resumesDirectory, uploadedDiskFileName1));
      }

      record(
        "POST /api/candidate/resume uploads PDF resume and returns metadata",
        res.status === 200 &&
          res.data?.success === true &&
          resumeData?.originalName === "shruti_vora_cv_v1.pdf" &&
          resumeData?.mimeType === "application/pdf" &&
          typeof resumeData?.url === "string",
        `status=${res.status}, url=${resumeData?.url}`
      );
    }

    // 4.3 Verify GET /api/candidate/resume reflects the newly uploaded resume
    {
      const res = await request("/api/candidate/resume", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      const resume = res.data?.data?.resume;
      record(
        "GET /api/candidate/resume reflects uploaded resume metadata",
        res.status === 200 &&
          res.data?.success === true &&
          res.data?.data?.hasResume === true &&
          resume?.originalName === "shruti_vora_cv_v1.pdf",
        `status=${res.status}, originalName=${resume?.originalName}`
      );
    }

    // 4.4 Submit a Job Application with Candidate A (which binds Resume 1 to Application 1)
    let app1Id = null;
    {
      const res = await request(`/api/candidate/jobs/${jobA1._id}/apply`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: {
          coverLetter: "Excited to apply with my primary profile resume.",
        },
      });

      app1Id = res.data?.data?._id;
      if (app1Id) createdAppIds.push(app1Id);

      record(
        "Candidate applies to Job A1 using stored profile resume fallback",
        res.status === 201 &&
          res.data?.success === true &&
          res.data?.data?.resume?.url === uploadedResumeUrl1,
        `status=${res.status}, appResumeUrl=${res.data?.data?.resume?.url}`
      );
    }

    // 4.5 Candidate A replaces their profile resume with Resume 2
    let uploadedResumeUrl2 = null;
    let uploadedDiskFileName2 = null;
    {
      const pdfContent2 = "%PDF-1.4 Replaced PDF Content for Candidate A V2";
      const formData = new FormData();
      formData.append(
        "resume",
        new Blob([pdfContent2], { type: "application/pdf" }),
        "shruti_vora_cv_v2_updated.pdf"
      );

      const res = await request("/api/candidate/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: formData,
      });

      const resumeData = res.data?.data?.resume;
      uploadedResumeUrl2 = resumeData?.url;
      if (uploadedResumeUrl2) {
        uploadedDiskFileName2 = path.basename(uploadedResumeUrl2);
        createdFilesOnDisk.push(path.join(resumesDirectory, uploadedDiskFileName2));
      }

      record(
        "POST /api/candidate/resume replaces candidate profile resume with V2",
        res.status === 200 &&
          res.data?.success === true &&
          resumeData?.originalName === "shruti_vora_cv_v2_updated.pdf" &&
          uploadedResumeUrl2 !== uploadedResumeUrl1,
        `status=${res.status}, newUrl=${uploadedResumeUrl2}`
      );
    }

    // 4.6 Verify Application 1 still retains Resume 1 (Preservation of submitted resume)
    {
      const applicationDoc = await Application.findById(app1Id).lean();
      const firstResumeFileExists = fs.existsSync(
        path.join(resumesDirectory, uploadedDiskFileName1)
      );

      record(
        "Preservation Check: Application retains original resume snapshot and file is safely preserved",
        applicationDoc?.resume?.url === uploadedResumeUrl1 &&
          applicationDoc?.resume?.originalName === "shruti_vora_cv_v1.pdf" &&
          firstResumeFileExists === true,
        `appResumeUrl=${applicationDoc?.resume?.url}, diskFileKept=${firstResumeFileExists}`
      );
    }

    // =================================================================
    // SUITE 5: RESUME VALIDATION & REJECTIONS
    // =================================================================
    console.log("\n--- 5. Resume Upload Validation & Edge Cases ---");

    // 5.1 Unsupported file type (e.g. .txt / text/plain)
    {
      const formData = new FormData();
      formData.append(
        "resume",
        new Blob(["Invalid text format content"], { type: "text/plain" }),
        "document.txt"
      );

      const res = await request("/api/candidate/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: formData,
      });

      record(
        "POST /api/candidate/resume rejects unsupported file format (.txt) with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 5.2 Oversized file (> 5MB)
    {
      const largeBuffer = new Uint8Array(6 * 1024 * 1024); // 6MB
      const formData = new FormData();
      formData.append(
        "resume",
        new Blob([largeBuffer], { type: "application/pdf" }),
        "huge_resume.pdf"
      );

      const res = await request("/api/candidate/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: formData,
      });

      record(
        "POST /api/candidate/resume rejects file exceeding 5MB limit with 400",
        res.status === 400 &&
          res.data?.success === false &&
          res.data?.message?.toLowerCase().includes("5mb"),
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // 5.3 Missing resume file in upload
    {
      const formData = new FormData();
      formData.append("otherField", "test");

      const res = await request("/api/candidate/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
        body: formData,
      });

      record(
        "POST /api/candidate/resume rejects missing file with 400",
        res.status === 400 && res.data?.success === false,
        `status=${res.status}, message=${res.data?.message}`
      );
    }

    // =================================================================
    // SUITE 6: SECURE RESUME DOWNLOAD
    // =================================================================
    console.log("\n--- 6. Secure Resume Download ---");

    // 6.1 Candidate A downloads their own current resume (GET /api/candidate/resume/download)
    {
      const res = await request("/api/candidate/resume/download", {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });

      record(
        "GET /api/candidate/resume/download streams candidate's own resume document",
        res.status === 200 && res.contentType.includes("application/pdf"),
        `status=${res.status}, contentType=${res.contentType}`
      );
    }

    // 6.2 Candidate B (no resume uploaded) attempts download -> 404
    {
      const res = await request("/api/candidate/resume/download", {
        headers: { Authorization: `Bearer ${tokenCandidateB}` },
      });

      record(
        "GET /api/candidate/resume/download returns 404 when candidate has no resume",
        res.status === 404,
        `status=${res.status}`
      );
    }

    // 6.3 Authorized Recruiter A downloads Application 1's resume (GET /api/applications/:id/resume)
    {
      const res = await request(`/api/applications/${app1Id}/resume`, {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      record(
        "GET /api/applications/:id/resume downloads application resume for authorized company recruiter",
        res.status === 200 && res.contentType.includes("application/pdf"),
        `status=${res.status}, contentType=${res.contentType}`
      );
    }

    // 6.4 Cross-Company Recruiter B attempts to download Company A Application 1 resume -> 404
    {
      const res = await request(`/api/applications/${app1Id}/resume`, {
        headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      });

      record(
        "GET /api/applications/:id/resume blocks cross-company recruiter with 404",
        res.status === 404,
        `status=${res.status}`
      );
    }

    // =================================================================
    // SUITE 7: ROLE & ACCESS CONTROL RESTRICTIONS
    // =================================================================
    console.log("\n--- 7. Security & Role Authorization Boundaries ---");

    // 7.1 Candidate blocked from recruiter application resume endpoint -> 403
    {
      const res = await request(`/api/applications/${app1Id}/resume`, {
        headers: { Authorization: `Bearer ${tokenCandidateA}` },
      });
      record(
        "Access Control: Candidate blocked from /api/applications/:id/resume -> Returns 403",
        res.status === 403,
        `status=${res.status}`
      );
    }

    // 7.2 Recruiter blocked from candidate profile endpoint -> 403
    {
      const res = await request("/api/candidate/profile", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Access Control: Recruiter blocked from /api/candidate/profile -> Returns 403",
        res.status === 403,
        `status=${res.status}`
      );
    }

    // 7.3 Recruiter blocked from candidate resume upload endpoint -> 403
    {
      const formData = new FormData();
      formData.append(
        "resume",
        new Blob(["%PDF-1.4 test"], { type: "application/pdf" }),
        "cv.pdf"
      );
      const res = await request("/api/candidate/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: formData,
      });
      record(
        "Access Control: Recruiter blocked from /api/candidate/resume -> Returns 403",
        res.status === 403,
        `status=${res.status}`
      );
    }

    // 7.4 Unauthenticated request blocked -> 401
    {
      const res = await request("/api/candidate/profile");
      record(
        "Access Control: Unauthenticated profile request blocked -> Returns 401",
        res.status === 401,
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
    console.log("Cleaning up test records and uploaded test files...");
    try {
      // Clean up disk files
      for (const f of createdFilesOnDisk) {
        if (fs.existsSync(f)) {
          try {
            fs.unlinkSync(f);
          } catch (_) {}
        }
      }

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
