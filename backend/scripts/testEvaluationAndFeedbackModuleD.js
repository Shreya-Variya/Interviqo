/**
 * Day 7 — Module D: Interview Evaluation & Feedback Integration Test Suite
 *
 * Verifies:
 * 1. Assigned Interviewer saves evaluation draft (POST /api/interviews/:id/evaluations)
 * 2. Interviewer updates evaluation draft
 * 3. Validation: missing recommendation rejected with 400 Bad Request
 * 4. Validation: ratings out of bounds (< 1 or > 5) rejected with 400 Bad Request
 * 5. Validation: short or missing comments rejected with 400 Bad Request
 * 6. Finalization: Interviewer submits evaluation (status: SUBMITTED, submittedAt recorded)
 * 7. Immutability: modifying a submitted evaluation rejected with 400 Bad Request
 * 8. Multi-interviewer support: second panelist submits independent evaluation
 * 9. Candidate access protection: Candidate blocked from evaluations with 403 Forbidden
 * 10. Multi-tenant security: outsider blocked with 403 Forbidden
 * 11. Recruiter/Admin Aggregated Candidate Evaluation Summary (GET /api/applications/:id/evaluation-summary)
 * 12. Complete fixture teardown and database cleanup
 */

const path = require("path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
const InterviewSession = require("../src/models/InterviewSession");
const CodingSession = require("../src/models/CodingSession");
const Evaluation = require("../src/models/Evaluation");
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
  evaluations: [],
};

