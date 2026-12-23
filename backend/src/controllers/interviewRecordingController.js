const interviewRecordingService = require("../services/interviewRecordingService");

/**
 * Host requests recording consent from room participants
 */
const requestRecordingConsentController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const result = await interviewRecordingService.requestRecordingConsent({
      interviewId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
    });

    res.status(200).json({
      success: true,
      message: "Recording consent requested successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Participant submits consent response (granted or declined)
 */
const submitRecordingConsentController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { consentGiven, note } = req.body;

    const result = await interviewRecordingService.submitRecordingConsent({
      interviewId,
      userId: req.user._id,
      userRole: req.user.role,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      consentGiven: Boolean(consentGiven),
      note: note || "",
    });

    res.status(200).json({
      success: true,
      message: consentGiven ? "Recording consent granted" : "Recording consent declined",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Participant revokes consent mid-session
 */
const revokeRecordingConsentController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { reason } = req.body;

    const result = await interviewRecordingService.revokeRecordingConsent({
      interviewId,
      userId: req.user._id,
      userRole: req.user.role,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      reason: reason || "Consent revoked by participant",
    });

    res.status(200).json({
      success: true,
      message: "Recording consent revoked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host starts recording session (validates explicit consent)
 */
const startRecordingController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { metadata } = req.body;

    const result = await interviewRecordingService.startRecordingSession({
      interviewId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      metadata: metadata || {},
    });

    res.status(200).json({
      success: true,
      message: result.message,
      data: result.recording,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host stops recording session
 */
const stopRecordingController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { recordingId, reason } = req.body;

    const result = await interviewRecordingService.stopRecordingSession({
      interviewId,
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
      reason: reason || "Stopped by host",
    });

    res.status(200).json({
      success: true,
      message: result.message,
      data: result.recording,
      durationSeconds: result.durationSeconds,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host pauses recording session
 */
const pauseRecordingController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { recordingId } = req.body;

    const result = await interviewRecordingService.pauseRecordingSession({
      interviewId,
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
    });

    res.status(200).json({
      success: true,
      message: result.message,
      data: result.recording,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Host resumes recording session
 */
const resumeRecordingController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { recordingId } = req.body;

    const result = await interviewRecordingService.resumeRecordingSession({
      interviewId,
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
    });

    res.status(200).json({
      success: true,
      message: result.message,
      data: result.recording,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Upload recording file (WebM / MP4 multipart blob)
 */
const uploadRecordingController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { recordingId, durationSeconds } = req.body;

    const result = await interviewRecordingService.uploadRecordingFile({
      interviewId,
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      file: req.file,
      durationSeconds,
      userName: `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email,
    });

    res.status(201).json({
      success: true,
      message: result.message,
      data: result.recording,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * List all recordings for an interview (Candidate strictly blocked)
 */
const getInterviewRecordingsController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;

    const recordings = await interviewRecordingService.getInterviewRecordings({
      interviewId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
    });

    res.status(200).json({
      success: true,
      count: recordings.length,
      data: recordings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Stream recording with HTTP 206 Partial Content (Candidate strictly blocked)
 */
const getRecordingStreamController = async (req, res, next) => {
  try {
    const { recordingId } = req.params;
    const rangeHeader = req.headers.range;

    const { statusCode, headers, stream } = await interviewRecordingService.getRecordingStream({
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
      rangeHeader,
    });

    res.status(statusCode);
    res.set(headers);
    stream.pipe(res);
  } catch (error) {
    if (error.statusCode === 416 && error.headers) {
      res.status(416);
      res.set(error.headers);
      return res.end();
    }
    next(error);
  }
};

/**
 * Download recording media file (Candidate strictly blocked)
 */
const downloadRecordingController = async (req, res, next) => {
  try {
    const { recordingId } = req.params;

    const { headers, stream } = await interviewRecordingService.getRecordingDownloadStream({
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
    });

    res.status(200);
    res.set(headers);
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
};

/**
 * Get individual recording metadata
 */
const getRecordingDetailsController = async (req, res, next) => {
  try {
    const { recordingId } = req.params;
    const Recording = require("../models/Recording");

    if (req.user.role === "CANDIDATE") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Candidates are not authorized to view interview recordings",
      });
    }

    const recording = await Recording.findById(recordingId)
      .populate("interviewId", "title scheduledAt status candidateId")
      .populate("hostId", "firstName lastName email");

    if (!recording || recording.isDeleted) {
      return res.status(404).json({
        success: false,
        message: "Recording not found",
      });
    }

    res.status(200).json({
      success: true,
      data: recording,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Soft delete recording (Recruiter / Company Admin / Super Admin)
 */
const deleteRecordingController = async (req, res, next) => {
  try {
    const { recordingId } = req.params;

    const result = await interviewRecordingService.deleteRecording({
      recordingId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
    });

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Session Audit & Full Lifecycle History
 */
const getSessionAuditController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;

    const auditData = await interviewRecordingService.getInterviewSessionAudit({
      interviewId,
      userId: req.user._id,
      userRole: req.user.role,
      userCompanyId: req.user.companyId,
    });

    res.status(200).json({
      success: true,
      data: auditData,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  requestRecordingConsentController,
  submitRecordingConsentController,
  revokeRecordingConsentController,
  startRecordingController,
  stopRecordingController,
  pauseRecordingController,
  resumeRecordingController,
  uploadRecordingController,
  getInterviewRecordingsController,
  getRecordingStreamController,
  downloadRecordingController,
  getRecordingDetailsController,
  deleteRecordingController,
  getSessionAuditController,
};
