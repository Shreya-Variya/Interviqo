/**
 * Day 7 — Module A: Real-Time Interview Room Integration Test Suite
 *
 * Verifies:
 * 1. Room access validation & multi-tenant security (Candidate, Interviewer, Admin)
 * 2. Unauthorized user / other company candidate rejection (403 Forbidden)
 * 3. Cancelled & Completed interview room access blocking (400 Bad Request)
 * 4. Waiting room & host admission lifecycle (Candidate -> Waiting, Host -> Direct)
 * 5. Socket.IO connection authentication with JWT
 * 6. Socket.IO unauthenticated connection rejection
 * 7. Real-Time events: room:join, room:waiting, room:admit-candidate, room:admitted
 * 8. WebRTC signaling relay: webrtc:offer, webrtc:answer, webrtc:ice-candidate
 * 9. Media status toggle: media:toggle -> media:peer-toggle
 * 10. Session start & end lifecycle: session:start, session:end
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
const { generateAccessToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");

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
};

async function runTests() {
  console.log("\n=================================================================");
  console.log("   Day 7 — Module A: Real-Time Interview Room Test Suite         ");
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
  const passwordHash = await hashPassword("SecurePass123!");

  try {
    // -----------------------------------------------------------------
    // 1. Setup Test Fixtures
    // -----------------------------------------------------------------
    console.log("Setting up multi-tenant test fixtures...");

    const companyA = await Company.create({
      name: `Day7 Room Corp ${timestamp}`,
      email: `contact.${timestamp}@roomcorp.com`,
      domain: `roomcorp-${timestamp}.com`,
      slug: `roomcorp-${timestamp}`,
      subscriptionPlan: "ENTERPRISE",
      subscriptionStatus: "ACTIVE",
    });
    cleanUpIds.companies.push(companyA._id);

    const companyB = await Company.create({
      name: `Day7 Other Corp ${timestamp}`,
      email: `contact.${timestamp}@othercorp.com`,
      domain: `othercorp-${timestamp}.com`,
      slug: `othercorp-${timestamp}`,
      subscriptionPlan: "ENTERPRISE",
      subscriptionStatus: "ACTIVE",
    });
    cleanUpIds.companies.push(companyB._id);

    // Users for Company A
    const recruiterUser = await User.create({
      firstName: "Sarah",
      lastName: "Recruiter",
      email: `sarah.recruiter.${timestamp}@roomcorp.com`,
      password: "ValidPassword123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
    });
    cleanUpIds.users.push(recruiterUser._id);

    const interviewerUser = await User.create({
      firstName: "David",
      lastName: "Interviewer",
      email: `david.interviewer.${timestamp}@roomcorp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });
    cleanUpIds.users.push(interviewerUser._id);

    const candidateUser = await User.create({
      firstName: "Alex",
      lastName: "Candidate",
      email: `alex.candidate.${timestamp}@example.com`,
      password: "ValidPassword123!",
      role: "CANDIDATE",
      isActive: true,
    });
    cleanUpIds.users.push(candidateUser._id);

    // Unauthorized candidate & Other Company Interviewer
    const unauthorizedCandidate = await User.create({
      firstName: "Eve",
      lastName: "Intruder",
      email: `eve.intruder.${timestamp}@example.com`,
      password: "ValidPassword123!",
      role: "CANDIDATE",
      isActive: true,
    });
    cleanUpIds.users.push(unauthorizedCandidate._id);

    const otherCompanyInterviewer = await User.create({
      firstName: "Bob",
      lastName: "Other",
      email: `bob.other.${timestamp}@othercorp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyB._id,
      isActive: true,
    });
    cleanUpIds.users.push(otherCompanyInterviewer._id);

    // Job & Application
    const job = await Job.create({
      companyId: companyA._id,
      title: `Full Stack Engineer ${timestamp}`,
      department: "Engineering",
      description: "Building real-time WebRTC rooms",
      requirements: "React, Node.js, WebRTC",
      status: "PUBLISHED",
      createdBy: recruiterUser._id,
    });
    cleanUpIds.jobs.push(job._id);

    const application = await Application.create({
      companyId: companyA._id,
      jobId: job._id,
      candidateId: candidateUser._id,
      applicationStatus: "INTERVIEW",
      resume: {
        url: "/uploads/resumes/test-resume.pdf",
        filename: "test-resume.pdf",
        uploadedAt: new Date(),
      },
    });
    cleanUpIds.applications.push(application._id);

    // Scheduled Interview
    const scheduledInterview = await Interview.create({
      companyId: companyA._id,
      applicationId: application._id,
      jobId: job._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerUser._id],
      title: "Technical Real-Time Round",
      description: "Architecture & live video interview",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 15 * 60 * 1000), // in 15 mins
      duration: 45,
      status: "SCHEDULED",
      createdBy: recruiterUser._id,
    });
    cleanUpIds.interviews.push(scheduledInterview._id);

    // Tokens
    const recruiterToken = generateAccessToken({ userId: recruiterUser._id, role: "RECRUITER", companyId: companyA._id });
    const interviewerToken = generateAccessToken({ userId: interviewerUser._id, role: "INTERVIEWER", companyId: companyA._id });
    const candidateToken = generateAccessToken({ userId: candidateUser._id, role: "CANDIDATE" });
    const unauthorizedCandidateToken = generateAccessToken({ userId: unauthorizedCandidate._id, role: "CANDIDATE" });
    const otherCompanyInterviewerToken = generateAccessToken({ userId: otherCompanyInterviewer._id, role: "INTERVIEWER", companyId: companyB._id });

    // -----------------------------------------------------------------
    // TEST 1: Candidate Room Access Validation & Waiting Room Flag
    // -----------------------------------------------------------------
    console.log("\n--- Category 1: Room Access & Security Validation ---");

    const candAccess = await request(`/api/interview-rooms/${scheduledInterview._id}/access`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });

    record(
      "1.1 Candidate room access verified with waiting room required",
      candAccess.status === 200 &&
        candAccess.data?.data?.userRole === "CANDIDATE" &&
        candAccess.data?.data?.requiresWaitingRoom === true &&
        candAccess.data?.data?.canJoinDirectly === false,
      `requiresWaitingRoom: ${candAccess.data?.data?.requiresWaitingRoom}`
    );

    // -----------------------------------------------------------------
    // TEST 2: Assigned Interviewer Room Access (Host Privilege)
    // -----------------------------------------------------------------
    const intAccess = await request(`/api/interview-rooms/${scheduledInterview._id}/access`, {
      headers: { Authorization: `Bearer ${interviewerToken}` },
    });

    record(
      "1.2 Assigned interviewer room access granted directly as host",
      intAccess.status === 200 &&
        intAccess.data?.data?.isHost === true &&
        intAccess.data?.data?.canJoinDirectly === true &&
        intAccess.data?.data?.requiresWaitingRoom === false,
      `isHost: ${intAccess.data?.data?.isHost}, canJoinDirectly: ${intAccess.data?.data?.canJoinDirectly}`
    );

    // -----------------------------------------------------------------
    // TEST 3: Unauthorized Candidate Blocked (403 Forbidden)
    // -----------------------------------------------------------------
    const unauthCandAccess = await request(`/api/interview-rooms/${scheduledInterview._id}/access`, {
      headers: { Authorization: `Bearer ${unauthorizedCandidateToken}` },
    });

    record(
      "1.3 Unscheduled candidate rejected with 403 Forbidden",
      unauthCandAccess.status === 403,
      `Status: ${unauthCandAccess.status}`
    );

    // -----------------------------------------------------------------
    // TEST 4: Unrelated Company Interviewer Blocked (403 Forbidden)
    // -----------------------------------------------------------------
    const otherIntAccess = await request(`/api/interview-rooms/${scheduledInterview._id}/access`, {
      headers: { Authorization: `Bearer ${otherCompanyInterviewerToken}` },
    });

    record(
      "1.4 Unrelated company interviewer rejected with 403 Forbidden",
      otherIntAccess.status === 403,
      `Status: ${otherIntAccess.status}`
    );

    // -----------------------------------------------------------------
    // TEST 5: Cancelled Interview Blocked (400 Bad Request)
    // -----------------------------------------------------------------
    const cancelledInterview = await Interview.create({
      companyId: companyA._id,
      applicationId: application._id,
      jobId: job._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerUser._id],
      title: "Cancelled Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      duration: 30,
      status: "CANCELLED",
      cancellationReason: "Candidate withdrew",
      createdBy: recruiterUser._id,
    });
    cleanUpIds.interviews.push(cancelledInterview._id);

    const cancelAccess = await request(`/api/interview-rooms/${cancelledInterview._id}/access`, {
      headers: { Authorization: `Bearer ${interviewerToken}` },
    });

    record(
      "1.5 Cancelled interview access blocked with 400 Bad Request",
      cancelAccess.status === 400 && cancelAccess.data?.message?.includes("cancelled"),
      `Message: ${cancelAccess.data?.message}`
    );

    // -----------------------------------------------------------------
    // TEST 6: Completed Interview Blocked (400 Bad Request)
    // -----------------------------------------------------------------
    const completedInterview = await Interview.create({
      companyId: companyA._id,
      applicationId: application._id,
      jobId: job._id,
      candidateId: candidateUser._id,
      interviewers: [interviewerUser._id],
      title: "Completed Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 60 * 60 * 1000),
      duration: 30,
      status: "COMPLETED",
      createdBy: recruiterUser._id,
    });
    cleanUpIds.interviews.push(completedInterview._id);

    const compAccess = await request(`/api/interview-rooms/${completedInterview._id}/access`, {
      headers: { Authorization: `Bearer ${interviewerToken}` },
    });

    record(
      "1.6 Completed interview access blocked with 400 Bad Request",
      compAccess.status === 400 && compAccess.data?.message?.includes("completed"),
      `Message: ${compAccess.data?.message}`
    );

    // -----------------------------------------------------------------
    // TEST 7: Socket.IO Authentication & Security
    // -----------------------------------------------------------------
    console.log("\n--- Category 2: Real-Time Socket.IO Signaling & Events ---");

    // Test unauthenticated socket rejection
    const unauthSocket = Client(baseUrl, {
      auth: { token: "invalid_jwt_token" },
      transports: ["websocket"],
      reconnection: false,
    });

    const unauthRejected = await new Promise((resolve) => {
      unauthSocket.on("connect_error", (err) => {
        resolve(err.message.includes("Invalid or expired") || err.message.includes("Authentication failed"));
      });
      unauthSocket.on("connect", () => resolve(false));
    });
    unauthSocket.close();

    record(
      "2.1 Socket connection with invalid JWT rejected immediately",
      unauthRejected,
      "Socket handshake failed as expected"
    );

    // Connect valid Interviewer socket
    const interviewerSocket = Client(baseUrl, {
      auth: { token: interviewerToken },
      transports: ["websocket"],
      reconnection: false,
    });
    await new Promise((res) => interviewerSocket.on("connect", res));

    // Connect valid Candidate socket
    const candidateSocket = Client(baseUrl, {
      auth: { token: candidateToken },
      transports: ["websocket"],
      reconnection: false,
    });
    await new Promise((res) => candidateSocket.on("connect", res));

    record(
      "2.2 Authenticated Interviewer & Candidate sockets connected successfully",
      interviewerSocket.connected && candidateSocket.connected,
      `Interviewer socket ID: ${interviewerSocket.id}, Candidate socket ID: ${candidateSocket.id}`
    );

    // -----------------------------------------------------------------
    // TEST 8: Interviewer Joins -> Receives room:ready
    // -----------------------------------------------------------------
    const interviewerReadyPromise = new Promise((resolve) => {
      interviewerSocket.on("room:ready", (data) => resolve(data));
    });

    interviewerSocket.emit("room:join", { interviewId: scheduledInterview._id.toString() });
    const interviewerReadyData = await interviewerReadyPromise;

    record(
      "2.3 Interviewer joins active room and receives room:ready with ICE servers",
      interviewerReadyData &&
        interviewerReadyData.self?.isHost === true &&
        Array.isArray(interviewerReadyData.iceServers) &&
        interviewerReadyData.iceServers.length > 0,
      `ICE Servers: ${interviewerReadyData?.iceServers?.[0]?.urls}`
    );

    // -----------------------------------------------------------------
    // TEST 9: Candidate Joins -> Placed in Waiting Room & Host Notified
    // -----------------------------------------------------------------
    const candidateWaitingPromise = new Promise((resolve) => {
      candidateSocket.on("room:waiting", (data) => resolve(data));
    });

    const hostNotifiedWaitingPromise = new Promise((resolve) => {
      interviewerSocket.on("room:candidate-waiting", (data) => resolve(data));
    });

    candidateSocket.emit("room:join", { interviewId: scheduledInterview._id.toString() });

    const [candWaitingData, hostWaitingNotification] = await Promise.all([
      candidateWaitingPromise,
      hostNotifiedWaitingPromise,
    ]);

    record(
      "2.4 Candidate placed in waiting room and interviewer receives candidate-waiting notification",
      candWaitingData &&
        candWaitingData.message?.includes("waiting room") &&
        hostWaitingNotification?.candidate?.userId === candidateUser._id.toString(),
      `Candidate notified: "${candWaitingData?.message?.slice(0, 30)}..."`
    );

    // -----------------------------------------------------------------
    // TEST 10: Host Admits Candidate -> Candidate Admitted & Joins Room
    // -----------------------------------------------------------------
    const candidateAdmittedPromise = new Promise((resolve) => {
      candidateSocket.on("room:admitted", (data) => resolve(data));
    });

    const hostPeerJoinedPromise = new Promise((resolve) => {
      interviewerSocket.on("room:participant-joined", (data) => resolve(data));
    });

    interviewerSocket.emit("room:admit-candidate", {
      interviewId: scheduledInterview._id.toString(),
      candidateSocketId: candidateSocket.id,
      candidateUserId: candidateUser._id.toString(),
    });

    const [candAdmittedData, peerJoinedNotification] = await Promise.all([
      candidateAdmittedPromise,
      hostPeerJoinedPromise,
    ]);

    record(
      "2.5 Host admits candidate: candidate enters video room and peer receives participant-joined",
      candAdmittedData &&
        candAdmittedData.self?.role === "CANDIDATE" &&
        peerJoinedNotification?.participant?.userId === candidateUser._id.toString(),
      `Admitted candidate name: ${candAdmittedData?.self?.name}`
    );

    // -----------------------------------------------------------------
    // TEST 11: WebRTC Signaling Handshake Relay (Offer, Answer, ICE)
    // -----------------------------------------------------------------
    console.log("\n--- Category 3: WebRTC P2P Signaling & Media Controls ---");

    const candidateOfferPromise = new Promise((resolve) => {
      candidateSocket.on("webrtc:offer", (data) => resolve(data));
    });

    // Interviewer sends WebRTC Offer to Candidate
    interviewerSocket.emit("webrtc:offer", {
      targetSocketId: candidateSocket.id,
      sdp: { type: "offer", sdp: "v=0\r\no=interviqo-interviewer 12345 2 IN IP4 127.0.0.1..." },
    });

    const receivedOffer = await candidateOfferPromise;

    record(
      "3.1 WebRTC Offer relayed from Interviewer to Candidate",
      receivedOffer &&
        receivedOffer.senderSocketId === interviewerSocket.id &&
        receivedOffer.sdp?.type === "offer",
      `Sender: ${receivedOffer?.sender?.name}`
    );

    // Candidate sends WebRTC Answer back to Interviewer
    const interviewerAnswerPromise = new Promise((resolve) => {
      interviewerSocket.on("webrtc:answer", (data) => resolve(data));
    });

    candidateSocket.emit("webrtc:answer", {
      targetSocketId: interviewerSocket.id,
      sdp: { type: "answer", sdp: "v=0\r\no=interviqo-candidate 67890 2 IN IP4 127.0.0.1..." },
    });

    const receivedAnswer = await interviewerAnswerPromise;

    record(
      "3.2 WebRTC Answer relayed from Candidate to Interviewer",
      receivedAnswer &&
        receivedAnswer.senderSocketId === candidateSocket.id &&
        receivedAnswer.sdp?.type === "answer",
      `Answer received on socket: ${receivedAnswer?.senderSocketId}`
    );

    // Candidate relays ICE Candidate to Interviewer
    const interviewerIcePromise = new Promise((resolve) => {
      interviewerSocket.on("webrtc:ice-candidate", (data) => resolve(data));
    });

    candidateSocket.emit("webrtc:ice-candidate", {
      targetSocketId: interviewerSocket.id,
      candidate: { candidate: "candidate:1 1 UDP 2130706431 127.0.0.1 50000 typ host", sdpMid: "0", sdpMLineIndex: 0 },
    });

    const receivedIce = await interviewerIcePromise;

    record(
      "3.3 WebRTC ICE candidate relayed across peer connections",
      receivedIce &&
        receivedIce.senderSocketId === candidateSocket.id &&
        receivedIce.candidate?.sdpMid === "0",
      `Candidate mid: ${receivedIce?.candidate?.sdpMid}`
    );

    // -----------------------------------------------------------------
    // TEST 12: Media Toggle Status Broadcast (Mic / Camera)
    // -----------------------------------------------------------------
    const interviewerMediaPromise = new Promise((resolve) => {
      interviewerSocket.on("media:peer-toggle", (data) => resolve(data));
    });

    candidateSocket.emit("media:toggle", {
      interviewId: scheduledInterview._id.toString(),
      micEnabled: false,
      videoEnabled: true,
    });

    const receivedMedia = await interviewerMediaPromise;

    record(
      "3.4 Media status toggle (Mute Mic) broadcasted to peer video tile",
      receivedMedia &&
        receivedMedia.socketId === candidateSocket.id &&
        receivedMedia.micEnabled === false &&
        receivedMedia.videoEnabled === true,
      `Peer micEnabled: ${receivedMedia?.micEnabled}`
    );

    // -----------------------------------------------------------------
    // TEST 13: Session Lifecycle: Start Session
    // -----------------------------------------------------------------
    console.log("\n--- Category 4: Session Lifecycle Management ---");

    const candidateSessionStartedPromise = new Promise((resolve) => {
      candidateSocket.on("session:started", (data) => resolve(data));
    });

    interviewerSocket.emit("session:start", {
      interviewId: scheduledInterview._id.toString(),
    });

    const sessionStartedEvent = await candidateSessionStartedPromise;
    const dbInterviewStarted = await Interview.findById(scheduledInterview._id);
    const dbSessionStarted = await InterviewSession.findOne({ interviewId: scheduledInterview._id });

    record(
      "4.1 Host starts session: session:started emitted and Interview status advances to IN_PROGRESS",
      sessionStartedEvent &&
        dbInterviewStarted.status === "IN_PROGRESS" &&
        dbSessionStarted.status === "IN_PROGRESS" &&
        dbSessionStarted.startedAt !== null,
      `Interview Status: ${dbInterviewStarted?.status}, Session Status: ${dbSessionStarted?.status}`
    );

    // -----------------------------------------------------------------
    // TEST 14: Session Lifecycle: End Session
    // -----------------------------------------------------------------
    const candidateSessionEndedPromise = new Promise((resolve) => {
      candidateSocket.on("session:ended", (data) => resolve(data));
    });

    interviewerSocket.emit("session:end", {
      interviewId: scheduledInterview._id.toString(),
    });

    const sessionEndedEvent = await candidateSessionEndedPromise;
    const dbInterviewEnded = await Interview.findById(scheduledInterview._id);
    const dbSessionEnded = await InterviewSession.findOne({ interviewId: scheduledInterview._id });

    record(
      "4.2 Host ends session: session:ended emitted and Interview status advances to COMPLETED",
      sessionEndedEvent &&
        dbInterviewEnded.status === "COMPLETED" &&
        dbSessionEnded.status === "COMPLETED" &&
        dbSessionEnded.endedAt !== null,
      `Interview Status: ${dbInterviewEnded?.status}, Session Status: ${dbSessionEnded?.status}`
    );

    // Disconnect client sockets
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

    const sessionRecords = await InterviewSession.find({
      interviewId: { $in: cleanUpIds.interviews },
    }).select("_id");
    if (sessionRecords.length > 0) {
      await InterviewSession.deleteMany({ _id: { $in: sessionRecords.map((s) => s._id) } });
    }

    if (cleanUpIds.interviews.length > 0) {
      await Interview.deleteMany({ _id: { $in: cleanUpIds.interviews } });
    }
    if (cleanUpIds.applications.length > 0) {
      await Application.deleteMany({ _id: { $in: cleanUpIds.applications } });
    }
    if (cleanUpIds.jobs.length > 0) {
      await Job.deleteMany({ _id: { $in: cleanUpIds.jobs } });
    }
    if (cleanUpIds.users.length > 0) {
      await User.deleteMany({ _id: { $in: cleanUpIds.users } });
    }
    if (cleanUpIds.companies.length > 0) {
      await Company.deleteMany({ _id: { $in: cleanUpIds.companies } });
    }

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
  console.log(`  Module A Test Execution Summary: ${passedCount} Passed, ${failedCount} Failed`);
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