async function runTests() {
  console.log("\n=================================================================");
  console.log("   Day 7 — Module D: Interview Evaluation & Feedback Test Suite  ");
  console.log("=================================================================\n");

  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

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

  try {
    console.log("Setting up multi-tenant test fixtures for Module D...");

    // Company A
    const companyA = await Company.create({
      name: `EvalCorp ${timestamp}`,
      email: `contact.${timestamp}@evalcorp.com`,
      website: "https://evalcorp.example.com",
    });
    cleanUpIds.companies.push(companyA._id);

    // Company B (Outsider)
    const companyB = await Company.create({
      name: `ExternalCorp ${timestamp}`,
      email: `info.${timestamp}@externalcorp.com`,
      website: "https://externalcorp.example.com",
    });
    cleanUpIds.companies.push(companyB._id);

    // Company Admin A
    const companyAdmin = await User.create({
      firstName: "Claire",
      lastName: "Admin",
      email: `claire.admin.${timestamp}@evalcorp.com`,
      password: "ValidPassword123!",
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(companyAdmin._id);

    // Recruiter A
    const recruiter = await User.create({
      firstName: "Rachel",
      lastName: "Recruiter",
      email: `rachel.recruiter.${timestamp}@evalcorp.com`,
      password: "ValidPassword123!",
      role: "RECRUITER",
      companyId: companyA._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(recruiter._id);

    // Panel Interviewer 1
    const interviewer1 = await User.create({
      firstName: "Ian",
      lastName: "Lead",
      email: `ian.lead.${timestamp}@evalcorp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(interviewer1._id);

    // Panel Interviewer 2
    const interviewer2 = await User.create({
      firstName: "Ivy",
      lastName: "Senior",
      email: `ivy.senior.${timestamp}@evalcorp.com`,
      password: "ValidPassword123!",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(interviewer2._id);

    // Candidate
    const candidate = await User.create({
      firstName: "Charlie",
      lastName: "Candidate",
      email: `charlie.candidate.${timestamp}@example.com`,
      password: "ValidPassword123!",
      role: "CANDIDATE",
      isEmailVerified: true,
    });
    cleanUpIds.users.push(candidate._id);

    // Outsider User (Company B)
    const outsider = await User.create({
      firstName: "Oscar",
      lastName: "Outsider",
      email: `oscar.outsider.${timestamp}@externalcorp.com`,
      password: "ValidPassword123!",
      role: "RECRUITER",
      companyId: companyB._id,
      isEmailVerified: true,
    });
    cleanUpIds.users.push(outsider._id);

    // Job
    const job = await Job.create({
      title: `Principal Platform Architect ${timestamp}`,
      companyId: companyA._id,
      createdBy: companyAdmin._id,
      department: "Engineering",
      location: "Remote",
      type: "FULL_TIME",
      experienceLevel: "Senior",
      description: "Platform engineering evaluation",
      requirements: "Distributed Systems, Microservices, Security",
      status: "PUBLISHED",
    });
    cleanUpIds.jobs.push(job._id);

    // Application
    const application = await Application.create({
      companyId: companyA._id,
      jobId: job._id,
      candidateId: candidate._id,
      applicationStatus: "INTERVIEW",
      resume: { url: "/uploads/resumes/charlie.pdf", filename: "charlie.pdf", uploadedAt: new Date() },
    });
    cleanUpIds.applications.push(application._id);

    // Interview with 2 assigned interviewers
    const scheduledStart = new Date(Date.now() + 10 * 60 * 1000);
    const interview = await Interview.create({
      companyId: companyA._id,
      applicationId: application._id,
      jobId: job._id,
      candidateId: candidate._id,
      interviewers: [interviewer1._id, interviewer2._id],
      title: "Technical Systems Architecture Round",
      interviewType: "ONLINE",
      scheduledAt: scheduledStart,
      duration: 60,
      status: "SCHEDULED",
      createdBy: recruiter._id,
    });
    cleanUpIds.interviews.push(interview._id);

    // Coding Session from Module C
    const codingSession = await CodingSession.create({
      interviewId: interview._id,
      companyId: companyA._id,
      candidateId: candidate._id,
      assignedInterviewers: [interviewer1._id, interviewer2._id],
      language: "python",
      code: "def solution(): return True",
      version: 3,
      executionHistory: [
        {
          executedBy: { userId: candidate._id, name: "Charlie Candidate", role: "CANDIDATE" },
          language: "python",
          status: "PASSED",
          passedCount: 4,
          totalCount: 4,
          executionTimeMs: 120,
          memoryKb: 48000,
        },
      ],
      snapshots: [
        {
          code: "def solution(): return True",
          language: "python",
          label: "Optimal Architecture Submission",
          savedBy: { userId: interviewer1._id, name: "Ian Lead", role: "INTERVIEWER" },
        },
      ],
    });
    cleanUpIds.codingSessions.push(codingSession._id);

    // Generate JWT access tokens
    const adminToken = generateAccessToken({
      userId: companyAdmin._id,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
    });
    const recruiterToken = generateAccessToken({
      userId: recruiter._id,
      role: "RECRUITER",
      companyId: companyA._id,
    });
    const interviewer1Token = generateAccessToken({
      userId: interviewer1._id,
      role: "INTERVIEWER",
      companyId: companyA._id,
    });
    const interviewer2Token = generateAccessToken({
      userId: interviewer2._id,
      role: "INTERVIEWER",
      companyId: companyA._id,
    });
    const candidateToken = generateAccessToken({
      userId: candidate._id,
      role: "CANDIDATE",
    });
    const outsiderToken = generateAccessToken({
      userId: outsider._id,
      role: "RECRUITER",
      companyId: companyB._id,
    });

    // -----------------------------------------------------------------
    // TEST 1: Draft Evaluation Creation & Coding Session Linking
    // -----------------------------------------------------------------
    console.log("\n--- Category 1: Evaluation Draft Creation & Module C Linking ---");

    const draftRes = await request(`/api/evaluations/interviews/${interview._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer1Token}` },
      body: {
        ratings: {
          technicalSkills: 4,
          communicationSkills: 5,
          problemSolving: 4,
          roleSpecificSkills: 5,
        },
        strengths: "Deep mastery of microservices and fault-tolerant concurrency patterns.",
        weaknesses: "Could articulate trade-offs in cloud egress networking costs earlier.",
        feedback: "Outstanding technical depth throughout the architecture review.",
        recommendation: null,
      },
    });

    const createdDraft = draftRes.data?.data?.evaluation;
    if (createdDraft?._id) cleanUpIds.evaluations.push(createdDraft._id);

    record(
      "1.1 Assigned interviewer creates evaluation draft with skill ratings and qualitative notes",
      draftRes.status === 200 &&
        createdDraft?.status === "DRAFT" &&
        createdDraft?.ratings?.technicalSkills === 4 &&
        createdDraft?.ratings?.overallRating === 4.5,
      `Status: ${createdDraft?.status}, Overall Rating: ${createdDraft?.ratings?.overallRating}`
    );

    record(
      "1.2 Module C coding session results automatically linked into evaluation draft",
      createdDraft?.codingSummary?.language === "python" &&
        createdDraft?.codingSummary?.passedCount === 4 &&
        createdDraft?.codingSummary?.status === "PASSED",
      `Language: ${createdDraft?.codingSummary?.language}, Passed: ${createdDraft?.codingSummary?.passedCount}/${createdDraft?.codingSummary?.totalCount}`
    );

    // -----------------------------------------------------------------
    // TEST 2: Validation on Final Submission
    // -----------------------------------------------------------------
    console.log("\n--- Category 2: Validation on Final Submission ---");

    // Missing recommendation rejected
    const noRecRes = await request(`/api/evaluations/${createdDraft._id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer1Token}` },
      body: {
        recommendation: "",
        feedback: "Great candidate.",
      },
    });

    record(
      "2.1 Submission without recommendation rejected with 400 Bad Request",
      noRecRes.status === 400 && noRecRes.data?.message?.includes("recommendation"),
      `Message: "${noRecRes.data?.message}"`
    );

    // Ratings out of range (< 1 or > 5) rejected
    const badRatingRes = await request(`/api/evaluations/${createdDraft._id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer1Token}` },
      body: {
        ratings: { technicalSkills: 8 },
        recommendation: "SELECT",
        feedback: "Valid feedback text.",
      },
    });

    record(
      "2.2 Skill rating exceeding 5 rejected with 400 Bad Request",
      badRatingRes.status === 400,
      `Message: "${badRatingRes.data?.message}"`
    );

    // Comments too short rejected
    const shortFeedbackRes = await request(`/api/evaluations/${createdDraft._id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer1Token}` },
      body: {
        recommendation: "SELECT",
        feedback: "Hi",
      },
    });

    record(
      "2.3 Comments shorter than 5 characters rejected with 400 Bad Request",
      shortFeedbackRes.status === 400,
      `Message: "${shortFeedbackRes.data?.message}"`
    );

    // -----------------------------------------------------------------
    // TEST 3: Final Submission & Immutability Locking
    // -----------------------------------------------------------------
    console.log("\n--- Category 3: Final Submission & Immutability Locking ---");

    const submitRes = await request(`/api/evaluations/${createdDraft._id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer1Token}` },
      body: {
        ratings: {
          technicalSkills: 5,
          communicationSkills: 4,
          problemSolving: 5,
          roleSpecificSkills: 4,
        },
        strengths: "Exceptional architecture comprehension.",
        weaknesses: "None observed.",
        feedback: "Strong hire recommendation for principal level role.",
        recommendation: "SELECT",
      },
    });

    const finalizedEval = submitRes.data?.data?.evaluation;

    record(
      "3.1 Interviewer finalizes and submits evaluation (status: SUBMITTED, submittedAt recorded)",
      submitRes.status === 200 &&
        finalizedEval?.status === "SUBMITTED" &&
        finalizedEval?.submittedAt !== null,
      `Status: ${finalizedEval?.status}, SubmittedAt: ${finalizedEval?.submittedAt}`
    );

    // Attempting to edit submitted evaluation is blocked
    const editSubmittedRes = await request(`/api/evaluations/interviews/${interview._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer1Token}` },
      body: {
        feedback: "Tampering with submitted evaluation",
      },
    });

    record(
      "3.2 Modifying finalized/submitted evaluation is strictly blocked with 400 Bad Request",
      editSubmittedRes.status === 400 && editSubmittedRes.data?.message?.includes("cannot be"),
      `Message: "${editSubmittedRes.data?.message}"`
    );

    // -----------------------------------------------------------------
    // TEST 4: Multi-Interviewer Independent Evaluations
    // -----------------------------------------------------------------
    console.log("\n--- Category 4: Multiple Independent Interviewer Evaluations ---");

    const secondInterviewerSubmit = await request(`/api/evaluations/interviews/${interview._id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewer2Token}` },
      body: {
        ratings: {
          technicalSkills: 4,
          communicationSkills: 4,
          problemSolving: 4,
          roleSpecificSkills: 4,
        },
        strengths: "Solid background in cloud deployment and Kubernetes.",
        weaknesses: "Would benefit from another round covering system security.",
        feedback: "Solid candidate. Recommending a follow-up round with our security architect.",
        recommendation: "FURTHER_ROUND",
      },
    });

    const secondEval = secondInterviewerSubmit.data?.data?.evaluation;
    if (secondEval?._id) cleanUpIds.evaluations.push(secondEval._id);

    const interviewEvaluations = await Evaluation.find({ interviewId: interview._id });

    record(
      "4.1 Multiple panelists submit independent evaluations for the same interview without conflicts",
      secondInterviewerSubmit.status === 200 &&
        secondEval?.recommendation === "FURTHER_ROUND" &&
        interviewEvaluations.length === 2,
      `Total Panel Evaluations: ${interviewEvaluations.length} (Rec 1: ${finalizedEval?.recommendation}, Rec 2: ${secondEval?.recommendation})`
    );

    // -----------------------------------------------------------------
    // TEST 5: Candidate Access Protection & Confidentiality
    // -----------------------------------------------------------------
    console.log("\n--- Category 5: Candidate Confidentiality & Protection ---");

    const candidateGetInterviewEvals = await request(`/api/evaluations/interviews/${interview._id}`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });

    record(
      "5.1 Candidate blocked from reading interview evaluations with 403 Forbidden",
      candidateGetInterviewEvals.status === 403,
      `Status: ${candidateGetInterviewEvals.status}`
    );

    const candidateGetSummary = await request(`/api/applications/${application._id}/evaluation-summary`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });

    record(
      "5.2 Candidate blocked from candidate evaluation summary with 403 Forbidden",
      candidateGetSummary.status === 403,
      `Status: ${candidateGetSummary.status}`
    );

    const candidateSubmitAttempt = await request(`/api/evaluations/interviews/${interview._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: { feedback: "Attempting self evaluation" },
    });

    record(
      "5.3 Candidate blocked from submitting evaluations with 403 Forbidden",
      candidateSubmitAttempt.status === 403,
      `Status: ${candidateSubmitAttempt.status}`
    );

    // -----------------------------------------------------------------
    // TEST 6: Multi-Tenant Isolation
    // -----------------------------------------------------------------
    console.log("\n--- Category 6: Multi-Tenant Isolation ---");

    const outsiderSummary = await request(`/api/applications/${application._id}/evaluation-summary`, {
      headers: { Authorization: `Bearer ${outsiderToken}` },
    });

    record(
      "6.1 Recruiter from different company blocked with 403 Forbidden",
      outsiderSummary.status === 403,
      `Status: ${outsiderSummary.status}`
    );

    // -----------------------------------------------------------------
    // TEST 7: Aggregated Candidate Evaluation Summary (Recruiter & Admin)
    // -----------------------------------------------------------------
    console.log("\n--- Category 7: Recruiter & Admin Evaluation Summary ---");

    const summaryRes = await request(`/api/applications/${application._id}/evaluation-summary`, {
      headers: { Authorization: `Bearer ${recruiterToken}` },
    });

    const summary = summaryRes.data?.data;
    const averages = summary?.metrics?.averages;
    const recs = summary?.metrics?.recommendationsBreakdown;

    record(
      "7.1 Recruiter receives aggregated candidate evaluation summary with correct averages",
      summaryRes.status === 200 &&
        summary?.metrics?.totalSubmittedEvaluations === 2 &&
        averages?.technicalSkills === 4.5 && // (5 + 4) / 2
        averages?.problemSolving === 4.5 && // (5 + 4) / 2
        recs?.SELECT === 1 &&
        recs?.FURTHER_ROUND === 1,
      `Avg Tech: ${averages?.technicalSkills}, Avg Overall: ${averages?.overallRating}, SELECT: ${recs?.SELECT}, FURTHER: ${recs?.FURTHER_ROUND}`
    );

    record(
      "7.2 Evaluation summary includes individual evaluator cards and Module C coding results",
      Array.isArray(summary?.evaluations) &&
        summary.evaluations.length === 2 &&
        Array.isArray(summary?.codingSessions) &&
        summary.codingSessions[0]?.passedCount === 4,
      `Evaluator cards: ${summary?.evaluations?.length}, Coding session language: ${summary?.codingSessions?.[0]?.language}`
    );

  } catch (err) {
    console.error("Test execution encountered an error:", err);
    record("Execution Exception", false, err.message);
  } finally {
    // -----------------------------------------------------------------
    // Cleanup Test Fixtures
    // -----------------------------------------------------------------
    console.log("\nCleaning up test fixtures from database...");

    await Evaluation.deleteMany({ interviewId: { $in: cleanUpIds.interviews } });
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
  console.log(`  Module D Test Execution Summary: ${passedCount} Passed, ${failedCount} Failed`);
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
