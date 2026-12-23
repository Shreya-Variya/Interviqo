/**
 * Day 6 — Module C: Interview Rescheduling & Cancellation Integration Test Suite
 *
 * Verifies:
 * 1. Rescheduling logic, conflict re-checks, past-date validation, audit logging
 * 2. Cancellation logic, mandatory reasons, slot release, status locking
 * 3. Immutable audit history retrieval & timeline ordering
 * 4. Security boundaries: RBAC (Candidate/Interviewer blocked) and Multi-Tenant Isolation
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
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
  } catch (_) {
    // Non-JSON response
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

// Track created IDs for strict cleanup
const cleanUpIds = {
  companies: [],
  users: [],
  jobs: [],
  applications: [],
  interviews: [],
};

async function runTests() {
  console.log("\n=======================================================");
  console.log("   Day 6 — Module C: Rescheduling & Cancellation Tests ");
  console.log("=======================================================\n");

  const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/interviqo";
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  // Start HTTP Server
  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`Test server running at ${baseUrl}`);
      resolve();
    });
  });

  const timestamp = Date.now();
  const passwordHash = await hashPassword("ValidPassword123!");

  try {
    // -----------------------------------------------------------------
    // 1. Setup Test Fixtures: Companies, Users, Jobs, Applications
    // -----------------------------------------------------------------
    console.log("Setting up multi-tenant test fixtures...");

    // Company A
    const companyA = await Company.create({
      name: `Test Tenant A Corp ${timestamp}`,
      email: `companyA_${timestamp}@interviqo-test.com`,
      status: "ACTIVE",
    });
    cleanUpIds.companies.push(companyA._id);

    // Company B (for multi-tenant isolation testing)
    const companyB = await Company.create({
      name: `Test Tenant B Corp ${timestamp}`,
      email: `companyB_${timestamp}@interviqo-test.com`,
      status: "ACTIVE",
    });
    cleanUpIds.companies.push(companyB._id);

    // Users for Company A
    const adminA = await User.create({
      firstName: "Admin",
      lastName: "Alpha",
      email: `adminA_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      status: "ACTIVE",
    });
    cleanUpIds.users.push(adminA._id);

    const recruiterA = await User.create({
      firstName: "Recruiter",
      lastName: "Alpha",
      email: `recruiterA_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      status: "ACTIVE",
    });
    cleanUpIds.users.push(recruiterA._id);

    const interviewerA1 = await User.create({
      firstName: "Alex",
      lastName: "Interviewer",
      email: `interviewerA1_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      status: "ACTIVE",
      skills: ["Node.js", "React", "System Design"],
    });
    cleanUpIds.users.push(interviewerA1._id);

    const interviewerA2 = await User.create({
      firstName: "Brian",
      lastName: "Interviewer",
      email: `interviewerA2_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      status: "ACTIVE",
      skills: ["MongoDB", "DevOps"],
    });
    cleanUpIds.users.push(interviewerA2._id);

    const candidateA1 = await User.create({
      firstName: "Clara",
      lastName: "Candidate",
      email: `candidateA1_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "CANDIDATE",
      companyId: companyA._id,
      status: "ACTIVE",
    });
    cleanUpIds.users.push(candidateA1._id);

    // Recruiter for Company B
    const recruiterB = await User.create({
      firstName: "Rachel",
      lastName: "Beta",
      email: `recruiterB_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "RECRUITER",
      companyId: companyB._id,
      status: "ACTIVE",
    });
    cleanUpIds.users.push(recruiterB._id);

    // Job A
    const jobA = await Job.create({
      companyId: companyA._id,
      title: "Senior Full Stack Engineer",
      description: "Seeking a senior full stack engineer to lead technical interview evaluations",
      department: "Engineering",
      workplaceType: "HYBRID",
      location: "Bangalore, India",
      jobType: "FULL_TIME",
      experienceLevel: "SENIOR",
      openings: 2,
      status: "PUBLISHED",
      createdBy: adminA._id,
    });
    cleanUpIds.jobs.push(jobA._id);

    // Application A1 (Shortlisted)
    const appA1 = await Application.create({
      companyId: companyA._id,
      jobId: jobA._id,
      candidateId: candidateA1._id,
      applicationStatus: "SHORTLISTED",
      resume: {
        url: "https://example.com/resumes/clara.pdf",
        originalName: "clara_resume.pdf",
      },
    });
    cleanUpIds.applications.push(appA1._id);

    // Tokens
    const makeToken = (u) =>
      generateAccessToken({
        userId: u._id.toString(),
        role: u.role,
        companyId: u.companyId ? u.companyId.toString() : null,
      });

    const recruiterAToken = makeToken(recruiterA);
    const adminAToken = makeToken(adminA);
    const interviewerA1Token = makeToken(interviewerA1);
    const candidateA1Token = makeToken(candidateA1);
    const recruiterBToken = makeToken(recruiterB);

    console.log("Fixtures created successfully.\n");

    // -----------------------------------------------------------------
    // Initial Interview Creation (Base Interview to Reschedule & Cancel)
    // -----------------------------------------------------------------
    const initialDate = new Date(Date.now() + 24 * 3600 * 1000); // Tomorrow
    initialDate.setMinutes(0, 0, 0);

    const createRes = await request("/api/interviews", {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        applicationId: appA1._id.toString(),
        title: "Technical Architecture Discussion",
        description: "In-depth system design & code architecture review",
        interviewType: "ONLINE",
        scheduledAt: initialDate.toISOString(),
        duration: 45,
        timezone: "Asia/Kolkata",
        meetingLink: "https://meet.google.com/xyz-tech-round",
        interviewers: [interviewerA1._id.toString()],
        instructions: "Please prepare a whiteboard system design explanation.",
      },
    });

    const initialInterviewId = createRes.data?.data?.interview?._id;
    cleanUpIds.interviews.push(initialInterviewId);

    record(
      "Initial Interview Creation for Module C Tests",
      createRes.status === 201 && Boolean(initialInterviewId),
      `Interview ID: ${initialInterviewId}`
    );

    // -----------------------------------------------------------------
    // 2. RESCHEDULING TESTS (PATCH /api/interviews/:id/reschedule)
    // -----------------------------------------------------------------
    console.log("\n--- Testing Rescheduling Functionality ---");

    // TC1: Reschedule with past date should fail (400)
    const pastDate = new Date(Date.now() - 3600 * 1000);
    const pastRes = await request(`/api/interviews/${initialInterviewId}/reschedule`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        scheduledAt: pastDate.toISOString(),
        duration: 60,
        rescheduleReason: "Trying to schedule in the past",
      },
    });

    record(
      "TC1: Reject rescheduling to a past date/time (400)",
      pastRes.status === 400,
      `Status: ${pastRes.status}, Error: ${pastRes.data?.message || JSON.stringify(pastRes.data)}`
    );

    // TC2: Reschedule ONLINE without meeting link should fail (400)
    const futureDate = new Date(Date.now() + 48 * 3600 * 1000); // 2 days out
    futureDate.setMinutes(30, 0, 0);

    const missingLinkRes = await request(`/api/interviews/${initialInterviewId}/reschedule`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        scheduledAt: futureDate.toISOString(),
        interviewType: "ONLINE",
        meetingLink: "",
      },
    });

    record(
      "TC2: Reject ONLINE reschedule without meeting link (400)",
      missingLinkRes.status === 400,
      `Status: ${missingLinkRes.status}`
    );

    // TC3: Successful Reschedule with valid future date, duration, and reason
    const validRescheduleDate = new Date(Date.now() + 36 * 3600 * 1000);
    validRescheduleDate.setMinutes(0, 0, 0);

    const validRescheduleRes = await request(`/api/interviews/${initialInterviewId}/reschedule`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        scheduledAt: validRescheduleDate.toISOString(),
        duration: 60,
        interviewType: "ONLINE",
        meetingLink: "https://meet.google.com/xyz-rescheduled-room",
        instructions: "Updated instructions: please bring your laptop.",
        rescheduleReason: "Candidate requested a later afternoon slot due to exam.",
      },
    });

    const rescheduledInterview = validRescheduleRes.data?.data?.interview;
    record(
      "TC3: Successfully reschedule interview to new date/time (200)",
      validRescheduleRes.status === 200 &&
        rescheduledInterview?.duration === 60 &&
        rescheduledInterview?.meetingLink === "https://meet.google.com/xyz-rescheduled-room" &&
        rescheduledInterview?.status === "SCHEDULED",
      `New Duration: ${rescheduledInterview?.duration}m, Status: ${rescheduledInterview?.status}`
    );

    // TC4: Verify Reschedule Audit History in MongoDB
    const interviewDocAfterReschedule = await Interview.findById(initialInterviewId).lean();
    const rescheduleHistory = interviewDocAfterReschedule.history?.find(
      (h) => h.action === "RESCHEDULED"
    );

    record(
      "TC4: Immutable audit history tracks RESCHEDULED action with previous & updated details",
      Boolean(
        rescheduleHistory &&
          rescheduleHistory.previousDetails?.duration === 45 &&
          rescheduleHistory.updatedDetails?.duration === 60 &&
          rescheduleHistory.reason.includes("Candidate requested")
      ),
      `Action: ${rescheduleHistory?.action}, Reason: ${rescheduleHistory?.reason}`
    );

    // TC5: Conflict Detection during Reschedule
    // Create Interview 2 for Interviewer A1 at a specific slot T+72 hours
    const conflictSlot = new Date(Date.now() + 72 * 3600 * 1000);
    conflictSlot.setMinutes(0, 0, 0);

    const interview2 = await Interview.create({
      companyId: companyA._id,
      applicationId: appA1._id,
      jobId: jobA._id,
      candidateId: candidateA1._id,
      interviewers: [interviewerA1._id],
      title: "Another Round with Alex",
      interviewType: "ONLINE",
      scheduledAt: conflictSlot,
      duration: 60,
      meetingLink: "https://meet.google.com/conflicting-slot",
      status: "SCHEDULED",
      createdBy: recruiterA._id,
    });
    cleanUpIds.interviews.push(interview2._id);

    // Attempt to reschedule Interview 1 to overlap with Interview 2 (e.g. conflictSlot + 15 mins)
    const overlappingRescheduleTime = new Date(conflictSlot.getTime() + 15 * 60 * 1000);
    const conflictRes = await request(`/api/interviews/${initialInterviewId}/reschedule`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        scheduledAt: overlappingRescheduleTime.toISOString(),
        duration: 45,
        rescheduleReason: "Rescheduling into conflicting slot",
      },
    });

    record(
      "TC5: Conflict engine detects interviewer overlap during reschedule (409 Conflict)",
      conflictRes.status === 409,
      `Status: ${conflictRes.status}, Message: ${conflictRes.data?.message}`
    );

    // -----------------------------------------------------------------
    // 3. CANCELLATION TESTS (PATCH /api/interviews/:id/cancel)
    // -----------------------------------------------------------------
    console.log("\n--- Testing Cancellation Functionality ---");

    // TC6: Cancel without mandatory reason fails (400)
    const emptyReasonRes = await request(`/api/interviews/${initialInterviewId}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        reason: "",
      },
    });

    record(
      "TC6: Reject cancellation with missing or short reason (400)",
      emptyReasonRes.status === 400,
      `Status: ${emptyReasonRes.status}, Error: ${emptyReasonRes.data?.message || JSON.stringify(emptyReasonRes.data)}`
    );

    // TC7: Successful Cancellation with valid mandatory reason
    const cancelReasonText = "Candidate accepted an offer from another company.";
    const cancelRes = await request(`/api/interviews/${initialInterviewId}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        cancellationReason: cancelReasonText,
      },
    });

    const cancelledInterview = cancelRes.data?.data?.interview;
    record(
      "TC7: Successfully cancel interview with mandatory reason (200)",
      cancelRes.status === 200 &&
        cancelledInterview?.status === "CANCELLED" &&
        cancelledInterview?.cancellationReason === cancelReasonText &&
        Boolean(cancelledInterview?.cancelledAt),
      `Status: ${cancelledInterview?.status}, Cancellation Reason: ${cancelledInterview?.cancellationReason}`
    );

    // TC8: Verify cancellation audit history in MongoDB
    const interviewDocAfterCancel = await Interview.findById(initialInterviewId).lean();
    const cancelHistory = interviewDocAfterCancel.history?.find(
      (h) => h.action === "CANCELLED"
    );

    record(
      "TC8: Immutable audit history tracks CANCELLED action with metadata & reason",
      Boolean(
        cancelHistory &&
          cancelHistory.reason === cancelReasonText &&
          cancelHistory.previousDetails?.status === "SCHEDULED" &&
          cancelHistory.updatedDetails?.status === "CANCELLED"
      ),
      `Action: ${cancelHistory?.action}, Reason: ${cancelHistory?.reason}`
    );

    // TC9: Slot Release Verification: Cancelled interview no longer blocks interviewer
    // Previously validRescheduleDate was occupied by Interview 1. Since it's CANCELLED,
    // Interviewer A1 should now be FREE to take a new interview at that exact slot!
    const slotReleaseCheckRes = await request("/api/interviews", {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        applicationId: appA1._id.toString(),
        title: "New Interview in Released Slot",
        interviewType: "ONLINE",
        scheduledAt: validRescheduleDate.toISOString(),
        duration: 45,
        meetingLink: "https://meet.google.com/new-released-slot",
        interviewers: [interviewerA1._id.toString()],
      },
    });

    const releasedInterviewId = slotReleaseCheckRes.data?.data?.interview?._id;
    if (releasedInterviewId) cleanUpIds.interviews.push(releasedInterviewId);

    record(
      "TC9: Cancelled interview immediately releases interviewer slot (New booking succeeds)",
      slotReleaseCheckRes.status === 201 && Boolean(releasedInterviewId),
      `Status: ${slotReleaseCheckRes.status}`
    );

    // TC10: Prevent double cancellation of already cancelled interview (400)
    const doubleCancelRes = await request(`/api/interviews/${initialInterviewId}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        reason: "Trying to cancel again",
      },
    });

    record(
      "TC10: Prevent cancellation of an already cancelled interview (400)",
      doubleCancelRes.status === 400,
      `Status: ${doubleCancelRes.status}, Message: ${doubleCancelRes.data?.message}`
    );

    // TC11: Prevent rescheduling of a cancelled interview (400)
    const rescheduleCancelledRes = await request(
      `/api/interviews/${initialInterviewId}/reschedule`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${recruiterAToken}` },
        body: {
          scheduledAt: new Date(Date.now() + 100 * 3600 * 1000).toISOString(),
          duration: 45,
          rescheduleReason: "Trying to revive cancelled interview",
        },
      }
    );

    record(
      "TC11: Prevent rescheduling of a cancelled interview (400)",
      rescheduleCancelledRes.status === 400,
      `Status: ${rescheduleCancelledRes.status}, Message: ${rescheduleCancelledRes.data?.message}`
    );

    // TC12: Prevent cancellation of a COMPLETED interview (400)
    const completedInterview = await Interview.create({
      companyId: companyA._id,
      applicationId: appA1._id,
      jobId: jobA._id,
      candidateId: candidateA1._id,
      interviewers: [interviewerA2._id],
      title: "Completed Technical Screening",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() - 24 * 3600 * 1000),
      duration: 45,
      meetingLink: "https://meet.google.com/completed-screening",
      status: "COMPLETED",
      createdBy: recruiterA._id,
    });
    cleanUpIds.interviews.push(completedInterview._id);

    const cancelCompletedRes = await request(`/api/interviews/${completedInterview._id}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        reason: "Cannot cancel finished interview",
      },
    });

    record(
      "TC12: Prevent cancellation of a completed interview (400)",
      cancelCompletedRes.status === 400,
      `Status: ${cancelCompletedRes.status}, Message: ${cancelCompletedRes.data?.message}`
    );

    // -----------------------------------------------------------------
    // 4. AUDIT HISTORY ENDPOINT TESTS (GET /api/interviews/:id/history)
    // -----------------------------------------------------------------
    console.log("\n--- Testing Audit History Timeline Endpoint ---");

    const historyRes = await request(`/api/interviews/${initialInterviewId}/history`, {
      method: "GET",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
    });

    const historyPayload = historyRes.data?.data;
    const historyList = historyPayload?.history || [];

    const hasRescheduledEntry = historyList.some((h) => h.action === "RESCHEDULED");
    const hasCancelledEntry = historyList.some((h) => h.action === "CANCELLED");
    const isNewestFirst =
      historyList.length >= 2 &&
      new Date(historyList[0].changedAt).getTime() >=
        new Date(historyList[historyList.length - 1].changedAt).getTime();

    record(
      "TC13: GET /api/interviews/:id/history retrieves complete audit timeline (200)",
      historyRes.status === 200 &&
        historyPayload?.totalHistoryEntries >= 2 &&
        hasRescheduledEntry &&
        hasCancelledEntry &&
        isNewestFirst,
      `Total Entries: ${historyPayload?.totalHistoryEntries}, Newest Action: ${historyList[0]?.action}`
    );

    // -----------------------------------------------------------------
    // 5. SECURITY & MULTI-TENANCY TESTS
    // -----------------------------------------------------------------
    console.log("\n--- Testing Security, RBAC & Multi-Tenant Isolation ---");

    // TC14: Unauthenticated access blocked (401)
    const unauthRes = await request(`/api/interviews/${initialInterviewId}/reschedule`, {
      method: "PATCH",
      body: { scheduledAt: new Date(Date.now() + 86400000).toISOString() },
    });
    record("TC14: Unauthenticated access rejected with 401", unauthRes.status === 401);

    // TC15: Candidate role blocked from rescheduling & cancellation (403)
    const candidateRescheduleRes = await request(
      `/api/interviews/${initialInterviewId}/reschedule`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${candidateA1Token}` },
        body: { scheduledAt: new Date(Date.now() + 86400000).toISOString() },
      }
    );
    const candidateCancelRes = await request(
      `/api/interviews/${initialInterviewId}/cancel`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${candidateA1Token}` },
        body: { reason: "Candidate trying to cancel" },
      }
    );

    record(
      "TC15: Candidate role blocked from rescheduling & cancellation (403 Forbidden)",
      candidateRescheduleRes.status === 403 && candidateCancelRes.status === 403,
      `Reschedule: ${candidateRescheduleRes.status}, Cancel: ${candidateCancelRes.status}`
    );

    // TC16: Interviewer role blocked from rescheduling & cancellation (403)
    const interviewerRescheduleRes = await request(
      `/api/interviews/${initialInterviewId}/reschedule`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${interviewerA1Token}` },
        body: { scheduledAt: new Date(Date.now() + 86400000).toISOString() },
      }
    );
    const interviewerCancelRes = await request(
      `/api/interviews/${initialInterviewId}/cancel`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${interviewerA1Token}` },
        body: { reason: "Interviewer trying to cancel" },
      }
    );

    record(
      "TC16: Interviewer role blocked from rescheduling & cancellation (403 Forbidden)",
      interviewerRescheduleRes.status === 403 && interviewerCancelRes.status === 403,
      `Reschedule: ${interviewerRescheduleRes.status}, Cancel: ${interviewerCancelRes.status}`
    );

    // TC17: Multi-Tenant Isolation - Company B Recruiter cannot reschedule Company A's interview (404)
    const crossCompanyReschedule = await request(
      `/api/interviews/${initialInterviewId}/reschedule`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${recruiterBToken}` },
        body: { scheduledAt: new Date(Date.now() + 86400000).toISOString(), duration: 30 },
      }
    );

    record(
      "TC17: Multi-Tenant Isolation: Tenant B cannot reschedule Tenant A interview (404)",
      crossCompanyReschedule.status === 404,
      `Status: ${crossCompanyReschedule.status}`
    );

    // TC18: Multi-Tenant Isolation - Company B Recruiter cannot cancel Company A's interview (404)
    const crossCompanyCancel = await request(
      `/api/interviews/${initialInterviewId}/cancel`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${recruiterBToken}` },
        body: { reason: "Malicious cancellation from another company" },
      }
    );

    record(
      "TC18: Multi-Tenant Isolation: Tenant B cannot cancel Tenant A interview (404)",
      crossCompanyCancel.status === 404,
      `Status: ${crossCompanyCancel.status}`
    );

    // TC19: Multi-Tenant Isolation - Company B Recruiter cannot access Company A's interview history (404)
    const crossCompanyHistory = await request(
      `/api/interviews/${initialInterviewId}/history`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${recruiterBToken}` },
      }
    );

    record(
      "TC19: Multi-Tenant Isolation: Tenant B cannot view Tenant A interview history (404)",
      crossCompanyHistory.status === 404,
      `Status: ${crossCompanyHistory.status}`
    );
  } finally {
    // -----------------------------------------------------------------
    // Cleanup Test Fixtures
    // -----------------------------------------------------------------
    console.log("\nCleaning up test fixtures from database...");

    if (cleanUpIds.interviews.length > 0) {
      await Interview.deleteMany({ _id: { $in: cleanUpIds.interviews.filter(Boolean) } });
    }
    if (cleanUpIds.applications.length > 0) {
      await Application.deleteMany({ _id: { $in: cleanUpIds.applications.filter(Boolean) } });
    }
    if (cleanUpIds.jobs.length > 0) {
      await Job.deleteMany({ _id: { $in: cleanUpIds.jobs.filter(Boolean) } });
    }
    if (cleanUpIds.users.length > 0) {
      await User.deleteMany({ _id: { $in: cleanUpIds.users.filter(Boolean) } });
    }
    if (cleanUpIds.companies.length > 0) {
      await Company.deleteMany({ _id: { $in: cleanUpIds.companies.filter(Boolean) } });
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

  console.log("\n=======================================================");
  console.log(`  Module C Test Execution Summary: ${passedCount} Passed, ${failedCount} Failed`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error("Test execution failed with unhandled error:", err);
  process.exit(1);
});
