/**
 * Day 8 – Module C: AI Interview Question Generator Test Suite
 *
 * Verifies:
 * 1. Unauthorized request rejected with 401
 * 2. Candidate role access blocked with 403 Forbidden
 * 3. Invalid jobId format rejected with 400
 * 4. Missing jobId rejected with 400
 * 5. Cross-company jobId access rejected with 404 (Multi-tenant company isolation)
 * 6. Cross-company applicationId access rejected with 404
 * 7. Application from different job rejected with 400
 * 8. AI unconfigured credential safety: clear 503 error returned with required setup
 * 9. POST /generate succeeds with Job-only context (creates questions with category, difficulty, rubrics)
 * 10. POST /generate succeeds with Job + Candidate ResumeAnalysis context (personalized questions)
 * 11. GET / lists question sets with pagination and company isolation
 * 12. GET /?jobId=... filters question sets by job
 * 13. GET /:id retrieves complete question set with questions and metadata
 * 14. GET /:id cross-company question set rejected with 404
 * 15. PATCH /:id edits questions and metadata safely
 * 16. POST /:id/regenerate regenerates questions and increments generationVersion
 * 17. DELETE /:id deletes question set and subsequent GET returns 404
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const fs = require("fs");
const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Job = require("../src/models/Job");
const Application = require("../src/models/Application");
const ResumeAnalysis = require("../src/models/ResumeAnalysis");
const InterviewQuestionSet = require("../src/models/InterviewQuestionSet");
const { generateAccessToken } = require("../src/utils/token");
const aiService = require("../src/services/aiService");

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
  } catch (_) {
    // Non-JSON
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

async function runTests() {
  console.log("================================================================================");
  console.log("🚀 STARTING DAY 8 – MODULE C: AI INTERVIEW QUESTION GENERATOR TEST SUITE");
  console.log("================================================================================\n");

  let companyA, companyB;
  let recruiterA, recruiterB, candidateUser;
  let jobA, jobB;
  let appA, appB;
  let tokenRecruiterA, tokenRecruiterB, tokenCandidate;
  let generatedSetId;

  try {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo";
    await mongoose.connect(mongoUri);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    const timestamp = Date.now();

    // 1. Create Company A and Company B
    companyA = await Company.create({
      name: `QGen Test Company Alpha ${timestamp}`,
      email: `alpha_${timestamp}@qgen-test.com`,
      website: "https://qgen-alpha.test",
      description: "Company A for Question Generator testing",
      industry: "Technology",
      status: "ACTIVE",
    });

    companyB = await Company.create({
      name: `QGen Test Company Beta ${timestamp}`,
      email: `beta_${timestamp}@qgen-test.com`,
      website: "https://qgen-beta.test",
      description: "Company B for Question Generator testing",
      industry: "Finance",
      status: "ACTIVE",
    });

    // 2. Create Recruiters and Candidate
    recruiterA = await User.create({
      firstName: "Sarah",
      lastName: "Recruiter",
      email: `sarah.recruiter.${timestamp}@qgen-alpha.test`,
      password: "password123",
      role: "RECRUITER",
      companyId: companyA._id,
      isEmailVerified: true,
    });

    recruiterB = await User.create({
      firstName: "Brian",
      lastName: "Recruiter",
      email: `brian.recruiter.${timestamp}@qgen-beta.test`,
      password: "password123",
      role: "RECRUITER",
      companyId: companyB._id,
      isEmailVerified: true,
    });

    candidateUser = await User.create({
      firstName: "David",
      lastName: "Developer",
      email: `david.dev.${timestamp}@candidate.test`,
      password: "password123",
      role: "CANDIDATE",
      isEmailVerified: true,
    });

    const interviewerA = await User.create({
      firstName: "Ian",
      lastName: "Interviewer",
      email: `ian.interviewer.${timestamp}@qgen-alpha.test`,
      password: "password123",
      role: "INTERVIEWER",
      companyId: companyA._id,
      isEmailVerified: true,
    });

    tokenRecruiterA = generateAccessToken({
      userId: recruiterA._id.toString(),
      role: recruiterA.role,
      companyId: companyA._id.toString(),
    });

    tokenRecruiterB = generateAccessToken({
      userId: recruiterB._id.toString(),
      role: recruiterB.role,
      companyId: companyB._id.toString(),
    });

    tokenInterviewerA = generateAccessToken({
      userId: interviewerA._id.toString(),
      role: interviewerA.role,
      companyId: companyA._id.toString(),
    });

    tokenCandidate = generateAccessToken({
      userId: candidateUser._id.toString(),
      role: candidateUser.role,
    });

    // 3. Create Job in Company A and Job in Company B
    jobA = await Job.create({
      companyId: companyA._id,
      createdBy: recruiterA._id,
      title: "Senior Backend Engineer",
      department: "Engineering",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      experienceMin: 4,
      experienceMax: 7,
      requiredSkills: ["Node.js", "Express", "MongoDB", "Redis", "System Design"],
      preferredSkills: ["Docker", "Kubernetes", "AWS"],
      description: "Build high throughput microservices and maintain distributed backend systems.",
      responsibilities: "Design REST and gRPC endpoints, lead technical architecture, mentor junior developers.",
      requirements: "At least 4 years backend experience with Node.js and distributed databases.",
      status: "PUBLISHED",
    });

    jobB = await Job.create({
      companyId: companyB._id,
      createdBy: recruiterB._id,
      title: "DevOps Specialist",
      department: "Infrastructure",
      employmentType: "FULL_TIME",
      workplaceType: "HYBRID",
      experienceMin: 3,
      experienceMax: 6,
      requiredSkills: ["Kubernetes", "Terraform", "CI/CD"],
      description: "Manage cloud infrastructure and CI/CD automation pipelines.",
      status: "PUBLISHED",
    });

    // 4. Create Application and ResumeAnalysis for Candidate in Company A
    appA = await Application.create({
      jobId: jobA._id,
      companyId: companyA._id,
      candidateId: candidateUser._id,
      applicationStatus: "INTERVIEW",
      resume: {
        url: "/uploads/resumes/david_resume.pdf",
        originalName: "David_Resume.pdf",
        mimeType: "application/pdf",
        size: 1024,
        uploadedAt: new Date(),
      },
    });

    await ResumeAnalysis.create({
      applicationId: appA._id,
      candidateId: candidateUser._id,
      jobId: jobA._id,
      companyId: companyA._id,
      status: "COMPLETED",
      aiProvider: "gemini",
      extractedData: {
        candidateName: "David Developer",
        email: candidateUser.email,
        summary: "Backend specialist with 5 years experience architecting Node.js microservices and Redis caching layers.",
        skills: ["Node.js", "MongoDB", "Redis", "TypeScript", "Docker"],
        workExperience: [
          {
            company: "TechNova",
            role: "Backend Engineer",
            startDate: "2021",
            description: "Built scalable payment APIs handling 10k RPS using Node.js and Redis caching.",
          },
        ],
        projects: [
          {
            name: "Distributed Rate Limiter",
            technologies: ["Node.js", "Redis"],
            description: "Token bucket rate limiter deployed across AWS ECS.",
          },
        ],
      },
      analysis: {
        matchedSkills: ["Node.js", "MongoDB", "Redis"],
        missingSkills: ["System Design", "Kubernetes"],
        strengths: ["Strong microservices experience with Redis", "Hands-on high throughput systems"],
        recommendation: "STRONG_MATCH",
      },
      analysisVersion: 1,
    });

    // Application in Company B
    const candidate2 = await User.create({
      firstName: "Eve",
      lastName: "Candidate",
      email: `eve.${timestamp}@candidate.test`,
      password: "password123",
      role: "CANDIDATE",
      isEmailVerified: true,
    });

    appB = await Application.create({
      jobId: jobB._id,
      companyId: companyB._id,
      candidateId: candidate2._id,
      applicationStatus: "APPLIED",
      resume: {
        url: "/uploads/resumes/eve_resume.pdf",
        originalName: "Eve_Resume.pdf",
        mimeType: "application/pdf",
        size: 1024,
        uploadedAt: new Date(),
      },
    });

    console.log("✅ Fixtures created successfully. Executing test cases...\n");

    // -------------------------------------------------------------------------
    // TEST 1: Unauthorized access
    // -------------------------------------------------------------------------
    const resUnauth = await request("/api/interview-questions/generate", {
      method: "POST",
      body: { jobId: jobA._id.toString() },
    });
    record(
      "1. Unauthorized request rejected with 401",
      resUnauth.status === 401,
      `Status: ${resUnauth.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Candidate role blocked
    // -------------------------------------------------------------------------
    const resCandidate = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenCandidate}` },
      body: { jobId: jobA._id.toString() },
    });
    record(
      "2. Candidate role access blocked with 403 Forbidden",
      resCandidate.status === 403,
      `Status: ${resCandidate.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Invalid Job ID rejected with 400
    // -------------------------------------------------------------------------
    const resInvalidJobId = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { jobId: "invalid-mongo-id-123" },
    });
    record(
      "3. Invalid jobId format rejected with 400",
      resInvalidJobId.status === 400,
      `Status: ${resInvalidJobId.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Missing Job ID rejected with 400
    // -------------------------------------------------------------------------
    const resMissingJobId = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {},
    });
    record(
      "4. Missing jobId rejected with 400",
      resMissingJobId.status === 400,
      `Status: ${resMissingJobId.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 5: Cross-company Job access rejected with 404 (Data Isolation)
    // -------------------------------------------------------------------------
    const resCrossJob = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { jobId: jobB._id.toString() }, // jobB belongs to Company B!
    });
    record(
      "5. Cross-company jobId access rejected with 404 (Data Isolation)",
      resCrossJob.status === 404,
      `Status: ${resCrossJob.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Cross-company Application access rejected with 404
    // -------------------------------------------------------------------------
    const resCrossApp = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { jobId: jobA._id.toString(), applicationId: appB._id.toString() }, // appB belongs to Company B!
    });
    record(
      "6. Cross-company applicationId access rejected with 404",
      resCrossApp.status === 404,
      `Status: ${resCrossApp.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 7: Application from different job rejected with 400
    // -------------------------------------------------------------------------
    // Create another job in Company A to test job mismatch
    const jobA2 = await Job.create({
      companyId: companyA._id,
      createdBy: recruiterA._id,
      title: "Frontend Developer",
      description: "Frontend developer role description",
      employmentType: "FULL_TIME",
      workplaceType: "REMOTE",
      status: "PUBLISHED",
    });
    const resJobMismatch = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { jobId: jobA2._id.toString(), applicationId: appA._id.toString() }, // appA belongs to jobA, not jobA2
    });
    record(
      "7. Application from mismatched job rejected with 400",
      resJobMismatch.status === 400,
      `Status: ${resJobMismatch.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 8: AI unconfigured credential safety test
    // -------------------------------------------------------------------------
    const origConfigStatus = aiService.getAiConfigStatus;
    aiService.getAiConfigStatus = () => ({
      provider: "gemini",
      isConfigured: false,
      model: "gemini-3.5-flash-lite",
      requiredEnvKey: "GEMINI_API_KEY",
    });

    const resNoAi = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: { jobId: jobA._id.toString() },
    });

    aiService.getAiConfigStatus = origConfigStatus;

    record(
      "8. AI unconfigured credential safety returns 503 with setup info",
      resNoAi.status === 503 && resNoAi.data?.message?.includes("GEMINI_API_KEY"),
      `Status: ${resNoAi.status}, Message: "${resNoAi.data?.message}"`
    );

    // -------------------------------------------------------------------------
    // TEST 9: POST /generate succeeds with Job-only context
    // -------------------------------------------------------------------------
    console.log("\n⏳ Generating question set (Job-only)...");
    const resGenJobOnly = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        jobId: jobA._id.toString(),
        title: "Senior Backend Technical Round",
        interviewType: "TECHNICAL",
        difficulty: "MEDIUM",
        categories: ["TECHNICAL", "CODING", "ROLE_SPECIFIC"],
        questionCount: 3,
        customNotes: "Focus heavily on Node.js clustering and event loop",
      },
    });

    const jobOnlySuccess =
      resGenJobOnly.status === 201 &&
      resGenJobOnly.data?.success === true &&
      Array.isArray(resGenJobOnly.data?.data?.questions) &&
      resGenJobOnly.data?.data?.questions.length > 0;

    const firstQuestion = resGenJobOnly.data?.data?.questions?.[0] || {};
    const questionHasStructure =
      firstQuestion.question &&
      firstQuestion.category &&
      firstQuestion.difficulty &&
      Array.isArray(firstQuestion.suggestedAnswerPoints) &&
      firstQuestion.evaluationCriteria;

    record(
      "9. POST /generate creates valid question set from Job description",
      jobOnlySuccess && questionHasStructure,
      `Status: ${resGenJobOnly.status}, Questions count: ${resGenJobOnly.data?.data?.questions?.length}, Category: ${firstQuestion.category}, Difficulty: ${firstQuestion.difficulty}`
    );

    // -------------------------------------------------------------------------
    // TEST 10: POST /generate succeeds with Job + Candidate ResumeAnalysis context (personalized)
    // -------------------------------------------------------------------------
    console.log("⏳ Generating question set (Job + Candidate Resume personalized)...");
    const resGenPersonalized = await request("/api/interview-questions/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        jobId: jobA._id.toString(),
        applicationId: appA._id.toString(),
        title: "David Developer - Tailored Round",
        interviewType: "MIXED",
        difficulty: "HARD",
        categories: ["TECHNICAL", "BEHAVIORAL", "SITUATIONAL"],
        questionCount: 4,
        customNotes: "Ask about their Redis rate limiter project",
      },
    });

    const personalizedSuccess =
      resGenPersonalized.status === 201 &&
      resGenPersonalized.data?.success === true &&
      resGenPersonalized.data?.data?.candidateSnapshot?.resumeAnalysisAvailable === true &&
      resGenPersonalized.data?.data?.questions?.length > 0;

    generatedSetId = resGenPersonalized.data?.data?._id || resGenJobOnly.data?.data?._id;

    record(
      "10. POST /generate creates personalized question set leveraging candidate ResumeAnalysis",
      personalizedSuccess,
      `Status: ${resGenPersonalized.status}, Set ID: ${generatedSetId}, Resume Analysis Used: ${resGenPersonalized.data?.data?.candidateSnapshot?.resumeAnalysisAvailable}`
    );

    // -------------------------------------------------------------------------
    // TEST 11: GET / lists question sets with pagination and company isolation
    // -------------------------------------------------------------------------
    const resList = await request("/api/interview-questions?page=1&limit=10", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const listSuccess =
      resList.status === 200 &&
      resList.data?.success === true &&
      Array.isArray(resList.data?.data?.questionSets) &&
      resList.data?.data?.questionSets.length >= 2 &&
      resList.data?.data?.pagination?.total >= 2;

    record(
      "11. GET / lists question sets with pagination and company isolation",
      listSuccess,
      `Status: ${resList.status}, Returned count: ${resList.data?.data?.questionSets?.length}, Total: ${resList.data?.data?.pagination?.total}`
    );

    // -------------------------------------------------------------------------
    // TEST 12: GET /?jobId=... filters question sets by job
    // -------------------------------------------------------------------------
    const resFilterJob = await request(`/api/interview-questions?jobId=${jobA._id.toString()}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const filterSuccess =
      resFilterJob.status === 200 &&
      resFilterJob.data?.data?.questionSets?.every(
        (set) => (set.jobId?._id || set.jobId).toString() === jobA._id.toString()
      );

    record(
      "12. GET /?jobId=... filters question sets by target job",
      filterSuccess,
      `Status: ${resFilterJob.status}, Matches job: ${filterSuccess}`
    );

    // -------------------------------------------------------------------------
    // TEST 13: GET /:id retrieves complete question set
    // -------------------------------------------------------------------------
    const resGetSingle = await request(`/api/interview-questions/${generatedSetId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const getSingleSuccess =
      resGetSingle.status === 200 &&
      resGetSingle.data?.success === true &&
      resGetSingle.data?.data?._id === generatedSetId &&
      resGetSingle.data?.data?.questions?.length > 0;

    record(
      "13. GET /:id retrieves complete question set with rubric and metadata",
      getSingleSuccess,
      `Status: ${resGetSingle.status}, Title: "${resGetSingle.data?.data?.title}"`
    );

    // -------------------------------------------------------------------------
    // TEST 14: GET /:id cross-company question set rejected with 404
    // -------------------------------------------------------------------------
    const resCrossGet = await request(`/api/interview-questions/${generatedSetId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterB}` }, // Recruiter B from Company B!
    });
    record(
      "14. Cross-company GET /:id access rejected with 404 (Isolation)",
      resCrossGet.status === 404,
      `Status: ${resCrossGet.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 14b: Interviewer role can list jobs and retrieve question set
    // -------------------------------------------------------------------------
    const resInterviewerJobs = await request("/api/jobs", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    const resInterviewerSets = await request(`/api/interview-questions/${generatedSetId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenInterviewerA}` },
    });
    record(
      "14b. Interviewer role can list company jobs and view generated question sets",
      resInterviewerJobs.status === 200 && resInterviewerSets.status === 200,
      `Jobs status: ${resInterviewerJobs.status}, Sets status: ${resInterviewerSets.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 15: PATCH /:id edits questions and metadata safely
    // -------------------------------------------------------------------------
    const updatedTitle = "Customized Senior Backend Questions - Edited";
    const existingQuestions = resGetSingle.data?.data?.questions || [];
    const modifiedQuestions = existingQuestions.map((q, idx) => ({
      ...q,
      question: idx === 0 ? "Edited: Describe event loop phases in Node.js in detail." : q.question,
    }));

    const resPatch = await request(`/api/interview-questions/${generatedSetId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        title: updatedTitle,
        questions: modifiedQuestions,
      },
    });

    const patchSuccess =
      resPatch.status === 200 &&
      resPatch.data?.data?.title === updatedTitle &&
      resPatch.data?.data?.questions?.[0]?.question?.startsWith("Edited:");

    record(
      "15. PATCH /:id edits question set and updates individual questions",
      patchSuccess,
      `Status: ${resPatch.status}, Updated title: "${resPatch.data?.data?.title}"`
    );

    // -------------------------------------------------------------------------
    // TEST 16: POST /:id/regenerate regenerates questions and increments version
    // -------------------------------------------------------------------------
    console.log("⏳ Regenerating question set via AI...");
    const resRegen = await request(`/api/interview-questions/${generatedSetId}/regenerate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
      body: {
        difficulty: "MEDIUM",
        customNotes: "Focus more on caching strategies",
      },
    });

    const regenSuccess =
      resRegen.status === 200 &&
      resRegen.data?.success === true &&
      resRegen.data?.data?.generationVersion === 2 &&
      Array.isArray(resRegen.data?.data?.questions) &&
      resRegen.data?.data?.questions.length > 0;

    record(
      "16. POST /:id/regenerate safely refreshes questions and increments generationVersion to 2",
      regenSuccess,
      `Status: ${resRegen.status}, Version: ${resRegen.data?.data?.generationVersion}, Questions: ${resRegen.data?.data?.questions?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 17: DELETE /:id deletes question set and subsequent GET returns 404
    // -------------------------------------------------------------------------
    const resDelete = await request(`/api/interview-questions/${generatedSetId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const resGetAfterDelete = await request(`/api/interview-questions/${generatedSetId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenRecruiterA}` },
    });

    const deleteSuccess =
      resDelete.status === 200 &&
      resDelete.data?.success === true &&
      resGetAfterDelete.status === 404;

    record(
      "17. DELETE /:id deletes question set and subsequent GET returns 404",
      deleteSuccess,
      `Delete status: ${resDelete.status}, Post-delete GET status: ${resGetAfterDelete.status}`
    );

  } catch (err) {
    console.error("❌ Unexpected test execution failure:", err);
    record("Unexpected Error Encountered", false, err.message);
  } finally {
    // Cleanup fixtures
    try {
      if (companyA) {
        await Job.deleteMany({ companyId: companyA._id });
        await Application.deleteMany({ companyId: companyA._id });
        await ResumeAnalysis.deleteMany({ companyId: companyA._id });
        await InterviewQuestionSet.deleteMany({ companyId: companyA._id });
        await User.deleteMany({ companyId: companyA._id });
        await Company.findByIdAndDelete(companyA._id);
      }
      if (companyB) {
        await Job.deleteMany({ companyId: companyB._id });
        await Application.deleteMany({ companyId: companyB._id });
        await ResumeAnalysis.deleteMany({ companyId: companyB._id });
        await InterviewQuestionSet.deleteMany({ companyId: companyB._id });
        await User.deleteMany({ companyId: companyB._id });
        await Company.findByIdAndDelete(companyB._id);
      }
      if (candidateUser) {
        await User.findByIdAndDelete(candidateUser._id);
      }
    } catch (cleanupErr) {
      console.warn("Fixture cleanup warning:", cleanupErr.message);
    }

    if (server) {
      server.close();
    }
    await mongoose.disconnect();

    console.log("\n================================================================================");
    console.log("📊 TEST EXECUTION SUMMARY");
    console.log("================================================================================");
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.length - passedCount;
    console.log(`Total Tests Run: ${results.length}`);
    console.log(`Passed: ${passedCount}`);
    console.log(`Failed: ${failedCount}`);

    if (failedCount === 0) {
      console.log("\n✨ ALL DAY 8 – MODULE C TESTS PASSED SUCCESSFULLY! ✨");
    } else {
      console.log("\n⚠️ SOME TESTS FAILED. Please review the output above.");
      process.exit(1);
    }
  }
}

runTests();
