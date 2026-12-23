/**
 * Day 7 — Module C: Online Coding Interview Integration Test Suite
 *
 * Verifies:
 * 1. Initializing coding session and retrieving curated questions (GET /coding-session)
 * 2. Multi-tenant security: unauthorized user blocked with 403 Forbidden
 * 3. Input validation: empty code, oversized code (>50,000 chars), unsupported language (400 Bad Request)
 * 4. Real-time code change broadcasting via Socket.IO (code:change -> code:update)
 * 5. Real-time language switching synchronization (code:language-change -> code:language-updated)
 * 6. Question switching by Interviewer (code:question-change -> code:question-updated)
 * 7. Candidate blocked from changing question (host-only restriction)
 * 8. Isolated sandboxed code execution against test cases (POST /coding-session/run)
 * 9. Custom input sandboxed execution
 * 10. Code snapshot saving and audit trail preservation (POST /coding-session/snapshot)
 * 11. Complete test fixture teardown and database cleanup
 */

const path = require("path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const http = require("http");
const mongoose = require("mongoose");
const { io: Client } = require("../../frontend/node_modules/socket.io-client");
const { app } = require("../src/server");
const { initInterviewSocket } = require("../src/socket/interviewSocket");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
const InterviewSession = require("../src/models/InterviewSession");
const CodingSession = require("../src/models/CodingSession");
const { generateAccessToken } = require("../src/utils/token");

let server;
let baseUrl;
const results = [];

function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const icon = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${icon}: ${testName} ${details ? "(" + details + ")" : ""}`);
}

async function request(reqPath, options = {}) {
  const url = `${baseUrl}${reqPath}`;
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
  } catch (_) {}

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

const cleanUpIds = {
  companies: [],
  users: [],
  jobs: [],
  applications: [],
  interviews: [],
  sessions: [],
  codingSessions: [],
};

async function runTests() {
  console.log("\n=================================================================");
  console.log("   Day 7 — Module C: Online Coding Interview Test Suite          ");
  console.log("=================================================================\n");

  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  server = http.createServer(app);
  initInterviewSocket(server);

  await new Promise((resolve) => {
    server.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`Test server & WebSocket signaling running at ${baseUrl}`);
      resolve();
    });
  });

  const timestamp = Date.now();

  try {
    console.log("Setting up multi-tenant test fixtures for Module C...");

    // Company A
    const companyA = await Company.create({
      name: `CodeCorp ${timestamp}`,
      email: `contact.${timestamp}@codecorp.com`,
      website: "https://codecorp.example.com",
    });
    cleanUpIds.companies.push(companyA._id);

    // Company B (Outsider)
    const companyB = await Company.create({
      name: `OtherCorp ${timestamp}`,
      email: `info.${timestamp}@othercorp.com`,
      website: "https://othercorp.example.com",
    });
    cleanUpIds.companies.push(companyB._id);

    // Interviewer (Company A)
    const interviewer = await User.create({
      firstName: "Alex",
      lastName: "Interviewer",
      email: `alex.interviewer.${timestamp}@codecorp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(interviewer._id);

    // Candidate
    const candidate = await User.create({
      firstName: "Jordan",
      lastName: "Candidate",
      email: `jordan.candidate.${timestamp}@example.com`,
      password: "ValidPassword123!",
      role: "CANDIDATE",
      isEmailVerified: true,
    });
    cleanUpIds.users.push(candidate._id);

    // Outsider Interviewer (Company B)
    const outsider = await User.create({
      firstName: "Eve",
      lastName: "Outsider",
      email: `eve.outsider.${timestamp}@othercorp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyB._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(outsider._id);

    // Job
    const job = await Job.create({
      title: "Senior Full-Stack Engineer",
      companyId: companyA._id,
      createdBy: interviewer._id,
      department: "Engineering",
      location: "Remote",
      type: "FULL_TIME",
      experienceLevel: "Senior",
      description: "Code interview evaluation job",
      requirements: "JavaScript, Python, Algorithms",
      status: "PUBLISHED",
    });
    cleanUpIds.jobs.push(job._id);

    // Application
    const application = await Application.create({
      candidateId: candidate._id,
      jobId: job._id,
      companyId: companyA._id,
      status: "INTERVIEW",
      resume: { url: "/uploads/resumes/sample.pdf", filename: "sample.pdf", uploadedAt: new Date() },
    });
    cleanUpIds.applications.push(application._id);

    // Interview (Scheduled for current time)
    const scheduledStart = new Date(Date.now() + 10 * 60 * 1000);

    const interview = await Interview.create({
      companyId: companyA._id,
      candidateId: candidate._id,
      jobId: job._id,
      applicationId: application._id,
      interviewers: [interviewer._id],
      title: "Online Coding Evaluation Round",
      interviewType: "ONLINE",
      scheduledAt: scheduledStart,
      duration: 60,
      status: "SCHEDULED",
      createdBy: interviewer._id,
    });
    cleanUpIds.interviews.push(interview._id);

    // InterviewSession
    const session = await InterviewSession.create({
      interviewId: interview._id,
      companyId: companyA._id,
      roomId: `room_${timestamp}`,
      status: "IN_PROGRESS",
      startedAt: scheduledStart,
      admittedUsers: [candidate._id, interviewer._id],
    });
    cleanUpIds.sessions.push(session._id);

    // Generate JWT access tokens
    const interviewerToken = generateAccessToken({
      userId: interviewer._id,
      role: "INTERVIEWER",
      companyId: companyA._id,
    });
    const candidateToken = generateAccessToken({
      userId: candidate._id,
      role: "CANDIDATE",
    });
    const outsiderToken = generateAccessToken({
      userId: outsider._id,
      role: "INTERVIEWER",
      companyId: companyB._id,
    });

    // -----------------------------------------------------------------
    // TEST 1: Session Initialization & Question Retrieval
    // -----------------------------------------------------------------
    console.log("\n--- Category 1: Workspace Initialization & Question Retrieval ---");

    const getSessionRes = await request(`/api/interview-rooms/${interview._id}/coding-session`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });

    record(
      "1.1 Candidate initializes coding workspace with default question and starter code",
      getSessionRes.status === 200 &&
        getSessionRes.data?.data?.session?.language === "javascript" &&
        getSessionRes.data?.data?.session?.activeQuestionId === "two-sum" &&
        getSessionRes.data?.data?.activeQuestion?.title === "Two Sum",
      `Active Question: "${getSessionRes.data?.data?.activeQuestion?.title}", Language: ${getSessionRes.data?.data?.session?.language}`
    );

    const getQuestionsRes = await request(`/api/interview-rooms/${interview._id}/coding-session/questions`, {
      headers: { Authorization: `Bearer ${interviewerToken}` },
    });

    record(
      "1.2 Curated question bank retrieved with multiple interview problems",
      getQuestionsRes.status === 200 &&
        Array.isArray(getQuestionsRes.data?.data?.questions) &&
        getQuestionsRes.data?.data?.questions?.length >= 3,
      `Questions available: ${getQuestionsRes.data?.data?.questions?.length}`
    );

    // -----------------------------------------------------------------
    // TEST 2: Security & Input Validation
    // -----------------------------------------------------------------
    console.log("\n--- Category 2: Security & Input Validation ---");

    // Outsider blocked
    const outsiderAccess = await request(`/api/interview-rooms/${interview._id}/coding-session`, {
      headers: { Authorization: `Bearer ${outsiderToken}` },
    });

    record(
      "2.1 Unauthorized user from different company blocked from coding workspace with 403 Forbidden",
      outsiderAccess.status === 403,
      `Status: ${outsiderAccess.status}`
    );

    // Empty code rejected on run
    const emptyRun = await request(`/api/interview-rooms/${interview._id}/coding-session/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { code: "   ", language: "javascript" },
    });

    record(
      "2.2 Empty code execution rejected with 400 Bad Request",
      emptyRun.status === 400,
      `Message: "${emptyRun.data?.message}"`
    );

    // Unsupported language rejected
    const badLangRun = await request(`/api/interview-rooms/${interview._id}/coding-session/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { code: "console.log('hi')", language: "brainfuck" },
    });

    record(
      "2.3 Unsupported programming language rejected with 400 Bad Request",
      badLangRun.status === 400 && badLangRun.data?.message?.includes("Invalid language"),
      `Message: "${badLangRun.data?.message}"`
    );

    // Oversized code rejected
    const hugeCode = "x".repeat(50005);
    const hugeCodeRun = await request(`/api/interview-rooms/${interview._id}/coding-session/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { code: hugeCode, language: "javascript" },
    });

    record(
      "2.4 Source code exceeding 50,000 characters rejected with 400 Bad Request",
      hugeCodeRun.status === 400,
      `Message: "${hugeCodeRun.data?.message}"`
    );

    // -----------------------------------------------------------------
    // TEST 3: Real-Time Workspace Synchronization via Socket.IO
    // -----------------------------------------------------------------
    console.log("\n--- Category 3: Real-Time Workspace Synchronization via Socket.IO ---");

    const interviewerSocket = Client(baseUrl, {
      auth: { token: interviewerToken },
      transports: ["websocket"],
      forceNew: true,
    });

    const candidateSocket = Client(baseUrl, {
      auth: { token: candidateToken },
      transports: ["websocket"],
      forceNew: true,
    });

    await Promise.all([
      new Promise((resolve) => interviewerSocket.on("connect", resolve)),
      new Promise((resolve) => candidateSocket.on("connect", resolve)),
    ]);

    // Join rooms
    await new Promise((resolve) => {
      interviewerSocket.emit("room:join", { interviewId: interview._id.toString() });
      interviewerSocket.on("room:ready", () => resolve());
    });

    await new Promise((resolve) => {
      candidateSocket.emit("room:join", { interviewId: interview._id.toString() });
      candidateSocket.on("room:ready", () => resolve());
    });

    // 3.1 Code Change Synchronization
    const interviewerCodeUpdatePromise = new Promise((resolve) => {
      interviewerSocket.on("code:update", (data) => resolve(data));
    });

    const candidateNewCode = "function solution() { return 'Real-Time Sync Success'; }";
    candidateSocket.emit("code:change", {
      interviewId: interview._id.toString(),
      code: candidateNewCode,
      language: "javascript",
      version: 2,
    });

    const codeUpdateReceived = await interviewerCodeUpdatePromise;

    record(
      "3.1 Candidate code edits broadcasted to Interviewer in real time",
      codeUpdateReceived &&
        codeUpdateReceived.code === candidateNewCode &&
        codeUpdateReceived.updatedBy?.name === "Jordan Candidate",
      `Received code length: ${codeUpdateReceived?.code?.length}`
    );

    // 3.2 Language Change Synchronization
    const candidateLangUpdatePromise = new Promise((resolve) => {
      candidateSocket.on("code:language-updated", (data) => resolve(data));
    });

    interviewerSocket.emit("code:language-change", {
      interviewId: interview._id.toString(),
      language: "python",
    });

    const langUpdateReceived = await candidateLangUpdatePromise;

    record(
      "3.2 Language switch by Interviewer synchronized to Candidate in real time",
      langUpdateReceived && langUpdateReceived.language === "python",
      `Language: ${langUpdateReceived?.language}`
    );

    // 3.3 Question Switching by Host
    const candidateQuestionUpdatePromise = new Promise((resolve) => {
      candidateSocket.on("code:question-updated", (data) => resolve(data));
    });

    interviewerSocket.emit("code:question-change", {
      interviewId: interview._id.toString(),
      questionId: "valid-palindrome",
    });

    const questionUpdateReceived = await candidateQuestionUpdatePromise;

    record(
      "3.3 Host switches interview question: title and starter code updated for Candidate",
      questionUpdateReceived &&
        questionUpdateReceived.activeQuestionId === "valid-palindrome" &&
        questionUpdateReceived.question?.title === "Valid Palindrome",
      `New Question: "${questionUpdateReceived?.question?.title}"`
    );

    // 3.4 Candidate blocked from switching question
    const candidateErrorPromise = new Promise((resolve) => {
      candidateSocket.on("room:error", (data) => resolve(data));
    });

    candidateSocket.emit("code:question-change", {
      interviewId: interview._id.toString(),
      questionId: "reverse-string",
    });

    const candidateErrorReceived = await candidateErrorPromise;

    record(
      "3.4 Candidate unauthorized to change question (host-only permission enforced)",
      candidateErrorReceived && candidateErrorReceived.message?.includes("Only interview hosts"),
      `Message: "${candidateErrorReceived?.message}"`
    );

    // -----------------------------------------------------------------
    // TEST 4: Isolated Sandboxed Code Execution
    // -----------------------------------------------------------------
    console.log("\n--- Category 4: Sandboxed Code Execution ---");

    // 4.1 Execute Two Sum JavaScript Solution against test cases
    // Switch question back to two-sum for deterministic test case execution
    await request(`/api/interview-rooms/${interview._id}/coding-session`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: { activeQuestionId: "two-sum", language: "javascript" },
    });

    const validTwoSumSolution = `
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

    const execTestCasesRes = await request(`/api/interview-rooms/${interview._id}/coding-session/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: {
        code: validTwoSumSolution,
        language: "javascript",
        runType: "testcases",
      },
    });

    record(
      "4.1 Valid Two Sum algorithm executed in isolated sandbox against test cases",
      execTestCasesRes.status === 200 &&
        execTestCasesRes.data?.data?.status === "PASSED" &&
        execTestCasesRes.data?.data?.passedCount >= 3,
      `Status: ${execTestCasesRes.data?.data?.status}, Passed: ${execTestCasesRes.data?.data?.passedCount}/${execTestCasesRes.data?.data?.totalCount}`
    );

    // 4.2 Custom Input Execution
    const customInputRes = await request(`/api/interview-rooms/${interview._id}/coding-session/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: {
        code: `
const fs = require('fs');
const input = fs.readFileSync(0, 'utf-8').trim();
console.log('CUSTOM_OUT:' + input.toUpperCase());
`,
        language: "javascript",
        runType: "custom",
        customInput: "interviqo platform sandbox",
      },
    });

    record(
      "4.2 Custom input executed with isolated stdin piping and stdout capture",
      customInputRes.status === 200 &&
        customInputRes.data?.data?.testCaseResults?.[0]?.actualOutput?.includes("CUSTOM_OUT:INTERVIQO PLATFORM SANDBOX"),
      `Output: "${customInputRes.data?.data?.testCaseResults?.[0]?.actualOutput}"`
    );

    // -----------------------------------------------------------------
    // TEST 5: Code Snapshots & Evaluation Audit
    // -----------------------------------------------------------------
    console.log("\n--- Category 5: Code Snapshots & Audit Trail ---");

    const snapshotRes = await request(`/api/interview-rooms/${interview._id}/coding-session/snapshot`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: { label: "Optimal O(N) Hash Map Solution" },
    });

    record(
      "5.1 Interviewer saves code snapshot for post-interview evaluation",
      snapshotRes.status === 200 &&
        Array.isArray(snapshotRes.data?.data?.snapshots) &&
        snapshotRes.data.data.snapshots.length >= 1 &&
        snapshotRes.data.data.snapshots[0].label === "Optimal O(N) Hash Map Solution",
      `Saved snapshots: ${snapshotRes.data?.data?.snapshots?.length}`
    );

    // Check DB execution history
    const storedSession = await CodingSession.findOne({ interviewId: interview._id });
    record(
      "5.2 Code execution history and snapshots recorded in MongoDB CodingSession document",
      storedSession &&
        storedSession.executionHistory?.length >= 2 &&
        storedSession.snapshots?.length >= 1,
      `History count: ${storedSession?.executionHistory?.length}, Snapshots count: ${storedSession?.snapshots?.length}`
    );

    interviewerSocket.close();
    candidateSocket.close();
  } catch (err) {
    console.error("Test execution encountered an error:", err);
    record("Execution Exception", false, err.message);
  } finally {
    // -----------------------------------------------------------------
    // Cleanup Test Fixtures
    // -----------------------------------------------------------------
    console.log("\nCleaning up test fixtures from database...");

    await CodingSession.deleteMany({ interviewId: { $in: cleanUpIds.interviews } });
    await InterviewSession.deleteMany({ interviewId: { $in: cleanUpIds.interviews } });
    await Interview.deleteMany({ _id: { $in: cleanUpIds.interviews } });
    await Application.deleteMany({ _id: { $in: cleanUpIds.applications } });
    await Job.deleteMany({ _id: { $in: cleanUpIds.jobs } });
    await User.deleteMany({ _id: { $in: cleanUpIds.users } });
    await Company.deleteMany({ _id: { $in: cleanUpIds.companies } });

    console.log("Cleanup completed.");

    if (server) {
      await new Promise((res) => server.close(res));
    }
    await mongoose.disconnect();
  }

  // Summary
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  console.log("\n=================================================================");
  console.log(`  Module C Test Execution Summary: ${passedCount} Passed, ${failedCount} Failed`);
  console.log("=================================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error("Unhandled test suite error:", err);
  process.exit(1);
});
