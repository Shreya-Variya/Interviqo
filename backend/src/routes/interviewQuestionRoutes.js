const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const {
  generateQuestionsController,
  listQuestionSetsController,
  getQuestionSetController,
  updateQuestionSetController,
  deleteQuestionSetController,
  regenerateQuestionsController,
} = require("../controllers/interviewQuestionController");

const router = express.Router();

/**
 * All routes in this router require:
 * 1. An authenticated session (protect)
 * 2. Role of COMPANY_ADMIN, RECRUITER, or INTERVIEWER (authorize)
 * 3. An associated active company account (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"), requireCompany);

// POST /api/interview-questions/generate - Generate interview questions
router.post("/generate", generateQuestionsController);

// GET /api/interview-questions - List generated question sets with filters & pagination
router.get("/", listQuestionSetsController);

// GET /api/interview-questions/:id - Retrieve specific question set
router.get("/:id", getQuestionSetController);

// PATCH /api/interview-questions/:id - Update question set or individual questions
router.patch("/:id", updateQuestionSetController);

// DELETE /api/interview-questions/:id - Delete question set
router.delete("/:id", deleteQuestionSetController);

// POST /api/interview-questions/:id/regenerate - Regenerate questions for an existing set
router.post("/:id/regenerate", regenerateQuestionsController);

module.exports = router;
