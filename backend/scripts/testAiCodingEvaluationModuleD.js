/**
 * Day 8 – Module D: AI Coding Evaluation Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401
 * 2. Candidate role access blocked with 403 Forbidden
 * 3. Missing or empty code submission rejected with 400
 * 4. Invalid submission ID format rejected with 400
 * 5. Cross-company access rejected with 403/404 (Multi-tenant company isolation)
 * 6. Code submission creation and automated sandbox execution (Passing test cases)
 * 7. Code submission creation and automated sandbox execution (Failing buggy code)
 * 8. AI unconfigured credential safety: clear 503 error returned with required setup
 * 9. AI evaluation execution on successful submission (Passing code, 0-100 score, 5 criteria breakdown, Big-O complexity)
 * 10. AI evaluation ground truth constraint: failed tests deduct functional correctness points
 * 11. GET /:submissionId retrieves complete evaluation and submission metadata
 * 12. GET / lists coding evaluations with pagination and company isolation
 * 13. POST /interviews/:interviewId/evaluate-current evaluates live coding interview session
 * 14. Idempotency & concurrency handling for completed evaluations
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
const CodingSession = require("../src/models/CodingSession");
const CodingSubmission = require("../src/models/CodingSubmission");
const CodingEvaluation = require("../src/models/CodingEvaluation");
const { generateAccessToken } = require("../src/utils/token");
const aiService = require("../src/services/aiService");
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
  console.log("🚀 STARTING DAY 8 – MODULE D: AI CODING EVALUATION TEST SUITE");
  console.log("================================================================================\n");

  let companyA, companyB;
  let recruiterA, recruiterB, interviewerA, candidateUser;
  let jobA;
  let appA;
  let interviewA, interviewB;
  let tokenRecruiterA, tokenRecruiterB, tokenInterviewerA, tokenCandidate;
  let passingSubmissionId, failingSubmissionId;

  try {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
    await mongoose.connect(mongoUri);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    const timestamp = Date.now();

    // 1. Setup Test Companies
    companyA = await Company.create({
      name: `AI Coding Test Company A ${timestamp}`,
      email: `companyA_coding_${timestamp}@test.com`,
      subscriptionPlan: "ENTERPRISE",
      status: "ACTIVE",
    });

    companyB = await Company.create({
      name: `AI Coding Test Company B ${timestamp}`,
      email: `companyB_coding_${timestamp}@test.com`,
      subscriptionPlan: "ENTERPRISE",
      status: "ACTIVE",
    });

    // 2. Setup Test Users
    recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      name: "Recruiter Alpha",
      email: `recruiterA_coding_${timestamp}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
    });

    recruiterB = await User.create({
      firstName: "Recruiter",
      lastName: "Beta",
      name: "Recruiter Beta",
      email: `recruiterB_coding_${timestamp}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
    });

    interviewerA = await User.create({
      firstName: "Interviewer",
      lastName: "Dev",
      name: "Interviewer Dev",
      email: `interviewerA_coding_${timestamp}@test.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });

    candidateUser = await User.create({
      firstName: "Candidate",
      lastName: "Coder",
      name: "Candidate Coder",
      email: `candidate_coding_${timestamp}@test.com`,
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
    tokenCandidate = generateAccessToken({
      userId: candidateUser._id.toString(),
      role: candidateUser.role,
    });

    // 3. Setup Job & Application
    jobA = await Job.create({
      companyId: companyA._id,
      title: "Senior Full Stack Engineer",
      description: "Building scalable web services and distributed systems with JavaScript and Node.js.",
      skills: ["JavaScript", "Node.js", "Algorithms", "Data Structures"],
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

    // 4. Setup Interviews
    interviewA = await Interview.create({
      companyId: companyA._id,
      jobId: jobA._id,
      applicationId: appA._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerA._id],
      title: "Technical Coding Round - Problem Solving",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 86400000),
      duration: 60,
      status: "SCHEDULED",
      createdBy: recruiterA._id,
    });

    interviewB = await Interview.create({
      companyId: companyB._id,
      jobId: new mongoose.Types.ObjectId(),
      applicationId: new mongoose.Types.ObjectId(),
      candidateId: candidateUser._id,
      interviewers: [recruiterB._id],
      title: "Company B Interview",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 86400000),
      duration: 45,
      status: "SCHEDULED",
      createdBy: recruiterB._id,
    });

    console.log("Setup complete. Executing test cases...\n");

    // -------------------------------------------------------------------------
    // TEST 1: Unauthorized request rejected with 401
    // -------------------------------------------------------------------------
    const resNoAuth = await request("/api/coding-evaluations/submissions", {
      method: "POST",
      body: { interviewId: interviewA._id.toString(), code: "console.log(1);" },
    });
    record(
      "Test 1: Unauthorized request rejected with 401",
      resNoAuth.status === 401,
      `HTTP ${resNoAuth.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Candidate role blocked with 403 Forbidden
    // -------------------------------------------------------------------------
    const resCandidate = await request("/api/coding-evaluations/submissions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidate}` },
      body: { interviewId: interviewA._id.toString(), code: "console.log(1);" },
    });
    record(
      "Test 2: Candidate role access blocked with 403 Forbidden",
      resCandidate.status === 403,
      `HTTP ${resCandidate.status} (${resCandidate.data?.message || ""})`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Missing or empty code submission rejected with 400
    // -------------------------------------------------------------------------
    const resEmptyCode = await request("/api/coding-evaluations/submissions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { interviewId: interviewA._id.toString(), code: "   " },
    });
    record(
      "Test 3: Missing or empty code submission rejected with 400",
      resEmptyCode.status === 400,
      `HTTP ${resEmptyCode.status} (${resEmptyCode.data?.message || ""})`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Invalid submission ID format rejected with 400
    // -------------------------------------------------------------------------
    const resInvalidId = await request("/api/coding-evaluations/not-a-valid-id/evaluate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    record(
      "Test 4: Invalid submission ID rejected with 400",
      resInvalidId.status === 400,
      `HTTP ${resInvalidId.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 5: Cross-company access rejected with 403/404
    // -------------------------------------------------------------------------
    const resCrossCompany = await request("/api/coding-evaluations/submissions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` },
      body: {
        interviewId: interviewA._id.toString(),
        code: "function solution() { return true; }",
        language: "javascript",
      },
    });
    record(
      "Test 5: Cross-company submission creation rejected with 403/404 (Multi-tenant isolation)",
      resCrossCompany.status === 403 || resCrossCompany.status === 404,
      `HTTP ${resCrossCompany.status} (${resCrossCompany.data?.message || ""})`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Code submission creation and automated sandbox execution (Passing Two Sum)
    // -------------------------------------------------------------------------
    const validTwoSumCode = `// Two Sum Solution
const fs = require('fs');

function twoSum(nums, target) {
  const map = new Map();
  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];
    if (map.has(complement)) {
      return [map.get(complement), i];
    }
    map.set(nums[i], i);
  }
  return [];
}

const input = fs.readFileSync(0, 'utf-8').trim().split('\\n');
if (input.length >= 2) {
  const nums = JSON.parse(input[0]);
  const target = parseInt(input[1], 10);
  console.log(JSON.stringify(twoSum(nums, target)));
}
`;

    const resSubmitPass = await request("/api/coding-evaluations/submissions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {
        interviewId: interviewA._id.toString(),
        language: "javascript",
        problemId: "two-sum",
        code: validTwoSumCode,
      },
    });

    const isSubmitPassOk =
      resSubmitPass.status === 201 &&
      resSubmitPass.data?.success === true &&
      resSubmitPass.data?.data?._id &&
      resSubmitPass.data?.data?.sandboxResult;

    if (isSubmitPassOk) {
      passingSubmissionId = resSubmitPass.data.data._id;
    }

    record(
      "Test 6: Code submission creation and automated sandbox execution (Passing code)",
      isSubmitPassOk,
      `HTTP ${resSubmitPass.status}, SubmissionId: ${passingSubmissionId}, Sandbox status: ${resSubmitPass.data?.data?.sandboxResult?.status}, Passed: ${resSubmitPass.data?.data?.sandboxResult?.passedCount}/${resSubmitPass.data?.data?.sandboxResult?.totalCount}`
    );

    // -------------------------------------------------------------------------
    // TEST 7: Code submission creation with buggy/failing code
    // -------------------------------------------------------------------------
    const buggyCode = `// Buggy Code - Always returns empty array
const fs = require('fs');
console.log(JSON.stringify([]));
`;

    const resSubmitFail = await request("/api/coding-evaluations/submissions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {
        interviewId: interviewA._id.toString(),
        language: "javascript",
        problemId: "two-sum",
        code: buggyCode,
      },
    });

    const isSubmitFailOk =
      resSubmitFail.status === 201 &&
      resSubmitFail.data?.data?._id &&
      resSubmitFail.data?.data?.sandboxResult?.status === "FAILED";

    if (isSubmitFailOk) {
      failingSubmissionId = resSubmitFail.data.data._id;
    }

    record(
      "Test 7: Code submission creation and automated sandbox execution (Failing buggy code)",
      isSubmitFailOk,
      `HTTP ${resSubmitFail.status}, Sandbox status: ${resSubmitFail.data?.data?.sandboxResult?.status}, Passed: ${resSubmitFail.data?.data?.sandboxResult?.passedCount}/${resSubmitFail.data?.data?.sandboxResult?.totalCount}`
    );

    // -------------------------------------------------------------------------
    // TEST 8: AI unconfigured credential safety (503 response)
    // -------------------------------------------------------------------------
    const originalApiKey = config.geminiApiKey;
    config.geminiApiKey = ""; // Temporarily blank out API key
    try {
      const resNoAiKey = await request(`/api/coding-evaluations/${passingSubmissionId}/evaluate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      });

      const isNoAiOk =
        resNoAiKey.status === 503 &&
        (resNoAiKey.data?.message?.includes("GEMINI_API_KEY") ||
          resNoAiKey.data?.message?.includes("AI Coding Evaluation is not configured"));

      record(
        "Test 8: AI unconfigured credential safety: clear 503 error returned",
        isNoAiOk,
        `HTTP ${resNoAiKey.status} (${resNoAiKey.data?.message || ""})`
      );
    } finally {
      config.geminiApiKey = originalApiKey; // Restore API key
    }

    // -------------------------------------------------------------------------
    // TEST 9: AI evaluation execution on successful submission (Passing code)
    // -------------------------------------------------------------------------
    const resEvalPass = await request(`/api/coding-evaluations/${passingSubmissionId}/evaluate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { forceRecalculate: true },
    });

    const evalPassData = resEvalPass.data?.data;
    const isEvalPassOk =
      resEvalPass.status === 200 &&
      evalPassData?.status === "COMPLETED" &&
      typeof evalPassData?.score === "number" &&
      evalPassData?.score >= 0 &&
      evalPassData?.score <= 100 &&
      Array.isArray(evalPassData?.criteriaBreakdown) &&
      evalPassData?.criteriaBreakdown.length === 5 &&
      evalPassData?.complexityAnalysis?.timeComplexity &&
      Array.isArray(evalPassData?.strengths) &&
      evalPassData?.strengths.length > 0;

    record(
      "Test 9: AI evaluation execution on successful submission (Score 0-100, 5 criteria, Big-O complexity)",
      isEvalPassOk,
      `HTTP ${resEvalPass.status}, Score: ${evalPassData?.score}/100, Tier: ${evalPassData?.scoreTier}, Time: ${evalPassData?.complexityAnalysis?.timeComplexity}, Space: ${evalPassData?.complexityAnalysis?.spaceComplexity}`
    );

    // -------------------------------------------------------------------------
    // TEST 10: Ground truth constraint: failed tests deduct functional correctness points
    // -------------------------------------------------------------------------
    const resEvalFail = await request(`/api/coding-evaluations/${failingSubmissionId}/evaluate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { forceRecalculate: true },
    });

    const evalFailData = resEvalFail.data?.data;
    const correctnessCriterion = evalFailData?.criteriaBreakdown?.find(
      (c) => c.category === "CORRECTNESS"
    );

    // In normalized evaluation, with 0/4 tests passing, correctness score must be 0!
    const isGroundTruthEnforced =
      resEvalFail.status === 200 &&
      evalFailData?.status === "COMPLETED" &&
      correctnessCriterion &&
      correctnessCriterion.score === 0;

    record(
      "Test 10: AI evaluation ground truth constraint: failed tests deduct functional correctness points",
      isGroundTruthEnforced,
      `HTTP ${resEvalFail.status}, Correctness score: ${correctnessCriterion?.score}/${correctnessCriterion?.maxScore}, Overall: ${evalFailData?.score}/100`
    );

    // -------------------------------------------------------------------------
    // TEST 11: GET /:submissionId retrieves complete evaluation and submission
    // -------------------------------------------------------------------------
    const resGetEval = await request(`/api/coding-evaluations/${passingSubmissionId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });

    const isGetEvalOk =
      resGetEval.status === 200 &&
      resGetEval.data?.success === true &&
      resGetEval.data?.data?.submission?._id === passingSubmissionId &&
      resGetEval.data?.data?.evaluation?.score === evalPassData?.score;

    record(
      "Test 11: GET /:submissionId retrieves complete evaluation and submission metadata",
      isGetEvalOk,
      `HTTP ${resGetEval.status}, Submission ID: ${resGetEval.data?.data?.submission?._id}`
    );

    // -------------------------------------------------------------------------
    // TEST 12: GET / lists coding evaluations with pagination and company isolation
    // -------------------------------------------------------------------------
    const resListCompA = await request("/api/coding-evaluations", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const resListCompB = await request("/api/coding-evaluations", {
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
      "Test 12: GET / lists coding evaluations with pagination & company isolation",
      isListOk,
      `Company A evaluations: ${resListCompA.data?.data?.length}, Company B evaluations: ${resListCompB.data?.data?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 13: POST /interviews/:interviewId/evaluate-current evaluates live coding session
    // -------------------------------------------------------------------------
    await CodingSession.create({
      interviewId: interviewA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      language: "javascript",
      code: validTwoSumCode,
      activeQuestionId: "two-sum",
      version: 1,
    });

    const resEvalLive = await request(`/api/coding-evaluations/interviews/${interviewA._id}/evaluate-current`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });

    const isLiveEvalOk =
      resEvalLive.status === 200 &&
      resEvalLive.data?.success === true &&
      resEvalLive.data?.data?.evaluation?.score >= 0;

    record(
      "Test 13: POST /interviews/:interviewId/evaluate-current evaluates live interview coding session",
      isLiveEvalOk,
      `HTTP ${resEvalLive.status}, Live session score: ${resEvalLive.data?.data?.evaluation?.score}`
    );

    // -------------------------------------------------------------------------
    // TEST 14: Idempotency: duplicate evaluate call returns completed record
    // -------------------------------------------------------------------------
    const resIdempotent = await request(`/api/coding-evaluations/${passingSubmissionId}/evaluate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { forceRecalculate: false },
    });

    const isIdempotentOk =
      resIdempotent.status === 200 &&
      resIdempotent.data?.data?.status === "COMPLETED" &&
      resIdempotent.data?.data?.score === evalPassData?.score;

    record(
      "Test 14: Idempotency: duplicate evaluate call safely returns completed record",
      isIdempotentOk,
      `HTTP ${resIdempotent.status}, Score: ${resIdempotent.data?.data?.score}`
    );

  } catch (err) {
    console.error("Test execution threw error:", err);
    record("Unexpected Test Suite Exception", false, err.message);
  } finally {
    // Clean up test records
    try {
      if (companyA) await Company.deleteMany({ _id: { $in: [companyA._id, companyB._id] } });
      if (recruiterA) await User.deleteMany({ _id: { $in: [recruiterA._id, recruiterB._id, interviewerA._id, candidateUser._id] } });
      if (jobA) await Job.deleteMany({ _id: jobA._id });
      if (appA) await Application.deleteMany({ _id: appA._id });
      if (interviewA) await Interview.deleteMany({ _id: { $in: [interviewA._id, interviewB._id] } });
      await CodingSubmission.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await CodingEvaluation.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
      await CodingSession.deleteMany({ companyId: { $in: [companyA?._id, companyB?._id] } });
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
