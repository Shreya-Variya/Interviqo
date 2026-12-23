const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const validate = require("../middleware/validate");
const {
  scheduleInterviewSchema,
  updateInterviewSchema,
  rescheduleInterviewSchema,
  cancelInterviewSchema,
} = require("../validators/interviewValidator");
const {
  scheduleInterviewController,
  getCompanyInterviewsController,
  getEligibleApplicationsController,
  getInterviewByIdController,
  updateInterviewController,
  rescheduleInterviewController,
  cancelInterviewController,
  getInterviewHistoryController,
  sendInterviewNotificationController,
  sendInterviewReminderController,
  getCompanyInterviewsOverviewController,
  getCompanyInterviewsCalendarController,
} = require("../controllers/interviewController");
const {
  assignInterviewersController,
  removeInterviewerController,
} = require("../controllers/interviewerAvailabilityController");
const {
  generateInterviewSummaryController,
  getInterviewSummaryController,
} = require("../controllers/interviewSummaryController");

const router = express.Router();

/**
 * AI Interview Summary Endpoints (Module E)
 * Accessible to COMPANY_ADMIN, RECRUITER, and assigned INTERVIEWER
 */
router.post(
  "/:interviewId/summary/generate",
  protect,
  authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"),
  requireCompany,
  generateInterviewSummaryController
);

router.get(
  "/:interviewId/summary",
  protect,
  authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"),
  requireCompany,
  getInterviewSummaryController
);

/**
 * All scheduling routes in this router require:
 * 1. Authenticated session (protect)
 * 2. Role of either COMPANY_ADMIN or RECRUITER (authorize)
 * 3. Associated active company account (requireCompany)
 */
router.use(protect, authorize("COMPANY_ADMIN", "RECRUITER"), requireCompany);

// POST /api/interviews - Schedule a new interview
router.post("/", validate(scheduleInterviewSchema), scheduleInterviewController);

// GET /api/interviews - List company interviews with filters, search, and pagination
router.get("/", getCompanyInterviewsController);

// GET /api/interviews/overview - Overview stats and upcoming interviews
router.get("/overview", getCompanyInterviewsOverviewController);

// GET /api/interviews/calendar - Company interviews for calendar view
router.get("/calendar", getCompanyInterviewsCalendarController);

// GET /api/interviews/eligible-applications - Get shortlisted candidates eligible for interview scheduling
router.get("/eligible-applications", getEligibleApplicationsController);

// GET /api/interviews/:interviewId/history - Get interview audit history timeline (placed before :interviewId to avoid route collision)
router.get("/:interviewId/history", getInterviewHistoryController);

// GET /api/interviews/:interviewId - Get interview details
router.get("/:interviewId", getInterviewByIdController);

// PATCH /api/interviews/:interviewId - Update scheduled interview
router.patch("/:interviewId", validate(updateInterviewSchema), updateInterviewController);

// PATCH /api/interviews/:interviewId/reschedule - Reschedule interview date, time, duration & location
router.patch("/:interviewId/reschedule", validate(rescheduleInterviewSchema), rescheduleInterviewController);

// PATCH /api/interviews/:interviewId/cancel - Cancel interview with mandatory reason
router.patch("/:interviewId/cancel", validate(cancelInterviewSchema), cancelInterviewController);

// POST /api/interviews/:interviewId/notifications/send - Send interview notification
router.post("/:interviewId/notifications/send", sendInterviewNotificationController);

// POST /api/interviews/:interviewId/reminders/send - Trigger interview reminder
router.post("/:interviewId/reminders/send", sendInterviewReminderController);

// POST /api/interviews/:interviewId/interviewers - Assign interviewer(s) to scheduled interview
router.post("/:interviewId/interviewers", assignInterviewersController);

// DELETE /api/interviews/:interviewId/interviewers/:interviewerId - Remove interviewer from interview
router.delete("/:interviewId/interviewers/:interviewerId", removeInterviewerController);

module.exports = router;
