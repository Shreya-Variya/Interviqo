const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Interview = require("../models/Interview");
const InterviewSession = require("../models/InterviewSession");
const Recording = require("../models/Recording");
const User = require("../models/User");
const { validateRoomAccess } = require("./interviewRoomService");
const { recordingsDirectory } = require("../middleware/uploadRecording");

// In-memory tracking of recording consent state per interview:
// interviewId -> Map(userId => { userId, name, role, status: "GIVEN" | "DECLINED" | "REVOKED", respondedAt, note })
const consentStateStore = new Map();

/**
 * Helper to ensure interviewId is a valid ObjectId
 */
function assertObjectId(id, fieldName = "ID") {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error(`Invalid ${fieldName} format`);
    error.statusCode = 400;
    throw error;
  }
}

/**
 * Validate that caller is not a candidate when accessing recordings
 */
function assertRecordingAccessAllowed(userRole) {
  if (userRole === "CANDIDATE") {
    const error = new Error("Forbidden: Candidates are not authorized to view or access interview recordings");
    error.statusCode = 403;
    throw error;
  }
}

/**
 * Validate company isolation and interview assignment
 */
async function validateRecordingAuthorization({ interview, recording, userId, userRole, userCompanyId }) {
  assertRecordingAccessAllowed(userRole);

  if (userRole === "SUPER_ADMIN") return true;

  // Host who recorded this session is authorized
  if (recording?.hostId && recording.hostId.toString() === userId.toString()) {
    return true;
  }

  const interviewCompanyId = interview?.companyId?._id
    ? interview.companyId._id.toString()
    : interview?.companyId?.toString();
  const userCompanyIdStr = userCompanyId ? userCompanyId.toString() : null;

  if (userRole === "COMPANY_ADMIN" || userRole === "RECRUITER") {
    if (interviewCompanyId && userCompanyIdStr && interviewCompanyId !== userCompanyIdStr) {
      const error = new Error("Forbidden: You do not have permission to access recordings for another company");
      error.statusCode = 403;
      throw error;
    }
    return true;
  }

  if (userRole === "INTERVIEWER") {
    const assignedIds = (interview?.interviewers || []).map((inv) =>
      inv?._id ? inv._id.toString() : inv.toString()
    );
    if (!assignedIds.includes(userId.toString()) && recording?.hostId?.toString() !== userId.toString()) {
      const error = new Error("Forbidden: You are not assigned to this interview panel");
      error.statusCode = 403;
      throw error;
    }
    return true;
  }

  const error = new Error("Forbidden: Unauthorized recording access");
  error.statusCode = 403;
  throw error;
}

/**
 * 1. Request Recording Consent (Host only)
 */
const requestRecordingConsent = async ({ interviewId, userId, userRole, userCompanyId, userName = "Host" }) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can request recording consent");
    error.statusCode = 403;
    throw error;
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (!session) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  // Record event in session audit log
  session.eventsLog.push({
    action: "RECORDING_REQUESTED",
    userId: new mongoose.Types.ObjectId(userId),
    role: userRole,
    name: userName,
    timestamp: new Date(),
    metadata: { hostId: userId },
  });
  await session.save();

  // Initialize consent store for this interview if needed
  if (!consentStateStore.has(interviewId.toString())) {
    consentStateStore.set(interviewId.toString(), new Map());
  }
  const consentMap = consentStateStore.get(interviewId.toString());

  // Host automatically consents
  consentMap.set(userId.toString(), {
    userId: userId.toString(),
    name: userName,
    role: userRole,
    status: "GIVEN",
    respondedAt: new Date(),
    note: "Host initiated recording consent",
  });

  return {
    interviewId,
    hostId: userId,
    requestedAt: new Date(),
    currentConsents: Array.from(consentMap.values()),
  };
};

/**
 * 2. Submit Participant Recording Consent (Candidate or Interviewer)
 */
