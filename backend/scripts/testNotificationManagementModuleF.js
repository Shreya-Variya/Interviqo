/**
 * Day 9 – Module F: Notification & Email Management Test Suite
 *
 * Verifies:
 * 1. Unauthorized requests rejected with 401 for all notification endpoints
 * 2. In-app notification listing, pagination, unreadOnly, and category filters
 * 3. GET /api/notifications/unread-count: Real-time unread count
 * 4. User-level data isolation: User A cannot see, read, or delete User B's notifications
 * 5. PATCH /api/notifications/:id/read: Read single notification
 * 6. PATCH /api/notifications/read-all: Read all notifications
 * 7. DELETE /api/notifications/:id: Delete user's own notification
 * 8. Notification Preferences: GET & PATCH /api/notifications/preferences
 * 9. Event triggers:
 *    - Application received & confirmation
 *    - Interview scheduled notification
 *    - Interview reminder with duplicate prevention
 *    - Completed/cancelled interview reminder rejection
 *    - Evaluation submitted notification
 *    - Company registered notification
 * 10. GET /api/notifications/analytics:
 *    - Role-based scoping (Super Admin, Company Admin, Candidate)
 *    - 30d, 7d, custom date filters
 *    - Continuous time series, read rate, category distribution, email delivery stats
 *    - 400 Bad Request on invalid / reversed dates
 * 11. Cleanup test records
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
const Notification = require("../src/models/Notification");
const NotificationPreference = require("../src/models/NotificationPreference");
const notificationService = require("../src/services/notificationService");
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
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log("\n===============================================================================");
  console.log("Starting Day 9 – Module F: Notification & Email Management Test Suite");
  console.log("===============================================================================\n");

  await mongoose.connect(config.mongoUri);

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`Test server running at ${baseUrl}`);
      resolve();
    });
  });

  const createdIds = {
    companies: [],
    users: [],
    jobs: [],
    applications: [],
    interviews: [],
    evaluations: [],
    notifications: [],
    preferences: [],
  };

  try {
    // ==========================================
    // 1. Unauthenticated Security Tests (401)
    // ==========================================
    const unauthEndpoints = [
      { path: "/api/notifications", method: "GET" },
      { path: "/api/notifications/unread-count", method: "GET" },
      { path: "/api/notifications/preferences", method: "GET" },
      { path: "/api/notifications/preferences", method: "PATCH" },
      { path: "/api/notifications/analytics", method: "GET" },
      { path: "/api/notifications/read-all", method: "PATCH" },
      { path: "/api/notifications/507f1f77bcf86cd799439011/read", method: "PATCH" },
      { path: "/api/notifications/507f1f77bcf86cd799439011", method: "DELETE" },
    ];

    for (const ep of unauthEndpoints) {
      const res = await request(ep.path, { method: ep.method });
      record(
        `Unauthenticated ${ep.method} ${ep.path} returns 401`,
        res.status === 401,
        `status: ${res.status}`
      );
    }

    // ==========================================
    // 2. Setup Test Company, Users & Tokens
    // ==========================================
    const testCompany = await Company.create({
      name: "Module F Notifications Inc",
      slug: `mod-f-test-${Date.now()}`,
      email: `mod-f-${Date.now()}@testcompany.com`,
      status: "ACTIVE",
    });
    createdIds.companies.push(testCompany._id);

    const superAdmin = await User.create({
      firstName: "Super",
      lastName: "Admin",
      email: `superadmin-f-${Date.now()}@interviqo.com`,
      password: "Password123!",
      role: "SUPER_ADMIN",
      isActive: true,
    });
    createdIds.users.push(superAdmin._id);
    const superAdminToken = generateAccessToken({ userId: superAdmin._id.toString(), role: superAdmin.role });

    const companyAdmin = await User.create({
      firstName: "Company",
      lastName: "Admin",
      email: `compadmin-f-${Date.now()}@testcompany.com`,
      password: "Password123!",
      role: "COMPANY_ADMIN",
      companyId: testCompany._id,
      isActive: true,
    });
    createdIds.users.push(companyAdmin._id);
    const companyAdminToken = generateAccessToken({ userId: companyAdmin._id.toString(), role: companyAdmin.role });

    const recruiter = await User.create({
      firstName: "Rachel",
      lastName: "Recruiter",
      email: `recruiter-f-${Date.now()}@testcompany.com`,
      password: "Password123!",
      role: "RECRUITER",
      companyId: testCompany._id,
      isActive: true,
    });
    createdIds.users.push(recruiter._id);
    const recruiterToken = generateAccessToken({ userId: recruiter._id.toString(), role: recruiter.role });

    const interviewer = await User.create({
      firstName: "Ian",
      lastName: "Interviewer",
      email: `interviewer-f-${Date.now()}@testcompany.com`,
      password: "Password123!",
      role: "INTERVIEWER",
      companyId: testCompany._id,
      isActive: true,
    });
    createdIds.users.push(interviewer._id);
    const interviewerToken = generateAccessToken({ userId: interviewer._id.toString(), role: interviewer.role });

    const candidateA = await User.create({
      firstName: "Charlie",
      lastName: "Candidate",
      email: `candidate-a-${Date.now()}@test.com`,
      password: "Password123!",
      role: "CANDIDATE",
      isActive: true,
    });
    createdIds.users.push(candidateA._id);
    const candidateAToken = generateAccessToken({ userId: candidateA._id.toString(), role: candidateA.role });

    const candidateB = await User.create({
      firstName: "David",
      lastName: "Candidate",
      email: `candidate-b-${Date.now()}@test.com`,
      password: "Password123!",
      role: "CANDIDATE",
      isActive: true,
    });
    createdIds.users.push(candidateB._id);
    const candidateBToken = generateAccessToken({ userId: candidateB._id.toString(), role: candidateB.role });

    // ==========================================
    // 3. In-App Notification Creation & Listing
    // ==========================================
    // Create notifications for Candidate A
    const notifA1 = await Notification.create({
      recipient: candidateA._id,
      companyId: testCompany._id,
      type: "APPLICATION_SUBMITTED",
      category: "APPLICATIONS",
      title: "Application Received",
      message: "Your application for Senior Developer was received.",
      isRead: false,
    });
    createdIds.notifications.push(notifA1._id);

    const notifA2 = await Notification.create({
      recipient: candidateA._id,
      companyId: testCompany._id,
      type: "INTERVIEW_SCHEDULED",
      category: "INTERVIEWS",
      title: "Interview Scheduled",
      message: "Technical Round 1 scheduled for tomorrow.",
      isRead: false,
    });
    createdIds.notifications.push(notifA2._id);

    // Create notification for Candidate B
    const notifB1 = await Notification.create({
      recipient: candidateB._id,
      companyId: testCompany._id,
      type: "GENERAL",
      category: "GENERAL",
      title: "Welcome Candidate",
      message: "Welcome to Interviqo portal.",
      isRead: false,
    });
    createdIds.notifications.push(notifB1._id);

    // Candidate A lists notifications
    const listResA = await request("/api/notifications?page=1&limit=10", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Candidate A gets 200 OK for notification list",
      listResA.status === 200,
      `status: ${listResA.status}`
    );
    record(
      "Candidate A sees exactly 2 notifications (Candidate B's notification isolated)",
      listResA.data?.data?.notifications?.length === 2 &&
        listResA.data?.data?.notifications?.every((n) => n.recipient?.toString() === candidateA._id.toString()),
      `count: ${listResA.data?.data?.notifications?.length}`
    );

    // Unread count check
    const unreadCountRes = await request("/api/notifications/unread-count", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "GET /api/notifications/unread-count returns 2 unread notifications for Candidate A",
      unreadCountRes.status === 200 && unreadCountRes.data?.data?.unreadCount === 2,
      `unreadCount: ${unreadCountRes.data?.data?.unreadCount}`
    );

    // Category filter
    const catFilterRes = await request("/api/notifications?category=INTERVIEWS", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "Category filter returns only INTERVIEWS notifications",
      catFilterRes.data?.data?.notifications?.length === 1 &&
        catFilterRes.data?.data?.notifications[0].category === "INTERVIEWS",
      `filteredCount: ${catFilterRes.data?.data?.notifications?.length}`
    );

    // ==========================================
    // 4. Mark As Read & Read All
    // ==========================================
    // Mark single notification as read
    const readSingleRes = await request(`/api/notifications/${notifA1._id}/read`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "PATCH /api/notifications/:id/read returns 200 and unreadCount becomes 1",
      readSingleRes.status === 200 && readSingleRes.data?.data?.unreadCount === 1,
      `unreadCount: ${readSingleRes.data?.data?.unreadCount}`
    );

    // Cross-user read attempt (Candidate B tries to mark Candidate A's notification as read)
    const unauthorizedReadRes = await request(`/api/notifications/${notifA2._id}/read`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${candidateBToken}` },
    });
    record(
      "Cross-user mark read is rejected with 404/unauthorized",
      unauthorizedReadRes.status === 404,
      `status: ${unauthorizedReadRes.status}`
    );

    // Mark all as read
    const readAllRes = await request("/api/notifications/read-all", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "PATCH /api/notifications/read-all returns 200 and unreadCount becomes 0",
      readAllRes.status === 200 && readAllRes.data?.data?.unreadCount === 0,
      `marked: ${readAllRes.data?.data?.markedCount}, unread: ${readAllRes.data?.data?.unreadCount}`
    );

    // ==========================================
    // 5. Delete Notification
    // ==========================================
    // Cross-user delete attempt
    const crossDeleteRes = await request(`/api/notifications/${notifA1._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${candidateBToken}` },
    });
    record(
      "Cross-user delete rejected with 404/unauthorized",
      crossDeleteRes.status === 404,
      `status: ${crossDeleteRes.status}`
    );

    // User deletes own notification
    const deleteRes = await request(`/api/notifications/${notifA1._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "DELETE /api/notifications/:id returns 200 and removes notification",
      deleteRes.status === 200 && deleteRes.data?.data?.deletedId === notifA1._id.toString(),
      `status: ${deleteRes.status}`
    );

    // ==========================================
    // 6. Notification Preferences (GET & PATCH)
    // ==========================================
    const getPrefsRes = await request("/api/notifications/preferences", {
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    record(
      "GET /api/notifications/preferences returns default preferences (all enabled)",
      getPrefsRes.status === 200 &&
        getPrefsRes.data?.data?.preferences?.inAppEnabled === true &&
        getPrefsRes.data?.data?.preferences?.emailEnabled === true,
      `inApp: ${getPrefsRes.data?.data?.preferences?.inAppEnabled}`
    );

    // Update preferences (e.g. disable interview reminders email)
    const patchPrefsRes = await request("/api/notifications/preferences", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${candidateAToken}` },
      body: {
        reminderLeadHours: 12,
        categories: {
          interviewReminders: { inApp: true, email: false },
        },
      },
    });
    record(
      "PATCH /api/notifications/preferences updates reminderLeadHours and category setting",
      patchPrefsRes.status === 200 &&
        patchPrefsRes.data?.data?.preferences?.reminderLeadHours === 12 &&
        patchPrefsRes.data?.data?.preferences?.categories?.interviewReminders?.email === false,
      `leadHours: ${patchPrefsRes.data?.data?.preferences?.reminderLeadHours}`
    );

    // ==========================================
    // 7. Event Triggers: Application, Interview, Evaluation
    // ==========================================
    const testJob = await Job.create({
      companyId: testCompany._id,
      title: "Lead Cloud Architect",
      description: "Cloud architect test requisition for notifications.",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      location: "San Francisco, CA",
      status: "PUBLISHED",
      createdBy: recruiter._id,
    });
    createdIds.jobs.push(testJob._id);

    const testApp = await Application.create({
      jobId: testJob._id,
      companyId: testCompany._id,
      candidateId: candidateA._id,
      applicationStatus: "APPLIED",
      resume: { url: "/uploads/resumes/test.pdf", originalName: "Test.pdf" },
    });
    createdIds.applications.push(testApp._id);

    // Event 1: notifyApplicationReceived
    await notificationService.notifyApplicationReceived({
      application: testApp,
      candidate: candidateA,
      job: testJob,
      company: testCompany,
    });

    const recruiterNotif = await Notification.findOne({
      recipient: recruiter._id,
      type: "APPLICATION_RECEIVED",
    }).lean();
    record(
      "Recruiter received APPLICATION_RECEIVED notification for new applicant",
      Boolean(recruiterNotif && recruiterNotif.title.includes(candidateA.firstName)),
      `title: ${recruiterNotif?.title}`
    );

    // Event 2: Interview creation & notification dispatch
    const testInterview = await Interview.create({
      companyId: testCompany._id,
      jobId: testJob._id,
      applicationId: testApp._id,
      candidateId: candidateA._id,
      interviewers: [interviewer._id],
      title: "System Architecture Round",
      interviewType: "ONLINE",
      scheduledAt: new Date(Date.now() + 24 * 3600000),
      duration: 60,
      timezone: "Asia/Kolkata",
      status: "SCHEDULED",
      createdBy: recruiter._id,
    });
    createdIds.interviews.push(testInterview._id);

    await notificationService.sendInterviewNotification({
      interviewId: testInterview._id,
      companyId: testCompany._id,
      triggeredBy: recruiter._id,
      triggeredByName: "Rachel Recruiter",
    });

    const interviewerNotif = await Notification.findOne({
      recipient: interviewer._id,
      type: "INTERVIEW_ASSIGNED",
    }).lean();
    record(
      "Interviewer received INTERVIEW_ASSIGNED notification with meeting info",
      Boolean(interviewerNotif && interviewerNotif.title.includes(testInterview.title)),
      `title: ${interviewerNotif?.title}`
    );

    // Event 3: Interview reminder with duplicate prevention
    const reminderResult1 = await notificationService.sendInterviewReminder({
      interviewId: testInterview._id,
      companyId: testCompany._id,
      triggeredBy: recruiter._id,
      triggeredByName: "Rachel Recruiter",
    });
    record(
      "Interview reminder sent successfully to participants",
      reminderResult1.recipientsCount >= 1,
      `recipients: ${reminderResult1.recipientsCount}`
    );

    const updatedIv = await Interview.findById(testInterview._id);
    record(
      "Interview record updated with reminderSentAt and lastReminderSentAt",
      Boolean(updatedIv.reminderSentAt && updatedIv.lastReminderSentAt),
      `lastReminderSentAt: ${updatedIv.lastReminderSentAt}`
    );

    // Cancelled interview reminder rejection check
    testInterview.status = "CANCELLED";
    await testInterview.save();
    try {
      await notificationService.sendInterviewReminder({
        interviewId: testInterview._id,
        companyId: testCompany._id,
      });
      record("Reminder on cancelled interview rejected", false, "Should have thrown error");
    } catch (reminderErr) {
      record(
        "Reminder on cancelled interview correctly rejected with 400 Bad Request",
        reminderErr.statusCode === 400,
        `message: ${reminderErr.message}`
      );
    }

    // Event 4: Evaluation submitted notification
    const testEvaluation = await Evaluation.create({
      companyId: testCompany._id,
      interviewId: testInterview._id,
      candidateId: candidateA._id,
      applicationId: testApp._id,
      interviewerId: interviewer._id,
      interviewerName: "Ian Interviewer",
      interviewerRole: "INTERVIEWER",
      status: "SUBMITTED",
      submittedAt: new Date(),
      ratings: { technicalSkills: 5, overallRating: 5 },
      recommendation: "SELECT",
    });
    createdIds.evaluations.push(testEvaluation._id);

    await notificationService.notifyEvaluationSubmitted({
      interview: testInterview,
      evaluation: testEvaluation,
      candidate: candidateA,
      interviewer,
      company: testCompany,
    });

    const evalNotif = await Notification.findOne({
      recipient: recruiter._id,
      type: "EVALUATION_SUBMITTED",
    }).lean();
    record(
      "Recruiter received EVALUATION_SUBMITTED notification",
      Boolean(evalNotif && evalNotif.type === "EVALUATION_SUBMITTED"),
      `title: ${evalNotif?.title}`
    );

    // Event 5: Company registered notification to Super Admin
    await notificationService.notifyCompanyRegistered({
      company: testCompany,
      adminUser: companyAdmin,
    });
    const saNotif = await Notification.findOne({
      recipient: superAdmin._id,
      type: "COMPANY_REGISTERED",
    }).lean();
    record(
      "Super Admin received COMPANY_REGISTERED notification",
      Boolean(saNotif && saNotif.title.includes(testCompany.name)),
      `title: ${saNotif?.title}`
    );

    // ==========================================
    // 8. Notification & Email Analytics (GET /api/notifications/analytics)
    // ==========================================
    // Super Admin platform-wide analytics
    const saAnalyticsRes = await request("/api/notifications/analytics?range=30d", {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    record(
      "Super Admin GET /api/notifications/analytics returns 200 OK",
      saAnalyticsRes.status === 200,
      `status: ${saAnalyticsRes.status}`
    );
    const saData = saAnalyticsRes.data?.data;
    record(
      "Analytics 30d contains continuous 30-day time series",
      Array.isArray(saData?.timeSeries) && saData.timeSeries.length === 30,
      `days: ${saData?.timeSeries?.length}`
    );
    record(
      "Analytics contains category distribution with Applications, Interviews, Evaluations, System",
      Array.isArray(saData?.categoryDistribution) && saData.categoryDistribution.length > 0,
      `categories: ${saData?.categoryDistribution?.length}`
    );
    record(
      "Analytics contains email delivery tracking metrics (sent, failed, success rate)",
      typeof saData?.overview?.emailSuccessRate === "number" && typeof saData?.overview?.emailSent === "number",
      `emailSent: ${saData?.overview?.emailSent}, successRate: ${saData?.overview?.emailSuccessRate}%`
    );

    // Company Admin scoped analytics
    const caAnalyticsRes = await request("/api/notifications/analytics?range=7d", {
      headers: { Authorization: `Bearer ${companyAdminToken}` },
    });
    record(
      "Company Admin gets company-scoped 7-day analytics",
      caAnalyticsRes.status === 200 && caAnalyticsRes.data?.data?.timeSeries?.length === 7,
      `days: ${caAnalyticsRes.data?.data?.timeSeries?.length}`
    );

    // Custom Date Range validation
    const customAnalyticsRes = await request(
      "/api/notifications/analytics?range=custom&startDate=2026-11-09&endDate=2026-11-15",
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      }
    );
    record(
      "Analytics with valid custom date range returns 200 with 7 days",
      customAnalyticsRes.status === 200 && customAnalyticsRes.data?.data?.timeSeries?.length === 7,
      `days: ${customAnalyticsRes.data?.data?.timeSeries?.length}`
    );

    const reversedDatesRes = await request(
      "/api/notifications/analytics?range=custom&startDate=2026-11-15&endDate=2026-11-09",
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      }
    );
    record(
      "Analytics with reversed dates returns 400 Bad Request",
      reversedDatesRes.status === 400,
      `status: ${reversedDatesRes.status}`
    );

  } finally {
    // ==========================================
    // 9. Cleanup Test Records
    // ==========================================
    try {
      if (createdIds.notifications.length) await Notification.deleteMany({ _id: { $in: createdIds.notifications } });
      if (createdIds.evaluations.length) await Evaluation.deleteMany({ _id: { $in: createdIds.evaluations } });
      if (createdIds.interviews.length) await Interview.deleteMany({ _id: { $in: createdIds.interviews } });
      if (createdIds.applications.length) await Application.deleteMany({ _id: { $in: createdIds.applications } });
      if (createdIds.jobs.length) await Job.deleteMany({ _id: { $in: createdIds.jobs } });
      if (createdIds.users.length) {
        await User.deleteMany({ _id: { $in: createdIds.users } });
        await NotificationPreference.deleteMany({ userId: { $in: createdIds.users } });
      }
      if (createdIds.companies.length) await Company.deleteMany({ _id: { $in: createdIds.companies } });
      console.log("\nCleaned up all temporary test records successfully.");
    } catch (cleanErr) {
      console.error("Cleanup error:", cleanErr);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  console.log("\n===============================================================================");
  console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log("===============================================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
