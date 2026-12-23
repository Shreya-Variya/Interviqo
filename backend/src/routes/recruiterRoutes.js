const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const validate = require("../middleware/validate");
const {
  getCompanyAdminDashboardOverviewController,
} = require("../controllers/dashboardController");
const {
  getRecruiterDashboardOverviewController,
  getRecruiterDashboardAnalyticsController,
  getRecruiterUpcomingInterviewsController,
  getRecruiterRecentActivitiesController,
  getRecruiterPipelineController,
} = require("../controllers/recruiterDashboardController");
const {
  getCompanyJobsOverviewController,
} = require("../controllers/jobController");
const {
  getRecruiterApplicationsOverviewController,
} = require("../controllers/recruiterApplicationController");
const {
  createInterviewerSchema,
  updateInterviewerSchema,
  updateInterviewerStatusSchema,
} = require("../validators/interviewerValidator");
const {
  createInterviewerController,
  getInterviewersController,
  getInterviewerByIdController,
  updateInterviewerController,
  updateInterviewerStatusController,
  resendInterviewerSetupEmailController,
} = require("../controllers/interviewerController");
const {
  createCandidateSchema,
  updateCandidateSchema,
  updateCandidateStatusSchema,
} = require("../validators/candidateValidator");
const {
  createCandidateController,
  getCandidatesController,
  getCandidateByIdController,
  updateCandidateController,
  updateCandidateStatusController,
  resendCandidateSetupEmailController,
} = require("../controllers/candidateController");

const router = express.Router();

/**
 * All endpoints in this router require:
 * 1. Authenticated session (protect)
 * 2. Role of RECRUITER (authorize)
 * 3. Associated active company account (requireCompany)
 */
router.use(protect, authorize("RECRUITER"), requireCompany);

// GET /api/recruiter/dashboard/overview - Recruiter-scoped overview statistics
router.get("/dashboard/overview", getRecruiterDashboardOverviewController);

// GET /api/recruiter/dashboard/analytics - Recruiter-scoped recruitment analytics & trends
router.get("/dashboard/analytics", getRecruiterDashboardAnalyticsController);

// GET /api/recruiter/dashboard/upcoming-interviews - Recruiter-scoped upcoming interviews
router.get("/dashboard/upcoming-interviews", getRecruiterUpcomingInterviewsController);

// GET /api/recruiter/dashboard/recent-activities - Recruiter-scoped recent recruitment activities
router.get("/dashboard/recent-activities", getRecruiterRecentActivitiesController);

// GET /api/recruiter/dashboard/recruitment-pipeline - Recruiter pipeline conversion funnel
router.get("/dashboard/recruitment-pipeline", getRecruiterPipelineController);

// GET /api/recruiter/dashboard/company-overview - Legacy company-scoped directory and workspace overview
router.get("/dashboard/company-overview", getCompanyAdminDashboardOverviewController);

// GET /api/recruiter/jobs/overview - Company-scoped job statistics for Recruiter
router.get("/jobs/overview", getCompanyJobsOverviewController);

// GET /api/recruiter/applications/overview - Company-scoped application statistics for Recruiter
router.get("/applications/overview", getRecruiterApplicationsOverviewController);

// ------------------------------------------------------------------
// Recruiter Interviewer Management Endpoints
// ------------------------------------------------------------------

// POST /api/recruiter/interviewers - Create an interviewer
router.post(
  "/interviewers",
  validate(createInterviewerSchema),
  createInterviewerController,
);

// GET /api/recruiter/interviewers - List interviewers with pagination, search, status filter, and sorting
router.get("/interviewers", getInterviewersController);

// GET /api/recruiter/interviewers/:interviewerId - Get interviewer details
router.get("/interviewers/:interviewerId", getInterviewerByIdController);

// PATCH /api/recruiter/interviewers/:interviewerId - Update permitted profile fields
router.patch(
  "/interviewers/:interviewerId",
  validate(updateInterviewerSchema),
  updateInterviewerController,
);

// PATCH /api/recruiter/interviewers/:interviewerId/status - Activate/deactivate interviewer
router.patch(
  "/interviewers/:interviewerId/status",
  validate(updateInterviewerStatusSchema),
  updateInterviewerStatusController,
);

// POST /api/recruiter/interviewers/:interviewerId/resend-setup-email - Resend setup email
router.post(
  "/interviewers/:interviewerId/resend-setup-email",
  resendInterviewerSetupEmailController,
);

// ------------------------------------------------------------------
// Recruiter Candidate Management Endpoints
// ------------------------------------------------------------------

// POST /api/recruiter/candidates - Create a candidate
router.post(
  "/candidates",
  validate(createCandidateSchema),
  createCandidateController,
);

// GET /api/recruiter/candidates - List candidates with pagination, search, status filter, and sorting
router.get("/candidates", getCandidatesController);

// GET /api/recruiter/candidates/:candidateId - Get candidate details
router.get("/candidates/:candidateId", getCandidateByIdController);

// PATCH /api/recruiter/candidates/:candidateId - Update permitted profile fields
router.patch(
  "/candidates/:candidateId",
  validate(updateCandidateSchema),
  updateCandidateController,
);

// PATCH /api/recruiter/candidates/:candidateId/status - Activate/deactivate candidate
router.patch(
  "/candidates/:candidateId/status",
  validate(updateCandidateStatusSchema),
  updateCandidateStatusController,
);

// POST /api/recruiter/candidates/:candidateId/resend-setup-email - Resend setup email
router.post(
  "/candidates/:candidateId/resend-setup-email",
  resendCandidateSetupEmailController,
);

module.exports = router;
