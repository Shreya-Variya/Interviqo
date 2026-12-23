/**
 * Clean up test records inserted during automated testing.
 * Preserves all genuine user, company, job, application, and subscription data.
 */
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const config = require("../src/config/env");

const REAL_COMPANY_IDS = [
  "6ae314c92ed82670cc16357f", // YESQUEST
  "6ae36ca14a12c8e2e8262a7f", // TechNova Solutions
];

const REAL_USER_IDS = [
  "6ae204ecac3fdd130c4eeb86", // SUPER_ADMIN Shreya Variya
  "6ae36bf74a12c8e2e8262a7c", // COMPANY_ADMIN Khushi Variya
  "6ae8bea180001ee5eeee6a34", // RECRUITER Diya Variya
  "6ae9b397ed661f6ff432d7f5", // INTERVIEWER Vidhi Variya
  "6af089126639a88eac87dc81", // CANDIDATE Shruti Vora
];

const REAL_JOB_IDS = [
  "6af01627fed1ce4b3d62c63a", // Software Developer
];

const REAL_APPLICATION_IDS = [
  "6af0b6967641000396269850", // Shruti Vora application for Software Developer
];

async function cleanTestRecords() {
  await mongoose.connect(config.mongoUri);
  const db = mongoose.connection.db;

  const realCompanyOids = REAL_COMPANY_IDS.map((id) => new mongoose.Types.ObjectId(id));
  const realUserOids = REAL_USER_IDS.map((id) => new mongoose.Types.ObjectId(id));
  const realJobOids = REAL_JOB_IDS.map((id) => new mongoose.Types.ObjectId(id));
  const realAppOids = REAL_APPLICATION_IDS.map((id) => new mongoose.Types.ObjectId(id));

  console.log("=== Removing Test Records ===");

  // 1. Delete test companies
  const compRes = await db.collection("companies").deleteMany({
    _id: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${compRes.deletedCount} test companies`);

  // 2. Delete test users
  const userRes = await db.collection("users").deleteMany({
    _id: { $nin: realUserOids },
  });
  console.log(`✓ Deleted ${userRes.deletedCount} test users`);

  // 3. Delete test jobs
  const jobRes = await db.collection("jobs").deleteMany({
    _id: { $nin: realJobOids },
  });
  console.log(`✓ Deleted ${jobRes.deletedCount} test jobs`);

  // 4. Delete test applications
  const appRes = await db.collection("applications").deleteMany({
    _id: { $nin: realAppOids },
  });
  console.log(`✓ Deleted ${appRes.deletedCount} test applications`);

  // 5. Delete test notifications (recipient not in real users)
  const notifRes = await db.collection("notifications").deleteMany({
    $or: [
      { recipient: { $nin: realUserOids } },
      { userId: { $nin: realUserOids } },
    ],
  });
  console.log(`✓ Deleted ${notifRes.deletedCount} test notifications`);

  // 6. Delete test refresh tokens
  const tokenRes = await db.collection("refreshtokens").deleteMany({
    userId: { $nin: realUserOids },
  });
  console.log(`✓ Deleted ${tokenRes.deletedCount} test refresh tokens`);

  // 7. Delete test subscriptions for deleted companies
  const subRes = await db.collection("subscriptions").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${subRes.deletedCount} test subscriptions`);

  // 8. Delete test interviews
  const interviewRes = await db.collection("interviews").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${interviewRes.deletedCount} test interviews`);

  // 9. Delete test interview sessions & recordings
  const sessionRes = await db.collection("interviewsessions").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${sessionRes.deletedCount} test interview sessions`);

  const recRes = await db.collection("recordings").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${recRes.deletedCount} test recordings`);

  // 10. Delete test evaluations
  const evalRes = await db.collection("evaluations").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${evalRes.deletedCount} test evaluations`);

  // 11. Delete test AI records
  const scoreRes = await db.collection("resumescores").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${scoreRes.deletedCount} test resume scores`);

  const analysisRes = await db.collection("resumeanalyses").deleteMany({
    candidateId: { $nin: realUserOids },
  });
  console.log(`✓ Deleted ${analysisRes.deletedCount} test resume analyses`);

  const qSetRes = await db.collection("interviewquestionsets").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${qSetRes.deletedCount} test interview question sets`);

  const summaryRes = await db.collection("interviewsummaries").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${summaryRes.deletedCount} test interview summaries`);

  const candScoreRes = await db.collection("candidatescores").deleteMany({
    companyId: { $nin: realCompanyOids },
  });
  console.log(`✓ Deleted ${candScoreRes.deletedCount} test candidate scores`);

  const chatConvRes = await db.collection("chatbotconversations").deleteMany({
    userId: { $nin: realUserOids },
  });
  console.log(`✓ Deleted ${chatConvRes.deletedCount} test chatbot conversations`);

  const chatMsgRes = await db.collection("chatmessages").deleteMany({
    senderId: { $nin: realUserOids },
  });
  console.log(`✓ Deleted ${chatMsgRes.deletedCount} test chat messages`);

  const setupRes = await db.collection("accountsetups").deleteMany({
    userId: { $nin: realUserOids },
  });
  console.log(`✓ Deleted ${setupRes.deletedCount} test account setups`);

  // 7. Verify remaining collections
  console.log("\n=== Remaining Database Counts ===");
  const collections = await db.listCollections().toArray();
  for (const col of collections) {
    const count = await db.collection(col.name).countDocuments();
    console.log(` - ${col.name}: ${count}`);
  }

  await mongoose.disconnect();
  console.log("\nCleanup completed successfully!");
}

cleanTestRecords().catch((err) => {
  console.error("Cleanup error:", err);
  process.exit(1);
});
