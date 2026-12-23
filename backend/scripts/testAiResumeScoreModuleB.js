/**
 * Day 8 – Module B: AI Resume Score Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401
 * 2. Candidate role access blocked with 403 Forbidden
 * 3. Cross-company access blocked with 404 (Multi-tenant data isolation)
 * 4. Invalid application ID format rejected with 400
 * 5. Application without resume rejected with 400
 * 6. Non-existent file on disk rejected with 404
 * 7. AI unconfigured credential safety: clear 503 error returned with required setup
 * 8. GET on un-scored application returns 200 with null score
 * 9. POST score executes and stores COMPLETED 0–100 score in MongoDB
 * 10. Criteria breakdown evaluation: verifies 5 weighted criteria totaling 100 with awarded/deducted notes
 * 11. GET score returns stored scoring document with complete criteria breakdown and strengths/gaps
 * 12. Repeated scoring / Recalculation: increments analysisVersion and updates score safely
 * 13. Insufficient resume data handling: flags sparse resume with insufficientData and LOW confidence
 * 14. Concurrent scoring safety: multiple simultaneous scoring requests handled cleanly
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const fs = require("fs");
const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const ResumeScore = require("../src/models/ResumeScore");
const { generateAccessToken } = require("../src/utils/token");
const { resumesDirectory } = require("../src/middleware/upload");
const aiService = require("../src/services/aiService");

let server;
let baseUrl;
const results = [];
const createdFilePaths = [];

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

// Minimal valid PDF binary generator
function createMinimalPdfBuffer(text) {
  const content = `BT /F1 12 Tf 50 700 Td (${text}) Tj ET`;
  const stream = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  const pdf = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
    `4 0 obj ${stream} endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    "xref",
    "0 6",
    "0000000000 65535 f ",
    "0000000010 00000 n ",
    "0000000060 00000 n ",
    "00000000117 00000 n ",
    `0000000240 00000 n `,
    `0000000350 00000 n `,
    "trailer << /Size 6 /Root 1 0 R >>",
    "startxref",
    "420",
    "%%EOF",
  ].join("\n");
  return Buffer.from(pdf, "utf-8");
}

async function runTests() {
  console.log("================================================================================");
  console.log("🚀 STARTING DAY 8 – MODULE B: AI RESUME SCORE TEST SUITE");
  console.log("================================================================================\n");

  let companyA, companyB;
  let recruiterA, candidateUser;
  let jobA;
  let appValid, appCompanyB, appNoResume, appMissingDiskFile, appSparse;
  let tokenRecruiterA, tokenCandidate;

  try {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
    await mongoose.connect(mongoUri);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    if (!fs.existsSync(resumesDirectory)) {
      fs.mkdirSync(resumesDirectory, { recursive: true });
    }

    const timestamp = Date.now();
    // 1. Create Company A & Company B
    companyA = await Company.create({
      name: `Score Test Company Alpha ${timestamp}`,
      email: `alpha_${timestamp}@score-test.com`,
      website: "https://score-alpha.test",
      description: "Company A for Resume Score testing",
      industry: "Technology",
      status: "ACTIVE",
    });

    companyB = await Company.create({
      name: `Score Test Company Beta ${timestamp}`,
      email: `beta_${timestamp}@score-test.com`,
      website: "https://score-beta.test",
      description: "Company B for Resume Score testing",
      industry: "Finance",
      status: "ACTIVE",
    });

    // 2. Create Recruiter in Company A
    recruiterA = await User.create({
      firstName: "Alice",
      lastName: "Recruiter",
      email: `alice.recruiter.${Date.now()}@score-alpha.test`,
      password: "password123",
      role: "RECRUITER",
      companyId: companyA._id,
      isEmailVerified: true,
    });

    const createCandidate = async (suffix) => {
      return await User.create({
        firstName: `Bob${suffix}`,
        lastName: "Candidate",
        email: `bob.candidate.${suffix}.${Date.now()}@candidate.test`,
        password: "password123",
        role: "CANDIDATE",
        isEmailVerified: true,
      });
    };

    candidateUser = await createCandidate("1");
    const candidate2 = await createCandidate("2");
    const candidate3 = await createCandidate("3");
    const candidate4 = await createCandidate("4");
    const candidate5 = await createCandidate("5");

    tokenRecruiterA = generateAccessToken({
      userId: recruiterA._id.toString(),
      role: recruiterA.role,
      companyId: companyA._id.toString(),
    });
    tokenCandidate = generateAccessToken({
      userId: candidateUser._id.toString(),
      role: candidateUser.role,
    });

    // 3. Create Job in Company A
    jobA = await Job.create({
      companyId: companyA._id,
      createdBy: recruiterA._id,
      title: "Senior Full Stack Engineer",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      experienceMin: 4,
      experienceMax: 8,
      requiredSkills: ["Node.js", "React", "TypeScript", "PostgreSQL", "Docker"],
      preferredSkills: ["AWS", "GraphQL", "Redis"],
      description: "Looking for a seasoned Senior Full Stack Engineer to lead web platform development.",
      responsibilities: "Architect microservices, maintain frontend design system, optimize database queries.",
      requirements: "Minimum 4 years experience with React, Node.js, and relational databases.",
      status: "PUBLISHED",
    });

    // 4. Create Resume Files on Disk
    const validPdfPath = path.join(resumesDirectory, `test-score-resume-${Date.now()}.pdf`);
    const validResumeContent =
      "Bob Candidate, Full Stack Developer with 5 years experience in React, Node.js, TypeScript, and PostgreSQL. Built scalable APIs and responsive cloud applications at Acme Corp. B.S. in Computer Science.";
    fs.writeFileSync(validPdfPath, createMinimalPdfBuffer(validResumeContent));
    createdFilePaths.push(validPdfPath);

    const sparsePdfPath = path.join(resumesDirectory, `test-sparse-resume-${Date.now()}.pdf`);
    fs.writeFileSync(sparsePdfPath, createMinimalPdfBuffer("Bob. Looking for work."));
    createdFilePaths.push(sparsePdfPath);

    // 5. Create Applications
    appValid = await Application.create({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      applicationStatus: "APPLIED",
      resume: {
        url: `/uploads/resumes/${path.basename(validPdfPath)}`,
        originalName: "Bob_Candidate_Resume.pdf",
        mimeType: "application/pdf",
        size: fs.statSync(validPdfPath).size,
        uploadedAt: new Date(),
      },
    });

    appSparse = await Application.create({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidate2._id,
      applicationStatus: "APPLIED",
      resume: {
        url: `/uploads/resumes/${path.basename(sparsePdfPath)}`,
        originalName: "Sparse_Resume.pdf",
        mimeType: "application/pdf",
        size: fs.statSync(sparsePdfPath).size,
        uploadedAt: new Date(),
      },
    });

    appCompanyB = await Application.create({
      jobId: jobA._id,
      companyId: companyB._id, // Owned by Company B!
      candidateId: candidate3._id,
      applicationStatus: "APPLIED",
      resume: {
        url: `/uploads/resumes/${path.basename(validPdfPath)}`,
        originalName: "Bob_Resume_B.pdf",
        mimeType: "application/pdf",
        size: 500,
        uploadedAt: new Date(),
      },
    });

    // Application with no resume attachment (inserted directly bypassing mongoose validation)
    const noResumeDoc = await Application.collection.insertOne({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidate4._id,
      applicationStatus: "APPLIED",
      resume: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    appNoResume = { _id: noResumeDoc.insertedId };

    appMissingDiskFile = await Application.create({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidate5._id,
      applicationStatus: "APPLIED",
      resume: {
        url: `/uploads/resumes/non_existent_file_${Date.now()}.pdf`,
        originalName: "Ghost.pdf",
        mimeType: "application/pdf",
        size: 2048,
        uploadedAt: new Date(),
      },
    });

    console.log("📦 Test fixtures initialized successfully.\n");

    // =========================================================================
    // TEST 1: Unauthorized request rejected with 401
    // =========================================================================
    {
      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "POST",
      });
      record(
        "Unauthorized access blocked with 401",
        res.status === 401,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 2: Candidate role blocked with 403 Forbidden
    // =========================================================================
    {
      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCandidate}` },
      });
      record(
        "Candidate role access blocked with 403 Forbidden",
        res.status === 403,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 3: Cross-company access rejected with 404 (Multi-tenant isolation)
    // =========================================================================
    {
      const res = await request(`/api/applications/${appCompanyB._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Cross-company tenant access rejected with 404 Not Found",
        res.status === 404,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 4: Invalid application ID rejected with 400
    // =========================================================================
    {
      const res = await request("/api/applications/invalid-id-xyz/resume/score", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Invalid application ID rejected with 400",
        res.status === 400,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 5: Application without resume rejected with 400
    // =========================================================================
    {
      const res = await request(`/api/applications/${appNoResume._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Application without resume rejected with 400",
        res.status === 400,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 6: Application with missing resume file on disk rejected with 404
    // =========================================================================
    {
      const res = await request(`/api/applications/${appMissingDiskFile._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "Missing resume file on disk rejected with 404",
        res.status === 404,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 7: GET on un-scored application returns 200 with score: null
    // =========================================================================
    {
      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      record(
        "GET score on unscored application returns 200 with null score",
        res.status === 200 && res.data?.data?.score === null,
        `HTTP ${res.status}`
      );
    }

    // =========================================================================
    // TEST 8: AI unconfigured credential safety returns 503
    // =========================================================================
    {
      const origFn = aiService.getAiConfigStatus;
      aiService.getAiConfigStatus = () => ({
        provider: "gemini",
        isConfigured: false,
        model: "gemini-3.5-flash",
        requiredEnvKey: "GEMINI_API_KEY",
      });

      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      aiService.getAiConfigStatus = origFn;

      record(
        "Unconfigured AI credentials return 503 with actionable setup message",
        res.status === 503 && res.data?.message?.includes("GEMINI_API_KEY"),
        `HTTP ${res.status}: '${res.data?.message}'`
      );
    }

    // =========================================================================
    // TEST 9 & 10: Successful POST score execution & Criteria Breakdown
    // =========================================================================
    let initialScoreDoc = null;
    {
      const origScoreFn = aiService.scoreResumeWithAI;
      aiService.scoreResumeWithAI = async () => ({
        overallScore: 84,
        scoreTier: "STRONG",
        confidenceLevel: "HIGH",
        insufficientData: false,
        insufficientDataReason: "",
        summary: "Candidate demonstrates strong full-stack skills matching React, Node.js, and TypeScript requirements.",
        criteriaBreakdown: [
          {
            criterion: "Skills Match & Technical Competency",
            category: "SKILLS",
            weight: 35,
            score: 30,
            maxScore: 35,
            explanation: "Matches 4 of 5 required technical skills.",
            awardedNotes: "Strong React, Node.js, TypeScript knowledge evidenced.",
            deductedNotes: "Docker knowledge is not evidenced.",
          },
          {
            criterion: "Relevant Work Experience & Responsibilities",
            category: "EXPERIENCE",
            weight: 25,
            score: 22,
            maxScore: 25,
            explanation: "5 years of experience directly meets the 4-8 year requirement.",
            awardedNotes: "Built scalable production web applications.",
            deductedNotes: "Senior architectural leadership scope could be more detailed.",
          },
          {
            criterion: "Projects & Practical Application",
            category: "PROJECTS",
            weight: 15,
            score: 12,
            maxScore: 15,
            explanation: "Practical full-stack development demonstrated.",
            awardedNotes: "Cloud applications and APIs built.",
            deductedNotes: "No public GitHub or demo links included.",
          },
          {
            criterion: "Education & Professional Credentials",
            category: "EDUCATION",
            weight: 15,
            score: 12,
            maxScore: 15,
            explanation: "B.S. in Computer Science meets education baseline.",
            awardedNotes: "Accredited Computer Science degree.",
            deductedNotes: "No cloud certifications listed.",
          },
          {
            criterion: "Resume Completeness & Presentation",
            category: "COMPLETENESS",
            weight: 10,
            score: 8,
            maxScore: 10,
            explanation: "Clear and coherent chronological resume.",
            awardedNotes: "Verified contact info and clean layout.",
            deductedNotes: "Could include more quantifiable business outcomes.",
          },
        ],
        strengths: ["Strong JavaScript/TypeScript ecosystem alignment", "Relevant 5 years experience"],
        skillGaps: ["No Docker containerization evidenced", "No Redis mentioned"],
        missingQualifications: ["Cloud certifications missing"],
        improvementSuggestions: ["Add quantifiable metrics to project outcomes", "Include GitHub links"],
        aiProvider: "gemini",
        aiModel: "gemini-3.5-flash",
      });

      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      aiService.scoreResumeWithAI = origScoreFn;

      initialScoreDoc = res.data?.data;
      const has5Criteria = initialScoreDoc?.criteriaBreakdown?.length === 5;
      const weightSum = (initialScoreDoc?.criteriaBreakdown || []).reduce((acc, c) => acc + c.weight, 0);

      record(
        "POST score executes and stores COMPLETED 0–100 score in MongoDB",
        res.status === 200 &&
          initialScoreDoc?.status === "COMPLETED" &&
          initialScoreDoc?.overallScore === 84 &&
          initialScoreDoc?.scoreTier === "STRONG",
        `Score: ${initialScoreDoc?.overallScore}/100, Tier: ${initialScoreDoc?.scoreTier}`
      );

      record(
        "Criteria breakdown verifies 5 weighted criteria totaling 100 points with awarded/deducted notes",
        has5Criteria && weightSum === 100 && Boolean(initialScoreDoc?.criteriaBreakdown[0]?.awardedNotes),
        `Criteria Count: ${initialScoreDoc?.criteriaBreakdown?.length}, Total Weight: ${weightSum} pts`
      );
    }

    // =========================================================================
    // TEST 11: GET score returns stored scoring document
    // =========================================================================
    {
      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      const retrievedScore = res.data?.data?.score;
      record(
        "GET score returns stored scoring document with complete criteria breakdown and strengths",
        res.status === 200 &&
          retrievedScore?._id === initialScoreDoc?._id &&
          retrievedScore?.overallScore === 84 &&
          retrievedScore?.strengths?.length > 0,
        `HTTP 200, Score ID: ${retrievedScore?._id}, Score: ${retrievedScore?.overallScore}`
      );
    }

    // =========================================================================
    // TEST 12: Repeated scoring / Recalculation increments analysisVersion
    // =========================================================================
    {
      const origScoreFn = aiService.scoreResumeWithAI;
      aiService.scoreResumeWithAI = async () => ({
        overallScore: 88,
        scoreTier: "EXCELLENT",
        confidenceLevel: "HIGH",
        insufficientData: false,
        insufficientDataReason: "",
        summary: "Recalculated score with updated profile credentials.",
        criteriaBreakdown: [
          { criterion: "Skills Match & Technical Competency", category: "SKILLS", weight: 35, score: 32, maxScore: 35, explanation: "Excellent skills.", awardedNotes: "+React", deductedNotes: "-None" },
          { criterion: "Relevant Work Experience", category: "EXPERIENCE", weight: 25, score: 23, maxScore: 25, explanation: "Relevant experience.", awardedNotes: "+5yr", deductedNotes: "-None" },
          { criterion: "Projects & Practical Application", category: "PROJECTS", weight: 15, score: 13, maxScore: 15, explanation: "Projects built.", awardedNotes: "+APIs", deductedNotes: "-None" },
          { criterion: "Education & Credentials", category: "EDUCATION", weight: 15, score: 12, maxScore: 15, explanation: "BS CS.", awardedNotes: "+Degree", deductedNotes: "-None" },
          { criterion: "Resume Completeness", category: "COMPLETENESS", weight: 10, score: 8, maxScore: 10, explanation: "Clean resume.", awardedNotes: "+Format", deductedNotes: "-None" },
        ],
        strengths: ["Strong technical match"],
        skillGaps: [],
        missingQualifications: [],
        improvementSuggestions: [],
        aiProvider: "gemini",
        aiModel: "gemini-3.5-flash",
      });

      const res = await request(`/api/applications/${appValid._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
        body: { forceRecalculate: true },
      });

      aiService.scoreResumeWithAI = origScoreFn;

      const updatedScore = res.data?.data;
      record(
        "Repeated scoring recalculates and safely increments analysisVersion",
        res.status === 200 &&
          updatedScore?.overallScore === 88 &&
          updatedScore?.analysisVersion === 2,
        `Version: ${updatedScore?.analysisVersion}, New Score: ${updatedScore?.overallScore}/100`
      );
    }

    // =========================================================================
    // TEST 13: Insufficient resume data handling
    // =========================================================================
    {
      const origScoreFn = aiService.scoreResumeWithAI;
      aiService.scoreResumeWithAI = async () => ({
        overallScore: 35,
        scoreTier: "INSUFFICIENT_DATA",
        confidenceLevel: "LOW",
        insufficientData: true,
        insufficientDataReason: "The resume contains only 4 words without job history, technical skills, or education.",
        summary: "Insufficient data to perform a conclusive qualification match.",
        criteriaBreakdown: [
          { criterion: "Skills Match", category: "SKILLS", weight: 35, score: 10, maxScore: 35, explanation: "No technical skills listed.", awardedNotes: "None", deductedNotes: "Missing all required skills." },
          { criterion: "Work Experience", category: "EXPERIENCE", weight: 25, score: 8, maxScore: 25, explanation: "No work history listed.", awardedNotes: "None", deductedNotes: "Experience unstated." },
          { criterion: "Projects", category: "PROJECTS", weight: 15, score: 5, maxScore: 15, explanation: "No projects.", awardedNotes: "None", deductedNotes: "No projects." },
          { criterion: "Education", category: "EDUCATION", weight: 15, score: 7, maxScore: 15, explanation: "No education.", awardedNotes: "None", deductedNotes: "No degrees." },
          { criterion: "Completeness", category: "COMPLETENESS", weight: 10, score: 5, maxScore: 10, explanation: "Extremely sparse.", awardedNotes: "None", deductedNotes: "Sparse text." },
        ],
        strengths: [],
        skillGaps: ["All required skills unstated"],
        missingQualifications: ["Missing required years of experience"],
        improvementSuggestions: ["Upload a full comprehensive resume with work experience and skills"],
        aiProvider: "gemini",
        aiModel: "gemini-3.5-flash",
      });

      const res = await request(`/api/applications/${appSparse._id}/resume/score`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      aiService.scoreResumeWithAI = origScoreFn;

      const sparseDoc = res.data?.data;
      record(
        "Sparse resume correctly flags insufficientData: true and confidenceLevel: LOW",
        res.status === 200 &&
          sparseDoc?.insufficientData === true &&
          sparseDoc?.confidenceLevel === "LOW" &&
          sparseDoc?.scoreTier === "INSUFFICIENT_DATA",
        `InsufficientData: ${sparseDoc?.insufficientData}, Confidence: ${sparseDoc?.confidenceLevel}, Tier: ${sparseDoc?.scoreTier}`
      );
    }

    // =========================================================================
    // TEST 14: Concurrent scoring safety
    // =========================================================================
    {
      const origScoreFn = aiService.scoreResumeWithAI;
      aiService.scoreResumeWithAI = async () => ({
        overallScore: 80,
        scoreTier: "STRONG",
        confidenceLevel: "HIGH",
        insufficientData: false,
        insufficientDataReason: "",
        summary: "Concurrent evaluation complete.",
        criteriaBreakdown: [
          { criterion: "Skills Match", category: "SKILLS", weight: 35, score: 28, maxScore: 35, explanation: "Good skills.", awardedNotes: "+Skills", deductedNotes: "-None" },
          { criterion: "Work Experience", category: "EXPERIENCE", weight: 25, score: 20, maxScore: 25, explanation: "Experience verified.", awardedNotes: "+Exp", deductedNotes: "-None" },
          { criterion: "Projects", category: "PROJECTS", weight: 15, score: 12, maxScore: 15, explanation: "Projects verified.", awardedNotes: "+Projects", deductedNotes: "-None" },
          { criterion: "Education", category: "EDUCATION", weight: 15, score: 12, maxScore: 15, explanation: "Education verified.", awardedNotes: "+Edu", deductedNotes: "-None" },
          { criterion: "Completeness", category: "COMPLETENESS", weight: 10, score: 8, maxScore: 10, explanation: "Complete.", awardedNotes: "+Format", deductedNotes: "-None" },
        ],
        strengths: ["Solid match"],
        skillGaps: [],
        missingQualifications: [],
        improvementSuggestions: [],
        aiProvider: "gemini",
        aiModel: "gemini-3.5-flash",
      });

      const [res1, res2] = await Promise.all([
        request(`/api/applications/${appValid._id}/resume/score`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenRecruiterA}` },
          body: { forceRecalculate: true },
        }),
        request(`/api/applications/${appSparse._id}/resume/score`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenRecruiterA}` },
          body: { forceRecalculate: true },
        }),
      ]);

      aiService.scoreResumeWithAI = origScoreFn;

      record(
        "Multiple simultaneous scoring requests handled smoothly across applications",
        res1.status === 200 && res2.status === 200,
        `Req1: HTTP ${res1.status}, Req2: HTTP ${res2.status}`
      );
    }
  } catch (err) {
    console.error("Fatal Test Suite Error:", err);
  } finally {
    console.log("\n🧹 Cleaning up test artifacts and database entries...");
    for (const f of createdFilePaths) {
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch (_) {}
      }
    }

    try {
      if (companyA) await Company.deleteOne({ _id: companyA._id });
      if (companyB) await Company.deleteOne({ _id: companyB._id });
      if (recruiterA) await User.deleteOne({ _id: recruiterA._id });
      if (candidateUser) await User.deleteOne({ _id: candidateUser._id });
      if (jobA) await Job.deleteOne({ _id: jobA._id });
      await Application.deleteMany({
        _id: { $in: [appValid?._id, appSparse?._id, appCompanyB?._id, appNoResume?._id, appMissingDiskFile?._id].filter(Boolean) },
      });
      await ResumeScore.deleteMany({
        applicationId: { $in: [appValid?._id, appSparse?._id, appCompanyB?._id, appNoResume?._id, appMissingDiskFile?._id].filter(Boolean) },
      });
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr.message);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    console.log("✅ Teardown complete.\n");

    const total = results.length;
    const passed = results.filter((r) => r.passed).length;
    const failed = total - passed;

    console.log("================================================================================");
    console.log("📊 TEST EXECUTION SUMMARY");
    console.log("================================================================================");
    console.log(`Total Tests Run: ${total}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed === 0) {
      console.log("\n🎉 ALL TESTS PASSED SUCCESSFULLY!\n");
    } else {
      console.log(`\n❌ ${failed} TEST(S) FAILED.\n`);
      process.exitCode = 1;
    }
  }
}

runTests();
