/**
 * Comprehensive Automated Verification Suite for Day 7 - Module E:
 * Interview Recording & Session Management
 *
 * Checks:
 * 1. Session Lifecycle: Status transitions (SCHEDULED -> WAITING -> IN_PROGRESS -> COMPLETED)
 * 2. Actual Duration calculation & Event audit logging (ROOM_CREATED, USER_JOINED, SESSION_STARTED, SESSION_ENDED)
 * 3. Recording Consent Architecture: Host requests consent, participant submits consent
 * 4. Explicit Consent Enforcement: Cannot start recording if candidate declines consent (400 Bad Request)
 * 5. Recording Start: Once explicit consent is granted, recording starts (status: RECORDING)
 * 6. Recording Stop: Host stops recording, transitions to PROCESSING with calculated duration
 * 7. Recording Upload: Multipart WebM upload updates storageKey, fileSize, duration, and status to COMPLETED
 * 8. Candidate Confidentiality: Candidate access to recordings strictly blocked with 403 Forbidden
 * 9. Recruiter / Assigned Interviewer Authorized Access: Successfully retrieve recordings list
 * 10. Multi-Tenant Isolation: Recruiter from unrelated company rejected with 403 Forbidden
 * 11. Video Streaming HTTP 206: Authenticated stream handles Range headers (Partial Content)
 * 12. Mid-Session Consent Revocation: Automatically halts active recording
 * 13. Fixture Cleanup: Zero database pollution
 */

const path = require("path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const http = require("http");
const fs = require("fs");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
const InterviewSession = require("../src/models/InterviewSession");
const Recording = require("../src/models/Recording");
const { app } = require("../src/server");
const { generateAccessToken } = require("../src/utils/token");

const TEST_TAG = `MODULE_E_TEST_${Date.now()}`;
let serverInstance;
let serverPort;

function httpRequest({ method, path, headers = {}, body = null, isMultipart = false }) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: "127.0.0.1",
      port: serverPort,
      path,
      method,
      headers: { ...headers },
    };

    if (body && !isMultipart && typeof body === "object") {
      body = JSON.stringify(body);
      options.headers["Content-Type"] = "application/json";
    }

    if (body && !isMultipart) {
      options.headers["Content-Length"] = Buffer.byteLength(body);
    }

    const req = http.request(options, (res) => {
      let data = Buffer.alloc(0);
      res.on("data", (chunk) => {
        data = Buffer.concat([data, chunk]);
      });
      res.on("end", () => {
        let parsed = null;
        const text = data.toString("utf8");
        try {
          parsed = JSON.parse(text);
        } catch (_) {
          parsed = text;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: parsed,
          rawBuffer: data,
        });
      });
    });

    req.on("error", reject);

    if (body) {
      req.write(body);
    }
    req.end();
  });
}

function buildMultipartBody(boundary, fields, fileField) {
  const crlf = "\r\n";
  const parts = [];

  for (const [key, val] of Object.entries(fields)) {
    parts.push(
      `--${boundary}${crlf}Content-Disposition: form-data; name="${key}"${crlf}${crlf}${val}${crlf}`
    );
  }

  if (fileField) {
    parts.push(
      `--${boundary}${crlf}Content-Disposition: form-data; name="${fileField.name}"; filename="${fileField.filename}"${crlf}Content-Type: ${fileField.contentType}${crlf}${crlf}`
    );
  }

  const headerBuffers = Buffer.from(parts.join(""), "utf8");
  const footerBuffer = Buffer.from(`${crlf}--${boundary}--${crlf}`, "utf8");

  if (fileField && fileField.buffer) {
    return Buffer.concat([headerBuffers, fileField.buffer, footerBuffer]);
  }
  return Buffer.concat([headerBuffers, footerBuffer]);
}

