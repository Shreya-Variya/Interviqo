const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const {
  generateInterviewSummaryController,
  getInterviewSummaryController,
  listInterviewSummariesController,
} = require("../controllers/interviewSummaryController");

const router = express.Router();

/**
 * All interview summary routes require:
 * 1. Authentication (protect)
 * 2. Authorized role: COMPANY_ADMIN, RECRUITER, or INTERVIEWER (Candidates strictly prohibited)
 * 3. Associated active company account (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"), requireCompany);

// GET /api/interview-summaries - List interview summaries with filters & pagination
router.get("/", listInterviewSummariesController);

// GET /api/interview-summaries/:interviewId - Retrieve summary by interview ID
router.get("/:interviewId", getInterviewSummaryController);

// POST /api/interview-summaries/:interviewId/generate - Generate or regenerate summary
router.post("/:interviewId/generate", generateInterviewSummaryController);

module.exports = router;
