/**
 * MongoDB Index Synchronization & Performance Verification Script
 * Day 10 – Module F: Performance & Database Optimization
 */

const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const Interview = require("../src/models/Interview");
const Evaluation = require("../src/models/Evaluation");
const Notification = require("../src/models/Notification");
const ResumeScore = require("../src/models/ResumeScore");
const InterviewSession = require("../src/models/InterviewSession");

async function syncIndexes() {
  const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/interviqo";
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  const models = [
    { name: "User", model: User },
    { name: "Company", model: Company },
    { name: "Job", model: Job },
    { name: "Application", model: Application },
    { name: "Interview", model: Interview },
    { name: "Evaluation", model: Evaluation },
    { name: "Notification", model: Notification },
    { name: "ResumeScore", model: ResumeScore },
    { name: "InterviewSession", model: InterviewSession },
  ];

  console.log("\nSynchronizing and verifying MongoDB indexes...");

  for (const { name, model } of models) {
    const startTime = Date.now();
    await model.syncIndexes();
    const indexes = await model.collection.indexes();
    const elapsed = Date.now() - startTime;
    console.log(`  [INDEXED] ${name.padEnd(18)} : ${indexes.length} indexes synced in ${elapsed}ms`);
  }

  console.log("\nAll MongoDB indexes successfully synchronized and built.");
  await mongoose.disconnect();
}

syncIndexes().catch((err) => {
  console.error("Index sync error:", err);
  process.exit(1);
});
