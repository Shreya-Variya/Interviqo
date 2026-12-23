/**
 * Day 6 — Module E: Interview Scheduling Dashboard Integration Integration Test Suite
 *
 * Verifies:
 * 1. Company Admin & Recruiter Interview Overview API (GET /api/interviews/overview)
 * 2. Company Calendar API (GET /api/interviews/calendar) with date filtering and grouped events
 * 3. Interviewer-scoped schedule API (GET /api/interviewers/my-interviews & /my-schedule) with timeframe filters
 * 4. Candidate-scoped rounds API (GET /api/candidate/interviews) with timeframe filters and cross-company tracking
 * 5. Strict Multi-Tenant isolation & RBAC across all 4 roles (Super/Admin, Recruiter, Interviewer, Candidate)
 * 6. Clean database teardown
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

const cleanUpIds = {
  companies: [],
  users: [],
  jobs: [],
  applications: [],
  interviews: [],
};

async function runTests() {
  console.log("\n=================================================================");
  console.log("   Day 6 — Module E: Interview Dashboard Integration Tests       ");
  console.log("=================================================================\n");

  const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/interviqo";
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
  const passwordHash = await hashPassword("ValidPassword123!");

  try {
    // -----------------------------------------------------------------
    // 1. Setup Multi-Tenant Test Fixtures
    // -----------------------------------------------------------------
    console.log("Setting up test fixtures for Module E...");

    // Company A
    const companyA = await Company.create({
      name: `Tenant A Mod E Corp ${timestamp}`,
      email: `companyA_modE_${timestamp}@interviqo.com`,
      status: "ACTIVE",
    });
    cleanUpIds.companies.push(companyA._id);

    // Company B
    const companyB = await Company.create({
      name: `Tenant B Mod E Corp ${timestamp}`,
      email: `companyB_modE_${timestamp}@interviqo.com`,
      status: "ACTIVE",
    });
    cleanUpIds.companies.push(companyB._id);

    // Users in Company A
    const adminA = await User.create({
      firstName: "AdminA",
      lastName: "User",
      email: `adminA_${timestamp}@test.com`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(adminA._id);

    const recruiterA = await User.create({
      firstName: "RecruiterA",
      lastName: "User",
      email: `recruiterA_${timestamp}@test.com`,
      password: passwordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(recruiterA._id);

    const interviewerA1 = await User.create({
      firstName: "InterviewerA1",
      lastName: "Senior",
      email: `interviewerA1_${timestamp}@test.com`,
      password: passwordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      headline: "Staff Systems Engineer",
      skills: ["Node.js", "MongoDB", "Architecture"],
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(interviewerA1._id);

    const interviewerA2 = await User.create({
      firstName: "InterviewerA2",
      lastName: "Lead",
      email: `interviewerA2_${timestamp}@test.com`,
      password: passwordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      headline: "Frontend Architect",
      skills: ["React", "TypeScript", "Performance"],
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(interviewerA2._id);

    // Users in Company B
    const adminB = await User.create({
      firstName: "AdminB",
      lastName: "User",
      email: `adminB_${timestamp}@test.com`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(adminB._id);

    const interviewerB = await User.create({
      firstName: "InterviewerB",
      lastName: "Dev",
      email: `interviewerB_${timestamp}@test.com`,
      password: passwordHash,
      role: "INTERVIEWER",
      companyId: companyB._id,
      skills: ["Python", "Machine Learning"],
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(interviewerB._id);

    // Candidates
    const candidate1 = await User.create({
      firstName: "Alice",
      lastName: "Candidate",
      email: `candidate1_${timestamp}@test.com`,
      password: passwordHash,
      role: "CANDIDATE",
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(candidate1._id);

    const candidate2 = await User.create({
      firstName: "Bob",
      lastName: "Applicant",
      email: `candidate2_${timestamp}@test.com`,
      password: passwordHash,
      role: "CANDIDATE",
      isEmailVerified: true,
      isActive: true,
    });
    cleanUpIds.users.push(candidate2._id);

    // Jobs
    const jobA1 = await Job.create({
      companyId: companyA._id,
      createdBy: recruiterA._id,
      title: `Senior Backend Developer ${timestamp}`,
      description: "Design scalable Node.js microservices",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      location: "Bengaluru",
      status: "PUBLISHED",
    });
    cleanUpIds.jobs.push(jobA1._id);

    const jobA2 = await Job.create({
      companyId: companyA._id,
      createdBy: recruiterA._id,
      title: `Staff Frontend Engineer ${timestamp}`,
      description: "Build robust React dashboard applications",
      department: "Frontend",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "Mumbai",
      status: "PUBLISHED",
    });
    cleanUpIds.jobs.push(jobA2._id);

    const jobB = await Job.create({
      companyId: companyB._id,
      createdBy: adminB._id,
      title: `Machine Learning Scientist ${timestamp}`,
      description: "Train foundational models",
      department: "AI Research",
      employmentType: "FULL_TIME",
      workplaceType: "ONSITE",
      location: "Hyderabad",
      status: "PUBLISHED",
    });
    cleanUpIds.jobs.push(jobB._id);

    // Applications
    const appA1 = await Application.create({
      companyId: companyA._id,
      candidateId: candidate1._id,
      jobId: jobA1._id,
      applicationStatus: "SHORTLISTED",
      resume: { url: "https://example.com/resume.pdf", originalName: "resume.pdf" },
    });
    cleanUpIds.applications.push(appA1._id);

    const appA2 = await Application.create({
      companyId: companyA._id,
      candidateId: candidate1._id,
      jobId: jobA2._id,
      applicationStatus: "INTERVIEW_SCHEDULED",
      resume: { url: "https://example.com/resume.pdf", originalName: "resume.pdf" },
    });
    cleanUpIds.applications.push(appA2._id);

    const appA3 = await Application.create({
      companyId: companyA._id,
      candidateId: candidate2._id,
      jobId: jobA1._id,
      applicationStatus: "SHORTLISTED",
      resume: { url: "https://example.com/resume.pdf", originalName: "resume.pdf" },
    });
    cleanUpIds.applications.push(appA3._id);

    const appB1 = await Application.create({
      companyId: companyB._id,
      candidateId: candidate1._id,
      jobId: jobB._id,
      applicationStatus: "SHORTLISTED",
      resume: { url: "https://example.com/resume.pdf", originalName: "resume.pdf" },
    });
    cleanUpIds.applications.push(appB1._id);

    // Dates for interview fixtures
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000 + 3600000); // 25 hours later (future)
    const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 hours later (upcoming in 24h)
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000); // past
    const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000); // past

    // Interviews in Company A
    // 1. Upcoming tomorrow: Candidate 1, Interviewer A1, Job A1
    const interview1 = await Interview.create({
      companyId: companyA._id,
      applicationId: appA1._id,
      jobId: jobA1._id,
      candidateId: candidate1._id,
      interviewers: [interviewerA1._id],
      title: "System Design & Microservices Round",
      interviewType: "ONLINE",
      scheduledAt: tomorrow,
      duration: 60,
      timezone: "Asia/Kolkata",
      meetingLink: "https://meet.google.com/abc-test-1",
      status: "SCHEDULED",
      createdBy: recruiterA._id,
    });
    cleanUpIds.interviews.push(interview1._id);

    // 2. Upcoming in 2h: Candidate 1, Interviewer A1 + A2, Job A2
    const interview2 = await Interview.create({
      companyId: companyA._id,
      applicationId: appA2._id,
      jobId: jobA2._id,
      candidateId: candidate1._id,
      interviewers: [interviewerA1._id, interviewerA2._id],
      title: "React Architecture & Concurrency Live Coding",
      interviewType: "ONLINE",
      scheduledAt: inTwoHours,
      duration: 45,
      timezone: "Asia/Kolkata",
      meetingLink: "https://meet.google.com/abc-test-2",
      status: "SCHEDULED",
      createdBy: recruiterA._id,
    });
    cleanUpIds.interviews.push(interview2._id);

    // 3. Past completed: Candidate 2, Interviewer A2, Job A1
    const interview3 = await Interview.create({
      companyId: companyA._id,
      applicationId: appA3._id,
      jobId: jobA1._id,
      candidateId: candidate2._id,
      interviewers: [interviewerA2._id],
      title: "Initial Technical Screening",
      interviewType: "PHONE",
      scheduledAt: yesterday,
      duration: 30,
      timezone: "Asia/Kolkata",
      status: "COMPLETED",
      createdBy: recruiterA._id,
    });
    cleanUpIds.interviews.push(interview3._id);

    // 4. Past cancelled: Candidate 1, Interviewer A1, Job A1
    const interview4 = await Interview.create({
      companyId: companyA._id,
      applicationId: appA1._id,
      jobId: jobA1._id,
      candidateId: candidate1._id,
      interviewers: [interviewerA1._id],
      title: "Preliminary Cultural Alignment",
      interviewType: "ONLINE",
      scheduledAt: twoDaysAgo,
      duration: 45,
      timezone: "Asia/Kolkata",
      status: "CANCELLED",
      cancellationReason: "Candidate rescheduled due to emergency",
      cancelledBy: recruiterA._id,
      cancelledAt: twoDaysAgo,
      createdBy: recruiterA._id,
    });
    cleanUpIds.interviews.push(interview4._id);

    // Interview in Company B: Candidate 1, Interviewer B, Job B
    const interviewB = await Interview.create({
      companyId: companyB._id,
      applicationId: appB1._id,
      jobId: jobB._id,
      candidateId: candidate1._id,
      interviewers: [interviewerB._id],
      title: "Deep Learning Foundations Round",
      interviewType: "ONLINE",
      scheduledAt: tomorrow,
      duration: 60,
      timezone: "Asia/Kolkata",
      meetingLink: "https://meet.google.com/xyz-test-b",
      status: "SCHEDULED",
      createdBy: adminB._id,
    });
    cleanUpIds.interviews.push(interviewB._id);

    // Tokens
    const makeToken = (u) =>
      generateAccessToken({
        userId: u._id.toString(),
        role: u.role,
        companyId: u.companyId ? u.companyId.toString() : null,
      });

    const tokenAdminA = makeToken(adminA);
    const tokenRecruiterA = makeToken(recruiterA);
    const tokenInterviewerA1 = makeToken(interviewerA1);
    const tokenInterviewerA2 = makeToken(interviewerA2);
    const tokenAdminB = makeToken(adminB);
    const tokenCandidate1 = makeToken(candidate1);
    const tokenCandidate2 = makeToken(candidate2);

    console.log("Fixtures created successfully. Executing test cases...\n");

    // -----------------------------------------------------------------
    // TEST 1: Company Admin Overview API
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviews/overview", {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        res.data.data.stats.total === 4 &&
        res.data.data.stats.scheduled === 2 &&
        res.data.data.stats.completed === 1 &&
        res.data.data.stats.cancelled === 1 &&
        res.data.data.stats.upcoming24h >= 1 &&
        Array.isArray(res.data.data.upcomingInterviews) &&
        res.data.data.upcomingInterviews.length >= 2;

      record("GET /api/interviews/overview (Company Admin)", pass, `status=${res.status}, total=${res.data?.data?.stats?.total}`);
    }

    // -----------------------------------------------------------------
    // TEST 2: Recruiter Overview API
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviews/overview", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        res.data.data.stats.total === 4 &&
        res.data.data.stats.scheduled === 2;

      record("GET /api/interviews/overview (Recruiter)", pass, `status=${res.status}, scheduled=${res.data?.data?.stats?.scheduled}`);
    }

    // -----------------------------------------------------------------
    // TEST 3: Multi-tenant isolation on Overview API
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviews/overview", {
        headers: { Authorization: `Bearer ${tokenAdminB}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        res.data.data.stats.total === 1 && // Company B has only 1 interview
        res.data.data.stats.scheduled === 1;

      record("GET /api/interviews/overview (Multi-Tenant Isolation)", pass, `total=${res.data?.data?.stats?.total} strictly scoped to Company B`);
    }

    // -----------------------------------------------------------------
    // TEST 4: Role boundary on Overview API
    // -----------------------------------------------------------------
    {
      const resInterviewer = await request("/api/interviews/overview", {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });
      const resCandidate = await request("/api/interviews/overview", {
        headers: { Authorization: `Bearer ${tokenCandidate1}` },
      });

      const pass = resInterviewer.status === 403 && resCandidate.status === 403;
      record("GET /api/interviews/overview (403 for non-admin/recruiter)", pass, `interviewer=${resInterviewer.status}, candidate=${resCandidate.status}`);
    }

    // -----------------------------------------------------------------
    // TEST 5: Company Calendar API
    // -----------------------------------------------------------------
    {
      const curMonth = now.getMonth() + 1;
      const curYear = now.getFullYear();
      const res = await request(`/api/interviews/calendar?month=${curMonth}&year=${curYear}`, {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        Array.isArray(res.data.data.events) &&
        res.data.data.totalEvents >= 4 &&
        typeof res.data.data.groupedByDate === "object" &&
        res.data.data.range != null;

      record("GET /api/interviews/calendar (Monthly events & grouped map)", pass, `status=${res.status}, events=${res.data?.data?.totalEvents}`);
    }

    // -----------------------------------------------------------------
    // TEST 6: Company Calendar API with Job Filter
    // -----------------------------------------------------------------
    {
      const res = await request(`/api/interviews/calendar?jobId=${jobA2._id}`, {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        res.data.data.totalEvents === 1 &&
        res.data.data.events[0]._id === interview2._id.toString();

      record("GET /api/interviews/calendar (Filtered by Job ID)", pass, `filtered count=${res.data?.data?.totalEvents}`);
    }

    // -----------------------------------------------------------------
    // TEST 7: Calendar Multi-Tenant Isolation
    // -----------------------------------------------------------------
    {
      const res = await request(`/api/interviews/calendar`, {
        headers: { Authorization: `Bearer ${tokenAdminB}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        res.data.data.totalEvents === 1 &&
        res.data.data.events[0]._id === interviewB._id.toString();

      record("GET /api/interviews/calendar (Tenant Isolation)", pass, `only Company B events returned`);
    }

    // -----------------------------------------------------------------
    // TEST 8: Calendar Role Boundary
    // -----------------------------------------------------------------
    {
      const res = await request(`/api/interviews/calendar`, {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });

      const pass = res.status === 403;
      record("GET /api/interviews/calendar (403 for Interviewer)", pass, `status=${res.status}`);
    }

    // -----------------------------------------------------------------
    // TEST 9: Interviewer Schedule API (GET /api/interviewers/my-interviews)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviewers/my-interviews", {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });

      const pass =
        res.status === 200 &&
        res.data.success === true &&
        Array.isArray(res.data.data.interviews) &&
        res.data.data.stats.totalAssigned === 3 &&
        res.data.data.stats.scheduled === 2 &&
        res.data.data.stats.cancelled === 1;

      record("GET /api/interviewers/my-interviews (Assigned interviews)", pass, `totalAssigned=${res.data?.data?.stats?.totalAssigned}`);
    }

    // -----------------------------------------------------------------
    // TEST 10: Interviewer Schedule API alias (/my-schedule)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviewers/my-schedule", {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });

      const pass = res.status === 200 && res.data.success === true;
      record("GET /api/interviewers/my-schedule (Alias route)", pass, `status=${res.status}`);
    }

    // -----------------------------------------------------------------
    // TEST 11: Interviewer Timeframe Filtering (upcoming vs past)
    // -----------------------------------------------------------------
    {
      const resUpcoming = await request("/api/interviewers/my-interviews?timeframe=upcoming", {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });
      const resPast = await request("/api/interviewers/my-interviews?timeframe=past", {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });

      const pass =
        resUpcoming.status === 200 &&
        resUpcoming.data.data.interviews.length === 2 &&
        resPast.status === 200 &&
        resPast.data.data.interviews.length === 1 &&
        resPast.data.data.interviews[0].status === "CANCELLED";

      record("GET /api/interviewers/my-interviews (Upcoming vs Past filter)", pass, `upcoming=${resUpcoming.data?.data?.interviews?.length}, past=${resPast.data?.data?.interviews?.length}`);
    }

    // -----------------------------------------------------------------
    // TEST 12: Interviewer Cross-Isolation (A1 vs A2)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviewers/my-interviews", {
        headers: { Authorization: `Bearer ${tokenInterviewerA2}` },
      });

      // Interviewer A2 is on Interview 2 and Interview 3 (total 2)
      const pass =
        res.status === 200 &&
        res.data.data.stats.totalAssigned === 2 &&
        res.data.data.stats.completed === 1 &&
        res.data.data.stats.scheduled === 1;

      record("GET /api/interviewers/my-interviews (Interviewer-to-interviewer isolation)", pass, `Interviewer A2 assigned=${res.data?.data?.stats?.totalAssigned}`);
    }

    // -----------------------------------------------------------------
    // TEST 13: Role Boundary on /api/interviewers/my-interviews
    // -----------------------------------------------------------------
    {
      const res = await request("/api/interviewers/my-interviews", {
        headers: { Authorization: `Bearer ${tokenCandidate1}` },
      });

      const pass = res.status === 403;
      record("GET /api/interviewers/my-interviews (403 for Candidate)", pass, `status=${res.status}`);
    }

    // -----------------------------------------------------------------
    // TEST 14: Candidate Scheduled Rounds API (GET /api/candidate/interviews)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/candidate/interviews", {
        headers: { Authorization: `Bearer ${tokenCandidate1}` },
      });

      // Candidate 1 has:
      // In Company A: Interview 1 (SCHEDULED), Interview 2 (SCHEDULED), Interview 4 (CANCELLED)
      // In Company B: Interview B (SCHEDULED)
      // Total = 4 rounds
      const pass =
        res.status === 200 &&
        res.data.success === true &&
        res.data.data.stats.totalRounds === 4 &&
        res.data.data.stats.scheduled === 3 &&
        res.data.data.stats.cancelled === 1 &&
        res.data.data.interviews[0].companyId?.name != null &&
        res.data.data.interviews[0].jobId?.title != null;

      record("GET /api/candidate/interviews (Candidate multi-company rounds)", pass, `totalRounds=${res.data?.data?.stats?.totalRounds}, populated company=${res.data?.data?.interviews[0]?.companyId?.name}`);
    }

    // -----------------------------------------------------------------
    // TEST 15: Candidate Timeframe Filtering (Upcoming rounds)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/candidate/interviews?timeframe=upcoming", {
        headers: { Authorization: `Bearer ${tokenCandidate1}` },
      });

      const pass =
        res.status === 200 &&
        res.data.data.interviews.length === 3 &&
        res.data.data.interviews.every((i) => i.status === "SCHEDULED");

      record("GET /api/candidate/interviews?timeframe=upcoming", pass, `upcoming count=${res.data?.data?.interviews?.length}`);
    }

    // -----------------------------------------------------------------
    // TEST 16: Candidate Timeframe Filtering (Past rounds)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/candidate/interviews?timeframe=past", {
        headers: { Authorization: `Bearer ${tokenCandidate1}` },
      });

      const pass =
        res.status === 200 &&
        res.data.data.interviews.length === 1 &&
        res.data.data.interviews[0].status === "CANCELLED";

      record("GET /api/candidate/interviews?timeframe=past", pass, `past count=${res.data?.data?.interviews?.length}`);
    }

    // -----------------------------------------------------------------
    // TEST 17: Candidate Cross-Isolation (Candidate 1 vs Candidate 2)
    // -----------------------------------------------------------------
    {
      const res = await request("/api/candidate/interviews", {
        headers: { Authorization: `Bearer ${tokenCandidate2}` },
      });

      // Candidate 2 only has Interview 3 (COMPLETED)
      const pass =
        res.status === 200 &&
        res.data.data.stats.totalRounds === 1 &&
        res.data.data.stats.completed === 1 &&
        res.data.data.interviews[0]._id === interview3._id.toString();

      record("GET /api/candidate/interviews (Candidate-to-candidate isolation)", pass, `Candidate 2 only sees own interview 3`);
    }

    // -----------------------------------------------------------------
    // TEST 18: Role Boundary on /api/candidate/interviews
    // -----------------------------------------------------------------
    {
      const resRecruiter = await request("/api/candidate/interviews", {
        headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      });
      const resInterviewer = await request("/api/candidate/interviews", {
        headers: { Authorization: `Bearer ${tokenInterviewerA1}` },
      });

      const pass = resRecruiter.status === 403 && resInterviewer.status === 403;
      record("GET /api/candidate/interviews (403 for Recruiter & Interviewer)", pass, `recruiter=${resRecruiter.status}, interviewer=${resInterviewer.status}`);
    }

    // -----------------------------------------------------------------
    // TEST 19: Unauthenticated requests rejected
    // -----------------------------------------------------------------
    {
      const resOverview = await request("/api/interviews/overview");
      const resCalendar = await request("/api/interviews/calendar");
      const resMyInterviews = await request("/api/interviewers/my-interviews");
      const resCandidate = await request("/api/candidate/interviews");

      const pass =
        resOverview.status === 401 &&
        resCalendar.status === 401 &&
        resMyInterviews.status === 401 &&
        resCandidate.status === 401;

      record("Unauthenticated Requests (401 for all routes)", pass, `all guarded by protect middleware`);
    }

    // -----------------------------------------------------------------
    // TEST 20: Database Cleanup & Integrity Check
    // -----------------------------------------------------------------
    {
      console.log("\nTearing down test fixtures...");
      await Interview.deleteMany({ _id: { $in: cleanUpIds.interviews } });
      await Application.deleteMany({ _id: { $in: cleanUpIds.applications } });
      await Job.deleteMany({ _id: { $in: cleanUpIds.jobs } });
      await User.deleteMany({ _id: { $in: cleanUpIds.users } });
      await Company.deleteMany({ _id: { $in: cleanUpIds.companies } });

      const remainingInterviews = await Interview.countDocuments({ _id: { $in: cleanUpIds.interviews } });
      const remainingUsers = await User.countDocuments({ _id: { $in: cleanUpIds.users } });

      const pass = remainingInterviews === 0 && remainingUsers === 0;
      record("Teardown & Verification (0 orphan test records)", pass, "clean database confirmed");
    }

  } catch (err) {
    console.error("FATAL ERROR in test runner:", err);
    record("Module E Test Runner Execution", false, err.message);
  } finally {
    if (server) {
      server.close();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }

  // Summary
  console.log("\n=================================================================");
  console.log("                     TEST RESULTS SUMMARY                        ");
  console.log("=================================================================");
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = total - passed;

  console.log(`Total Tests Run : ${total}`);
  console.log(`Passed          : ${passed}`);
  console.log(`Failed          : ${failed}`);

  if (failed > 0) {
    console.log("\nFailed Tests:");
    results
      .filter((r) => !r.passed)
      .forEach((r) => console.log(` - ${r.testName}: ${r.details}`));
    process.exit(1);
  } else {
    console.log("\n🎉 ALL TESTS PASSED SUCCESSFULLY!\n");
    process.exit(0);
  }
}

runTests();
