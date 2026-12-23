/**
 * Day 6 — Module D: Interview Notifications & Email Integration Integration Test Suite
 *
 * Verifies:
 * 1. Automatic in-app notifications on interview scheduling, rescheduling, and cancellation
 * 2. Manual notification & reminder triggering APIs
 * 3. Prevention of reminders for cancelled/completed interviews
 * 4. Automated 24h background reminder scheduler and duplicate reminder prevention
 * 5. GET /api/notifications with unreadCount and user isolation
 * 6. PATCH /api/notifications/:id/read and PATCH /api/notifications/read-all
 * 7. RBAC and Multi-Tenant Security validation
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
const Notification = require("../src/models/Notification");
const { checkAndSendInterviewReminders } = require("../src/services/reminderSchedulerService");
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
  notifications: [],
};

async function runTests() {
  console.log("\n=================================================================");
  console.log("   Day 6 — Module D: Interview Notifications & Email Tests       ");
  console.log("=================================================================\n");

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
    // 1. Setup Multi-Tenant Test Fixtures
    // -----------------------------------------------------------------
    console.log("Setting up test fixtures for Module D...");

    // Company A
    const companyA = await Company.create({
      name: `Tenant A Module D Corp ${timestamp}`,
      email: `companyA_modD_${timestamp}@interviqo.com`,
      status: "ACTIVE",
    });
    cleanUpIds.companies.push(companyA._id);

    // Company B (for multi-tenant isolation)
    const companyB = await Company.create({
      name: `Tenant B Module D Corp ${timestamp}`,
      email: `companyB_modD_${timestamp}@interviqo.com`,
      status: "ACTIVE",
    });
    cleanUpIds.companies.push(companyB._id);

    // Company A Users
    const recruiterA = await User.create({
      firstName: "Rita",
      lastName: "Recruiter",
      email: `recruiterA_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "RECRUITER",
      companyId: companyA._id,
      status: "ACTIVE",
    });
    cleanUpIds.users.push(recruiterA._id);

    const interviewerA = await User.create({
      firstName: "Ian",
      lastName: "Interviewer",
      email: `interviewerA_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "INTERVIEWER",
      companyId: companyA._id,
      status: "ACTIVE",
      skills: ["React", "Node.js"],
    });
    cleanUpIds.users.push(interviewerA._id);

    const candidateA = await User.create({
      firstName: "Carol",
      lastName: "Candidate",
      email: `candidateA_${timestamp}@interviqo-test.com`,
      password: passwordHash,
      role: "CANDIDATE",
      companyId: companyA._id,
      status: "ACTIVE",
    });
    cleanUpIds.users.push(candidateA._id);

    // Company B User
    const recruiterB = await User.create({
      firstName: "Bob",
      lastName: "RecruiterB",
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
      title: "Senior Backend Developer",
      description: "Building scalable distributed backend microservices",
      department: "Engineering",
      workplaceType: "REMOTE",
      jobType: "FULL_TIME",
      experienceLevel: "SENIOR",
      openings: 1,
      status: "PUBLISHED",
      createdBy: recruiterA._id,
    });
    cleanUpIds.jobs.push(jobA._id);

    // Application A
    const appA = await Application.create({
      companyId: companyA._id,
      jobId: jobA._id,
      candidateId: candidateA._id,
      applicationStatus: "SHORTLISTED",
      resume: {
        url: "https://example.com/resumes/carol.pdf",
        originalName: "carol_resume.pdf",
      },
    });
    cleanUpIds.applications.push(appA._id);

    // Tokens
    const makeToken = (u) =>
      generateAccessToken({
        userId: u._id.toString(),
        role: u.role,
        companyId: u.companyId ? u.companyId.toString() : null,
      });

    const recruiterAToken = makeToken(recruiterA);
    const candidateAToken = makeToken(candidateA);
    const interviewerAToken = makeToken(interviewerA);
    const recruiterBToken = makeToken(recruiterB);

    console.log("Fixtures created successfully.\n");

    // -----------------------------------------------------------------
    // 2. Test Automatic In-App Notification on Interview Scheduling
    // -----------------------------------------------------------------
    console.log("--- Testing Automatic In-App Notifications on Scheduling ---");

    const scheduleDate = new Date(Date.now() + 18 * 3600 * 1000); // 18 hours out (within 24h)
    scheduleDate.setMinutes(0, 0, 0);

    const createRes = await request("/api/interviews", {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        applicationId: appA._id.toString(),
        title: "Technical Coding Round",
        description: "Live coding and algorithm problem solving",
        interviewType: "ONLINE",
        scheduledAt: scheduleDate.toISOString(),
        duration: 45,
        timezone: "Asia/Kolkata",
        meetingLink: "https://meet.google.com/test-notification-round",
        interviewers: [interviewerA._id.toString()],
        instructions: "Please have your camera on.",
      },
    });

    const interviewId = createRes.data?.data?.interview?._id;
    cleanUpIds.interviews.push(interviewId);

    record(
      "TC1: Schedule interview succeeds (201)",
      createRes.status === 201 && Boolean(interviewId),
      `Interview ID: ${interviewId}`
    );

    // Verify In-App Notification for Candidate
    const candidateNotifsAfterCreate = await Notification.find({
      recipient: candidateA._id,
      interviewId,
      type: "INTERVIEW_SCHEDULED",
    }).lean();

    record(
      "TC2: Candidate automatically receives INTERVIEW_SCHEDULED in-app notification",
      candidateNotifsAfterCreate.length > 0 &&
        candidateNotifsAfterCreate[0].title.includes("Technical Coding Round") &&
        candidateNotifsAfterCreate[0].isRead === false,
      `Title: ${candidateNotifsAfterCreate[0]?.title}`
    );

    // Verify In-App Notification for Interviewer
    const interviewerNotifsAfterCreate = await Notification.find({
      recipient: interviewerA._id,
      interviewId,
      type: "INTERVIEW_SCHEDULED",
    }).lean();

    record(
      "TC3: Interviewer automatically receives INTERVIEW_SCHEDULED in-app notification",
      interviewerNotifsAfterCreate.length > 0 &&
        interviewerNotifsAfterCreate[0].title.includes("Technical Coding Round") &&
        interviewerNotifsAfterCreate[0].isRead === false,
      `Title: ${interviewerNotifsAfterCreate[0]?.title}`
    );

    // -----------------------------------------------------------------
    // 3. Test Automatic In-App Notification on Rescheduling
    // -----------------------------------------------------------------
    console.log("\n--- Testing Automatic In-App Notifications on Rescheduling ---");

    const newRescheduleDate = new Date(Date.now() + 20 * 3600 * 1000);
    newRescheduleDate.setMinutes(0, 0, 0);

    const rescheduleRes = await request(`/api/interviews/${interviewId}/reschedule`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        scheduledAt: newRescheduleDate.toISOString(),
        duration: 60,
        interviewType: "ONLINE",
        meetingLink: "https://meet.google.com/test-rescheduled-link",
        rescheduleReason: "Candidate requested afternoon slot",
      },
    });

    record(
      "TC4: Reschedule interview succeeds (200)",
      rescheduleRes.status === 200,
      `Status: ${rescheduleRes.status}`
    );

    // Verify In-App Notification for Candidate on Reschedule
    const candidateNotifsAfterReschedule = await Notification.find({
      recipient: candidateA._id,
      interviewId,
      type: "INTERVIEW_RESCHEDULED",
    }).lean();

    record(
      "TC5: Candidate automatically receives INTERVIEW_RESCHEDULED in-app notification with reason",
      candidateNotifsAfterReschedule.length > 0 &&
        candidateNotifsAfterReschedule[0].message.includes("Candidate requested afternoon slot"),
      `Message: ${candidateNotifsAfterReschedule[0]?.message}`
    );

    // -----------------------------------------------------------------
    // 4. Test Manual Notification Trigger API
    // -----------------------------------------------------------------
    console.log("\n--- Testing POST /api/interviews/:id/notifications/send ---");

    const manualNotifRes = await request(`/api/interviews/${interviewId}/notifications/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
    });

    record(
      "TC6: Manual interview notification trigger succeeds (200)",
      manualNotifRes.status === 200 && manualNotifRes.data?.data?.recipientsCount >= 2,
      `Recipients: ${manualNotifRes.data?.data?.recipientsCount}`
    );

    // -----------------------------------------------------------------
    // 5. Test Manual & Automated Reminder Triggers
    // -----------------------------------------------------------------
    console.log("\n--- Testing Interview Reminder Functionality ---");

    // Manual Reminder Trigger
    const manualReminderRes = await request(`/api/interviews/${interviewId}/reminders/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
    });

    record(
      "TC7: Manual interview reminder trigger succeeds (200)",
      manualReminderRes.status === 200 &&
        Boolean(manualReminderRes.data?.data?.lastReminderSentAt),
      `Last Reminder Sent: ${manualReminderRes.data?.data?.lastReminderSentAt}`
    );

    // Verify in-app reminder notification was created
    const candidateReminders = await Notification.find({
      recipient: candidateA._id,
      interviewId,
      type: "INTERVIEW_REMINDER",
    }).lean();

    record(
      "TC8: INTERVIEW_REMINDER notification created for candidate",
      candidateReminders.length > 0 && candidateReminders[0].type === "INTERVIEW_REMINDER",
      `Title: ${candidateReminders[0]?.title}`
    );

    // Automated Scheduler Check:
    // Create an un-reminded upcoming interview within 24h
    const upcomingUnremindedDate = new Date(Date.now() + 10 * 3600 * 1000); // 10h out
    const unremindedInterview = await Interview.create({
      companyId: companyA._id,
      applicationId: appA._id,
      jobId: jobA._id,
      candidateId: candidateA._id,
      interviewers: [interviewerA._id],
      title: "Upcoming Unreminded Round",
      interviewType: "ONLINE",
      scheduledAt: upcomingUnremindedDate,
      duration: 45,
      meetingLink: "https://meet.google.com/unreminded-slot",
      status: "SCHEDULED",
      createdBy: recruiterA._id,
      reminderSentAt: null, // Pending reminder
    });
    cleanUpIds.interviews.push(unremindedInterview._id);

    // Run the scheduler scan
    const schedulerResult = await checkAndSendInterviewReminders();

    record(
      "TC9: Automated background reminder scheduler processes upcoming interviews",
      schedulerResult.processedCount >= 1 && schedulerResult.successfulCount >= 1,
      `Processed: ${schedulerResult.processedCount}, Success: ${schedulerResult.successfulCount}`
    );

    // Verify that unreminded interview now has reminderSentAt recorded
    const updatedUnreminded = await Interview.findById(unremindedInterview._id).lean();
    record(
      "TC10: Interview reminderSentAt is updated by scheduler to prevent duplicate reminders",
      Boolean(updatedUnreminded.reminderSentAt),
      `reminderSentAt: ${updatedUnreminded.reminderSentAt}`
    );

    // Run scheduler second time -> duplicate reminder should be prevented (processed count 0)
    const secondScan = await checkAndSendInterviewReminders();
    record(
      "TC11: Duplicate reminder prevention: Already reminded interview is skipped",
      secondScan.processedCount === 0,
      `Processed on second scan: ${secondScan.processedCount}`
    );

    // -----------------------------------------------------------------
    // 6. Test Automatic Notification on Cancellation & Reminder Blocking
    // -----------------------------------------------------------------
    console.log("\n--- Testing Cancellation In-App Notification & Reminder Prevention ---");

    const cancelRes = await request(`/api/interviews/${interviewId}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
      body: {
        cancellationReason: "Position closed due to internal restructuring",
      },
    });

    record(
      "TC12: Cancel interview succeeds (200)",
      cancelRes.status === 200,
      `Status: ${cancelRes.status}`
    );

    // Verify Candidate received INTERVIEW_CANCELLED in-app notification
    const candidateCancelNotifs = await Notification.find({
      recipient: candidateA._id,
      interviewId,
      type: "INTERVIEW_CANCELLED",
    }).lean();

    record(
      "TC13: Candidate receives INTERVIEW_CANCELLED in-app notification with cancellation reason",
      candidateCancelNotifs.length > 0 &&
        candidateCancelNotifs[0].message.includes("internal restructuring"),
      `Message: ${candidateCancelNotifs[0]?.message}`
    );

    // Attempting to send a reminder on a CANCELLED interview must be rejected (400)
    const reminderOnCancelled = await request(`/api/interviews/${interviewId}/reminders/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterAToken}` },
    });

    record(
      "TC14: Reminder is strictly rejected for CANCELLED interview (400 Bad Request)",
      reminderOnCancelled.status === 400,
      `Status: ${reminderOnCancelled.status}, Message: ${reminderOnCancelled.data?.message}`
    );

    // -----------------------------------------------------------------
    // 7. Test In-App Notification Retrieval & Read APIs
    // -----------------------------------------------------------------
    console.log("\n--- Testing In-App Notification Management APIs ---");

    // GET /api/notifications for Candidate
    const getNotifsRes = await request("/api/notifications", {
      method: "GET",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });

    const notifData = getNotifsRes.data?.data;
    const notifsList = notifData?.notifications || [];
    const firstNotif = notifsList[0];

    record(
      "TC15: GET /api/notifications returns user's notifications with unreadCount (200)",
      getNotifsRes.status === 200 && notifsList.length > 0 && notifData?.unreadCount > 0,
      `Total: ${notifData?.pagination?.total}, Unread: ${notifData?.unreadCount}`
    );

    // PATCH /api/notifications/:id/read
    const markSingleRes = await request(`/api/notifications/${firstNotif._id}/read`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });

    record(
      "TC16: PATCH /api/notifications/:id/read marks single notification as read (200)",
      markSingleRes.status === 200 && markSingleRes.data?.data?.notification?.isRead === true,
      `isRead: ${markSingleRes.data?.data?.notification?.isRead}`
    );

    // PATCH /api/notifications/read-all
    const markAllRes = await request("/api/notifications/read-all", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });

    record(
      "TC17: PATCH /api/notifications/read-all marks all notifications as read (200)",
      markAllRes.status === 200 && markAllRes.data?.data?.unreadCount === 0,
      `Marked count: ${markAllRes.data?.data?.markedCount}, Unread count: ${markAllRes.data?.data?.unreadCount}`
    );

    // -----------------------------------------------------------------
    // 8. Security & RBAC Boundaries
    // -----------------------------------------------------------------
    console.log("\n--- Testing Security, RBAC & Multi-Tenant Isolation ---");

    // TC18: Candidate and Interviewer forbidden from manual notification triggers (403)
    const candidateTriggerRes = await request(`/api/interviews/${interviewId}/notifications/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${candidateAToken}` },
    });
    const interviewerTriggerRes = await request(`/api/interviews/${interviewId}/reminders/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${interviewerAToken}` },
    });

    record(
      "TC18: Candidate and Interviewer blocked from manual notification triggers (403 Forbidden)",
      candidateTriggerRes.status === 403 && interviewerTriggerRes.status === 403,
      `Candidate: ${candidateTriggerRes.status}, Interviewer: ${interviewerTriggerRes.status}`
    );

    // TC19: Multi-Tenant Isolation: Tenant B Recruiter cannot trigger notification for Tenant A interview (404)
    const crossTenantNotifRes = await request(`/api/interviews/${interviewId}/notifications/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${recruiterBToken}` },
    });

    record(
      "TC19: Multi-Tenant Isolation: Tenant B cannot send notification for Tenant A interview (404)",
      crossTenantNotifRes.status === 404,
      `Status: ${crossTenantNotifRes.status}`
    );

    // TC20: User Isolation: Recruiter B cannot read or mark Candidate A's notification (404)
    const crossUserReadRes = await request(`/api/notifications/${firstNotif._id}/read`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${recruiterBToken}` },
    });

    record(
      "TC20: User Isolation: Recruiter B cannot mark Candidate A's notification as read (404)",
      crossUserReadRes.status === 404,
      `Status: ${crossUserReadRes.status}`
    );
  } finally {
    // -----------------------------------------------------------------
    // Cleanup Test Fixtures
    // -----------------------------------------------------------------
    console.log("\nCleaning up test fixtures from database...");

    const createdNotifs = await Notification.find({
      recipient: { $in: cleanUpIds.users.filter(Boolean) },
    }).select("_id");
    if (createdNotifs.length > 0) {
      await Notification.deleteMany({ _id: { $in: createdNotifs.map((n) => n._id) } });
    }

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
  console.error("Test execution failed with unhandled error:", err);
  process.exit(1);
});
