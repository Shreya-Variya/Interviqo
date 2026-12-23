const mongoose = require("mongoose");
const User = require("../models/User");
const Job = require("../models/Job");
const Interview = require("../models/Interview");
const InterviewSession = require("../models/InterviewSession");
const ChatMessage = require("../models/ChatMessage");
const CodingSession = require("../models/CodingSession");
const Company = require("../models/Company");
const config = require("../config/env");
const { getQuestionById, getAllQuestions } = require("../utils/codingQuestionsBank");
const codeExecutionService = require("./codeExecutionService");

/**
 * Build WebRTC ICE Servers list from env configuration
 */
const getIceServers = () => {
  const iceServers = [];

  // STUN Server
  if (config.stunServer) {
    iceServers.push({ urls: config.stunServer });
  } else {
    iceServers.push({ urls: "stun:stun.l.google.com:19302" });
  }

  // TURN Server (Optional production relay)
  if (config.turnServer) {
    const turnConfig = {
      urls: config.turnServer,
    };
    if (config.turnUsername) turnConfig.username = config.turnUsername;
    if (config.turnCredential) turnConfig.credential = config.turnCredential;
    iceServers.push(turnConfig);
  }

  return iceServers;
};

/**
 * Helper to validate MongoDB ObjectId
 */
const assertObjectId = (id, fieldName = "ID") => {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error(`Invalid ${fieldName} format`);
    error.statusCode = 400;
    throw error;
  }
};

/**
 * Validate user access to an interview room and return room metadata
 */
