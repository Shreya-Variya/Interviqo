const express = require("express");
const { protect } = require("../middleware/auth");
const {
  saveDraftEvaluationController,
  submitEvaluationController,
  getInterviewEvaluationsController,
  getEvaluationByIdController,
  patchEvaluationController,
  getApplicationEvaluationSummaryController,
} = require("../controllers/evaluationController");

const router = express.Router();

// All evaluation routes require authenticated user
router.use(protect);

// Interview evaluation endpoints
router.post("/interviews/:interviewId", saveDraftEvaluationController);
router.post("/interviews/:interviewId/submit", submitEvaluationController);
router.get("/interviews/:interviewId", getInterviewEvaluationsController);

// Application evaluation summary endpoint
router.get("/applications/:applicationId/summary", getApplicationEvaluationSummaryController);

// Individual evaluation endpoints
router.get("/:evaluationId", getEvaluationByIdController);
router.patch("/:evaluationId", patchEvaluationController);
router.post("/:evaluationId/submit", submitEvaluationController);

module.exports = router;
