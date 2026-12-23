const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const {
  createSubmissionController,
  evaluateSubmissionController,
  getEvaluationBySubmissionIdController,
  listCodingEvaluationsController,
  evaluateCurrentInterviewSessionController,
} = require("../controllers/codingEvaluationController");

const router = express.Router();

/**
 * All coding evaluation routes require:
 * 1. Authentication (protect)
 * 2. Authorized role: COMPANY_ADMIN, RECRUITER, or INTERVIEWER (Candidates strictly prohibited)
 * 3. Associated active company account (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"), requireCompany);

// POST /api/coding-evaluations/submissions - Create a new code submission and run in sandbox
router.post("/submissions", createSubmissionController);

// POST /api/coding-evaluations/:submissionId/evaluate - Run AI evaluation on candidate submission
router.post("/:submissionId/evaluate", evaluateSubmissionController);

// GET /api/coding-evaluations/:submissionId - Retrieve evaluation results and submission metadata
router.get("/:submissionId", getEvaluationBySubmissionIdController);

// GET /api/coding-evaluations - List coding evaluations with filters & pagination
router.get("/", listCodingEvaluationsController);

// POST /api/coding-evaluations/interviews/:interviewId/evaluate-current - Evaluate current interview coding session
router.post("/interviews/:interviewId/evaluate-current", evaluateCurrentInterviewSessionController);

module.exports = router;
