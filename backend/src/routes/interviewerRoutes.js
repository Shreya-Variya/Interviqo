const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const {
  getInterviewerDashboardOverviewController,
  getInterviewerDashboardAnalyticsController,
  getInterviewerTodayInterviewsController,
  getInterviewerUpcomingInterviewsController,
  getInterviewerPendingEvaluationsController,
  getInterviewerRecentActivitiesController,
} = require("../controllers/interviewerDashboardController");

const router = express.Router();

/**
 * All endpoints in this router require:
 * 1. Authenticated session (protect)
 * 2. Role of INTERVIEWER (authorize)
 * 3. Associated active company account (requireCompany)
 */
router.use(protect, authorize("INTERVIEWER"), requireCompany);

// GET /api/interviewer/dashboard/overview - Interviewer-scoped overview statistics
router.get("/dashboard/overview", getInterviewerDashboardOverviewController);

// GET /api/interviewer/dashboard/analytics - Interviewer-scoped analytics & trends
router.get("/dashboard/analytics", getInterviewerDashboardAnalyticsController);

// GET /api/interviewer/dashboard/today-interviews - Today's scheduled interviews
router.get("/dashboard/today-interviews", getInterviewerTodayInterviewsController);

// GET /api/interviewer/dashboard/upcoming-interviews - Paginated upcoming interviews
router.get("/dashboard/upcoming-interviews", getInterviewerUpcomingInterviewsController);

// GET /api/interviewer/dashboard/pending-evaluations - Completed rounds pending evaluation
router.get("/dashboard/pending-evaluations", getInterviewerPendingEvaluationsController);

// GET /api/interviewer/dashboard/recent-activities - Recent interview activities stream
router.get("/dashboard/recent-activities", getInterviewerRecentActivitiesController);

module.exports = router;