const validateRoomAccess = async ({ interviewId, userId, userRole, userCompanyId }) => {
  assertObjectId(interviewId, "interview ID");

  const interview = await Interview.findById(interviewId)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department location")
    .populate("companyId", "name")
    .populate("interviewers", "firstName lastName email role");

  if (!interview) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  // 1. Status Check: Do not permit cancelled interviews
  if (interview.status === "CANCELLED") {
    const error = new Error(
      `This interview session was cancelled${
        interview.cancellationReason ? `: "${interview.cancellationReason}"` : ""
      }`
    );
    error.statusCode = 400;
    throw error;
  }

  // Do not allow re-entering completed interviews
  if (interview.status === "COMPLETED") {
    const error = new Error("This interview session has already been completed");
    error.statusCode = 400;
    throw error;
  }

  const userIdStr = userId.toString();
  const companyIdStr = interview.companyId?._id ? interview.companyId._id.toString() : interview.companyId?.toString();
  let isHost = false;

  // 2. Multi-Tenant Role & Relationship Verification
  if (userRole === "CANDIDATE") {
    const candidateIdStr = interview.candidateId?._id
      ? interview.candidateId._id.toString()
      : interview.candidateId?.toString();

    if (candidateIdStr !== userIdStr) {
      const error = new Error("Forbidden: You are not the scheduled candidate for this interview");
      error.statusCode = 403;
      throw error;
    }
    isHost = false;
  } else if (userRole === "INTERVIEWER") {
    const assignedIds = (interview.interviewers || []).map((i) =>
      i?._id ? i._id.toString() : i.toString()
    );

    if (!assignedIds.includes(userIdStr)) {
      const error = new Error("Forbidden: You are not assigned to this interview panel");
      error.statusCode = 403;
      throw error;
    }

    if (userCompanyId && userCompanyId.toString() !== companyIdStr) {
      const error = new Error("Forbidden: Multi-tenant access violation");
      error.statusCode = 403;
      throw error;
    }
    isHost = true;
  } else if (userRole === "COMPANY_ADMIN" || userRole === "RECRUITER") {
    if (!userCompanyId || userCompanyId.toString() !== companyIdStr) {
      const error = new Error("Forbidden: You cannot access interview rooms of another company");
      error.statusCode = 403;
      throw error;
    }
    isHost = true;
  } else if (userRole === "SUPER_ADMIN") {
    isHost = true;
  } else {
    const error = new Error("Forbidden: Unauthorized role for interview room");
    error.statusCode = 403;
    throw error;
  }

  // 3. Time Window Validation
  // Allow joining if status is IN_PROGRESS, or within reasonable time window around scheduledAt
  if (interview.status === "SCHEDULED") {
    const scheduledTime = new Date(interview.scheduledAt).getTime();
    const now = Date.now();
    const durationMs = (interview.duration || 45) * 60 * 1000;
    const windowEnd = scheduledTime + durationMs + 24 * 60 * 60 * 1000; // allow up to 24h grace period for delayed sessions

    if (now > windowEnd) {
      const error = new Error(
        "This scheduled interview session has expired. Please contact your hiring team to reschedule."
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // 4. Ensure Room ID exists on Interview document
  const generatedRoomId = `room_${interview._id.toString()}`;
  if (!interview.roomId) {
    interview.roomId = generatedRoomId;
    await interview.save();
  }

  // 5. Ensure InterviewSession document exists
  let session = await InterviewSession.findOne({ interviewId: interview._id });
  if (!session) {
    session = await InterviewSession.create({
      interviewId: interview._id,
      companyId: interview.companyId._id || interview.companyId,
      roomId: interview.roomId,
      status: interview.status === "IN_PROGRESS" ? "IN_PROGRESS" : "WAITING",
      admittedUsers: [],
      activeParticipants: [],
      waitingParticipants: [],
      eventsLog: [
        {
          action: "ROOM_CREATED",
          userId,
          role: userRole,
          name: "System",
          timestamp: new Date(),
          metadata: { scheduledAt: interview.scheduledAt },
        },
      ],
    });
  }

  // 6. Check Admission & Waiting Room requirements
  let canJoinDirectly = false;
  let requiresWaitingRoom = false;

  if (isHost) {
    canJoinDirectly = true;
    requiresWaitingRoom = false;
  } else {
    // For Candidate:
    const isAdmitted = (session.admittedUsers || []).some(
      (admittedId) => admittedId.toString() === userIdStr
    );

    if (isAdmitted) {
      canJoinDirectly = true;
      requiresWaitingRoom = false;
    } else {
      canJoinDirectly = false;
      requiresWaitingRoom = true;
    }
  }

  const iceServers = getIceServers();

  return {
    interview: {
      _id: interview._id,
      roomId: interview.roomId,
      title: interview.title,
      description: interview.description,
      scheduledAt: interview.scheduledAt,
      duration: interview.duration,
      timezone: interview.timezone,
      interviewType: interview.interviewType,
      status: interview.status,
      instructions: interview.instructions,
      job: {
        _id: interview.jobId?._id,
        title: interview.jobId?.title || "Role",
        department: interview.jobId?.department || "General",
        location: interview.jobId?.location || "",
      },
      company: {
        _id: interview.companyId?._id,
        name: interview.companyId?.name || "Company",
      },
      candidate: {
        _id: interview.candidateId?._id,
        firstName: interview.candidateId?.firstName || "",
        lastName: interview.candidateId?.lastName || "",
        email: interview.candidateId?.email || "",
      },
      interviewers: (interview.interviewers || []).map((inv) => ({
        _id: inv._id,
        firstName: inv.firstName || "",
        lastName: inv.lastName || "",
        email: inv.email || "",
      })),
    },
    session: {
      _id: session._id,
      roomId: session.roomId,
      status: session.status,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      admittedUsers: session.admittedUsers,
      activeParticipants: session.activeParticipants,
      waitingParticipants: session.waitingParticipants,
    },
    userRole,
    isHost,
    canJoinDirectly,
    requiresWaitingRoom,
    iceServers,
  };
};

/**
 * Start interview session (Host only: Interviewer / Recruiter / Admin)
 */
const startInterviewSession = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName = "Interviewer",
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can start the interview session");
    error.statusCode = 403;
    throw error;
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (!session) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  if (session.status === "COMPLETED") {
    const error = new Error("Interview session has already been completed");
    error.statusCode = 400;
    throw error;
  }

  const now = new Date();
  session.status = "IN_PROGRESS";
  if (!session.startedAt) session.startedAt = now;
  session.startedBy = new mongoose.Types.ObjectId(userId);

  session.eventsLog.push({
    action: "SESSION_STARTED",
    userId: new mongoose.Types.ObjectId(userId),
    role: userRole,
    name: userName,
    timestamp: now,
  });
  await session.save();

  // Update Interview document status
  const interview = await Interview.findById(interviewId);
  if (interview && interview.status !== "IN_PROGRESS") {
    const prevStatus = interview.status;
    interview.status = "IN_PROGRESS";
    if (!Array.isArray(interview.history)) interview.history = [];
    interview.history.push({
      action: "SESSION_STARTED",
      changedBy: new mongoose.Types.ObjectId(userId),
      changedByName: userName,
      changedAt: now,
      previousDetails: { status: prevStatus },
      updatedDetails: { status: "IN_PROGRESS" },
      note: `Real-time interview room session started by ${userName}`,
    });
    await interview.save();
  }

  return { session, interview };
};

/**
 * End interview session (Host only: Interviewer / Recruiter / Admin)
 */
const endInterviewSession = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName = "Interviewer",
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers or administrators can end the interview session");
    error.statusCode = 403;
    throw error;
  }

  const session = await InterviewSession.findOne({ interviewId });
  if (!session) {
    const error = new Error("Interview session not found");
    error.statusCode = 404;
    throw error;
  }

  const now = new Date();
  session.status = "COMPLETED";
  session.endedAt = now;
  session.endedBy = new mongoose.Types.ObjectId(userId);
  session.activeParticipants = [];
  session.waitingParticipants = [];

  session.eventsLog.push({
    action: "SESSION_ENDED",
    userId: new mongoose.Types.ObjectId(userId),
    role: userRole,
    name: userName,
    timestamp: now,
  });
  await session.save();

  // Update Interview document status
  const interview = await Interview.findById(interviewId);
  if (interview) {
    const prevStatus = interview.status;
    interview.status = "COMPLETED";
    if (!Array.isArray(interview.history)) interview.history = [];
    interview.history.push({
      action: "SESSION_ENDED",
      changedBy: new mongoose.Types.ObjectId(userId),
      changedByName: userName,
      changedAt: now,
      previousDetails: { status: prevStatus },
      updatedDetails: { status: "COMPLETED" },
      note: `Real-time interview room session concluded by ${userName}`,
    });
    await interview.save();
  }

  return { session, interview };
};

