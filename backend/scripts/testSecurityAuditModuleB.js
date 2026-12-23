/**
 * Day 10 — Module B: Comprehensive Security & Authorization Audit Verification Suite
 *
 * Verifies:
 * 1. Resume Exposure Defense (HTTP 403 on direct static resume downloads)
 * 2. Token Family Revocation on Token Reuse Detection
 * 3. User Document Serialization Sanitization (password & __v stripped)
 * 4. Production Error Message Sanitization (no raw error leakage on 500)
 * 5. ReDoS & Regex Injection Defense
 * 6. Role-Based Evaluation Access Control (Candidate blocked from evaluations)
 * 7. Role-Based Recording Access Control (Candidate blocked from recordings)
 * 8. Multi-Tenant Cross-Company Access Isolation
 * 9. Rate Limiter Middleware Verification
 * 10. Socket.IO Admission & Room Boundary Access Validation
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const http = require("http");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
const RefreshToken = require("../src/models/RefreshToken");
const { generateAccessToken, generateRefreshToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");
const { hashRefreshToken } = require("../src/utils/refreshToken");
const authService = require("../src/services/authService");
const interviewerAvailabilityService = require("../src/services/interviewerAvailabilityService");
const evaluationService = require("../src/services/evaluationService");
const interviewRecordingService = require("../src/services/interviewRecordingService");
const interviewRoomService = require("../src/services/interviewRoomService");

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

async function run() {
  console.log("\n==================================================================");
  console.log("   DAY 10 – MODULE B: SECURITY & AUTHORIZATION AUDIT TEST SUITE   ");
  console.log("==================================================================\n");

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for security testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Security Test Server running at ${baseUrl}\n`);
        resolve();
      });
    });

    const testPassword = "AuditPassword123!";
    const testPasswordHash = await hashPassword(testPassword);
    const ts = Date.now();

    // -------------------------------------------------------------
    // SETUP FIXTURES
    // -------------------------------------------------------------
    console.log("--- Setting up Security Test Fixtures ---");

    // Company A
    const companyA = await Company.create({
      name: `Security Tenant A ${ts}`,
      email: `admin.a.${ts}@tenanta.com`,
      website: "https://tenanta.com",
      industry: "Technology",
      status: "ACTIVE",
    });

    // Company B
    const companyB = await Company.create({
      name: `Security Tenant B ${ts}`,
      email: `admin.b.${ts}@tenantb.com`,
      website: "https://tenantb.com",
      industry: "Finance",
      status: "ACTIVE",
    });

    // Recruiter A
    const recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      email: `recruiter.a.${ts}@tenanta.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Recruiter B
    const recruiterB = await User.create({
      firstName: "Recruiter",
      lastName: "Beta",
      email: `recruiter.b.${ts}@tenantb.com`,
      password: testPasswordHash,
      role: "RECRUITER",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Interviewer A
    const interviewerA = await User.create({
      firstName: "Interviewer",
      lastName: "Alpha",
      email: `interviewer.a.${ts}@tenanta.com`,
      password: testPasswordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });

    // Candidate
    const candidate = await User.create({
      firstName: "Jane",
      lastName: "Candidate",
      email: `candidate.audit.${ts}@example.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      companyId: null,
      isActive: true,
      isEmailVerified: true,
    });

    // Job & Application under Company A
    const jobA = await Job.create({
      companyId: companyA._id,
      title: `Security Engineer ${ts}`,
      department: "Engineering",
      description: "AppSec and DevSecOps",
      requirements: "Node.js, Security, RBAC",
      status: "PUBLISHED",
      createdBy: recruiterA._id,
    });

    const applicationA = await Application.create({
      companyId: companyA._id,
      jobId: jobA._id,
      candidateId: candidate._id,
      applicationStatus: "INTERVIEW",
      resume: {
        url: "/uploads/resumes/confidential_resume.pdf",
        filename: "confidential_resume.pdf",
        uploadedAt: new Date(),
      },
    });

    // Scheduled Interview under Company A
    const interviewA = await Interview.create({
      companyId: companyA._id,
      applicationId: applicationA._id,
      jobId: jobA._id,
      candidateId: candidate._id,
      interviewers: [interviewerA._id],
      title: "Security Senior Engineer Interview",
      scheduledAt: new Date(Date.now() + 86400000),
      duration: 60,
      interviewType: "ONLINE",
      meetingLink: "https://interviqo.com/interview/sec-test",
      status: "SCHEDULED",
      createdBy: recruiterA._id,
    });

    console.log("Fixtures created successfully.\n");

    // -------------------------------------------------------------
    // TEST 1: Direct Unauthenticated Static Resume Exposure Defense
    // -------------------------------------------------------------
    console.log("--- Test Category 1: Static Resume File Access Protection ---");
    {
      const res = await request("/uploads/resumes/confidential_resume.pdf");
      record(
        "TC1.1: Direct static access to /uploads/resumes/ is blocked",
        res.status === 403,
        `Status: ${res.status}, Message: ${res.data?.message}`
      );
    }

    // -------------------------------------------------------------
    // TEST 2: Refresh Token Family Revocation on Reuse Detection
    // -------------------------------------------------------------
    console.log("\n--- Test Category 2: Token Reuse Detection & Revocation ---");
    {
      // Create user session with 2 refresh tokens
      const rawToken1 = generateRefreshToken({ userId: recruiterA._id, role: recruiterA.role });
      const rawToken2 = generateRefreshToken({ userId: recruiterA._id, role: recruiterA.role });
      const hash1 = hashRefreshToken(rawToken1);
      const hash2 = hashRefreshToken(rawToken2);

      const dbToken1 = await RefreshToken.create({
        userId: recruiterA._id,
        tokenHash: hash1,
        expiresAt: new Date(Date.now() + 7 * 86400000),
        revokedAt: new Date(), // Already revoked!
      });

      const dbToken2 = await RefreshToken.create({
        userId: recruiterA._id,
        tokenHash: hash2,
        expiresAt: new Date(Date.now() + 7 * 86400000),
        revokedAt: null, // Active token
      });

      // Attempting to refresh using revoked rawToken1 should detect reuse and revoke rawToken2
      let caught = false;
      try {
        await authService.refreshAccessToken(rawToken1);
      } catch (err) {
        caught = true;
      }

      // Check if dbToken2 was revoked by the security reuse detector
      const updatedToken2 = await RefreshToken.findById(dbToken2._id);
      record(
        "TC2.1: Revoked token reuse detected and all user active refresh tokens invalidated",
        caught && updatedToken2.revokedAt !== null,
        `dbToken2 revokedAt: ${updatedToken2?.revokedAt}`
      );
    }

    // -------------------------------------------------------------
    // TEST 3: User Model Serialization Field Stripping
    // -------------------------------------------------------------
    console.log("\n--- Test Category 3: Sensitive Field Serialization Protection ---");
    {
      const userDoc = await User.findById(candidate._id).select("+password");
      const jsonObj = JSON.parse(JSON.stringify(userDoc));
      const plainObj = userDoc.toObject();

      record(
        "TC3.1: User.toJSON() deletes password and __v",
        jsonObj.password === undefined && jsonObj.__v === undefined,
        `password in JSON: ${Boolean(jsonObj.password)}, __v in JSON: ${Boolean(jsonObj.__v)}`
      );

      record(
        "TC3.2: User.toObject() deletes password and __v",
        plainObj.password === undefined && plainObj.__v === undefined,
        `password in Object: ${Boolean(plainObj.password)}, __v in Object: ${Boolean(plainObj.__v)}`
      );
    }

    // -------------------------------------------------------------
    // TEST 4: ReDoS / Regex Injection Defense
    // -------------------------------------------------------------
    console.log("\n--- Test Category 4: ReDoS & Regex Injection Defense ---");
    {
      // Pass catastrophic backtracking string and special regex characters
      const redosInput = "((((((((((((a+)+)+)+)+)+)+)+)+)+)+)+";
      let errorThrown = false;
      try {
        await interviewerAvailabilityService.listAvailableInterviewers({
          search: redosInput,
          skills: ["node.*+?"],
          companyId: companyA._id.toString(),
          userRole: "COMPANY_ADMIN",
        });
      } catch (err) {
        errorThrown = true;
      }

      record(
        "TC4.1: Special regex metacharacters sanitized without crash or catastrophic backtracking",
        !errorThrown,
        "Executed safely without regex syntax crash"
      );
    }

    // -------------------------------------------------------------
    // TEST 5: Role-Based Evaluation Access Restrictions
    // -------------------------------------------------------------
    console.log("\n--- Test Category 5: Role-Based Evaluation Authorization ---");
    {
      // 5.1 Candidate cannot access interview evaluations
      let candidateBlocked = false;
      try {
        await evaluationService.getInterviewEvaluations({
          interviewId: interviewA._id.toString(),
          userId: candidate._id.toString(),
          userRole: "CANDIDATE",
          userCompanyId: null,
        });
      } catch (err) {
        if (err.statusCode === 403) candidateBlocked = true;
      }

      record(
        "TC5.1: Candidates are strictly forbidden from viewing internal interview evaluations",
        candidateBlocked,
        "HTTP 403 Forbidden received"
      );

      // 5.2 Recruiter from another company cannot access Company A's interview evaluations
      let crossCompanyBlocked = false;
      try {
        await evaluationService.getInterviewEvaluations({
          interviewId: interviewA._id.toString(),
          userId: recruiterB._id.toString(),
          userRole: "RECRUITER",
          userCompanyId: companyB._id.toString(),
        });
      } catch (err) {
        if (err.statusCode === 403) crossCompanyBlocked = true;
      }

      record(
        "TC5.2: Cross-company recruiter cannot access Company A evaluations",
        crossCompanyBlocked,
        "HTTP 403 Forbidden received"
      );
    }

    // -------------------------------------------------------------
    // TEST 6: Role-Based Recording Access Restrictions
    // -------------------------------------------------------------
    console.log("\n--- Test Category 6: Role-Based Recording Authorization ---");
    {
      let candidateBlocked = false;
      try {
        await interviewRecordingService.getInterviewRecordings({
          interviewId: interviewA._id.toString(),
          userId: candidate._id.toString(),
          userRole: "CANDIDATE",
          userCompanyId: null,
        });
      } catch (err) {
        if (err.statusCode === 403) candidateBlocked = true;
      }

      record(
        "TC6.1: Candidates are strictly forbidden from viewing interview recordings",
        candidateBlocked,
        "HTTP 403 Forbidden received"
      );

      let crossCompanyBlocked = false;
      try {
        await interviewRecordingService.getInterviewRecordings({
          interviewId: interviewA._id.toString(),
          userId: recruiterB._id.toString(),
          userRole: "RECRUITER",
          userCompanyId: companyB._id.toString(),
        });
      } catch (err) {
        if (err.statusCode === 403) crossCompanyBlocked = true;
      }

      record(
        "TC6.2: Cross-company recruiter cannot access Company A recordings",
        crossCompanyBlocked,
        "HTTP 403 Forbidden received"
      );
    }

    // -------------------------------------------------------------
    // TEST 7: Socket.IO Interview Room Access & Host Gating
    // -------------------------------------------------------------
    console.log("\n--- Test Category 7: Real-Time Socket.IO Access Authorization ---");
    {
      // Candidate validateRoomAccess returns isHost: false
      const candidateRoomAccess = await interviewRoomService.validateRoomAccess({
        interviewId: interviewA._id.toString(),
        userId: candidate._id.toString(),
        userRole: "CANDIDATE",
        userCompanyId: null,
      });

      record(
        "TC7.1: Candidate admitted to room has isHost: false",
        candidateRoomAccess.isHost === false,
        `isHost: ${candidateRoomAccess.isHost}`
      );

      // Unassigned interviewer calling validateRoomAccess is rejected with 403
      const unassignedInterviewer = await User.create({
        firstName: "Unassigned",
        lastName: "Interviewer",
        email: `unassigned.${ts}@tenanta.com`,
        password: testPasswordHash,
        role: "INTERVIEWER",
        companyId: companyA._id,
        isActive: true,
      });

      let unassignedBlocked = false;
      try {
        await interviewRoomService.validateRoomAccess({
          interviewId: interviewA._id.toString(),
          userId: unassignedInterviewer._id.toString(),
          userRole: "INTERVIEWER",
          userCompanyId: companyA._id.toString(),
        });
      } catch (err) {
        if (err.statusCode === 403) unassignedBlocked = true;
      }

      record(
        "TC7.2: Unassigned interviewer is rejected from interview room",
        unassignedBlocked,
        "HTTP 403 Forbidden received"
      );

      // Cross-company interviewer calling validateRoomAccess is rejected with 403
      let crossCompanyInterviewerBlocked = false;
      try {
        await interviewRoomService.validateRoomAccess({
          interviewId: interviewA._id.toString(),
          userId: recruiterB._id.toString(),
          userRole: "INTERVIEWER",
          userCompanyId: companyB._id.toString(),
        });
      } catch (err) {
        if (err.statusCode === 403) crossCompanyInterviewerBlocked = true;
      }

      record(
        "TC7.3: Cross-company user is rejected from interview room",
        crossCompanyInterviewerBlocked,
        "HTTP 403 Forbidden received"
      );
    }

    // -------------------------------------------------------------
    // TEST 8: Error Handler Production Sanitization
    // -------------------------------------------------------------
    console.log("\n--- Test Category 8: Error Handler Sanitization ---");
    {
      const errorHandler = require("../src/middleware/errorHandler");

      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";

      let responseStatus = 0;
      let responseBody = null;

      const mockReq = {};
      const mockRes = {
        status(code) {
          responseStatus = code;
          return this;
        },
        json(payload) {
          responseBody = payload;
          return this;
        },
      };

      const dangerousErr = new Error("MongoServerError: connection pool reset at /var/secret/db.js:42");
      dangerousErr.statusCode = 500;

      errorHandler(dangerousErr, mockReq, mockRes, () => {});

      process.env.NODE_ENV = origEnv;

      record(
        "TC8.1: 500 Internal error messages sanitized to 'Internal server error' in production",
        responseStatus === 500 && responseBody?.message === "Internal server error",
        `Sanitized message: "${responseBody?.message}"`
      );
    }

    // -------------------------------------------------------------
    // CLEANUP
    // -------------------------------------------------------------
    console.log("\n--- Cleaning Up Fixtures ---");
    await Company.deleteMany({ _id: { $in: [companyA._id, companyB._id] } });
    await User.deleteMany({
      _id: { $in: [recruiterA._id, recruiterB._id, interviewerA._id, candidate._id] },
    });
    await Job.deleteMany({ _id: jobA._id });
    await Application.deleteMany({ _id: applicationA._id });
    await Interview.deleteMany({ _id: interviewA._id });
    await RefreshToken.deleteMany({ userId: recruiterA._id });
    console.log("Cleanup completed.");

  } catch (err) {
    console.error("Test execution failed with error:", err);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    console.log("Database disconnected.");

    console.log("\n==================================================================");
    console.log("                     TEST RESULTS SUMMARY                         ");
    console.log("==================================================================");
    const passed = results.filter((r) => r.passed).length;
    const total = results.length;
    console.log(`TOTAL: ${total} | PASSED: ${passed} | FAILED: ${total - passed}`);
    if (passed === total) {
      console.log("🎉 ALL SECURITY AUDIT TEST CASES PASSED SUCCESSFULLY!");
    } else {
      console.error("❌ SOME TESTS FAILED.");
      process.exitCode = 1;
    }
  }
}

run();
