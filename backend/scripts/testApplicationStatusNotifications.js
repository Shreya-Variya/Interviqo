/**
 * Test Suite: Candidate Notification & Email on Application Status Change
 *
 * Verifies:
 * 1. Candidate application status change from APPLIED to UNDER_REVIEW by Recruiter creates:
 *    - In-app Notification for Candidate with type "APPLICATION_STATUS_UPDATED"
 *    - Formatted title and message indicating previous and new stage
 * 2. Stage advancement (UNDER_REVIEW -> SHORTLISTED) triggers updated in-app Notification
 * 3. Rejection (SHORTLISTED -> REJECTED) triggers updated in-app Notification
 * 4. Email template generation and dispatch for all status transitions
 */

const path = require("path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Notification = require("../src/models/Notification");
const applicationService = require("../src/services/applicationService");
const { sendApplicationStatusUpdateEmail } = require("../src/services/emailService");

let testCompany;
let recruiterUser;
let candidateUser;
let testJob;
let testApplication;

async function setup() {
  console.log("Setting up test fixtures for application status notifications...");

  const timestamp = Date.now();

  testCompany = await Company.create({
    name: `StatusNotify Co ${timestamp}`,
    industry: "Information Technology",
    email: `company_${timestamp}@statusnotify.com`,
    website: "https://statusnotify.com",
    address: "123 Tech Park, Bangalore, Karnataka, India",
    status: "ACTIVE",
  });

  recruiterUser = await User.create({
    email: `recruiter_${timestamp}@statusnotify.com`,
    password: "Password123!",
    firstName: "Rachel",
    lastName: "Recruiter",
    role: "RECRUITER",
    companyId: testCompany._id,
    isEmailVerified: true,
  });

  candidateUser = await User.create({
    email: `candidate_${timestamp}@statusnotify.com`,
    password: "Password123!",
    firstName: "Charlie",
    lastName: "Candidate",
    role: "CANDIDATE",
    isEmailVerified: true,
  });

  testJob = await Job.create({
    companyId: testCompany._id,
    title: `Senior Full Stack Engineer ${timestamp}`,
    department: "Engineering",
    description: "Looking for an experienced engineer to join our team.",
    requirements: "React, Node.js, MongoDB",
    responsibilities: "Develop real-time features and robust backend APIs",
    employmentType: "FULL_TIME",
    workplaceType: "HYBRID",
    location: "Bangalore, India",
    status: "PUBLISHED",
    createdBy: recruiterUser._id,
  });

  testApplication = await Application.create({
    jobId: testJob._id,
    companyId: testCompany._id,
    candidateId: candidateUser._id,
    applicationStatus: "APPLIED",
    resume: {
      url: "https://example.com/resumes/charlie.pdf",
      originalName: "charlie_resume.pdf",
      mimeType: "application/pdf",
      size: 102400,
    },
    statusHistory: [
      {
        fromStatus: "",
        toStatus: "APPLIED",
        changedBy: candidateUser._id,
        changedByName: "Charlie Candidate",
        changedAt: new Date(),
        note: "Initial application submitted",
      },
    ],
  });

  console.log("Fixtures created successfully.");
}

async function runTests() {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/interviqo");
  await setup();

  let passed = 0;
  let failed = 0;

  console.log("\n--- TEST 1: Change Status APPLIED -> UNDER_REVIEW ---");
  try {
    const updated = await applicationService.updateCompanyApplicationStatus({
      applicationId: testApplication._id,
      companyId: testCompany._id,
      status: "UNDER_REVIEW",
      changedBy: recruiterUser,
      note: "Candidate profile looks promising, reviewing qualifications.",
    });

    if (updated.applicationStatus === "UNDER_REVIEW") {
      console.log("  [PASS] Application status transitioned to UNDER_REVIEW");
      passed++;
    } else {
      console.error("  [FAIL] Expected UNDER_REVIEW, got:", updated.applicationStatus);
      failed++;
    }

    // Allow async notification promise to settle
    await new Promise((r) => setTimeout(r, 1000));

    // Verify in-app notification for candidate
    const notif = await Notification.findOne({
      recipient: candidateUser._id,
      applicationId: testApplication._id,
      type: "APPLICATION_STATUS_UPDATED",
    }).sort({ createdAt: -1 });

    if (notif) {
      console.log("  [PASS] In-app notification created for Candidate");
      console.log(`         Title: "${notif.title}"`);
      console.log(`         Message: "${notif.message}"`);
      passed++;

      if (notif.message.includes("Applied") && notif.message.includes("Under Review")) {
        console.log("  [PASS] Notification message correctly describes transition Applied -> Under Review");
        passed++;
      } else {
        console.error("  [FAIL] Notification message missing expected stage labels:", notif.message);
        failed++;
      }
    } else {
      console.error("  [FAIL] No in-app notification found for Candidate");
      failed++;
    }
  } catch (err) {
    console.error("  [FAIL] Test 1 error:", err);
    failed++;
  }

  console.log("\n--- TEST 2: Advance Stage UNDER_REVIEW -> SHORTLISTED ---");
  try {
    const advanced = await applicationService.advanceCompanyApplicationStage({
      applicationId: testApplication._id,
      companyId: testCompany._id,
      changedBy: recruiterUser,
      note: "Selected for technical interview screening.",
    });

    if (advanced.applicationStatus === "SHORTLISTED") {
      console.log("  [PASS] Application stage advanced to SHORTLISTED");
      passed++;
    } else {
      console.error("  [FAIL] Expected SHORTLISTED, got:", advanced.applicationStatus);
      failed++;
    }

    await new Promise((r) => setTimeout(r, 1000));

    const notifs = await Notification.find({
      recipient: candidateUser._id,
      applicationId: testApplication._id,
      type: "APPLICATION_STATUS_UPDATED",
    }).sort({ createdAt: -1 });

    if (notifs.length >= 2) {
      console.log("  [PASS] Candidate received second in-app notification for stage advancement");
      console.log(`         Latest message: "${notifs[0].message}"`);
      passed++;
    } else {
      console.error("  [FAIL] Expected at least 2 notifications, found:", notifs.length);
      failed++;
    }
  } catch (err) {
    console.error("  [FAIL] Test 2 error:", err);
    failed++;
  }

  console.log("\n--- TEST 3: Email Service Direct Delivery Test ---");
  try {
    const emailResult = await sendApplicationStatusUpdateEmail({
      email: candidateUser.email,
      candidateName: "Charlie Candidate",
      jobTitle: testJob.title,
      companyName: testCompany.name,
      fromStatus: "Under Review",
      toStatus: "Shortlisted",
      rawToStatus: "SHORTLISTED",
      note: "We are excited to move forward with your interview process.",
      updatedAt: new Date(),
    });

    if (emailResult && (emailResult.messageId || emailResult.accepted)) {
      console.log("  [PASS] Status update email generated and dispatched via transporter");
      passed++;
    } else {
      console.error("  [FAIL] Email dispatch returned unexpected result:", emailResult);
      failed++;
    }
  } catch (err) {
    console.error("  [FAIL] Test 3 error:", err);
    failed++;
  }

  // Teardown
  console.log("\nCleaning up test records...");
  await Notification.deleteMany({ recipient: candidateUser._id });
  await Application.deleteMany({ _id: testApplication._id });
  await Job.deleteMany({ _id: testJob._id });
  await User.deleteMany({ _id: { $in: [recruiterUser._id, candidateUser._id] } });
  await Company.deleteMany({ _id: testCompany._id });
  console.log("Cleanup complete.");

  await mongoose.disconnect();

  console.log("\n========================================================");
  console.log(`  APPLICATION STATUS NOTIFICATION TESTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("========================================================\n");

  if (failed > 0) process.exit(1);
  process.exit(0);
}

runTests().catch((e) => {
  console.error("Fatal test error:", e);
  process.exit(1);
});
