const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const validate = require("../middleware/validate");
const {
  createJobSchema,
  updateJobSchema,
  updateJobStatusSchema,
} = require("../validators/jobValidator");
const {
  createJobController,
  getJobsController,
  getJobByIdController,
  updateJobController,
  deleteJobController,
  updateJobStatusController,
  publishJobController,
  closeJobController,
  reopenJobController,
  archiveJobController,
  getCompanyJobsOverviewController,
} = require("../controllers/jobController");

const router = express.Router();

/**
 * All routes in this router require:
 * 1. An authenticated session (protect)
 * 2. Role of COMPANY_ADMIN, RECRUITER, or INTERVIEWER (authorize)
 * 3. An associated active company account (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"), requireCompany);

// POST /api/jobs — Create a job (default status: DRAFT)
router.post("/", authorize("COMPANY_ADMIN", "RECRUITER"), validate(createJobSchema), createJobController);

// GET /api/jobs — List jobs belonging to the authenticated company
router.get("/", getJobsController);

// GET /api/jobs/overview — Company-scoped job statistics overview
router.get("/overview", getCompanyJobsOverviewController);

// Status Management Actions
// PATCH /api/jobs/:jobId/status — Update job status with validated transitions
router.patch("/:jobId/status", authorize("COMPANY_ADMIN", "RECRUITER"), validate(updateJobStatusSchema), updateJobStatusController);

// POST /api/jobs/:jobId/publish — Publish a draft job
router.post("/:jobId/publish", authorize("COMPANY_ADMIN", "RECRUITER"), publishJobController);

// POST /api/jobs/:jobId/close — Close an active published job
router.post("/:jobId/close", authorize("COMPANY_ADMIN", "RECRUITER"), closeJobController);

// POST /api/jobs/:jobId/reopen — Reopen a closed job
router.post("/:jobId/reopen", authorize("COMPANY_ADMIN", "RECRUITER"), reopenJobController);

// POST /api/jobs/:jobId/archive — Archive a draft or closed job
router.post("/:jobId/archive", authorize("COMPANY_ADMIN", "RECRUITER"), archiveJobController);

// GET /api/jobs/:jobId — Retrieve job details scoped by company
router.get("/:jobId", getJobByIdController);

// PATCH /api/jobs/:jobId — Update permitted job fields
router.patch("/:jobId", authorize("COMPANY_ADMIN", "RECRUITER"), validate(updateJobSchema), updateJobController);

// DELETE /api/jobs/:jobId — Delete a job (subject to business rules)
router.delete("/:jobId", authorize("COMPANY_ADMIN"), deleteJobController);

module.exports = router;
