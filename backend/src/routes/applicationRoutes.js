const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const validate = require("../middleware/validate");
const {
  updateApplicationStatusSchema,
  updateApplicationNotesSchema,
  rejectApplicationSchema,
  advanceApplicationSchema,
} = require("../validators/applicationValidator");
const {
  listCompanyApplicationsController,
  getCompanyApplicationDetailsController,
  updateApplicationStatusController,
  updateApplicationNotesController,
  advanceApplicationStageController,
  rejectApplicationController,
  getApplicationStatusHistoryController,
  getPipelineStatsController,
  downloadApplicationResumeController,
  getRecentApplicationsController,
} = require("../controllers/recruiterApplicationController");
const {
  getApplicationEvaluationSummaryController,
} = require("../controllers/evaluationController");
const {
  analyzeApplicationResumeController,
  getApplicationResumeAnalysisController,
  analyzeMultipleResumesBatchController,
} = require("../controllers/resumeAnalysisController");
const {
  scoreApplicationResumeController,
  getApplicationResumeScoreController,
} = require("../controllers/resumeScoreController");
const {
  scoreCandidateApplicationController,
  getCandidateScoreController,
} = require("../controllers/candidateScoreController");

const router = express.Router();

/**
 * All routes in this router require:
 * 1. An authenticated session (protect)
 * 2. Role of COMPANY_ADMIN, RECRUITER, or INTERVIEWER (authorize)
 * 3. An associated active company account (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"), requireCompany);

// GET /api/applications - List applications for company jobs
router.get("/", listCompanyApplicationsController);

// GET /api/applications/pipeline - Get recruitment pipeline funnel metrics (MUST be before /:applicationId)
router.get("/pipeline", getPipelineStatsController);

// GET /api/applications/recent - Get recent applications for company workspace (MUST be before /:applicationId)
router.get("/recent", getRecentApplicationsController);

// POST /api/applications/resume/analyze-batch - Batch analyze multiple resumes concurrently (MUST be before /:applicationId)
router.post("/resume/analyze-batch", authorize("COMPANY_ADMIN", "RECRUITER"), analyzeMultipleResumesBatchController);

// GET /api/applications/:applicationId - View application details
router.get("/:applicationId", getCompanyApplicationDetailsController);

// GET /api/applications/:applicationId/history - Get application status history
router.get("/:applicationId/history", getApplicationStatusHistoryController);

// GET /api/applications/:applicationId/resume - Download application resume (Recruiter / Company Admin / Interviewer)
router.get("/:applicationId/resume", downloadApplicationResumeController);

// Day 8 – Module A: AI Resume Analyzer APIs
// POST /api/applications/:applicationId/resume/analyze - Trigger AI resume extraction and analysis
router.post("/:applicationId/resume/analyze", analyzeApplicationResumeController);

// GET /api/applications/:applicationId/resume/analysis - Get AI resume analysis results
router.get("/:applicationId/resume/analysis", getApplicationResumeAnalysisController);

// Day 8 – Module B: AI Resume Score APIs
// POST /api/applications/:applicationId/resume/score - Generate or recalculate standardized AI resume scoring
router.post("/:applicationId/resume/score", scoreApplicationResumeController);

// GET /api/applications/:applicationId/resume/score - Retrieve latest resume score and criteria breakdown
router.get("/:applicationId/resume/score", getApplicationResumeScoreController);

// Day 8 – Module F: AI Candidate Scoring APIs
// POST /api/applications/:applicationId/candidate-score - Generate or recalculate holistic candidate score
router.post(
  "/:applicationId/candidate-score",
  authorize("COMPANY_ADMIN", "RECRUITER"),
  scoreCandidateApplicationController
);

// GET /api/applications/:applicationId/candidate-score - Retrieve latest candidate score and 5-pillar breakdown
router.get("/:applicationId/candidate-score", getCandidateScoreController);

// GET /api/applications/:applicationId/evaluation-summary - Candidate Evaluation Summary across all interviews (Module D)
router.get("/:applicationId/evaluation-summary", getApplicationEvaluationSummaryController);

// PATCH /api/applications/:applicationId/status - Update application status with transition validation
router.patch(
  "/:applicationId/status",
  authorize("COMPANY_ADMIN", "RECRUITER"),
  validate(updateApplicationStatusSchema),
  updateApplicationStatusController
);

// POST /api/applications/:applicationId/advance - Move application to next sequential stage
router.post(
  "/:applicationId/advance",
  authorize("COMPANY_ADMIN", "RECRUITER"),
  validate(advanceApplicationSchema),
  advanceApplicationStageController
);

// POST /api/applications/:applicationId/reject - Reject application
router.post(
  "/:applicationId/reject",
  authorize("COMPANY_ADMIN", "RECRUITER"),
  validate(rejectApplicationSchema),
  rejectApplicationController
);

// PATCH /api/applications/:applicationId/notes - Add or update internal notes
router.patch(
  "/:applicationId/notes",
  authorize("COMPANY_ADMIN", "RECRUITER"),
  validate(updateApplicationNotesSchema),
  updateApplicationNotesController
);

module.exports = router;
