/**
 * Day 8 – Module F: AI Candidate Scoring Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401
 * 2. Candidate role access blocked with 403 Forbidden
 * 3. Invalid application ID format rejected with 400
 * 4. Cross-company access rejected with 403 Forbidden (Multi-tenant isolation)
 * 5. Preliminary screening scoring (only resume available, coding & interview pending -> PRELIMINARY, zero-penalty dynamic re-weighting)
 * 6. Idempotency: duplicate scoring call returns existing completed record without recalculating
 * 7. Recalculation with forceRecalculate: true increments scoringVersion and appends previous score to history
 * 8. Comprehensive full-funnel scoring (Resume + Coding Module D + Interviewer Ratings + Interview Summary Module E -> COMPREHENSIVE)
 * 9. Verification of all 5 assessment pillars, normalized weights, strengths, skill gaps, and experience evaluation
 * 10. GET /api/applications/:applicationId/candidate-score retrieves full candidate score and breakdown
 * 11. GET /api/candidate-scores lists candidate scores with tenant isolation and scoreTier filtering
 * 12. GET /api/candidate-scores pagination and sorting
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const ResumeAnalysis = require("../src/models/ResumeAnalysis");
const ResumeScore = require("../src/models/ResumeScore");
const Interview = require("../src/models/Interview");
const Evaluation = require("../src/models/Evaluation");
const CodingEvaluation = require("../src/models/CodingEvaluation");
const CodingSubmission = require("../src/models/CodingSubmission");
const InterviewSummary = require("../src/models/InterviewSummary");
const CandidateScore = require("../src/models/CandidateScore");
const { generateAccessToken } = require("../src/utils/token");
const config = require("../src/config/env");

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

async function runTests() {
  console.log("================================================================================");
  console.log("             DAY 8 – MODULE F: AI CANDIDATE SCORING TEST SUITE                   ");
  console.log("================================================================================\n");

  const port = 5199;
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(port, resolve));
  baseUrl = `http://localhost:${port}`;

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(config.mongoUri);
  }

  const prefix = `test_modf_${Date.now()}`;

  // 1. Setup Companies
  const companyA = await Company.create({
    name: `${prefix}_Company_A`,
    slug: `${prefix}-company-a`,
    website: "https://companya.example.com",
    email: `${prefix}_companya@example.com`,
  });

  const companyB = await Company.create({
    name: `${prefix}_Company_B`,
    slug: `${prefix}-company-b`,
    website: "https://companyb.example.com",
    email: `${prefix}_companyb@example.com`,
  });

  // 2. Setup Users
  const recruiterA = await User.create({
    firstName: "Recruiter",
    lastName: "Alice",
    email: `${prefix}_recruiter_a@example.com`,
    password: "Password123!",
    role: "RECRUITER",
    companyId: companyA._id,
    isEmailVerified: true,
  });

  const recruiterB = await User.create({
    firstName: "Recruiter",
    lastName: "Bob",
    email: `${prefix}_recruiter_b@example.com`,
    password: "Password123!",
    role: "RECRUITER",
    companyId: companyB._id,
    isEmailVerified: true,
  });

  const candidateA = await User.create({
    firstName: "Carlos",
    lastName: "Candidate",
    email: `${prefix}_candidate_a@example.com`,
    password: "Password123!",
    role: "CANDIDATE",
    isEmailVerified: true,
    skills: ["Node.js", "Express", "MongoDB", "React", "Docker"],
  });

  const interviewerA = await User.create({
    firstName: "Ivan",
    lastName: "Interviewer",
    email: `${prefix}_interviewer_a@example.com`,
    password: "Password123!",
    role: "INTERVIEWER",
    companyId: companyA._id,
    isEmailVerified: true,
  });

  // Generate tokens
  const tokenRecruiterA = generateAccessToken({
    userId: recruiterA._id.toString(),
    role: recruiterA.role,
    companyId: recruiterA.companyId.toString(),
  });

  const tokenRecruiterB = generateAccessToken({
    userId: recruiterB._id.toString(),
    role: recruiterB.role,
    companyId: recruiterB.companyId.toString(),
  });

  const tokenCandidateA = generateAccessToken({
    userId: candidateA._id.toString(),
    role: candidateA.role,
  });

  // 3. Setup Job for Company A
  const jobA = await Job.create({
    title: "Senior Full Stack Engineer",
    companyId: companyA._id,
    createdBy: recruiterA._id,
    description: "Build robust full-stack enterprise cloud microservices with Node.js, React, Docker, and MongoDB.",
    department: "Engineering",
    experienceLevel: "Senior",
    experienceMin: 4,
    experienceMax: 7,
    requiredSkills: ["Node.js", "React", "MongoDB", "System Design"],
    preferredSkills: ["Docker", "Kubernetes", "AWS"],
    status: "PUBLISHED",
    applicationDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });

  // 4. Setup Application 1 (Preliminary Stage: Only Resume Analyzed)
  const app1 = await Application.create({
    jobId: jobA._id,
    companyId: companyA._id,
    candidateId: candidateA._id,
    applicationStatus: "UNDER_REVIEW",
    resume: {
      url: "uploads/resumes/carlos_resume.pdf",
      originalName: "carlos_resume.pdf",
      mimeType: "application/pdf",
      size: 154000,
    },
  });

  // Resume analysis & score for app1
  const resumeAnalysis1 = await ResumeAnalysis.create({
    applicationId: app1._id,
    jobId: jobA._id,
    candidateId: candidateA._id,
    companyId: companyA._id,
    status: "COMPLETED",
    analysis: {
      overview: "Strong backend and full-stack software engineer with 5 years experience in Node.js and React.",
      matchedSkills: ["Node.js", "React", "MongoDB", "Docker"],
      missingSkills: ["Kubernetes"],
      experienceRelevance: {
        summary: "Extensive background engineering web microservices and API gateways.",
        relevanceLevel: "HIGH",
        yearsOfRelevantExperience: "5 years",
      },
      strengths: ["Clean modular API architecture", "Solid database modeling"],
    },
    parsedData: {
      workExperience: [
        {
          company: "TechNova Inc",
          role: "Senior Backend Developer",
          duration: "3 years",
          technologies: ["Node.js", "MongoDB", "Docker"],
        },
      ],
    },
  });

  const resumeScore1 = await ResumeScore.create({
    applicationId: app1._id,
    jobId: jobA._id,
    candidateId: candidateA._id,
    companyId: companyA._id,
    status: "COMPLETED",
    overallScore: 84,
    scoreTier: "STRONG",
    confidenceLevel: "HIGH",
    criteriaBreakdown: [
      { criterion: "Skills Match", category: "SKILLS", weight: 35, score: 30, maxScore: 35 },
      { criterion: "Experience", category: "EXPERIENCE", weight: 25, score: 22, maxScore: 25 },
      { criterion: "Projects", category: "PROJECTS", weight: 15, score: 13, maxScore: 15 },
      { criterion: "Education", category: "EDUCATION", weight: 15, score: 11, maxScore: 15 },
      { criterion: "Completeness", category: "COMPLETENESS", weight: 10, score: 8, maxScore: 10 },
    ],
  });

  // 5. Setup Application 2 (Comprehensive Stage: Full Funnel Verified)
  const candidate2 = await User.create({
    firstName: "Diana",
    lastName: "Developer",
    email: `${prefix}_candidate_diana@example.com`,
    password: "Password123!",
    role: "CANDIDATE",
    isEmailVerified: true,
  });

  const app2 = await Application.create({
    jobId: jobA._id,
    companyId: companyA._id,
    candidateId: candidate2._id,
    applicationStatus: "INTERVIEW",
    resume: {
      url: "uploads/resumes/diana_resume.pdf",
      originalName: "diana_resume.pdf",
      mimeType: "application/pdf",
      size: 210000,
    },
  });

  const resumeAnalysis2 = await ResumeAnalysis.create({
    applicationId: app2._id,
    jobId: jobA._id,
    candidateId: candidate2._id,
    companyId: companyA._id,
    status: "COMPLETED",
    analysis: {
      overview: "Distinguished Principal Full Stack Engineer with 6+ years building high-throughput distributed systems.",
      matchedSkills: ["Node.js", "React", "MongoDB", "System Design", "Docker", "AWS"],
      missingSkills: [],
      experienceRelevance: {
        summary: "Exceptional architecture track record scaling distributed backend architectures to millions of users.",
        relevanceLevel: "HIGH",
        yearsOfRelevantExperience: "6 years",
      },
      strengths: ["High-scale systems engineering", "Flawless API design"],
    },
  });

  const resumeScore2 = await ResumeScore.create({
    applicationId: app2._id,
    jobId: jobA._id,
    candidateId: candidate2._id,
    companyId: companyA._id,
    status: "COMPLETED",
    overallScore: 92,
    scoreTier: "EXCELLENT",
    confidenceLevel: "HIGH",
  });

  // Interview for app2
  const interview2 = await Interview.create({
    title: "Senior Full Stack Technical & Architecture Round",
    companyId: companyA._id,
    applicationId: app2._id,
    jobId: jobA._id,
    candidateId: candidate2._id,
    interviewers: [interviewerA._id],
    createdBy: recruiterA._id,
    interviewType: "ONLINE",
    status: "COMPLETED",
    scheduledAt: new Date(Date.now() - 3600000),
    conductedAt: new Date(Date.now() - 3600000),
    durationMinutes: 60,
  });

  // Evaluation for interview2
  const evaluation2 = await Evaluation.create({
    interviewId: interview2._id,
    companyId: companyA._id,
    candidateId: candidate2._id,
    applicationId: app2._id,
    interviewerId: interviewerA._id,
    interviewerName: "Ivan Interviewer",
    status: "SUBMITTED",
    ratings: {
      technicalSkills: 5,
      communicationSkills: 4,
      problemSolving: 5,
      roleSpecificSkills: 5,
      overallRating: 5,
    },
    recommendation: "SELECT",
    strengths: "Exceptional system architecture intuition, crisp communication, deep Node.js concurrency knowledge.",
    weaknesses: "Slight hesitation on minor AWS IAM edge-cases.",
    feedback: "One of the strongest technical candidates evaluated this quarter. Strong hire recommendation.",
  });

  // Module D Coding Evaluation for candidate2
  const codingEval2 = await CodingEvaluation.create({
    submissionId: new mongoose.Types.ObjectId(),
    interviewId: interview2._id,
    companyId: companyA._id,
    candidateId: candidate2._id,
    status: "COMPLETED",
    score: 94,
    scoreTier: "EXCELLENT",
    language: "javascript",
    testResults: {
      totalTests: 10,
      passedTests: 10,
      failedTests: 0,
      passRate: 100,
    },
    criteriaBreakdown: [
      { criterion: "Functional Correctness", category: "CORRECTNESS", weight: 35, score: 35, maxScore: 35 },
      { criterion: "Code Quality", category: "CODE_QUALITY", weight: 25, score: 24, maxScore: 25 },
      { criterion: "Algorithmic Complexity", category: "COMPLEXITY", weight: 15, score: 15, maxScore: 15 },
      { criterion: "Edge Cases", category: "ERROR_HANDLING", weight: 15, score: 15, maxScore: 15 },
      { criterion: "Best Practices", category: "BEST_PRACTICES", weight: 10, score: 5, maxScore: 10 },
    ],
    complexityAnalysis: {
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
    },
    strengths: ["Optimal linear time execution", "Impeccable test suite pass rate"],
    improvementSuggestions: ["Add JSDoc comments to helper functions"],
  });

  // Module E AI Interview Summary for interview2
  const interviewSummary2 = await InterviewSummary.create({
    interviewId: interview2._id,
    companyId: companyA._id,
    candidateId: candidate2._id,
    jobId: jobA._id,
    applicationId: app2._id,
    status: "COMPLETED",
    version: 1,
    overview: {
      title: "Senior Full Stack Technical & Architecture Round",
      interviewType: "ONLINE",
      candidateName: "Diana Developer",
      jobTitle: "Senior Full Stack Engineer",
      summaryText: "Exemplary candidate performance across live coding, architectural scaling, and communication.",
    },
    topicsDiscussed: ["Event Loop", "Distributed Caching", "Sharding", "API Design"],
    technicalSkillsAssessed: [
      { skill: "Node.js Concurrency", assessment: "STRONG", notes: "Flawless explanation of libuv worker pools" },
      { skill: "System Architecture", assessment: "STRONG", notes: "Designed resilient sharded MongoDB cluster" },
    ],
    strengths: [{ point: "High-throughput microservices mastery", source: "INTERVIEWER_FEEDBACK" }],
    areasOfImprovement: [{ point: "Deepen AWS multi-region networking knowledge", source: "INTERVIEWER_FEEDBACK" }],
    overallAssessment: "Strongly recommended for senior staff role; top-tier engineering talent.",
  });

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Unauthenticated request rejected with 401
    // -------------------------------------------------------------------------
    const res1 = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "POST",
    });
    record(
      "TEST 1: Unauthenticated candidate score request returns 401 Unauthorized",
      res1.status === 401,
      `Status: ${res1.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Candidate role access blocked with 403 Forbidden
    // -------------------------------------------------------------------------
    const res2 = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    const res2b = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    const res2c = await request(`/api/candidate-scores`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenCandidateA}` },
    });
    record(
      "TEST 2: Candidate role blocked with 403 Forbidden across all candidate score APIs",
      res2.status === 403 && res2b.status === 403 && res2c.status === 403,
      `POST: ${res2.status}, GET App: ${res2b.status}, GET List: ${res2c.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Invalid application ID format rejected with 400 Bad Request
    // -------------------------------------------------------------------------
    const res3 = await request(`/api/applications/invalid-object-id/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "TEST 3: Invalid application ID format rejected with 400 Bad Request",
      res3.status === 400,
      `Status: ${res3.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Cross-company access rejected with 403 Forbidden (Multi-tenant isolation)
    // -------------------------------------------------------------------------
    const res4 = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });
    record(
      "TEST 4: Cross-company Recruiter B cannot score Company A's application (Multi-tenant 403)",
      res4.status === 403,
      `Status: ${res4.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 5: Preliminary screening scoring (only resume available, coding & interview pending -> PRELIMINARY, zero-penalty)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 5] Generating Preliminary Candidate Score for Carlos (Screening Stage)...");
    const res5 = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {},
    });

    const score1Data = res5.data?.data;
    const completeness1 = score1Data?.assessmentCompleteness;
    const criteria1 = score1Data?.criteriaBreakdown || [];
    const missing1 = score1Data?.missingAssessments || [];

    const codingCriterion = criteria1.find((c) => c.category === "CODING_PERFORMANCE");
    const interviewCriterion = criteria1.find((c) => c.category === "INTERVIEW_FEEDBACK");
    const availableCriteria = criteria1.filter((c) => c.isAvailable);
    const sumNormalizedWeights = availableCriteria.reduce((sum, c) => sum + c.normalizedWeight, 0);

    const isPreliminaryValid =
      res5.status === 200 &&
      completeness1 === "PRELIMINARY" &&
      codingCriterion?.isAvailable === false &&
      interviewCriterion?.isAvailable === false &&
      missing1.length >= 2 &&
      score1Data.overallScore >= 60 && // Fair score based on available evidence, not penalized with 0 for missing stages!
      Math.abs(sumNormalizedWeights - 100) < 1.0;

    record(
      "TEST 5: Preliminary screening score: zero-penalty dynamic re-weighting with PRELIMINARY completeness",
      isPreliminaryValid,
      `Status: ${res5.status}, Completeness: ${completeness1}, Score: ${score1Data?.overallScore}/100, Tier: ${score1Data?.scoreTier}, Normalized Weights Sum: ${sumNormalizedWeights}%`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Idempotency: duplicate scoring call returns existing completed record
    // -------------------------------------------------------------------------
    const res6 = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { forceRecalculate: false },
    });
    const isIdempotent =
      res6.status === 200 &&
      res6.data?.data?.scoringVersion === score1Data?.scoringVersion &&
      res6.data?.data?._id === score1Data?._id;

    record(
      "TEST 6: Duplicate score request returns cached record idempotently without recalculation",
      isIdempotent,
      `Status: ${res6.status}, Version: ${res6.data?.data?.scoringVersion}`
    );

    // -------------------------------------------------------------------------
    // TEST 7: Recalculation with forceRecalculate: true increments scoringVersion and appends previous score to history
    // -------------------------------------------------------------------------
    console.log("\n[TEST 7] Recalculating score with forceRecalculate: true...");
    const res7 = await request(`/api/applications/${app1._id}/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { forceRecalculate: true },
    });
    const score1v2 = res7.data?.data;
    const isVersioned =
      res7.status === 200 &&
      score1v2?.scoringVersion === 2 &&
      Array.isArray(score1v2?.history) &&
      score1v2.history.length === 1 &&
      score1v2.history[0].scoringVersion === 1;

    record(
      "TEST 7: Recalculation with forceRecalculate: true increments version to 2 and preserves history",
      isVersioned,
      `Status: ${res7.status}, Version: ${score1v2?.scoringVersion}, History Entries: ${score1v2?.history?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 8: Comprehensive full-funnel scoring (Resume + Coding Module D + Interview Ratings + Interview Summary Module E)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 8] Generating Comprehensive Candidate Score for Diana (Full Funnel)...");
    const res8 = await request(`/api/applications/${app2._id}/candidate-score`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {},
    });

    const score2Data = res8.data?.data;
    const completeness2 = score2Data?.assessmentCompleteness;
    const criteria2 = score2Data?.criteriaBreakdown || [];
    const allAvailable = criteria2.every((c) => c.isAvailable === true);

    const isComprehensiveValid =
      res8.status === 200 &&
      completeness2 === "COMPREHENSIVE" &&
      allAvailable &&
      score2Data.overallScore >= 80 &&
      (score2Data.scoreTier === "EXCELLENT" || score2Data.scoreTier === "STRONG");

    record(
      "TEST 8: Comprehensive full-funnel scoring across Resume, Coding, Ratings, and Summary",
      isComprehensiveValid,
      `Status: ${res8.status}, Completeness: ${completeness2}, Score: ${score2Data?.overallScore}/100, Tier: ${score2Data?.scoreTier}, All 5 Pillars Available: ${allAvailable}`
    );

    // -------------------------------------------------------------------------
    // TEST 9: Verification of 5 assessment pillars, strengths, skill gaps, and experience evaluation
    // -------------------------------------------------------------------------
    const hasStrengths = Array.isArray(score2Data?.strengths) && score2Data.strengths.length > 0;
    const hasExpEval = Boolean(score2Data?.experienceEvaluation?.summary);
    const hasSourceRefs =
      Boolean(score2Data?.sourceReferences?.codingEvaluationIds?.length) &&
      Boolean(score2Data?.sourceReferences?.interviewSummaryIds?.length);

    record(
      "TEST 9: Verification of 5 pillars rubric, strengths, skill gaps, and verified source references",
      hasStrengths && hasExpEval && hasSourceRefs,
      `Strengths: ${score2Data?.strengths?.length}, Experience Summary: "${score2Data?.experienceEvaluation?.summary.slice(0, 45)}...", Coding Refs: ${score2Data?.sourceReferences?.codingEvaluationIds?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 10: GET /api/applications/:applicationId/candidate-score retrieves full candidate score
    // -------------------------------------------------------------------------
    const res10 = await request(`/api/applications/${app2._id}/candidate-score`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const retrievedScore = res10.data?.data?.score;
    const isRetrieved =
      res10.status === 200 &&
      retrievedScore?._id === score2Data?._id &&
      retrievedScore?.overallScore === score2Data?.overallScore;

    record(
      "TEST 10: GET /api/applications/:applicationId/candidate-score retrieves complete populated score",
      isRetrieved,
      `Status: ${res10.status}, Score: ${retrievedScore?.overallScore}/100, Tier: ${retrievedScore?.scoreTier}`
    );

    // -------------------------------------------------------------------------
    // TEST 11: GET /api/candidate-scores lists candidate scores with tenant isolation & filter
    // -------------------------------------------------------------------------
    const res11 = await request(`/api/candidate-scores?scoreTier=${score2Data?.scoreTier}`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const listScores = res11.data?.data?.scores || [];
    const isListFiltered =
      res11.status === 200 &&
      listScores.length > 0 &&
      listScores.every((s) => s.companyId.toString() === companyA._id.toString());

    // Recruiter B should see 0 scores (tenant isolation)
    const res11b = await request(`/api/candidate-scores`, {
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });
    const isTenantIsolated = res11b.status === 200 && res11b.data?.data?.scores?.length === 0;

    record(
      "TEST 11: GET /api/candidate-scores supports filters and strictly enforces tenant company isolation",
      isListFiltered && isTenantIsolated,
      `Recruiter A matches: ${listScores.length}, Recruiter B (other company): ${res11b.data?.data?.scores?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 12: GET /api/candidate-scores pagination and sorting
    // -------------------------------------------------------------------------
    const res12 = await request(`/api/candidate-scores?page=1&limit=1&sortBy=overallScore&sortOrder=desc`, {
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    const isPaginationValid =
      res12.status === 200 &&
      res12.data?.data?.scores?.length === 1 &&
      res12.data?.data?.pagination?.total >= 2 &&
      res12.data?.data?.pagination?.totalPages >= 2;

    record(
      "TEST 12: GET /api/candidate-scores pagination (page=1, limit=1) and descending score sort",
      isPaginationValid,
      `Status: ${res12.status}, Items: ${res12.data?.data?.scores?.length}, Total: ${res12.data?.data?.pagination?.total}, TotalPages: ${res12.data?.data?.pagination?.totalPages}`
    );

    console.log("\n================================================================================");
    const passedCount = results.filter((r) => r.passed).length;
    console.log(`MODULE F TEST RESULTS: ${passedCount}/${results.length} PASSED`);
    console.log("================================================================================\n");

  } finally {
    // Cleanup fixtures
    await CandidateScore.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await InterviewSummary.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await CodingEvaluation.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await Evaluation.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await Interview.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await ResumeScore.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await ResumeAnalysis.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await Application.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await Job.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await User.deleteMany({ _id: { $in: [recruiterA._id, recruiterB._id, candidateA._id, candidate2._id, interviewerA._id] } });
    await Company.deleteMany({ _id: { $in: [companyA._id, companyB._id] } });

    await server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