/**
 * Retrieve session status and events log
 */
const getSessionStatus = async ({ interviewId, userId, userRole, userCompanyId }) => {
  await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  const session = await InterviewSession.findOne({ interviewId })
    .populate("startedBy", "firstName lastName email")
    .populate("endedBy", "firstName lastName email")
    .populate("admittedUsers", "firstName lastName email role")
    .lean();

  if (!session) {
    const error = new Error("Session records not found");
    error.statusCode = 404;
    throw error;
  }

  return session;
};

/**
 * Retrieve persistent chat messages for an authorized interview
 */
const getInterviewMessages = async ({ interviewId, userId, userRole, userCompanyId, limit = 100 }) => {
  await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  const parsedLimit = Math.min(Math.max(1, Number(limit) || 100), 200);

  const messages = await ChatMessage.find({
    interviewId: new mongoose.Types.ObjectId(interviewId),
  })
    .sort({ createdAt: 1 })
    .limit(parsedLimit)
    .lean();

  return messages;
};

/**
 * Persist a validated chat message against an interview
 */
const saveChatMessage = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName = "User",
  message,
  clientMessageId = null,
}) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  // Message content validation
  if (!message || typeof message !== "string") {
    const error = new Error("Message content is required");
    error.statusCode = 400;
    throw error;
  }

  const trimmedMessage = message.trim();
  if (trimmedMessage.length === 0) {
    const error = new Error("Message cannot be empty or whitespace only");
    error.statusCode = 400;
    throw error;
  }

  if (trimmedMessage.length > 2000) {
    const error = new Error("Message exceeds the maximum limit of 2000 characters");
    error.statusCode = 400;
    throw error;
  }

  // Idempotency check with clientMessageId
  if (clientMessageId) {
    const existingMessage = await ChatMessage.findOne({
      interviewId: new mongoose.Types.ObjectId(interviewId),
      clientMessageId: clientMessageId.trim(),
    }).lean();

    if (existingMessage) {
      return existingMessage;
    }
  }

  const companyId = roomData.interview.company._id || userCompanyId;

  const chatMessage = await ChatMessage.create({
    interviewId: new mongoose.Types.ObjectId(interviewId),
    companyId: new mongoose.Types.ObjectId(companyId),
    senderId: new mongoose.Types.ObjectId(userId),
    senderName: userName,
    senderRole: userRole,
    message: trimmedMessage,
    clientMessageId: clientMessageId ? clientMessageId.trim() : null,
  });

  return chatMessage.toObject ? chatMessage.toObject() : chatMessage;
};

