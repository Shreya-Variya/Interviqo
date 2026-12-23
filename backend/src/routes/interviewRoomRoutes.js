const express = require("express");
const { protect } = require("../middleware/auth");
const {
  getRoomAccessController,
  startSessionController,
  endSessionController,
  getSessionStatusController,
  getInterviewMessagesController,
  saveChatMessageController,
  getCodingSessionController,
  updateCodingSessionController,
  runCodeSessionController,
  saveCodeSnapshotController,
  getCodingQuestionsController,
  addCustomQuestionController,
} = require("../controllers/interviewRoomController");
const {
  saveDraftEvaluationController,
  submitEvaluationController,
  getInterviewEvaluationsController,
} = require("../controllers/evaluationController");
const {
  requestRecordingConsentController,
  submitRecordingConsentController,
  revokeRecordingConsentController,
  startRecordingController,
  stopRecordingController,
  pauseRecordingController,
  resumeRecordingController,
  uploadRecordingController,
  getInterviewRecordingsController,
  getSessionAuditController,
} = require("../controllers/interviewRecordingController");
const { uploadRecording } = require("../middleware/uploadRecording");

const router = express.Router();

// Require authenticated session for all room endpoints
router.use(protect);

// Room access validation & metadata
router.get("/:interviewId/access", getRoomAccessController);

// Session lifecycle: start / end
router.post("/:interviewId/start", startSessionController);
router.post("/:interviewId/end", endSessionController);

// Session status & audit events
router.get("/:interviewId/session", getSessionStatusController);

// Real-Time Chat message history & REST persistence fallback
router.get("/:interviewId/messages", getInterviewMessagesController);
router.post("/:interviewId/messages", saveChatMessageController);

// Online Coding Interview Workspace (Module C)
router.get("/:interviewId/coding-session", getCodingSessionController);
router.put("/:interviewId/coding-session", updateCodingSessionController);
router.patch("/:interviewId/coding-session", updateCodingSessionController);
router.post("/:interviewId/coding-session/run", runCodeSessionController);
router.post("/:interviewId/coding-session/snapshot", saveCodeSnapshotController);
router.get("/:interviewId/coding-session/questions", getCodingQuestionsController);
router.post("/:interviewId/coding-session/questions", addCustomQuestionController);

// Interview Evaluation & Feedback (Module D)
router.post("/:interviewId/evaluations", saveDraftEvaluationController);
router.get("/:interviewId/evaluations", getInterviewEvaluationsController);
router.post("/:interviewId/evaluations/submit", submitEvaluationController);

// Interview Recording & Session Management (Module E)
router.get("/:interviewId/sessions", getSessionAuditController);
router.get("/:interviewId/recordings", getInterviewRecordingsController);
router.post("/:interviewId/recording/request-consent", requestRecordingConsentController);
router.post("/:interviewId/recording/consent", submitRecordingConsentController);
router.post("/:interviewId/recording/revoke-consent", revokeRecordingConsentController);
router.post("/:interviewId/recording/start", startRecordingController);
router.post("/:interviewId/recording/pause", pauseRecordingController);
router.post("/:interviewId/recording/resume", resumeRecordingController);
router.post("/:interviewId/recording/stop", stopRecordingController);
router.post(
  "/:interviewId/recording/upload",
  uploadRecording,
  uploadRecordingController
);

module.exports = router;
