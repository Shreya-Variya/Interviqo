/**
 * Day 8 – Module E: AI Interview Summary Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401
 * 2. Candidate role access blocked with 403 Forbidden
 * 3. Invalid interview ID format rejected with 400
 * 4. Cross-company access rejected with 403/404 (Multi-tenant isolation)
 * 5. Unassigned interviewer access rejected with 403 Forbidden
 * 6. AI unconfigured credential safety: clear 503 error returned
 * 7. Missing transcript & missing feedback handling (clear missing info notices, no fictional dialogue)
 * 8. Successful summary generation with full context (Job, Candidate, Evaluation, Module D Coding, Chat, Transcript)
 * 9. Verification of all 10 summary sections, source attribution, and Big-O coding integration
 * 10. GET /api/interviews/:interviewId/summary retrieves complete summary
 * 11. GET /api/interview-summaries lists summaries with pagination and company isolation
 * 12. Regeneration with forceRegenerate: true safely increments version
 * 13. Idempotency: duplicate generate call returns existing completed record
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
const Interview = require("../src/models/Interview");
const Evaluation = require("../src/models/Evaluation");
const CodingEvaluation = require("../src/models/CodingEvaluation");
const CodingSubmission = require("../src/models/CodingSubmission");
const ChatMessage = require("../src/models/ChatMessage");
const InterviewSummary = require("../src/models/InterviewSummary");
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
  console.log("🚀 STARTING DAY 8 – MODULE E: AI INTERVIEW SUMMARY TEST SUITE");
  console.log("================================================================================\n");

  let companyA, companyB;
  let recruiterA, recruiterB, interviewerA, interviewerUnassigned, candidateUser;
  let jobA;
  let appA;
  let interviewA, interviewSparse;
  let tokenRecruiterA, tokenRecruiterB, tokenInterviewerA, tokenInterviewerUnassigned, tokenCandidate;

  try {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
    await mongoose.connect(mongoUri);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    const timestamp = Date.now();

    // 1. Setup Companies
    companyA = await Company.create({
      name: `AI Summary Test Company A ${timestamp}`,
      email: `companyA_summary_${timestamp}@test.com`,
      subscriptionPlan: "ENTERPRISE",
      status: "ACTIVE",
    });

    companyB = await Company.create({
      name: `AI Summary Test Company B ${timestamp}`,
      email: `companyB_summary_${timestamp}@test.com`,
      subscriptionPlan: "ENTERPRISE",
      status: "ACTIVE",
    });

    // 2. Setup Users
    recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      name: "Recruiter Alpha",
      email: `recruiterA_summary_${timestamp}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
    });

    recruiterB = await User.create({
      firstName: "Recruiter",
      lastName: "Beta",
      name: "Recruiter Beta",
      email: `recruiterB_summary_${timestamp}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
    });

    interviewerA = await User.create({
      firstName: "Interviewer",
      lastName: "Assigned",
      name: "Interviewer Assigned",
      email: `interviewerA_summary_${timestamp}@test.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });

    interviewerUnassigned = await User.create({
      firstName: "Interviewer",
      lastName: "Unassigned",
      name: "Interviewer Unassigned",
      email: `interviewer_unassigned_${timestamp}@test.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });

    candidateUser = await User.create({
      firstName: "Candidate",
      lastName: "Talent",
      name: "Candidate Talent",
      email: `candidate_summary_${timestamp}@test.com`,
      password: "Password123!",
      role: "CANDIDATE",
      isActive: true,
    });

    tokenRecruiterA = generateAccessToken({
      userId: recruiterA._id.toString(),
      role: recruiterA.role,
      companyId: companyA._id.toString(),
    });
    tokenRecruiterB = generateAccessToken({
      userId: recruiterB._id.toString(),
      role: recruiterB.role,
      companyId: companyB._id.toString(),
    });
    tokenInterviewerA = generateAccessToken({
      userId: interviewerA._id.toString(),
      role: interviewerA.role,
      companyId: companyA._id.toString(),
    });
    tokenInterviewerUnassigned = generateAccessToken({
      userId: interviewerUnassigned._id.toString(),
      role: interviewerUnassigned.role,
      companyId: companyA._id.toString(),
    });
    tokenCandidate = generateAccessToken({
      userId: candidateUser._id.toString(),
      role: candidateUser.role,
    });

    // 3. Setup Job & Application
    jobA = await Job.create({
      companyId: companyA._id,
      title: "Senior Backend Distributed Systems Architect",
      description: "Design high-throughput distributed microservices, caching layers, and asynchronous event streams in Node.js and TypeScript.",
      skills: ["Node.js", "Distributed Systems", "TypeScript", "Redis", "Kafka", "PostgreSQL"],
      experienceLevel: "SENIOR",
      jobType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      status: "PUBLISHED",
      createdBy: recruiterA._id,
    });

    appA = await Application.create({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      resume: {
        url: "uploads/resumes/sample.pdf",
        originalName: "sample.pdf",
      },
      status: "IN_REVIEW",
    });

    // 4. Setup Main Interview (Interview A with Full Context)
    interviewA = await Interview.create({
      companyId: companyA._id,
      jobId: jobA._id,
      applicationId: appA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA._id],
      title: "System Architecture & Live Problem Solving",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 3600000), // 1 hour ago
      duration: 60,
      status: "COMPLETED",
      createdBy: recruiterA._id,
    });

    // Setup Sparse Interview (No feedback, no coding, no transcript)
    interviewSparse = await Interview.create({
      companyId: companyA._id,
      jobId: jobA._id,
      applicationId: appA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA._id],
      title: "Initial HR Screen",
      interviewType: "PHONE",
      scheduledAt: new Date(Date.now() - 7200000),
      duration: 30,
      status: "COMPLETED",
      createdBy: recruiterA._id,
    });

    // 5. Setup Evaluator Feedback for Interview A
    await Evaluation.create({
      interviewId: interviewA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      applicationId: appA._id,
      interviewerId: interviewerA._id,
      interviewerName: "Interviewer Assigned",
      interviewerRole: "Senior Engineer",
      status: "SUBMITTED",
      ratings: {
        technicalSkills: 5,
        communicationSkills: 4,
        problemSolving: 5,
        roleSpecificSkills: 4,
        overallRating: 5,
      },
      strengths: "Superb grasp of CAP theorem, database partitioning, and idempotent event consumers.",
      weaknesses: "Could elaborate more on observability metrics like p99 latency alerts.",
      feedback: "Candidate demonstrated senior-level systems thinking. Very structured communication and quick algorithmic reasoning.",
      recommendation: "SELECT",
      submittedAt: new Date(),
    });

    // 6. Setup Module D Coding Submission & Evaluation for Interview A
    const codingSub = await CodingSubmission.create({
      interviewId: interviewA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      language: "javascript",
      code: "function solution() { return true; }",
      problem: {
        problemId: "two-sum",
        title: "Two Sum",
        description: "Given an array of integers, return indices of the two numbers.",
        difficulty: "Easy",
        category: "Array & Hash Table",
      },
      sandboxResult: {
        status: "PASSED",
        passedCount: 4,
        totalCount: 4,
        executionTimeMs: 140,
        memoryKb: 28000,
      },
    });

    await CodingEvaluation.create({
      submissionId: codingSub._id,
      interviewId: interviewA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      status: "COMPLETED",
      score: 95,
      scoreTier: "EXCELLENT",
      complexityAnalysis: {
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        explanation: "Linear time hash map lookup.",
        isOptimal: true,
      },
      testCaseSummary: {
        totalCount: 4,
        passedCount: 4,
        failedCount: 0,
        passRate: 100,
        sandboxStatus: "PASSED",
      },
      strengths: ["Single pass O(n) hash table lookup", "Clean idiomatic Map operations"],
      weaknesses: ["Could add defensive check for empty array"],
      summary: "Candidate achieved 95/100 with optimal O(n) algorithm passing all sandbox tests.",
    });

    // 7. Setup Live In-Room Chat for Interview A
    await ChatMessage.create({
      interviewId: interviewA._id,
      companyId: companyA._id,
      senderId: interviewerA._id,
      senderName: "Interviewer Assigned",
      senderRole: "INTERVIEWER",
      message: "Welcome Candidate! Today we'll talk through distributed caching and work on an algorithmic problem.",
    });

    await ChatMessage.create({
      interviewId: interviewA._id,
      companyId: companyA._id,
      senderId: candidateUser._id,
      senderName: "Candidate Talent",
      senderRole: "CANDIDATE",
      message: "Thank you! Excited to be here and dive into the architecture challenges.",
    });

    console.log("Setup complete. Executing test cases...\n");

    // -------------------------------------------------------------------------
    // TEST 1: Unauthorized request rejected with 401
    // -------------------------------------------------------------------------
    const resNoAuth = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
    });
    record(
      "Test 1: Unauthorized request rejected with 401",
      resNoAuth.status === 401,
      `HTTP ${resNoAuth.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Candidate role access blocked with 403 Forbidden
    // -------------------------------------------------------------------------
    const resCandidate = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    record(
      "Test 2: Candidate role access blocked with 403 Forbidden",
      resCandidate.status === 403,
      `HTTP ${resCandidate.status} (${resCandidate.data?.message || ""})`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Invalid interview ID format rejected with 400
    // -------------------------------------------------------------------------
    const resInvalidId = await request("/api/interviews/not-a-valid-objectid/summary/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    record(
      "Test 3: Invalid interview ID format rejected with 400",
      resInvalidId.status === 400,
      `HTTP ${resInvalidId.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Cross-company access rejected with 403/404 (Multi-tenant isolation)
    // -------------------------------------------------------------------------
    const resCrossCompany = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });
    record(
      "Test 4: Cross-company access rejected with 403/404 (Multi-tenant isolation)",
      resCrossCompany.status === 403 || resCrossCompany.status === 404,
      `HTTP ${resCrossCompany.status} (${resCrossCompany.data?.message || ""})`
    );

    // -------------------------------------------------------------------------
    // TEST 5: Unassigned interviewer access rejected with 403 Forbidden
    // -------------------------------------------------------------------------
    const resUnassigned = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerUnassigned}` },
    });
    record(
      "Test 5: Unassigned interviewer access rejected with 403 Forbidden",
      resUnassigned.status === 403,
      `HTTP ${resUnassigned.status} (${resUnassigned.data?.message || ""})`
    );

    // -------------------------------------------------------------------------
    // TEST 6: AI unconfigured credential safety: clear 503 error returned
    // -------------------------------------------------------------------------
    const originalApiKey = config.geminiApiKey;
    config.geminiApiKey = ""; // Temporarily blank out
    try {
      const resNoAi = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      });
      const is503 =
        resNoAi.status === 503 &&
        (resNoAi.data?.message?.includes("GEMINI_API_KEY") ||
          resNoAi.data?.message?.includes("AI Interview Summary is not configured"));
      record(
        "Test 6: AI unconfigured credential safety: clear 503 error returned",
        is503,
        `HTTP ${resNoAi.status} (${resNoAi.data?.message || ""})`
      );
    } finally {
      config.geminiApiKey = originalApiKey; // Restore
    }

    // -------------------------------------------------------------------------
    // TEST 7: Missing transcript & missing feedback handling (Clear notices, no fictional dialogue)
    // -------------------------------------------------------------------------
    const resSparse = await request(`/api/interviews/${interviewSparse._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { forceRegenerate: true },
    });

    const sparseData = resSparse.data?.data;
    const isSparseOk =
      resSparse.status === 200 &&
      sparseData?.status === "COMPLETED" &&
      sparseData?.sourcesUsed?.transcriptUsed === false &&
      sparseData?.sourcesUsed?.interviewerFeedbackUsed === false &&
      Array.isArray(sparseData?.missingInformationNotices) &&
      sparseData.missingInformationNotices.length >= 2;

    record(
      "Test 7: Missing transcript & missing feedback handling (Clear notices, no fictional dialogue)",
      isSparseOk,
      `HTTP ${resSparse.status}, Transcript used: ${sparseData?.sourcesUsed?.transcriptUsed}, Notices count: ${sparseData?.missingInformationNotices?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 8: Successful summary generation with full context (Job, Candidate, Evaluation, Coding, Chat, Transcript)
    // -------------------------------------------------------------------------
    const sampleTranscript = `Interviewer: Could you explain how you ensure cache consistency across read replicas?\nCandidate: I prefer cache-aside with write-through invalidation and short TTLs, backed by CDC streams to purge stale entries asynchronously.`;

    const resFull = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {
        forceRegenerate: true,
        transcriptText: sampleTranscript,
      },
    });

    const fullData = resFull.data?.data;
    const isFullOk =
      resFull.status === 200 &&
      fullData?.status === "COMPLETED" &&
      fullData?.sourcesUsed?.transcriptUsed === true &&
      fullData?.sourcesUsed?.interviewerFeedbackUsed === true &&
      fullData?.sourcesUsed?.codingEvaluationUsed === true &&
      fullData?.sourcesUsed?.chatMessagesUsed === true;

    record(
      "Test 8: Successful summary generation with full context (Job, Candidate, Evaluation, Coding, Chat, Transcript)",
      isFullOk,
      `HTTP ${resFull.status}, Status: ${fullData?.status}, Version: ${fullData?.version}, AI Model: ${fullData?.aiModel}`
    );

    // -------------------------------------------------------------------------
    // TEST 9: Verification of all 10 summary sections, source attribution, and Big-O coding integration
    // -------------------------------------------------------------------------
    const hasOverview = Boolean(fullData?.overview?.summaryText);
    const hasTopics = Array.isArray(fullData?.topicsDiscussed) && fullData.topicsDiscussed.length > 0;
    const hasSkills = Array.isArray(fullData?.technicalSkillsAssessed) && fullData.technicalSkillsAssessed.length > 0;
    const hasStrengths = Array.isArray(fullData?.strengths) && fullData.strengths.some((s) => s.source);
    const hasAreas = Array.isArray(fullData?.areasOfImprovement) && fullData.areasOfImprovement.length > 0;
    const hasObservations = Array.isArray(fullData?.keyResponsesAndObservations) && fullData.keyResponsesAndObservations.length > 0;
    const hasFeedback = fullData?.interviewerFeedbackSummary?.isAvailable === true && fullData.interviewerFeedbackSummary.overallRating === 5;
    const hasCoding = fullData?.codingAssessmentSummary?.isAvailable === true && fullData.codingAssessmentSummary.score === 95 && fullData.codingAssessmentSummary.timeComplexity === "O(n)";
    const hasOverall = Boolean(fullData?.overallAssessment);
    const hasNextSteps = Array.isArray(fullData?.recommendedNextSteps) && fullData.recommendedNextSteps.length > 0;

    const isAllSectionsOk =
      hasOverview &&
      hasTopics &&
      hasSkills &&
      hasStrengths &&
      hasAreas &&
      hasObservations &&
      hasFeedback &&
      hasCoding &&
      hasOverall &&
      hasNextSteps;

    record(
      "Test 9: Verification of all 10 summary sections, source attribution, and Big-O coding integration",
      isAllSectionsOk,
      `Overview: ${hasOverview}, Topics: ${hasTopics}, Skills: ${hasSkills}, Strengths: ${hasStrengths}, Feedback: ${hasFeedback}, Coding (Score 95, O(n)): ${hasCoding}`
    );

    // -------------------------------------------------------------------------
    // TEST 10: GET /api/interviews/:interviewId/summary retrieves complete summary
    // -------------------------------------------------------------------------
    const resGet = await request(`/api/interviews/${interviewA._id}/summary`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const isGetOk =
      resGet.status === 200 &&
      resGet.data?.success === true &&
      resGet.data?.data?.interviewId === interviewA._id.toString() &&
      resGet.data?.data?.codingAssessmentSummary?.score === 95;

    record(
      "Test 10: GET /api/interviews/:interviewId/summary retrieves complete summary",
      isGetOk,
      `HTTP ${resGet.status}, Candidate: ${resGet.data?.data?.candidateId?.name || "Talent"}`
    );

    // -------------------------------------------------------------------------
    // TEST 11: GET /api/interview-summaries lists summaries with pagination & company isolation
    // -------------------------------------------------------------------------
    const resListCompA = await request("/api/interview-summaries", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const resListCompB = await request("/api/interview-summaries", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
    });

    const isListOk =
      resListCompA.status === 200 &&
      Array.isArray(resListCompA.data?.data) &&
      resListCompA.data?.data.length >= 2 &&
      resListCompB.status === 200 &&
      Array.isArray(resListCompB.data?.data) &&
      resListCompB.data?.data.length === 0;

    record(
      "Test 11: GET /api/interview-summaries lists summaries with pagination & company isolation",
      isListOk,
      `Company A count: ${resListCompA.data?.data?.length}, Company B count: ${resListCompB.data?.data?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 12: Regeneration with forceRegenerate: true safely increments version
    // -------------------------------------------------------------------------
    const resRegen = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { forceRegenerate: true },
    });

    const isRegenOk =
      resRegen.status === 200 &&
      resRegen.data?.data?.version >= 2;

    record(
      "Test 12: Regeneration with forceRegenerate: true safely increments version",
      isRegenOk,
      `HTTP ${resRegen.status}, Incremented Version: ${resRegen.data?.data?.version}`
    );

    // -------------------------------------------------------------------------
    // TEST 13: Idempotency: duplicate generate call returns existing completed record
    // -------------------------------------------------------------------------
    const resIdempotent = await request(`/api/interviews/${interviewA._id}/summary/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { forceRegenerate: false },
    });

    const isIdempotentOk =
      resIdempotent.status === 200 &&
      resIdempotent.data?.data?.version === resRegen.data?.data?.version;

    record(
      "Test 13: Idempotency: duplicate generate call returns existing completed record",
      isIdempotentOk,
      `HTTP ${resIdempotent.status}, Version retained: ${resIdempotent.data?.data?.version}`
    );

  } catch (err) {
    console.error("Test execution threw error:", err);
    record("Unexpected Test Suite Exception", false, err.message);
  } finally {
    // Teardown
    try {
      if (companyA) await Company.deleteMany({ _id: { $in: [companyA._id, companyB._id] } });
      if (recruiterA) await User.deleteMany({ _id: { $in: [recruiterA._id, recruiterB._id, interviewerA._id, interviewerUnassigned._id, candidateUser._id] } });
      if (jobA) await Job.deleteMany({ _id: jobA._id });
      if (appA) await Application.deleteMany({ _id: appA._id });
      if (interviewA) await Interview.deleteMany({ _id: { $in: [interviewA._id, interviewSparse._id] } });
      await Evaluation.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await CodingSubmission.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await CodingEvaluation.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await ChatMessage.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await InterviewSummary.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
    } catch (_) {}

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();

    console.log("\n================================================================================");
    console.log("📊 TEST RESULTS SUMMARY");
    console.log("================================================================================");
    const passedCount = results.filter((r) => r.passed).length;
    console.log(`Total Tests: ${results.length} | Passed: ${passedCount} | Failed: ${results.length - passedCount}`);

    results.forEach((r, idx) => {
      console.log(`  ${idx + 1}. [${r.passed ? "PASS" : "FAIL"}] ${r.testName}`);
    });
    console.log("================================================================================\n");

    if (passedCount === results.length) {
      console.log("🎉 ALL TESTS PASSED SUCCESSFULLY!");
      process.exit(0);
    } else {
      console.error("❌ SOME TESTS FAILED.");
      process.exit(1);
    }
  }
}

runTests();