/**
 * Get or initialize the coding workspace session for an interview
 */
const getCodingSession = async ({ interviewId, userId, userRole, userCompanyId }) => {
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  const interview = roomData.interview;
  let session = await CodingSession.findOne({ interviewId: new mongoose.Types.ObjectId(interviewId) });

  let activeQuestion = (session?.customQuestions || []).find(
    (q) => q.id === session?.activeQuestionId || q._id?.toString() === session?.activeQuestionId?.toString()
  );
  if (!activeQuestion) {
    activeQuestion = getQuestionById(session?.activeQuestionId || "two-sum");
  }

  if (!session) {
    const candidateId = interview.candidateId?._id || interview.candidateId;
    const companyId = interview.companyId?._id || interview.companyId || userCompanyId;
    const assignedInterviewers = (interview.interviewers || []).map((i) => i?._id || i);

    session = await CodingSession.create({
      interviewId: new mongoose.Types.ObjectId(interviewId),
      companyId: new mongoose.Types.ObjectId(companyId),
      candidateId: new mongoose.Types.ObjectId(candidateId),
      assignedInterviewers,
      language: "javascript",
      code: activeQuestion.starterCode.javascript,
      version: 1,
      activeQuestionId: activeQuestion.id,
      customInput: "",
      lastEditedBy: {
        userId: new mongoose.Types.ObjectId(userId),
        name: roomData.isHost ? "Interviewer" : "Candidate",
        role: userRole,
        editedAt: new Date(),
      },
    });
  }

  const customQuestions = session?.customQuestions || [];
  const allQuestions = [...getAllQuestions(), ...customQuestions];

  return {
    session: session.toObject ? session.toObject() : session,
    activeQuestion,
    allQuestions,
    isHost: roomData.isHost,
  };
};

/**
 * Update coding session workspace (code, language, active question, custom input)
 */
const updateCodingSession = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName,
  code,
  language,
  activeQuestionId,
  customInput,
}) => {
  await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  const validLanguages = ["javascript", "python", "java", "cpp"];
  if (language && !validLanguages.includes(language.toLowerCase())) {
    const error = new Error(`Invalid language: '${language}'. Supported: ${validLanguages.join(", ")}`);
    error.statusCode = 400;
    throw error;
  }

  if (code !== undefined && code !== null) {
    if (typeof code !== "string") {
      const error = new Error("Code must be a string");
      error.statusCode = 400;
      throw error;
    }
    if (code.length > 50000) {
      const error = new Error("Code exceeds maximum limit of 50,000 characters");
      error.statusCode = 400;
      throw error;
    }
  }

  const updateFields = {
    $inc: { version: 1 },
    $set: {
      lastEditedBy: {
        userId: new mongoose.Types.ObjectId(userId),
        name: userName || "User",
        role: userRole,
        editedAt: new Date(),
      },
    },
  };

  if (code !== undefined && code !== null) updateFields.$set.code = code;
  if (language) updateFields.$set.language = language.toLowerCase();
  if (activeQuestionId) updateFields.$set.activeQuestionId = activeQuestionId;
  if (customInput !== undefined && customInput !== null) updateFields.$set.customInput = customInput;

  const session = await CodingSession.findOneAndUpdate(
    { interviewId: new mongoose.Types.ObjectId(interviewId) },
    updateFields,
    { new: true, upsert: true }
  );

  return session.toObject ? session.toObject() : session;
};

