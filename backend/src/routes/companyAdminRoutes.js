const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const validate = require("../middleware/validate");
const {
  getCompanyAdminSubscriptionController,
} = require("../controllers/subscriptionController");
const {
  getOwnCompanyDetailsController,
  getOwnCompanyAdminsController,
} = require("../controllers/companyAdminController");
const {
  getCompanyAdminDashboardOverviewController,
  getCompanyAdminDashboardAnalyticsController,
  getCompanyAdminUpcomingInterviewsController,
  getCompanyAdminRecentActivitiesController,
  updateCompanyAdminProfileController,
} = require("../controllers/dashboardController");
const {
  getCompanyJobsOverviewController,
} = require("../controllers/jobController");
const {
  getCompanyAdminApplicationsOverviewController,
} = require("../controllers/recruiterApplicationController");
const {
  createRecruiterSchema,
  updateRecruiterSchema,
  updateRecruiterStatusSchema,
} = require("../validators/recruiterValidator");
const {
  createRecruiterController,
  getRecruitersController,
  getRecruiterByIdController,
  updateRecruiterController,
  updateRecruiterStatusController,
  resendRecruiterSetupEmailController,
} = require("../controllers/recruiterController");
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

// All endpoints in this router require an authenticated COMPANY_ADMIN belonging to a valid, active company
router.use(protect, authorize("COMPANY_ADMIN"), requireCompany);

// ------------------------------------------------------------------
// Tenant Security: Scoped to authenticated company (req.user.companyId)
// ------------------------------------------------------------------

// GET /api/company-admin/dashboard/overview - Dashboard stats & overview
router.get("/dashboard/overview", getCompanyAdminDashboardOverviewController);

// GET /api/company-admin/dashboard/analytics - Company analytics & time-series trends
router.get("/dashboard/analytics", getCompanyAdminDashboardAnalyticsController);

// GET /api/company-admin/dashboard/upcoming-interviews - Upcoming scheduled interviews
router.get("/dashboard/upcoming-interviews", getCompanyAdminUpcomingInterviewsController);

// GET /api/company-admin/dashboard/recent-activities - Recent company event stream
router.get("/dashboard/recent-activities", getCompanyAdminRecentActivitiesController);

// GET /api/company-admin/jobs/overview - Company-scoped job statistics overview
router.get("/jobs/overview", getCompanyJobsOverviewController);

// GET /api/company-admin/applications/overview - Company-scoped application statistics overview
router.get("/applications/overview", getCompanyAdminApplicationsOverviewController);

// GET /api/company-admin/company - View own company details
router.get("/company", getOwnCompanyDetailsController);

// PATCH /api/company-admin/company - Update permitted fields of own company
router.patch("/company", updateCompanyAdminProfileController);

// GET /api/company-admin/admins - View own company's admins
router.get("/admins", getOwnCompanyAdminsController);

// GET /api/company-admin/subscription - View own company's subscription
router.get("/subscription", getCompanyAdminSubscriptionController);

// ------------------------------------------------------------------
// Day 3 — Module A: Recruiter Management Endpoints
// ------------------------------------------------------------------

// POST /api/company-admin/recruiters - Create a recruiter
router.post(
  "/recruiters",
  validate(createRecruiterSchema),
  createRecruiterController,
);

// GET /api/company-admin/recruiters - List recruiters with pagination, search, status filter, and sorting
router.get("/recruiters", getRecruitersController);

// GET /api/company-admin/recruiters/:recruiterId - Get recruiter details
router.get("/recruiters/:recruiterId", getRecruiterByIdController);

// PATCH /api/company-admin/recruiters/:recruiterId - Update permitted profile fields
router.patch(
  "/recruiters/:recruiterId",
  validate(updateRecruiterSchema),
  updateRecruiterController,
);

// PATCH /api/company-admin/recruiters/:recruiterId/status - Activate/deactivate recruiter
router.patch(
  "/recruiters/:recruiterId/status",
  validate(updateRecruiterStatusSchema),
  updateRecruiterStatusController,
);

// POST /api/company-admin/recruiters/:recruiterId/resend-setup-email - Resend setup email
router.post(
  "/recruiters/:recruiterId/resend-setup-email",
  resendRecruiterSetupEmailController,
);

// ------------------------------------------------------------------
// Day 3 — Module B: Interviewer Management Endpoints
// ------------------------------------------------------------------

// POST /api/company-admin/interviewers - Create an interviewer
router.post(
  "/interviewers",
  validate(createInterviewerSchema),
  createInterviewerController,
);

// GET /api/company-admin/interviewers - List interviewers with pagination, search, status filter, and sorting
router.get("/interviewers", getInterviewersController);

// GET /api/company-admin/interviewers/:interviewerId - Get interviewer details
router.get("/interviewers/:interviewerId", getInterviewerByIdController);

// PATCH /api/company-admin/interviewers/:interviewerId - Update permitted profile fields
router.patch(
  "/interviewers/:interviewerId",
  validate(updateInterviewerSchema),
  updateInterviewerController,
);

// PATCH /api/company-admin/interviewers/:interviewerId/status - Activate/deactivate interviewer
router.patch(
  "/interviewers/:interviewerId/status",
  validate(updateInterviewerStatusSchema),
  updateInterviewerStatusController,
);

// POST /api/company-admin/interviewers/:interviewerId/resend-setup-email - Resend setup email
router.post(
  "/interviewers/:interviewerId/resend-setup-email",
  resendInterviewerSetupEmailController,
);

// ------------------------------------------------------------------
// Day 3 — Module C: Candidate Management Endpoints
// ------------------------------------------------------------------

// POST /api/company-admin/candidates - Create a candidate
router.post(
  "/candidates",
  validate(createCandidateSchema),
  createCandidateController,
);

// GET /api/company-admin/candidates - List candidates with pagination, search, status filter, and sorting
router.get("/candidates", getCandidatesController);

// GET /api/company-admin/candidates/:candidateId - Get candidate details
router.get("/candidates/:candidateId", getCandidateByIdController);

// PATCH /api/company-admin/candidates/:candidateId - Update permitted profile fields
router.patch(
  "/candidates/:candidateId",
  validate(updateCandidateSchema),
  updateCandidateController,
);

// PATCH /api/company-admin/candidates/:candidateId/status - Activate/deactivate candidate
router.patch(
  "/candidates/:candidateId/status",
  validate(updateCandidateStatusSchema),
  updateCandidateStatusController,
);

// POST /api/company-admin/candidates/:candidateId/resend-setup-email - Resend setup email
router.post(
  "/candidates/:candidateId/resend-setup-email",
  resendCandidateSetupEmailController,
);

module.exports = router;
