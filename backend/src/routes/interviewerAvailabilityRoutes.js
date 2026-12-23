const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");
const {
  listAvailableInterviewersController,
  checkInterviewerAvailabilityController,
  getInterviewerScheduleController,
} = require("../controllers/interviewerAvailabilityController");
const {
  getInterviewerInterviewsController,
} = require("../controllers/interviewController");

const router = express.Router();

// Base protection: All routes require authentication and an active company association
router.use(protect, requireCompany);

// GET /api/interviewers/my-interviews - Assigned interviews for logged-in interviewer
router.get(
  "/my-interviews",
  authorize("INTERVIEWER"),
  getInterviewerInterviewsController
);

// GET /api/interviewers/my-schedule - Alias for logged-in interviewer schedule
router.get(
  "/my-schedule",
  authorize("INTERVIEWER"),
  getInterviewerInterviewsController
);

// GET /api/interviewers/available - List available interviewers with conflict status for a requested slot
router.get(
  "/available",
  authorize("COMPANY_ADMIN", "RECRUITER"),
  listAvailableInterviewersController
);

// GET /api/interviewers/:interviewerId/availability - Check single interviewer availability
router.get(
  "/:interviewerId/availability",
  authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"),
  checkInterviewerAvailabilityController
);

// GET /api/interviewers/:interviewerId/schedule - Get interviewer's assigned interview schedule
router.get(
  "/:interviewerId/schedule",
  authorize("COMPANY_ADMIN", "RECRUITER", "INTERVIEWER"),
  getInterviewerScheduleController
);

module.exports = router;
