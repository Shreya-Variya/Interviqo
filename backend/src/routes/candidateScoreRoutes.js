const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const {
  listCandidateScoresController,
} = require("../controllers/candidateScoreController");

const router = express.Router();

/**
 * All routes require:
 * 1. Authenticated JWT session (protect)
 * 2. Role of COMPANY_ADMIN or RECRUITER
 * 3. Active company association (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER"), requireCompany);

// GET /api/candidate-scores - List candidate scores with filters and pagination
router.get("/", listCandidateScoresController);

module.exports = router;
