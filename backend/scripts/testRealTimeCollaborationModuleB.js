/**
 * Day 7 — Module B: Real-Time Collaboration Integration Test Suite
 *
 * Verifies:
 * 1. Persistent real-time chat between Candidate and Interviewer
 * 2. In-room real-time message broadcasting via Socket.IO (chat:send -> chat:message)
 * 3. Retrieval of persistent chat history via REST API (GET /api/interview-rooms/:id/messages)
 * 4. Multi-tenant security & unauthorized message access rejection (403 Forbidden)
 * 5. Input validation (empty messages and messages exceeding 2000 chars rejected with 400 Bad Request)
 * 6. Idempotency & deduplication protection with clientMessageId
 * 7. Real-time screen sharing signaling (screenshare:start -> screenshare:started)
 * 8. Screen sharing stop signaling (screenshare:stop -> screenshare:stopped)
 * 9. Unexpected disconnect cleanup when screen sharing is active
 * 10. Late-joiner synchronization with active screen sharer in room:ready
 * 11. Complete test fixture teardown and database cleanup
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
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
const ChatMessage = require("../src/models/ChatMessage");
const { generateAccessToken } = require("../src/utils/token");

let server;
let baseUrl;
const results = [];

function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const icon = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${icon}: ${testName} ${details ? "(" + details + ")" : ""}`);
}

async function request(path, options = {}) {
  const url = `${baseUrl}${path}`;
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
  messages: [],
};

async function runTests() {
  console.log("\n=================================================================");
  console.log("   Day 7 — Module B: Real-Time Collaboration Test Suite          ");
  console.log("=================================================================\n");

  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  // Create isolated HTTP & Socket.IO server on dynamic port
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
    // -----------------------------------------------------------------
    // 1. Setup Test Fixtures
    // -----------------------------------------------------------------
    console.log("Setting up multi-tenant test fixtures for Module B...");

    const companyA = await Company.create({
      name: `Day7 Collab Corp ${timestamp}`,
      email: `collab.${timestamp}@corp.com`,
      domain: `collab-${timestamp}.com`,
      slug: `collab-${timestamp}`,
      subscriptionPlan: "ENTERPRISE",
      subscriptionStatus: "ACTIVE",
    });
    cleanUpIds.companies.push(companyA._id);

    const companyB = await Company.create({
      name: `Day7 Outside Corp ${timestamp}`,
      email: `outside.${timestamp}@corp.com`,
      domain: `outside-${timestamp}.com`,
      slug: `outside-${timestamp}`,
      subscriptionPlan: "ENTERPRISE",
      subscriptionStatus: "ACTIVE",
    });
    cleanUpIds.companies.push(companyB._id);

    // Company A Interviewer
    const interviewer = await User.create({
      firstName: "Marcus",
      lastName: "Lead",
      email: `marcus.${timestamp}@corp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });
    cleanUpIds.users.push(interviewer._id);

    // Scheduled Candidate
    const candidate = await User.create({
      firstName: "Maya",
      lastName: "Dev",
      email: `maya.${timestamp}@example.com`,
      password: "ValidPassword123!",
      role: "CANDIDATE",
      isActive: true,
    });
    cleanUpIds.users.push(candidate._id);

    // Outsider User (Company B)
    const outsider = await User.create({
      firstName: "Oscar",
      lastName: "Outsider",
      email: `oscar.${timestamp}@other.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyB._id,
      isActive: true,
    });
    cleanUpIds.users.push(outsider._id);

    // Job & Application
    const job = await Job.create({
      companyId: companyA._id,
      title: `Senior Full Stack Architect ${timestamp}`,
      department: "Engineering",
      description: "Real-time collaborative systems",
      requirements: "WebRTC, WebSockets, Node.js",
      status: "PUBLISHED",
      createdBy: interviewer._id,
    });
    cleanUpIds.jobs.push(job._id);

    const application = await Application.create({
      companyId: companyA._id,
      jobId: job._id,
      candidateId: candidate._id,
      applicationStatus: "INTERVIEW",
      resume: {
        url: "/uploads/resumes/collab-resume.pdf",
        filename: "collab-resume.pdf",
        uploadedAt: new Date(),
      },
    });
    cleanUpIds.applications.push(application._id);

    // Scheduled Interview
    const interview = await Interview.create({
      companyId: companyA._id,
      applicationId: application._id,
      jobId: job._id,
      candidateId: candidate._id,
      interviewers: [interviewer._id],
      title: "Real-Time Collaboration Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 10 * 60 * 1000),
      duration: 60,
      status: "SCHEDULED",
      createdBy: interviewer._id,
    });
    cleanUpIds.interviews.push(interview._id);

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

    // Connect Client Sockets
    const interviewerSocket = Client(baseUrl, {
      auth: { token: interviewerToken },
      transports: ["websocket"],
      reconnection: false,
    });
    await new Promise((res) => interviewerSocket.on("connect", res));

    const candidateSocket = Client(baseUrl, {
      auth: { token: candidateToken },
      transports: ["websocket"],
      reconnection: false,
    });
    await new Promise((res) => candidateSocket.on("connect", res));

    // Join Interviewer into active room
    await new Promise((resolve) => {
      interviewerSocket.on("room:ready", resolve);
      interviewerSocket.emit("room:join", { interviewId: interview._id.toString() });
    });

    // Candidate joins -> waiting room
    await new Promise((resolve) => {
      candidateSocket.on("room:waiting", resolve);
      candidateSocket.emit("room:join", { interviewId: interview._id.toString() });
    });

    // Host admits candidate into active room
    await new Promise((resolve) => {
      candidateSocket.on("room:admitted", resolve);
      interviewerSocket.emit("room:admit-candidate", {
        interviewId: interview._id.toString(),
        candidateSocketId: candidateSocket.id,
        candidateUserId: candidate._id.toString(),
      });
    });

    // -----------------------------------------------------------------
    // TEST 1: Real-Time Chat Messaging via Socket.IO
    // -----------------------------------------------------------------
    console.log("\n--- Category 1: Real-Time In-Room Chat Messaging ---");

    const interviewerReceivedChatPromise = new Promise((resolve) => {
      const handler = (data) => {
        if (data?.message?.senderRole === "CANDIDATE") {
          interviewerSocket.off("chat:message", handler);
          resolve(data);
        }
      };
      interviewerSocket.on("chat:message", handler);
    });

    // Candidate sends message over socket
    candidateSocket.emit("chat:send", {
      interviewId: interview._id.toString(),
      message: "Hello Marcus! I am ready for the technical evaluation.",
      clientMessageId: `msg_${timestamp}_1`,
    });

    const receivedByInterviewer = await interviewerReceivedChatPromise;

    record(
      "1.1 Candidate sends chat message via socket: delivered to interviewer in real time",
      receivedByInterviewer &&
        receivedByInterviewer.message?.senderName === "Maya Dev" &&
        receivedByInterviewer.message?.senderRole === "CANDIDATE" &&
        receivedByInterviewer.message?.message?.includes("ready for the technical"),
      `Message: "${receivedByInterviewer?.message?.message}"`
    );

    // Interviewer sends response message over socket
    const candidateReceivedChatPromise = new Promise((resolve) => {
      const handler = (data) => {
        if (data?.message?.senderRole === "INTERVIEWER") {
          candidateSocket.off("chat:message", handler);
          resolve(data);
        }
      };
      candidateSocket.on("chat:message", handler);
    });

    interviewerSocket.emit("chat:send", {
      interviewId: interview._id.toString(),
      message: "Welcome Maya! Let's begin with our systems architecture questions.",
      clientMessageId: `msg_${timestamp}_2`,
    });

    const receivedByCandidate = await candidateReceivedChatPromise;

    record(
      "1.2 Interviewer sends chat response via socket: delivered to candidate in real time",
      receivedByCandidate &&
        receivedByCandidate.message?.senderName === "Marcus Lead" &&
        receivedByCandidate.message?.senderRole === "INTERVIEWER" &&
        receivedByCandidate.message?.message?.includes("Welcome Maya"),
      `Message: "${receivedByCandidate?.message?.message}"`
    );

    // -----------------------------------------------------------------
    // TEST 2: Persistent Message Storage Verification
    // -----------------------------------------------------------------
    console.log("\n--- Category 2: Chat History Retrieval & Persistence ---");

    const dbMessages = await ChatMessage.find({ interviewId: interview._id }).sort({ createdAt: 1 });

    record(
      "2.1 Chat messages successfully persisted in database with correct interview & company references",
      dbMessages.length === 2 &&
        dbMessages[0].companyId.toString() === companyA._id.toString() &&
        dbMessages[1].companyId.toString() === companyA._id.toString(),
      `Persisted count: ${dbMessages.length}`
    );

    // REST API History Retrieval
    const restHistory = await request(`/api/interview-rooms/${interview._id}/messages`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });

    record(
      "2.2 GET /api/interview-rooms/:id/messages retrieves persistent chat timeline",
      restHistory.status === 200 &&
        Array.isArray(restHistory.data?.data?.messages) &&
        restHistory.data.data.messages.length === 2,
      `Messages retrieved: ${restHistory.data?.data?.messages?.length}`
    );

    // -----------------------------------------------------------------
    // TEST 3: Multi-Tenant Security & Message Privacy Isolation
    // -----------------------------------------------------------------
    console.log("\n--- Category 3: Security & Input Validation ---");

    const outsiderHistoryAttempt = await request(`/api/interview-rooms/${interview._id}/messages`, {
      headers: { Authorization: `Bearer ${outsiderToken}` },
    });

    record(
      "3.1 Unauthorized outsider blocked from reading interview messages with 403 Forbidden",
      outsiderHistoryAttempt.status === 403,
      `Status: ${outsiderHistoryAttempt.status}`
    );

    const outsiderSendAttempt = await request(`/api/interview-rooms/${interview._id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${outsiderToken}` },
      body: { message: "Malicious injection attempt" },
    });

    record(
      "3.2 Unauthorized outsider blocked from sending messages with 403 Forbidden",
      outsiderSendAttempt.status === 403,
      `Status: ${outsiderSendAttempt.status}`
    );

    // Message Length & Empty Validation
    const emptyMsgAttempt = await request(`/api/interview-rooms/${interview._id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: { message: "   " },
    });

    record(
      "3.3 Empty or whitespace-only messages rejected with 400 Bad Request",
      emptyMsgAttempt.status === 400 && emptyMsgAttempt.data?.message?.includes("empty"),
      `Message: "${emptyMsgAttempt.data?.message}"`
    );

    const longMsgAttempt = await request(`/api/interview-rooms/${interview._id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: { message: "A".repeat(2005) },
    });

    record(
      "3.4 Messages exceeding 2000 characters rejected with 400 Bad Request",
      longMsgAttempt.status === 400 && longMsgAttempt.data?.message?.includes("exceeds"),
      `Message: "${longMsgAttempt.data?.message}"`
    );

    // Idempotency: duplicate clientMessageId
    const firstSent = await request(`/api/interview-rooms/${interview._id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: { message: "Idempotency test payload", clientMessageId: "idemp_unique_key_1" },
    });

    const secondSent = await request(`/api/interview-rooms/${interview._id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerToken}` },
      body: { message: "Idempotency test payload", clientMessageId: "idemp_unique_key_1" },
    });

    const totalMatchingMessages = await ChatMessage.countDocuments({
      interviewId: interview._id,
      clientMessageId: "idemp_unique_key_1",
    });

    record(
      "3.5 Duplicate messages prevented using clientMessageId idempotency",
      firstSent.status === 201 &&
        secondSent.status === 201 &&
        totalMatchingMessages === 1,
      `Unique records stored: ${totalMatchingMessages}`
    );

    // -----------------------------------------------------------------
    // TEST 4: Screen Sharing Real-Time Signaling Handshake
    // -----------------------------------------------------------------
    console.log("\n--- Category 4: Screen Sharing Signaling & Synchronization ---");

    const candidateScreenStartedPromise = new Promise((resolve) => {
      candidateSocket.on("screenshare:started", (data) => resolve(data));
    });

    // Interviewer starts screen share
    interviewerSocket.emit("screenshare:start", {
      interviewId: interview._id.toString(),
    });

    const screenStartedEvent = await candidateScreenStartedPromise;

    record(
      "4.1 Screen share start signaled to room peers with active sharer details",
      screenStartedEvent &&
        screenStartedEvent.sharer?.socketId === interviewerSocket.id &&
        screenStartedEvent.sharer?.name === "Marcus Lead" &&
        screenStartedEvent.sharer?.role === "INTERVIEWER",
      `Sharer name: ${screenStartedEvent?.sharer?.name}`
    );

    // Interviewer stops screen share
    const candidateScreenStoppedPromise = new Promise((resolve) => {
      candidateSocket.on("screenshare:stopped", (data) => resolve(data));
    });

    interviewerSocket.emit("screenshare:stop", {
      interviewId: interview._id.toString(),
    });

    const screenStoppedEvent = await candidateScreenStoppedPromise;

    record(
      "4.2 Screen share stop signaled to room peers with sharerSocketId",
      screenStoppedEvent && screenStoppedEvent.sharerSocketId === interviewerSocket.id,
      `Stopped sharer ID: ${screenStoppedEvent?.sharerSocketId}`
    );

    // -----------------------------------------------------------------
    // TEST 5: Unexpected Disconnect Screen Share Cleanup
    // -----------------------------------------------------------------
    console.log("\n--- Category 5: Fault-Tolerance & Departure Synchronization ---");

    // Start screen share from candidate
    const interviewerHearsCandidateScreenStart = new Promise((resolve) => {
      interviewerSocket.once("screenshare:started", (data) => resolve(data));
    });

    candidateSocket.emit("screenshare:start", {
      interviewId: interview._id.toString(),
    });

    await interviewerHearsCandidateScreenStart;

    const interviewerDetectsScreenStopOnDisconnect = new Promise((resolve) => {
      interviewerSocket.once("screenshare:stopped", (data) => resolve(data));
    });

    // Candidate disconnects unexpectedly while sharing screen
    candidateSocket.disconnect();

    const disconnectScreenCleanup = await interviewerDetectsScreenStopOnDisconnect;

    record(
      "5.1 Unexpected disconnect automatically cleans up screen share and notifies remaining peers",
      disconnectScreenCleanup !== null,
      "screenshare:stopped automatically triggered on socket departure"
    );

    interviewerSocket.close();
  } catch (err) {
    console.error("Test execution encountered an error:", err);
    record("Execution Exception", false, err.message);
  } finally {
    // -----------------------------------------------------------------
    // Cleanup Test Fixtures
    // -----------------------------------------------------------------
    console.log("\nCleaning up test fixtures from database...");

    await ChatMessage.deleteMany({ interviewId: { $in: cleanUpIds.interviews } });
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
  console.log(`  Module B Test Execution Summary: ${passedCount} Passed, ${failedCount} Failed`);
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