/**
 * Execute coding session against test cases or custom input in isolated sandbox
 */
const runCodeSession = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName,
  code,
  language,
  customInput,
  runType = "testcases",
}) => {
  await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!code || typeof code !== "string" || !code.trim()) {
    const error = new Error("Code cannot be empty");
    error.statusCode = 400;
    throw error;
  }

  const validLanguages = ["javascript", "python", "java", "cpp"];
  const lang = (language || "javascript").toLowerCase();
  if (!validLanguages.includes(lang)) {
    const error = new Error(`Invalid language: '${language}'. Supported: ${validLanguages.join(", ")}`);
    error.statusCode = 400;
    throw error;
  }

  const session = await CodingSession.findOne({ interviewId: new mongoose.Types.ObjectId(interviewId) });
  let activeQuestion = (session?.customQuestions || []).find(
    (q) => q.id === session?.activeQuestionId || q._id?.toString() === session?.activeQuestionId?.toString()
  );
  if (!activeQuestion) {
    activeQuestion = getQuestionById(session?.activeQuestionId || "two-sum");
  }

  let executionResult;

  if (runType === "custom" || (customInput && runType !== "testcases")) {
    const single = await codeExecutionService.executeSingleRun({
      code,
      language: lang,
      stdin: customInput || "",
    });

    executionResult = {
      status: single.status === "SUCCESS" ? "PASSED" : "FAILED",
      passedCount: single.status === "SUCCESS" ? 1 : 0,
      totalCount: 1,
      testCaseResults: [
        {
          testCaseIndex: 0,
          passed: single.status === "SUCCESS",
          input: customInput || "",
          expectedOutput: "(Custom Run)",
          actualOutput: single.stdout,
          error: single.stderr,
          executionTimeMs: single.executionTimeMs,
        },
      ],
      stdout: single.stdout,
      stderr: single.stderr,
      executionTimeMs: single.executionTimeMs,
      memoryKb: single.memoryKb,
    };
  } else {
    // Run against predefined test cases
    executionResult = await codeExecutionService.executeBatchTestCases({
      code,
      language: lang,
      testCases: activeQuestion.testCases,
    });
  }

  // Record into execution history
  const historyEntry = {
    executedBy: {
      userId: new mongoose.Types.ObjectId(userId),
      name: userName || "Participant",
      role: userRole,
    },
    language: lang,
    status: executionResult.status,
    passedCount: executionResult.passedCount,
    totalCount: executionResult.totalCount,
    testCaseResults: executionResult.testCaseResults,
    stdout: executionResult.stdout,
    stderr: executionResult.stderr,
    executionTimeMs: executionResult.executionTimeMs,
    memoryKb: executionResult.memoryKb,
    executedAt: new Date(),
  };

  await CodingSession.findOneAndUpdate(
    { interviewId: new mongoose.Types.ObjectId(interviewId) },
    {
      $set: {
        code,
        language: lang,
        customInput: customInput || "",
        lastEditedBy: {
          userId: new mongoose.Types.ObjectId(userId),
          name: userName || "Participant",
          role: userRole,
          editedAt: new Date(),
        },
      },
      $push: {
        executionHistory: {
          $each: [historyEntry],
          $slice: -20, // Keep last 20 execution runs
        },
      },
    },
    { new: true, upsert: true }
  );

  return {
    ...executionResult,
    executedAt: historyEntry.executedAt,
    executedBy: historyEntry.executedBy,
  };
};

/**
 * Save snapshot of current code
 */
const saveCodeSnapshot = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName,
  label = "Manual Snapshot",
}) => {
  await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  const session = await CodingSession.findOne({ interviewId: new mongoose.Types.ObjectId(interviewId) });
  if (!session) {
    const error = new Error("Coding session not found");
    error.statusCode = 404;
    throw error;
  }

  const snapshot = {
    code: session.code,
    language: session.language,
    label: label.trim() || "Snapshot",
    savedBy: {
      userId: new mongoose.Types.ObjectId(userId),
      name: userName || "Participant",
      role: userRole,
    },
    savedAt: new Date(),
  };

  const updated = await CodingSession.findOneAndUpdate(
    { interviewId: new mongoose.Types.ObjectId(interviewId) },
    { $push: { snapshots: snapshot } },
    { new: true }
  );

  return updated.toObject ? updated.toObject() : updated;
};

