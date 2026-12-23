const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const {
  getCandidateDashboardOverviewController,
  getCandidateDashboardAnalyticsController,
  getCandidateDashboardApplicationsController,
  getCandidateDashboardUpcomingInterviewsController,
  getCandidateDashboardRecentActivitiesController,
  getCandidateDashboardProfileCompletionController,
} = require("../controllers/candidateDashboardController");

const router = express.Router();

/**
 * All endpoints in this router require:
 * 1. Authenticated session (protect)
 * 2. Role of CANDIDATE (authorize)
 */
router.use(protect, authorize("CANDIDATE"));

// GET /api/candidate/dashboard/overview - Candidate-scoped overview statistics
router.get("/overview", getCandidateDashboardOverviewController);

// GET /api/candidate/dashboard/analytics - Candidate-scoped analytics & trends
router.get("/analytics", getCandidateDashboardAnalyticsController);

// GET /api/candidate/dashboard/applications - Paginated tracking of candidate applications
router.get("/applications", getCandidateDashboardApplicationsController);

// GET /api/candidate/dashboard/upcoming-interviews - Upcoming interview rounds
router.get("/upcoming-interviews", getCandidateDashboardUpcomingInterviewsController);

// GET /api/candidate/dashboard/recent-activities - Recent activity stream
router.get("/recent-activities", getCandidateDashboardRecentActivitiesController);

// GET /api/candidate/dashboard/profile-completion - Profile completion breakdown
router.get("/profile-completion", getCandidateDashboardProfileCompletionController);

module.exports = router;