async function runModuleETests() {
  console.log("\n========================================================");
  console.log("  DAY 7 - MODULE E: INTERVIEW RECORDING & SESSION TESTS ");
  console.log("========================================================\n");

  let testsPassed = 0;
  let testsFailed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  [PASS] ${message}`);
      testsPassed++;
    } else {
      console.error(`  [FAIL] ${message}`);
      testsFailed++;
    }
  }

  // 1. Connect to Database & start ephemeral HTTP server
  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  serverInstance = http.createServer(app);
  await new Promise((resolve) => {
    serverInstance.listen(0, "127.0.0.1", () => {
      serverPort = serverInstance.address().port;
      console.log(`Ephemeral Test Server listening on port ${serverPort}\n`);
      resolve();
    });
  });

  // Track created fixtures for cleanup
  const createdUserIds = [];
  const createdCompanyIds = [];
  const createdJobIds = [];
  const createdAppIds = [];
  const createdInterviewIds = [];
  const createdSessionIds = [];
  const createdRecordingIds = [];
  const createdFilesOnDisk = [];

  try {
    // ---------------------------------------------------------
    // Setup Test Multi-Tenant Fixtures
    // ---------------------------------------------------------
    const companyA = await Company.create({
      name: `Company A ${TEST_TAG}`,
      email: `company_a_${Date.now()}@test.com`,
      subscriptionPlan: "ENTERPRISE",
      status: "ACTIVE",
    });
    createdCompanyIds.push(companyA._id);

    const companyB = await Company.create({
      name: `Company B ${TEST_TAG}`,
      email: `company_b_${Date.now()}@test.com`,
      subscriptionPlan: "PRO",
      status: "ACTIVE",
    });
    createdCompanyIds.push(companyB._id);

    const recruiterA = await User.create({
      firstName: "Alice",
      lastName: "Recruiter",
      email: `recruiter_a_${Date.now()}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
    });
    createdUserIds.push(recruiterA._id);

    const interviewerA = await User.create({
      firstName: "Bob",
      lastName: "Interviewer",
      email: `interviewer_a_${Date.now()}@test.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
    });
    createdUserIds.push(interviewerA._id);

    const candidate = await User.create({
      firstName: "Carol",
      lastName: "Candidate",
      email: `candidate_${Date.now()}@test.com`,
      password: "Password123!",
      role: "CANDIDATE",
      isActive: true,
    });
    createdUserIds.push(candidate._id);

    const foreignRecruiter = await User.create({
      firstName: "Dave",
      lastName: "Foreign",
      email: `recruiter_b_${Date.now()}@test.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
    });
    createdUserIds.push(foreignRecruiter._id);

    const job = await Job.create({
      title: `Senior Full Stack Engineer ${TEST_TAG}`,
      companyId: companyA._id,
      createdBy: recruiterA._id,
      description: "Design real-time WebRTC and streaming modules.",
      status: "PUBLISHED",
    });
    createdJobIds.push(job._id);

    const application = await Application.create({
      jobId: job._id,
      candidateId: candidate._id,
      companyId: companyA._id,
      status: "INTERVIEWING",
      resume: {
        url: "/uploads/resumes/test_resume.pdf",
        originalName: "test_resume.pdf",
      },
    });
    createdAppIds.push(application._id);

    const interview = await Interview.create({
      applicationId: application._id,
      jobId: job._id,
      companyId: companyA._id,
      candidateId: candidate._id,
      interviewers: [interviewerA._id],
      createdBy: recruiterA._id,
      title: `Technical Deep-Dive - ${TEST_TAG}`,
      scheduledAt: new Date(Date.now() - 3600000), // scheduled 1 hr ago
      duration: 60,
      status: "SCHEDULED",
      interviewType: "ONLINE",
      roomId: `room_${Date.now()}`,
    });
    createdInterviewIds.push(interview._id);

    // Tokens
    const tokenRecruiterA = generateAccessToken({ userId: recruiterA._id, role: recruiterA.role, companyId: companyA._id });
    const tokenInterviewerA = generateAccessToken({ userId: interviewerA._id, role: interviewerA.role, companyId: companyA._id });
    const tokenCandidate = generateAccessToken({ userId: candidate._id, role: candidate.role });
    const tokenForeignRecruiter = generateAccessToken({ userId: foreignRecruiter._id, role: foreignRecruiter.role, companyId: companyB._id });

    // ---------------------------------------------------------
    // TEST 1: Session Initialization & Status (SCHEDULED -> WAITING)
    // ---------------------------------------------------------
    console.log("\n--- TEST 1: Session Lifecycle & Status Tracking ---");
    const accessRes = await httpRequest({
      method: "GET",
      path: `/api/interview-rooms/${interview._id}/access`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    assert(accessRes.statusCode === 200, "Interviewer can access room metadata");
    assert(accessRes.data.data.session.status === "WAITING", "Session status is initialized to WAITING");
    assert(accessRes.data.data.isHost === true, "Interviewer is recognized as host");

    const sessionDoc = await InterviewSession.findOne({ interviewId: interview._id });
    if (sessionDoc) createdSessionIds.push(sessionDoc._id);

    // ---------------------------------------------------------
    // TEST 2: Session Start & Duration Audit
    // ---------------------------------------------------------
    console.log("\n--- TEST 2: Session Start & Duration Audit ---");
    const startRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/start`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    assert(startRes.statusCode === 200, "Interviewer successfully starts session");
    assert(startRes.data.data.session.status === "IN_PROGRESS", "Session status transitioned to IN_PROGRESS");
    assert(Boolean(startRes.data.data.session.startedAt), "Session startedAt timestamp recorded");

    const auditRes = await httpRequest({
      method: "GET",
      path: `/api/interview-rooms/${interview._id}/sessions`,
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    assert(auditRes.statusCode === 200, "Recruiter can fetch session audit history");
    assert(auditRes.data.data.session.status === "IN_PROGRESS", "Audit reports IN_PROGRESS status");
    const hasStartedEvent = auditRes.data.data.session.eventsLog.some((e) => e.action === "SESSION_STARTED");
    assert(hasStartedEvent, "SESSION_STARTED event logged in eventsLog");

    // ---------------------------------------------------------
    // TEST 3: Candidate Cannot Access Recordings (Confidentiality)
    // ---------------------------------------------------------
    console.log("\n--- TEST 3: Candidate Confidentiality Enforcement ---");
    const candidateListRes = await httpRequest({
      method: "GET",
      path: `/api/interview-rooms/${interview._id}/recordings`,
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    assert(candidateListRes.statusCode === 403, "Candidate blocked from viewing recordings list with 403 Forbidden");

    // ---------------------------------------------------------
    // TEST 4: Explicit Consent Flow & Recording Prevention
    // ---------------------------------------------------------
    console.log("\n--- TEST 4: Explicit Recording Consent Enforcement ---");
    // Host requests consent
    const reqConsentRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/request-consent`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    assert(reqConsentRes.statusCode === 200, "Host successfully initiates recording consent request");

    // Attempt to start recording BEFORE candidate consents -> MUST FAIL WITH 400
    const startWithoutConsentRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/start`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {},
    });
    assert(
      startWithoutConsentRes.statusCode === 400,
      "Recording start rejected with 400 when candidate has not yet consented"
    );

    // Candidate declines consent -> MUST FAIL
    await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/consent`,
      headers: { Authorization: `Bearer ${tokenCandidate}` },
      body: { consentGiven: false, note: "I do not want to be recorded" },
    });

    const startAfterDeclineRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/start`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {},
    });
    assert(
      startAfterDeclineRes.statusCode === 400,
      "Recording start strictly blocked with 400 when candidate declines consent"
    );

    // Candidate now explicitly grants consent
    const grantConsentRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/consent`,
      headers: { Authorization: `Bearer ${tokenCandidate}` },
      body: { consentGiven: true, note: "Consent given for evaluation purposes" },
    });
    assert(grantConsentRes.statusCode === 200, "Candidate successfully grants recording consent");
    assert(grantConsentRes.data.data.allConsented === true, "allConsented evaluates to true");

    // ---------------------------------------------------------
    // TEST 5: Recording Start & Audit Trail
    // ---------------------------------------------------------
    console.log("\n--- TEST 5: Recording Start with Explicit Consent ---");
    const startRecRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/start`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { metadata: { resolution: "1280x720", codec: "vp8,opus" } },
    });
    assert(startRecRes.statusCode === 200, "Host starts recording session after consent verification");
    assert(startRecRes.data.data.status === "RECORDING", "Recording status is RECORDING");
    const recordingId = startRecRes.data.data._id;
    createdRecordingIds.push(recordingId);

    // Verify session audit log recorded RECORDING_STARTED
    const sessionAfterRecStart = await InterviewSession.findOne({ interviewId: interview._id });
    const hasRecStarted = sessionAfterRecStart.eventsLog.some((e) => e.action === "RECORDING_STARTED");
    assert(hasRecStarted, "RECORDING_STARTED audit event logged in session");

    // ---------------------------------------------------------
    // TEST 6: Recording Stop
    // ---------------------------------------------------------
    console.log("\n--- TEST 6: Recording Stop ---");
    const stopRecRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/stop`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: { recordingId, reason: "Host finished technical interview section" },
    });
    assert(stopRecRes.statusCode === 200, "Host successfully stops recording");
    assert(stopRecRes.data.data.status === "PROCESSING", "Recording status transitioned to PROCESSING");

    // ---------------------------------------------------------
    // TEST 7: Recording File Upload (Multipart WebM)
    // ---------------------------------------------------------
    console.log("\n--- TEST 7: Recording Multipart File Upload ---");
    const boundary = "----WebKitFormBoundary" + Math.random().toString(16).substring(2);
    const dummyWebMBytes = Buffer.from([
      0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01, 0x42, 0xf2, 0x81, 0x04,
      0x42, 0xf3, 0x81, 0x08, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0x42, 0x87, 0x81, 0x04, 0x42, 0x85,
      0x81, 0x02, 0x18, 0x53, 0x80, 0x67, // Valid EBML / WebM header prefix
      ...Array(500).fill(0xaa),
    ]);

    const multipartPayload = buildMultipartBody(
      boundary,
      { recordingId, durationSeconds: "45" },
      {
        name: "recording",
        filename: "interview_session_rec.webm",
        contentType: "video/webm",
        buffer: dummyWebMBytes,
      }
    );

    const uploadRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/upload`,
      headers: {
        Authorization: `Bearer ${tokenInterviewerA}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Content-Length": multipartPayload.length,
      },
      body: multipartPayload,
      isMultipart: true,
    });

    assert(uploadRes.statusCode === 201, "Recording file uploaded successfully (201 Created)");
    assert(uploadRes.data.data.status === "COMPLETED", "Recording status transitioned to COMPLETED");
    assert(uploadRes.data.data.fileSize === dummyWebMBytes.length, "File size recorded accurately");
    assert(uploadRes.data.data.durationSeconds === 45, "Duration recorded accurately");

    if (uploadRes.data.data.storageKey) {
      createdFilesOnDisk.push(path.join(__dirname, "../..", uploadRes.data.data.storageKey));
    }

    // ---------------------------------------------------------
    // TEST 8: Recruiter & Interviewer Access to Recordings
    // ---------------------------------------------------------
    console.log("\n--- TEST 8: Authorized Recordings Access & Metadata ---");
    const listRes = await httpRequest({
      method: "GET",
      path: `/api/interview-rooms/${interview._id}/recordings`,
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    assert(listRes.statusCode === 200, "Recruiter successfully fetches interview recordings");
    assert(listRes.data.data.length >= 1, "At least 1 recording returned");
    assert(listRes.data.data[0].status === "COMPLETED", "Recording status is COMPLETED");

    // ---------------------------------------------------------
    // TEST 9: Multi-Tenant Company Isolation
    // ---------------------------------------------------------
    console.log("\n--- TEST 9: Multi-Tenant Company Isolation ---");
    const foreignListRes = await httpRequest({
      method: "GET",
      path: `/api/interview-rooms/${interview._id}/recordings`,
      headers: { Authorization: `Bearer ${tokenForeignRecruiter}` },
    });
    assert(
      foreignListRes.statusCode === 403,
      "Foreign recruiter from Company B blocked from accessing Company A recordings with 403 Forbidden"
    );

    // ---------------------------------------------------------
    // TEST 10: Authenticated Streaming HTTP 206 Partial Content
    // ---------------------------------------------------------
    console.log("\n--- TEST 10: Video Streaming with HTTP 206 Partial Content ---");
    const streamRes = await httpRequest({
      method: "GET",
      path: `/api/recordings/${recordingId}/stream`,
      headers: {
        Authorization: `Bearer ${tokenRecruiterA}`,
        Range: "bytes=0-100",
      },
    });
    assert(streamRes.statusCode === 206, "Streaming endpoint responds with HTTP 206 Partial Content");
    assert(streamRes.headers["content-range"].startsWith("bytes 0-100/"), "Content-Range header formatted correctly");
    assert(streamRes.headers["accept-ranges"] === "bytes", "Accept-Ranges: bytes header present");
    assert(streamRes.rawBuffer.length === 101, "Returned byte chunk matches requested byte range (101 bytes)");

    // Query token fallback streaming (for HTML5 <video src="...">)
    const queryTokenRes = await httpRequest({
      method: "GET",
      path: `/api/recordings/${recordingId}/stream?token=${tokenRecruiterA}`,
      headers: { Range: "bytes=0-50" },
    });
    assert(queryTokenRes.statusCode === 206, "Streaming endpoint supports ?token= query parameter authentication");

    // Candidate stream access -> 403 Forbidden
    const candidateStreamRes = await httpRequest({
      method: "GET",
      path: `/api/recordings/${recordingId}/stream`,
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    assert(candidateStreamRes.statusCode === 403, "Candidate stream request strictly rejected with 403 Forbidden");

    // ---------------------------------------------------------
    // TEST 11: Mid-Session Consent Revocation
    // ---------------------------------------------------------
    console.log("\n--- TEST 11: Mid-Session Consent Revocation Auto-Stop ---");
    // Start a 2nd recording session
    const rec2Start = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/start`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
      body: {},
    });
    assert(rec2Start.statusCode === 200, "Second recording session started");
    const rec2Id = rec2Start.data.data._id;
    createdRecordingIds.push(rec2Id);

    // Candidate revokes consent mid-session
    const revokeRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/recording/revoke-consent`,
      headers: { Authorization: `Bearer ${tokenCandidate}` },
      body: { reason: "Candidate requested immediate stop of recording" },
    });
    assert(revokeRes.statusCode === 200, "Participant revokes consent successfully");
    assert(revokeRes.data.data.recordingStopped === true, "Active recording was automatically stopped upon consent revocation");

    const rec2Doc = await Recording.findById(rec2Id);
    assert(rec2Doc.status === "PROCESSING", "Recording 2 transitioned to PROCESSING upon consent revocation");

    // ---------------------------------------------------------
    // TEST 12: Session End & Duration Calculation
    // ---------------------------------------------------------
    console.log("\n--- TEST 12: Session End & Actual Duration Calculation ---");
    const endRes = await httpRequest({
      method: "POST",
      path: `/api/interview-rooms/${interview._id}/end`,
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    assert(endRes.statusCode === 200, "Host ends interview session");
    assert(endRes.data.data.session.status === "COMPLETED", "Session status is COMPLETED");
    assert(Boolean(endRes.data.data.session.endedAt), "Session endedAt recorded");

    const finalAuditRes = await httpRequest({
      method: "GET",
      path: `/api/interview-rooms/${interview._id}/sessions`,
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });
    assert(finalAuditRes.statusCode === 200, "Final session audit retrieved");
    assert(finalAuditRes.data.data.session.status === "COMPLETED", "Session confirmed COMPLETED in audit");
    assert(typeof finalAuditRes.data.data.session.actualDurationSeconds === "number", "actualDurationSeconds computed");
    assert(finalAuditRes.data.data.recordings.length >= 1, "Audit links to completed recordings");

  } catch (err) {
    console.error("Unexpected test failure:", err);
    testsFailed++;
  } finally {
    // ---------------------------------------------------------
    // TEARDOWN & DATABASE PURGE: Zero Database Pollution
    // ---------------------------------------------------------
    console.log("\n--- Cleaning up test fixtures ---");
    if (createdRecordingIds.length > 0) {
      await Recording.deleteMany({ _id: { $in: createdRecordingIds } });
    }
    if (createdSessionIds.length > 0) {
      await InterviewSession.deleteMany({ _id: { $in: createdSessionIds } });
    }
    if (createdInterviewIds.length > 0) {
      await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
    }
    if (createdAppIds.length > 0) {
      await Application.deleteMany({ _id: { $in: createdAppIds } });
    }
    if (createdJobIds.length > 0) {
      await Job.deleteMany({ _id: { $in: createdJobIds } });
    }
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (createdCompanyIds.length > 0) {
      await Company.deleteMany({ _id: { $in: createdCompanyIds } });
    }

    // Clean up created mock files on disk
    for (const filePath of createdFilesOnDisk) {
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (_) {}
    }

    if (serverInstance) {
      serverInstance.close();
    }
    await mongoose.disconnect();
    console.log("Cleanup complete. Database is clean.\n");
  }

  console.log("========================================================");
  console.log(`  MODULE E TESTS SUMMARY: ${testsPassed} PASSED, ${testsFailed} FAILED`);
  console.log("========================================================\n");

  if (testsFailed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runModuleETests();