/**
 * Add custom coding question created by interviewer
 */
const addCustomQuestion = async ({
  interviewId,
  userId,
  userRole,
  userCompanyId,
  userName = "Interviewer",
  questionData,
}) => {
  assertObjectId(interviewId, "Interview ID");
  const roomData = await validateRoomAccess({
    interviewId,
    userId,
    userRole,
    userCompanyId,
  });

  if (!roomData.isHost) {
    const error = new Error("Forbidden: Only interviewers and administrators can add custom questions");
    error.statusCode = 403;
    throw error;
  }

  if (!questionData || !questionData.title?.trim() || !questionData.description?.trim()) {
    const error = new Error("Question title and description are required");
    error.statusCode = 400;
    throw error;
  }

  let session = await CodingSession.findOne({ interviewId: new mongoose.Types.ObjectId(interviewId) });
  if (!session) {
    await getCodingSession({ interviewId, userId, userRole, userCompanyId });
    session = await CodingSession.findOne({ interviewId: new mongoose.Types.ObjectId(interviewId) });
  }

  if (!session) {
    const error = new Error("Failed to initialize coding workspace for this interview");
    error.statusCode = 500;
    throw error;
  }

  const qId = "custom-" + Date.now();
  const title = questionData.title.trim();
  const description = questionData.description.trim();

  const starterCode = {
    javascript:
      questionData.starterCode?.javascript?.trim() ||
      `// Problem: ${title}\nfunction solution() {\n  // Write your code here\n  return true;\n}\n\nconsole.log(solution());\n`,
    python:
      questionData.starterCode?.python?.trim() ||
      `# Problem: ${title}\ndef solution():\n    # Write your code here\n    return True\n\nprint(solution())\n`,
    java:
      questionData.starterCode?.java?.trim() ||
      `// Problem: ${title}\npublic class Solution {\n    public static void main(String[] args) {\n        System.out.println("Solution");\n    }\n}\n`,
    cpp:
      questionData.starterCode?.cpp?.trim() ||
      `// Problem: ${title}\n#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Solution" << endl;\n    return 0;\n}\n`,
  };

  const newQuestion = {
    id: qId,
    title,
    difficulty: questionData.difficulty || "Medium",
    category: questionData.category?.trim() || "Custom",
    description,
    constraints: Array.isArray(questionData.constraints) ? questionData.constraints : [],
    examples: Array.isArray(questionData.examples) ? questionData.examples : [],
    starterCode,
    testCases: Array.isArray(questionData.testCases) ? questionData.testCases : [],
    testCasesCount: Array.isArray(questionData.testCases) ? questionData.testCases.length : 0,
    createdBy: {
      userId: new mongoose.Types.ObjectId(userId),
      name: userName,
      role: userRole,
    },
    createdAt: new Date(),
  };

  session.customQuestions.push(newQuestion);
  session.activeQuestionId = qId;
  const currentLang = session.language || "javascript";
  session.code = starterCode[currentLang] || starterCode.javascript;
  await session.save();

  const customQuestions = (session.customQuestions || []).map((q) => (q.toObject ? q.toObject() : q));
  const allQuestions = [...getAllQuestions(), ...customQuestions];

  return {
    question: newQuestion,
    allQuestions,
    activeQuestion: newQuestion,
    starterCode: session.code,
  };
};

module.exports = {
  getIceServers,
  validateRoomAccess,
  startInterviewSession,
  endInterviewSession,
  getSessionStatus,
  getInterviewMessages,
  saveChatMessage,
  getCodingSession,
  updateCodingSession,
  runCodeSession,
  saveCodeSnapshot,
  addCustomQuestion,
  getAllQuestions,
  getQuestionById,
};