const submitRecordingConsent = async ({
  interviewId,
  userId,
  userRole,
  userName = "Participant",
  consentGiven = true,
  note = "",
}) => {
  assertObjectId(interviewId, "Interview ID");
  assertObjectId(userId, "User ID");

  const interview = await Interview.findById(interviewId);
  if (!interview) {
    const error = new Error("Interview not found");
    error.statusCode = 404;
    throw error;
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (!session) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  const consentStatus = consentGiven ? "GIVEN" : "DECLINED";

  // Persist consent event in session eventsLog
  session.eventsLog.push({
    action: consentGiven ? "RECORDING_CONSENT_GIVEN" : "RECORDING_CONSENT_DECLINED",
    userId: new mongoose.Types.ObjectId(userId),
    role: userRole,
    name: userName,
    timestamp: new Date(),
    metadata: { consentGiven, note },
  });
  await session.save();

  // Update in-memory consent store
  const key = interviewId.toString();
  if (!consentStateStore.has(key)) {
    consentStateStore.set(key, new Map());
  }
  const consentMap = consentStateStore.get(key);
  consentMap.set(userId.toString(), {
    userId: userId.toString(),
    name: userName,
    role: userRole,
    status: consentStatus,
    respondedAt: new Date(),
    note,
  });

  // Check whether all required participants have consented:
  // Explicit rule: Candidate consent is mandatory.
  const candidateIdStr = interview.candidateId?._id
    ? interview.candidateId._id.toString()
    : interview.candidateId?.toString();

  const candidateConsent = consentMap.get(candidateIdStr);
  const candidateConsented = candidateConsent && candidateConsent.status === "GIVEN";

  // Check if any participant explicitly declined
  let anyDeclined = false;
  for (const entry of consentMap.values()) {
    if (entry.status === "DECLINED" || entry.status === "REVOKED") {
      anyDeclined = true;
      break;
    }
  }

  const allConsented = candidateConsented && !anyDeclined;

  return {
    interviewId,
    participantId: userId,
    name: userName,
    role: userRole,
    status: consentStatus,
    candidateConsented: !!candidateConsented,
    allConsented,
    consentLog: Array.from(consentMap.values()),
  };
};

/**
 * 3. Revoke Participant Recording Consent mid-session
 */
const revokeRecordingConsent = async ({
  interviewId,
  userId,
  userRole,
  userName = "Participant",
  reason = "Consent revoked by participant",
}) => {
  assertObjectId(interviewId, "Interview ID");

  const session = await InterviewSession.findOne({ interviewId });
  if (!session) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  session.eventsLog.push({
    action: "RECORDING_CONSENT_REVOKED",
    userId: new mongoose.Types.ObjectId(userId),
    role: userRole,
    name: userName,
    timestamp: new Date(),
    metadata: { reason },
  });
  await session.save();

  const key = interviewId.toString();
  if (consentStateStore.has(key)) {
    const consentMap = consentStateStore.get(key);
    consentMap.set(userId.toString(), {
      userId: userId.toString(),
      name: userName,
      role: userRole,
      status: "REVOKED",
      respondedAt: new Date(),
      note: reason,
    });
  }

  // If a recording is currently active for this interview, halt it immediately!
  const activeRecording = await Recording.findOne({
    interviewId,
    status: "RECORDING",
    isDeleted: false,
  });

  let recordingStopped = false;
  if (activeRecording) {
    activeRecording.status = "PROCESSING";
    activeRecording.endedAt = new Date();
    activeRecording.durationSeconds = Math.max(
      0,
      Math.round((activeRecording.endedAt - activeRecording.startedAt) / 1000)
    );
    activeRecording.consentLog.push({
      userId: new mongoose.Types.ObjectId(userId),
      name: userName,
      role: userRole,
      status: "REVOKED",
      respondedAt: new Date(),
      note: reason,
    });
    await activeRecording.save();
    recordingStopped = true;

    session.eventsLog.push({
      action: "RECORDING_STOPPED",
      userId: new mongoose.Types.ObjectId(userId),
      role: userRole,
      name: userName,
      timestamp: new Date(),
      metadata: { reason: "Participant revoked recording consent", recordingId: activeRecording._id },
    });
    await session.save();
  }

  return {
    interviewId,
    userId,
    status: "REVOKED",
    recordingStopped,
    activeRecordingId: activeRecording?._id || null,
  };
};

/**
 * 4. Start Recording Session (Host only, strictly validates explicit consent)
 */
const startRecordingSession = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName = "Host",
  metadata = {},
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can start recording");
    error.statusCode = 403;
    throw error;
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (!session) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  if (session.status === "COMPLETED" || session.status === "CANCELLED") {
    const error = new Error(`Cannot record an interview session that is ${session.status.toLowerCase()}`);
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findById(interviewId);
  const candidateId = interview.candidateId?._id || interview.candidateId;

  // Verify explicit consent from Candidate
  const key = interviewId.toString();
  const consentMap = consentStateStore.get(key) || new Map();
  const candidateConsent = consentMap.get(candidateId.toString());

  if (!candidateConsent || candidateConsent.status !== "GIVEN") {
    const error = new Error(
      "Cannot start recording: Explicit consent has not been granted by the candidate"
    );
    error.statusCode = 400;
    throw error;
  }

  // Check if any participant revoked or declined
  for (const entry of consentMap.values()) {
    if (entry.status === "DECLINED" || entry.status === "REVOKED") {
      const error = new Error(
        `Cannot start recording: ${entry.name} (${entry.role}) has declined or revoked recording consent`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // Check if recording already active
  const existingActive = await Recording.findOne({
    interviewId,
    status: "RECORDING",
    isDeleted: false,
  });

  if (existingActive) {
    return {
      message: "Recording is already active for this session",
      recording: existingActive,
    };
  }

  // Build consent log snapshot
  const consentEntries = [];
  for (const entry of consentMap.values()) {
    consentEntries.push({
      userId: new mongoose.Types.ObjectId(entry.userId),
      name: entry.name,
      role: entry.role,
      status: entry.status,
      respondedAt: entry.respondedAt || new Date(),
      note: entry.note || "",
    });
  }

  const timestamp = Date.now();
  const initialStorageKey = `storage/recordings/pending_${interviewId}_${timestamp}.webm`;
  const initialFileName = `interview_${interviewId}_${timestamp}.webm`;

  const recording = await Recording.create({
    interviewId: interview._id,
    sessionId: session._id,
    companyId: interview.companyId._id || interview.companyId,
    candidateId,
    hostId: new mongoose.Types.ObjectId(userId),
    storageKey: initialStorageKey,
    fileName: initialFileName,
    fileSize: 0,
    durationSeconds: 0,
    mimeType: "video/webm",
    status: "RECORDING",
    consentLog: consentEntries,
    startedAt: new Date(),
    metadata,
  });

  // Log in session audit events
  session.eventsLog.push({
    action: "RECORDING_STARTED",
    userId: new mongoose.Types.ObjectId(userId),
    role: userRole,
    name: userName,
    timestamp: new Date(),
    metadata: { recordingId: recording._id },
  });
  await session.save();

  return {
    recording,
    message: "Recording session started successfully",
  };
};

/**
 * 5. Stop Recording Session
 */
const stopRecordingSession = async ({
  interviewId,
  recordingId,
  userId,
  userRole,
  userCompanyId,
  userName = "Host",
  reason = "Stopped by host",
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can stop recording");
    error.statusCode = 403;
    throw error;
  }

  let recording;
  if (recordingId && mongoose.Types.ObjectId.isValid(recordingId)) {
    recording = await Recording.findById(recordingId);
  } else {
    recording = await Recording.findOne({
      interviewId,
      status: "RECORDING",
      isDeleted: false,
    }).sort({ createdAt: -1 });
  }

  if (!recording) {
    const error = new Error("No active recording found for this session");
    error.statusCode = 404;
    throw error;
  }

  const now = new Date();
  recording.endedAt = now;
  recording.durationSeconds = Math.max(
    0,
    Math.round((now - new Date(recording.startedAt)) / 1000)
  );
  recording.status = "PROCESSING";
  await recording.save();

  const session = await InterviewSession.findOne({ interviewId });
  if (session) {
    session.eventsLog.push({
      action: "RECORDING_STOPPED",
      userId: new mongoose.Types.ObjectId(userId),
      role: userRole,
      name: userName,
      timestamp: now,
      metadata: { recordingId: recording._id, reason, durationSeconds: recording.durationSeconds },
    });
    await session.save();
  }

  return {
    recording,
    durationSeconds: recording.durationSeconds,
    message: "Recording stopped and marked for processing",
  };
};

/**
 * 5B. Pause Recording Session
 */
const pauseRecordingSession = async ({
  interviewId,
  recordingId,
  userId,
  userRole,
  userCompanyId,
  userName = "Host",
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can pause recording");
    error.statusCode = 403;
    throw error;
  }

  let recording;
  if (recordingId && mongoose.Types.ObjectId.isValid(recordingId)) {
    recording = await Recording.findById(recordingId);
  } else {
    recording = await Recording.findOne({
      interviewId,
      status: "RECORDING",
      isDeleted: false,
    }).sort({ createdAt: -1 });
  }

  if (recording) {
    recording.status = "PAUSED";
    await recording.save();
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (session) {
    session.eventsLog.push({
      action: "RECORDING_PAUSED",
      userId: new mongoose.Types.ObjectId(userId),
      role: userRole,
      name: userName,
      timestamp: new Date(),
      metadata: { recordingId: recording?._id },
    });
    await session.save();
  }

  return {
    recording,
    message: "Recording paused successfully",
  };
};

/**
 * 5C. Resume Recording Session
 */
const resumeRecordingSession = async ({
  interviewId,
  recordingId,
  userId,
  userRole,
  userCompanyId,
  userName = "Host",
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can resume recording");
    error.statusCode = 403;
    throw error;
  }

  let recording;
  if (recordingId && mongoose.Types.ObjectId.isValid(recordingId)) {
    recording = await Recording.findById(recordingId);
  } else {
    recording = await Recording.findOne({
      interviewId,
      status: "PAUSED",
      isDeleted: false,
    }).sort({ createdAt: -1 });
  }

  if (recording) {
    recording.status = "RECORDING";
    await recording.save();
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (session) {
    session.eventsLog.push({
      action: "RECORDING_RESUMED",
      userId: new mongoose.Types.ObjectId(userId),
      role: userRole,
      name: userName,
      timestamp: new Date(),
      metadata: { recordingId: recording?._id },
    });
    await session.save();
  }

  return {
    recording,
    message: "Recording resumed successfully",
  };
};

/**
 * 6. Upload Recording File (WebM/MP4 recorded blob)
 */
const uploadRecordingFile = async ({
  interviewId,
  recordingId,
  userId,
  userRole,
  userCompanyId,
  file,
  durationSeconds,
  userName = "Host",
}) => {
  assertObjectId(interviewId, "Interview ID");

  if (!file) {
    const error = new Error("Recording video file is required");
    error.statusCode = 400;
    throw error;
  }

  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can upload session recordings");
    error.statusCode = 403;
    throw error;
  }

  const interview = await Interview.findById(interviewId);
  const session = await InterviewSession.findOne({ interviewId });

  let recording;
  if (recordingId && mongoose.Types.ObjectId.isValid(recordingId)) {
    recording = await Recording.findById(recordingId);
  }

  if (!recording) {
    recording = await Recording.findOne({
      interviewId,
      status: { $in: ["RECORDING", "PROCESSING", "COMPLETED"] },
      isDeleted: false,
    }).sort({ createdAt: -1 });
  }

  const computedDuration = Number(durationSeconds) || (recording?.durationSeconds ?? 0);
  const relativeStorageKey = path.relative(path.join(__dirname, "../.."), file.path).replace(/\\/g, "/");

  if (recording) {
    recording.storageKey = relativeStorageKey;
    recording.fileName = file.filename;
    recording.fileSize = file.size;
    recording.mimeType = file.mimetype || "video/webm";
    recording.durationSeconds = computedDuration;
    recording.status = "COMPLETED";
    if (!recording.endedAt) recording.endedAt = new Date();
    await recording.save();
  } else {
    // Create new completed recording record if uploaded directly
    const consentMap = consentStateStore.get(interviewId.toString()) || new Map();
    const consentEntries = [];
    for (const entry of consentMap.values()) {
      consentEntries.push({
        userId: new mongoose.Types.ObjectId(entry.userId),
        name: entry.name,
        role: entry.role,
        status: entry.status,
        respondedAt: entry.respondedAt || new Date(),
        note: entry.note || "",
      });
    }

    recording = await Recording.create({
      interviewId: interview._id,
      sessionId: session?._id || new mongoose.Types.ObjectId(),
      companyId: interview.companyId._id || interview.companyId,
      candidateId: interview.candidateId._id || interview.candidateId,
      hostId: new mongoose.Types.ObjectId(userId),
      storageKey: relativeStorageKey,
      fileName: file.filename,
      fileSize: file.size,
      durationSeconds: computedDuration,
      mimeType: file.mimetype || "video/webm",
      status: "COMPLETED",
      consentLog: consentEntries,
      startedAt: new Date(Date.now() - computedDuration * 1000),
      endedAt: new Date(),
    });
  }

  if (session) {
    session.eventsLog.push({
      action: "RECORDING_UPLOADED",
      userId: new mongoose.Types.ObjectId(userId),
      role: userRole,
      name: userName,
      timestamp: new Date(),
      metadata: {
        recordingId: recording._id,
        fileSize: file.size,
        durationSeconds: computedDuration,
        fileName: file.filename,
      },
    });
    await session.save();
  }

  return {
    recording,
    message: "Interview recording uploaded and processed successfully",
  };
};

/**
 * 7. List Recordings for an Interview (Candidate STRICTLY Blocked)
 */
const getInterviewRecordings = async ({ interviewId, userId, userRole, userCompanyId }) => {
  assertObjectId(interviewId, "Interview ID");
  assertRecordingAccessAllowed(userRole);

  const interview = await Interview.findById(interviewId);
  if (!interview) {
    const error = new Error("Interview not found");
    error.statusCode = 404;
    throw error;
  }

  await validateRecordingAuthorization({
    interview,
    userId,
    userRole,
    userCompanyId,
  });

  const recordings = await Recording.find({
    interviewId,
    isDeleted: false,
  })
    .populate("hostId", "firstName lastName email")
    .sort({ createdAt: -1 });

  return recordings;
};

/**
 * 8. Stream Recording File with HTTP 206 Partial Content (Candidate STRICTLY Blocked)
 */
const getRecordingStream = async ({ recordingId, userId, userRole, userCompanyId, rangeHeader }) => {
  assertObjectId(recordingId, "Recording ID");
  assertRecordingAccessAllowed(userRole);

  const recording = await Recording.findById(recordingId).populate("interviewId");
  if (!recording || recording.isDeleted) {
    const error = new Error("Recording not found or has been deleted");
    error.statusCode = 404;
    throw error;
  }

  const interview = recording.interviewId;
  await validateRecordingAuthorization({
    interview,
    recording,
    userId,
    userRole,
    userCompanyId,
  });

  const absolutePath = path.isAbsolute(recording.storageKey)
    ? recording.storageKey
    : path.join(__dirname, "../..", recording.storageKey);

  if (!fs.existsSync(absolutePath)) {
    const error = new Error("Recording media file is missing or inaccessible on server storage");
    error.statusCode = 404;
    throw error;
  }

  const stat = fs.statSync(absolutePath);
  const fileSize = stat.size;
  const cleanMimeType = (recording.mimeType || "video/webm").split(";")[0].trim();

  // Handle HTTP 206 Partial Content Range Request
  if (rangeHeader && fileSize > 0) {
    const parts = rangeHeader.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize || end >= fileSize) {
      const error = new Error("Requested range not satisfiable");
      error.statusCode = 416;
      error.headers = { "Content-Range": `bytes */${fileSize}` };
      throw error;
    }

    const chunksize = end - start + 1;
    const fileStream = fs.createReadStream(absolutePath, { start, end });

    return {
      statusCode: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize,
        "Content-Type": cleanMimeType,
        "Cache-Control": "no-cache",
      },
      stream: fileStream,
    };
  }

  // Full file streaming fallback (HTTP 200)
  return {
    statusCode: 200,
    headers: {
      "Content-Length": fileSize,
      "Content-Type": cleanMimeType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache",
    },
    stream: fs.createReadStream(absolutePath),
  };
};

/**
 * 9. Download Recording Attachment (Candidate STRICTLY Blocked)
 */
const getRecordingDownloadStream = async ({ recordingId, userId, userRole, userCompanyId }) => {
  assertObjectId(recordingId, "Recording ID");
  assertRecordingAccessAllowed(userRole);

  const recording = await Recording.findById(recordingId).populate("interviewId");
  if (!recording || recording.isDeleted) {
    const error = new Error("Recording not found");
    error.statusCode = 404;
    throw error;
  }

  await validateRecordingAuthorization({
    interview: recording.interviewId,
    recording,
    userId,
    userRole,
    userCompanyId,
  });

  const absolutePath = path.isAbsolute(recording.storageKey)
    ? recording.storageKey
    : path.join(__dirname, "../..", recording.storageKey);

  if (!fs.existsSync(absolutePath)) {
    const error = new Error("Recording file does not exist on storage");
    error.statusCode = 404;
    throw error;
  }

  const stat = fs.statSync(absolutePath);
  const downloadFileName = recording.fileName || `interview_${recording.interviewId._id}_recording.webm`;
  const cleanMimeType = (recording.mimeType || "video/webm").split(";")[0].trim();

  return {
    headers: {
      "Content-Disposition": `attachment; filename="${downloadFileName}"`,
      "Content-Type": cleanMimeType,
      "Content-Length": stat.size,
    },
    stream: fs.createReadStream(absolutePath),
  };
};

/**
 * 10. Soft-Delete Recording (Admin or Recruiter only)
 */
const deleteRecording = async ({ recordingId, userId, userRole, userCompanyId }) => {
  assertObjectId(recordingId, "Recording ID");
  assertRecordingAccessAllowed(userRole);

  const recording = await Recording.findById(recordingId).populate("interviewId");
  if (!recording || recording.isDeleted) {
    const error = new Error("Recording not found");
    error.statusCode = 404;
    throw error;
  }

  await validateRecordingAuthorization({
    interview: recording.interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  // Only Admins or Recruiters can delete recordings
  if (!["SUPER_ADMIN", "COMPANY_ADMIN", "RECRUITER"].includes(userRole)) {
    const error = new Error("Forbidden: Only recruiters or administrators can delete interview recordings");
    error.statusCode = 403;
    throw error;
  }

  recording.isDeleted = true;
  recording.deletedAt = new Date();
  recording.deletedBy = new mongoose.Types.ObjectId(userId);
  recording.status = "DELETED";
  await recording.save();

  return {
    success: true,
    message: "Interview recording deleted successfully",
  };
};

/**
 * 11. Full Session Audit History (Start/End times, Duration, Timeline Events)
 */
const getInterviewSessionAudit = async ({ interviewId, userId, userRole, userCompanyId }) => {
  assertObjectId(interviewId, "Interview ID");

  const interview = await Interview.findById(interviewId)
    .populate("candidateId", "firstName lastName email")
    .populate("interviewers", "firstName lastName email role")
    .populate("jobId", "title department")
    .populate("companyId", "name");

  if (!interview) {
    const error = new Error("Interview not found");
    error.statusCode = 404;
    throw error;
  }

  // Multi-Tenant Isolation
  if (userRole !== "SUPER_ADMIN") {
    const interviewCompanyId = interview.companyId?._id
      ? interview.companyId._id.toString()
      : interview.companyId?.toString();
    const userCompanyIdStr = userCompanyId ? userCompanyId.toString() : null;

    if (userRole === "COMPANY_ADMIN" || userRole === "RECRUITER") {
      if (interviewCompanyId !== userCompanyIdStr) {
        const error = new Error("Forbidden: You do not have permission to view session audit for another company");
        error.statusCode = 403;
        throw error;
      }
    } else if (userRole === "INTERVIEWER") {
      const assignedIds = (interview.interviewers || []).map((i) =>
        i?._id ? i._id.toString() : i.toString()
      );
      if (!assignedIds.includes(userId.toString())) {
        const error = new Error("Forbidden: You are not assigned to this interview");
        error.statusCode = 403;
        throw error;
      }
    } else if (userRole === "CANDIDATE") {
      const candIdStr = interview.candidateId?._id
        ? interview.candidateId._id.toString()
        : interview.candidateId?.toString();
      if (candIdStr !== userId.toString()) {
        const error = new Error("Forbidden: You are not the scheduled candidate for this interview");
        error.statusCode = 403;
        throw error;
      }
    }
  }

  const session = await InterviewSession.findOne({ interviewId })
    .populate("startedBy", "firstName lastName email")
    .populate("endedBy", "firstName lastName email");

  // Candidates do NOT receive recordings list
  let recordings = [];
  if (userRole !== "CANDIDATE") {
    recordings = await Recording.find({
      interviewId,
      isDeleted: false,
    }).sort({ createdAt: -1 });
  }

  return {
    interview: {
      _id: interview._id,
      title: interview.title,
      scheduledAt: interview.scheduledAt,
      duration: interview.duration,
      status: interview.status,
      candidate: interview.candidateId,
      interviewers: interview.interviewers,
      job: interview.jobId,
      company: interview.companyId,
    },
    session: session
      ? {
          _id: session._id,
          roomId: session.roomId,
          status: session.status,
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          startedBy: session.startedBy,
          endedBy: session.endedBy,
          actualDurationSeconds: session.actualDurationSeconds,
          actualDurationMinutes: session.actualDurationMinutes,
          activeParticipantsCount: session.activeParticipants?.length || 0,
          eventsLog: session.eventsLog,
        }
      : null,
    recordings,
  };
};

module.exports = {
  requestRecordingConsent,
  submitRecordingConsent,
  revokeRecordingConsent,
  startRecordingSession,
  stopRecordingSession,
  pauseRecordingSession,
  resumeRecordingSession,
  uploadRecordingFile,
  getInterviewRecordings,
  getRecordingStream,
  getRecordingDownloadStream,
  deleteRecording,
  getInterviewSessionAudit,
};
