const express = require("express");
const { protect, optionalAuth } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const { uploadResume } = require("../middleware/upload");
const validate = require("../middleware/validate");
const { withdrawApplicationSchema } = require("../validators/applicationValidator");
const { candidateSelfProfileUpdateSchema } = require("../validators/candidateValidator");
const {
  listPublishedJobsController,
  getPublishedJobDetailsController,
  applyToJobController,
  getCandidateApplicationsController,
  getCandidateApplicationDetailsController,
  withdrawCandidateApplicationController,
  getCandidateProfileController,
  updateCandidateProfileController,
  getCandidateResumeController,
  uploadCandidateResumeController,
  downloadCandidateResumeController,
  getCandidateApplicationsOverviewController,
} = require("../controllers/candidateJobController");
const {
  getCandidateInterviewsController,
} = require("../controllers/interviewController");

const router = express.Router();
const candidateDashboardRoutes = require("./candidateDashboardRoutes");

/**
 * Candidate Dashboard & Analytics (Requires CANDIDATE role)
 */
router.use("/dashboard", candidateDashboardRoutes);

/**
 * Candidate Profile & Resume Management (Requires CANDIDATE role)
 */
router.get("/profile", protect, authorize("CANDIDATE"), getCandidateProfileController);
router.patch(
  "/profile",
  protect,
  authorize("CANDIDATE"),
  validate(candidateSelfProfileUpdateSchema),
  updateCandidateProfileController
);

router.get("/resume", protect, authorize("CANDIDATE"), getCandidateResumeController);
router.post(
  "/resume",
  protect,
  authorize("CANDIDATE"),
  uploadResume,
  uploadCandidateResumeController
);
router.get("/resume/download", protect, authorize("CANDIDATE"), downloadCandidateResumeController);

/**
 * Public & Candidate Jobs Browsing
 * GET /api/candidate/jobs - List published jobs
 * GET /api/candidate/jobs/:jobId - View published job details
 */
router.get("/jobs", optionalAuth, listPublishedJobsController);
router.get("/jobs/:jobId", optionalAuth, getPublishedJobDetailsController);

/**
 * Candidate Application Operations (Requires authentication & CANDIDATE role)
 */
router.post(
  "/jobs/:jobId/apply",
  protect,
  authorize("CANDIDATE"),
  uploadResume,
  applyToJobController
);

router.get(
  "/applications",
  protect,
  authorize("CANDIDATE"),
  getCandidateApplicationsController
);

router.get(
  "/applications/overview",
  protect,
  authorize("CANDIDATE"),
  getCandidateApplicationsOverviewController
);

router.get(
  "/applications/:applicationId",
  protect,
  authorize("CANDIDATE"),
  getCandidateApplicationDetailsController
);

// POST /api/candidate/applications/:applicationId/withdraw - Candidate withdraws their own application
router.post(
  "/applications/:applicationId/withdraw",
  protect,
  authorize("CANDIDATE"),
  validate(withdrawApplicationSchema),
  withdrawCandidateApplicationController
);

/**
 * Candidate Interview Rounds (Requires authentication & CANDIDATE role)
 * GET /api/candidate/interviews - Candidate's scheduled rounds
 */
router.get(
  "/interviews",
  protect,
  authorize("CANDIDATE"),
  getCandidateInterviewsController
);

module.exports = router;
