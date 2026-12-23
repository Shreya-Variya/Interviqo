const express = require("express");
const { protect } = require("../middleware/auth");
const {
  getRecordingDetailsController,
  getRecordingStreamController,
  downloadRecordingController,
  deleteRecordingController,
} = require("../controllers/interviewRecordingController");

const router = express.Router();

// Require authentication for all recording routes (supports Bearer token, query token, or cookie)
router.use(protect);

// 1. Get recording metadata
router.get("/:recordingId", getRecordingDetailsController);

// 2. Authenticated video playback stream with HTTP 206 Partial Content
router.get("/:recordingId/stream", getRecordingStreamController);

// 3. Authenticated video download attachment
router.get("/:recordingId/download", downloadRecordingController);

// 4. Soft-delete recording (Recruiter / Company Admin / Super Admin)
router.delete("/:recordingId", deleteRecordingController);

module.exports = router;
