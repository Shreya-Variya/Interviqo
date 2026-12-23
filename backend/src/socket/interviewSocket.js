const { Server } = require("socket.io");
const User = require("../models/User");
const InterviewSession = require("../models/InterviewSession");
const { verifyAccessToken } = require("../utils/token");
const interviewRoomService = require("../services/interviewRoomService");
const interviewRecordingService = require("../services/interviewRecordingService");
const config = require("../config/env");

// In-memory tracking of active rooms and waiting lists for instant real-time synchronization
// Key: roomName ("interview_<interviewId>") -> Map of socketId => participant info
const activeRooms = new Map();
// Key: roomName -> Map of socketId => waiting candidate info
const waitingQueues = new Map();
// Key: roomName -> { socketId, userId, name, role, startedAt }
const roomSharers = new Map();
let ioInstance = null;

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((cookie) => {
    let [name, ...rest] = cookie.split("=");
    name = name?.trim();
    if (!name) return;
    const value = rest.join("=").trim();
    list[name] = decodeURIComponent(value);
  });
  return list;
}

/**
 * Initialize Socket.IO server on top of HTTP server
 */
function initInterviewSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigin,
      methods: ["GET", "POST"],
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 15000,
    transports: ["websocket", "polling"],
  });

  // Authentication Middleware for all Socket connections
  io.use(async (socket, next) => {
    try {
      let token = socket.handshake.auth?.token;
      if (!token && socket.handshake.query?.token) {
        token = socket.handshake.query.token;
      }
      if (!token && socket.handshake.headers?.cookie) {
        const cookies = parseCookies(socket.handshake.headers.cookie);
        token = cookies.accessToken;
      }

      if (!token) {
        return next(new Error("Authentication token required for interview room"));
      }

      let decoded;
      try {
        decoded = verifyAccessToken(token);
      } catch (err) {
        return next(new Error("Invalid or expired session token"));
      }

      if (!decoded || !decoded.userId) {
        return next(new Error("Malformed authentication token"));
      }

      const user = await User.findById(decoded.userId)
        .select("firstName lastName email role companyId isActive")
        .lean();

      if (!user || !user.isActive) {
        return next(new Error("User account is inactive or not found"));
      }

      socket.user = {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        companyId: user.companyId ? user.companyId.toString() : null,
        name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email,
      };

      next();
    } catch (err) {
      console.error("Socket authentication error:", err.message);
      next(new Error("Authentication failed: " + err.message));
    }
  });

  io.on("connection", (socket) => {
    // -------------------------------------------------------------
    // Real-Time Dashboard & Multi-Tenant Room Registration
    // -------------------------------------------------------------
    // Automatically join user-specific room for private notifications & events
    if (socket.user?.id) {
      socket.join(`user_${socket.user.id}`);
    }

    // Automatically join company-specific tenant room and role-within-company rooms
    if (socket.user?.companyId) {
      socket.join(`company_${socket.user.companyId}`);
      if (socket.user.role === "COMPANY_ADMIN") {
        socket.join(`company_admin_${socket.user.companyId}`);
      } else if (socket.user.role === "RECRUITER") {
        socket.join(`recruiter_${socket.user.companyId}`);
      } else if (socket.user.role === "INTERVIEWER") {
        socket.join(`interviewer_${socket.user.companyId}`);
      }
    }

    // Automatically join platform role room (e.g. role_SUPER_ADMIN, role_CANDIDATE)
    if (socket.user?.role) {
      socket.join(`role_${socket.user.role}`);
    }

    // Explicit client subscription handshake for dashboards
    socket.on("dashboard:subscribe", (payload = {}) => {
      socket.emit("dashboard:subscribed", {
        userId: socket.user?.id,
        role: socket.user?.role,
        companyId: socket.user?.companyId,
        rooms: Array.from(socket.rooms),
        timestamp: new Date().toISOString(),
      });
    });

    socket.on("dashboard:ping", () => {
      socket.emit("dashboard:pong", { timestamp: Date.now() });
    });
    // -------------------------------------------------------------
    // 1. Join Room & Waiting Room Logic
    // -------------------------------------------------------------
    socket.on("room:join", async ({ interviewId }) => {
      try {
        if (!interviewId) {
          return socket.emit("room:error", { message: "Interview ID is required" });
        }

        const roomAccess = await interviewRoomService.validateRoomAccess({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
        });

        const roomName = `interview_${interviewId}`;
        const waitingRoomName = `waiting_${interviewId}`;

        if (!activeRooms.has(roomName)) {
          activeRooms.set(roomName, new Map());
        }
        if (!waitingQueues.has(roomName)) {
          waitingQueues.set(roomName, new Map());
        }

        const roomParticipants = activeRooms.get(roomName);
        const waitingCandidates = waitingQueues.get(roomName);

        // Check if candidate needs to wait in waiting room
        if (roomAccess.requiresWaitingRoom) {
          socket.join(waitingRoomName);
          socket.currentInterviewId = interviewId;
          socket.isWaiting = true;

          const waitingInfo = {
            socketId: socket.id,
            userId: socket.user.id,
            name: socket.user.name,
            email: socket.user.email,
            role: socket.user.role,
            requestedAt: new Date(),
          };
          waitingCandidates.set(socket.id, waitingInfo);

          // Update DB session
          await InterviewSession.findOneAndUpdate(
            { interviewId },
            {
              $pull: { waitingParticipants: { userId: socket.user.id } },
            }
          );
          await InterviewSession.findOneAndUpdate(
            { interviewId },
            {
              $push: {
                waitingParticipants: {
                  userId: socket.user.id,
                  socketId: socket.id,
                  role: socket.user.role,
                  name: socket.user.name,
                  requestedAt: new Date(),
                },
                eventsLog: {
                  action: "USER_WAITING",
                  userId: socket.user.id,
                  role: socket.user.role,
                  name: socket.user.name,
                  timestamp: new Date(),
                },
              },
            }
          );

          socket.emit("room:waiting", {
            message: "You are currently in the waiting room. The interviewer will admit you shortly.",
            interview: roomAccess.interview,
            session: roomAccess.session,
            iceServers: roomAccess.iceServers,
          });

          // Notify hosts in active room that a candidate is waiting
          io.to(roomName).emit("room:candidate-waiting", {
            candidate: waitingInfo,
            totalWaiting: waitingCandidates.size,
          });

          return;
        }

        // Host or Admitted Participant: Join Active Video Room
        socket.join(roomName);
        socket.currentInterviewId = interviewId;
        socket.isWaiting = false;

        const participantInfo = {
          socketId: socket.id,
          userId: socket.user.id,
          name: socket.user.name,
          email: socket.user.email,
          role: socket.user.role,
          isHost: roomAccess.isHost,
          joinedAt: new Date(),
          micEnabled: true,
          videoEnabled: true,
        };

        roomParticipants.set(socket.id, participantInfo);

        // Update DB session
        await InterviewSession.findOneAndUpdate(
          { interviewId },
          {
            $pull: {
              activeParticipants: { userId: socket.user.id },
              waitingParticipants: { userId: socket.user.id },
            },
          }
        );
        await InterviewSession.findOneAndUpdate(
          { interviewId },
          {
            $push: {
              activeParticipants: {
                userId: socket.user.id,
                socketId: socket.id,
                role: socket.user.role,
                name: socket.user.name,
                joinedAt: new Date(),
                micEnabled: true,
                videoEnabled: true,
              },
              eventsLog: {
                action: "USER_JOINED",
                userId: socket.user.id,
                role: socket.user.role,
                name: socket.user.name,
                timestamp: new Date(),
              },
            },
          }
        );

        // Notify existing members that this participant joined
        socket.to(roomName).emit("room:participant-joined", {
          participant: participantInfo,
        });

        // Send back room state, other active peers, and waiting list to newly joined member
        const otherParticipants = [];
        for (const [sId, p] of roomParticipants.entries()) {
          if (sId !== socket.id) {
            otherParticipants.push(p);
          }
        }

        const currentWaiting = [];
        for (const [, w] of waitingCandidates.entries()) {
          currentWaiting.push(w);
        }

        socket.emit("room:ready", {
          self: participantInfo,
          participants: otherParticipants,
          waitingCandidates: currentWaiting,
          activeSharer: roomSharers.get(roomName) || null,
          interview: roomAccess.interview,
          session: roomAccess.session,
          iceServers: roomAccess.iceServers,
        });
      } catch (err) {
        console.error("room:join error:", err.message);
        socket.emit("room:error", {
          message: err.message || "Failed to join interview room",
          statusCode: err.statusCode || 500,
        });
      }
    });

    // -------------------------------------------------------------
    // 2. Host Admits Candidate from Waiting Room
    // -------------------------------------------------------------
    socket.on("room:admit-candidate", async ({ interviewId, candidateSocketId, candidateUserId }) => {
      try {
        const roomName = `interview_${interviewId}`;
        const waitingRoomName = `waiting_${interviewId}`;

        // Host verification & Multi-tenant check
        if (socket.user.role === "CANDIDATE") {
          return socket.emit("room:error", { message: "Only interview hosts can admit participants" });
        }

        const hostAccess = await interviewRoomService.validateRoomAccess({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
        });

        if (!hostAccess.isHost) {
          return socket.emit("room:error", {
            message: "Forbidden: You do not have host permissions for this interview session",
          });
        }

        const candidateSocket = io.sockets.sockets.get(candidateSocketId);
        if (!candidateSocket) {
          return socket.emit("room:error", { message: "Candidate is no longer connected" });
        }

        // Record admission in DB
        await InterviewSession.findOneAndUpdate(
          { interviewId },
          {
            $addToSet: { admittedUsers: candidateUserId },
            $pull: { waitingParticipants: { userId: candidateUserId } },
            $push: {
              eventsLog: {
                action: "USER_ADMITTED",
                userId: candidateUserId,
                role: "CANDIDATE",
                name: candidateSocket.user?.name || "Candidate",
                timestamp: new Date(),
                metadata: { admittedBy: socket.user.id },
              },
            },
          }
        );

        // Remove from waiting queue map
        if (waitingQueues.has(roomName)) {
          waitingQueues.get(roomName).delete(candidateSocketId);
        }

        // Move candidate socket into active room
        candidateSocket.leave(waitingRoomName);
        candidateSocket.join(roomName);
        candidateSocket.currentInterviewId = interviewId;
        candidateSocket.isWaiting = false;

        const candidateParticipant = {
          socketId: candidateSocket.id,
          userId: candidateSocket.user.id,
          name: candidateSocket.user.name,
          email: candidateSocket.user.email,
          role: candidateSocket.user.role,
          isHost: false,
          joinedAt: new Date(),
          micEnabled: true,
          videoEnabled: true,
        };

        if (!activeRooms.has(roomName)) {
          activeRooms.set(roomName, new Map());
        }
        activeRooms.get(roomName).set(candidateSocket.id, candidateParticipant);

        // Notify candidate of admission
        const roomAccess = await interviewRoomService.validateRoomAccess({
          interviewId,
          userId: candidateSocket.user.id,
          userRole: candidateSocket.user.role,
          userCompanyId: candidateSocket.user.companyId,
        });

        const activeParticipants = [];
        for (const [sId, p] of activeRooms.get(roomName).entries()) {
          if (sId !== candidateSocket.id) {
            activeParticipants.push(p);
          }
        }

        candidateSocket.emit("room:admitted", {
          self: candidateParticipant,
          participants: activeParticipants,
          activeSharer: roomSharers.get(roomName) || null,
          interview: roomAccess.interview,
          session: roomAccess.session,
          iceServers: roomAccess.iceServers,
        });

        // Notify active room participants of newly admitted candidate
        candidateSocket.to(roomName).emit("room:participant-joined", {
          participant: candidateParticipant,
        });

        // Update waiting list for hosts
        const remainingWaiting = [];
        if (waitingQueues.has(roomName)) {
          for (const [, w] of waitingQueues.get(roomName).entries()) {
            remainingWaiting.push(w);
          }
        }
        io.to(roomName).emit("room:waiting-updated", { waitingCandidates: remainingWaiting });
      } catch (err) {
        console.error("room:admit-candidate error:", err.message);
        socket.emit("room:error", { message: err.message || "Failed to admit candidate" });
      }
    });

    // -------------------------------------------------------------
    // 3. WebRTC Peer-to-Peer Signaling Handshake
    // -------------------------------------------------------------
    socket.on("webrtc:offer", ({ targetSocketId, sdp }) => {
      if (!targetSocketId || !sdp) return;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket && targetSocket.currentInterviewId && targetSocket.currentInterviewId === socket.currentInterviewId) {
        targetSocket.emit("webrtc:offer", {
          senderSocketId: socket.id,
          sdp,
          sender: {
            userId: socket.user.id,
            name: socket.user.name,
            role: socket.user.role,
          },
        });
      }
    });

    socket.on("webrtc:answer", ({ targetSocketId, sdp }) => {
      if (!targetSocketId || !sdp) return;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket && targetSocket.currentInterviewId && targetSocket.currentInterviewId === socket.currentInterviewId) {
        targetSocket.emit("webrtc:answer", {
          senderSocketId: socket.id,
          sdp,
        });
      }
    });

    socket.on("webrtc:ice-candidate", ({ targetSocketId, candidate }) => {
      if (!targetSocketId || !candidate) return;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket && targetSocket.currentInterviewId && targetSocket.currentInterviewId === socket.currentInterviewId) {
        targetSocket.emit("webrtc:ice-candidate", {
          senderSocketId: socket.id,
          candidate,
        });
      }
    });

    // -------------------------------------------------------------
    // 4. Media Controls (Audio Mute / Video Toggle)
    // -------------------------------------------------------------
    socket.on("media:toggle", async ({ interviewId, micEnabled, videoEnabled }) => {
      try {
        const roomName = `interview_${interviewId}`;
        if (!socket.rooms.has(roomName)) return;

        if (activeRooms.has(roomName)) {
          const participant = activeRooms.get(roomName).get(socket.id);
          if (participant) {
            participant.micEnabled = micEnabled;
            participant.videoEnabled = videoEnabled;
          }
        }

        socket.to(roomName).emit("media:peer-toggle", {
          socketId: socket.id,
          userId: socket.user.id,
          micEnabled,
          videoEnabled,
        });
      } catch (err) {
        console.error("media:toggle error:", err.message);
      }
    });

    // -------------------------------------------------------------
    // 5. Session Lifecycle Management
    // -------------------------------------------------------------
    socket.on("session:start", async ({ interviewId }) => {
      try {
        const result = await interviewRoomService.startInterviewSession({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("session:started", {
          startedAt: result.session.startedAt,
          startedBy: {
            userId: socket.user.id,
            name: socket.user.name,
          },
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("session:end", async ({ interviewId }) => {
      try {
        // Automatically stop any active recording when the session is ended by host
        await interviewRecordingService
          .stopRecordingSession({
            interviewId,
            userId: socket.user.id,
            userRole: socket.user.role,
            userCompanyId: socket.user.companyId,
            userName: socket.user.name,
            reason: "Session ended by host",
          })
          .catch(() => {}); // If no recording active, safely ignore

        const result = await interviewRoomService.endInterviewSession({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("session:ended", {
          endedAt: result.session.endedAt,
          endedBy: {
            userId: socket.user.id,
            name: socket.user.name,
          },
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    // -------------------------------------------------------------
    // 6. Real-Time Chat Messaging (Module B)
    // -------------------------------------------------------------
    socket.on("chat:send", async ({ interviewId, message, clientMessageId }) => {
      try {
        if (!interviewId || !message) {
          return socket.emit("chat:error", { message: "Interview ID and message are required" });
        }

        const roomName = `interview_${interviewId}`;
        if (!socket.rooms.has(roomName)) {
          return socket.emit("chat:error", { message: "You are not an admitted participant in this interview room" });
        }

        const savedMessage = await interviewRoomService.saveChatMessage({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
          message,
          clientMessageId,
        });

        // Broadcast to all participants in this interview room
        io.to(roomName).emit("chat:message", { message: savedMessage });
      } catch (err) {
        console.error("chat:send error:", err.message);
        socket.emit("chat:error", { message: err.message || "Failed to deliver message" });
      }
    });

    // -------------------------------------------------------------
    // 7. Screen Sharing Signaling (Module B)
    // -------------------------------------------------------------
    socket.on("screenshare:start", ({ interviewId }) => {
      const roomName = `interview_${interviewId}`;
      if (!socket.rooms.has(roomName)) return;

      const sharerInfo = {
        socketId: socket.id,
        userId: socket.user.id,
        name: socket.user.name,
        role: socket.user.role,
        startedAt: new Date(),
      };
      roomSharers.set(roomName, sharerInfo);
      socket.to(roomName).emit("screenshare:started", { sharer: sharerInfo });
    });

    socket.on("screenshare:stop", ({ interviewId }) => {
      const roomName = `interview_${interviewId}`;
      if (!socket.rooms.has(roomName)) return;

      if (roomSharers.has(roomName)) {
        const currentSharer = roomSharers.get(roomName);
        if (currentSharer?.socketId === socket.id) {
          roomSharers.delete(roomName);
        }
      }
      socket.to(roomName).emit("screenshare:stopped", { sharerSocketId: socket.id });
    });

    // Module B/C: Real-Time View Mode Synchronization (Video Grid vs Online Coding Workspace)
    socket.on("interview:view-mode-change", ({ interviewId, viewMode }) => {
      if (!interviewId || !viewMode) return;
      const roomName = `interview_${interviewId}`;
      if (!socket.rooms.has(roomName)) return;

      io.to(roomName).emit("interview:view-mode-updated", {
        viewMode,
        updatedBy: {
          userId: socket.user.id,
          name: socket.user.name,
          role: socket.user.role,
        },
      });
    });

    // -------------------------------------------------------------
    // 8. Online Coding Workspace Synchronization (Module C)
    // -------------------------------------------------------------
    socket.on("code:change", async ({ interviewId, code, language, version }) => {
      try {
        if (!interviewId) return;
        const roomName = `interview_${interviewId}`;
        if (!socket.rooms.has(roomName)) return;

        // Broadcast to other participants in the room
        socket.to(roomName).emit("code:update", {
          code,
          language,
          version,
          updatedBy: {
            userId: socket.user.id,
            name: socket.user.name,
            role: socket.user.role,
          },
        });

        // Persist change asynchronously to DB
        interviewRoomService
          .updateCodingSession({
            interviewId,
            userId: socket.user.id,
            userRole: socket.user.role,
            userCompanyId: socket.user.companyId,
            userName: socket.user.name,
            code,
            language,
          })
          .catch((e) => console.error("Async code update error:", e.message));
      } catch (err) {
        console.error("code:change error:", err.message);
      }
    });

    socket.on("code:language-change", async ({ interviewId, language, code, starterCode }) => {
      try {
        if (!interviewId || !language) return;
        const roomName = `interview_${interviewId}`;
        if (!socket.rooms.has(roomName)) return;

        io.to(roomName).emit("code:language-updated", {
          language,
          code: code || starterCode,
          starterCode: starterCode || code,
          updatedBy: {
            userId: socket.user.id,
            name: socket.user.name,
            role: socket.user.role,
          },
        });

        await interviewRoomService.updateCodingSession({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
          language,
          ...(code || starterCode ? { code: code || starterCode } : {}),
        });
      } catch (err) {
        console.error("code:language-change error:", err.message);
      }
    });

    socket.on("code:question-change", async ({ interviewId, questionId }) => {
      try {
        if (!interviewId || !questionId) return;
        const roomName = `interview_${interviewId}`;
        if (!socket.rooms.has(roomName)) return;

        if (socket.user.role === "CANDIDATE") {
          return socket.emit("room:error", { message: "Only interview hosts can change the coding question" });
        }

        // Fetch current session to know the active language and include custom questions
        const sessionData = await interviewRoomService.getCodingSession({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
        });

        let question = (sessionData?.session?.customQuestions || []).find(
          (q) => q.id === questionId || q._id?.toString() === questionId
        );
        if (!question) {
          question = interviewRoomService.getQuestionById(questionId);
        }
        if (!question) return;

        const currentLang = sessionData?.session?.language || "javascript";
        const starterCode =
          question.starterCode?.[currentLang] ||
          question.starterCode?.javascript ||
          "// Start coding here\n";

        await interviewRoomService.updateCodingSession({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
          activeQuestionId: questionId,
          code: starterCode,
        });

        io.to(roomName).emit("code:question-updated", {
          activeQuestionId: questionId,
          question,
          starterCode,
          updatedBy: {
            userId: socket.user.id,
            name: socket.user.name,
            role: socket.user.role,
          },
        });
      } catch (err) {
        console.error("code:question-change error:", err.message);
      }
    });

    socket.on("code:add-question", async ({ interviewId, questionData, result }) => {
      try {
        if (!interviewId) return;
        const roomName = `interview_${interviewId}`;
        if (!socket.rooms.has(roomName)) return;

        if (socket.user.role === "CANDIDATE") {
          return socket.emit("room:error", { message: "Only interview hosts can add custom questions" });
        }
        let resData = result;
        if (!resData && questionData) {
          resData = await interviewRoomService.addCustomQuestion({
            interviewId,
            userId: socket.user.id,
            userRole: socket.user.role,
            userCompanyId: socket.user.companyId,
            userName: socket.user.name,
            questionData,
          });
        }

        if (resData) {
          io.to(roomName).emit("code:question-added", {
            question: resData.question,
            allQuestions: resData.allQuestions,
            activeQuestion: resData.activeQuestion,
            starterCode: resData.starterCode,
            addedBy: {
              userId: socket.user.id,
              name: socket.user.name,
              role: socket.user.role,
            },
          });
        }
      } catch (err) {
        console.error("code:add-question error:", err.message);
        socket.emit("room:error", { message: err.message || "Failed to add custom question" });
      }
    });

    socket.on("code:cursor", ({ interviewId, cursor }) => {
      if (!interviewId) return;
      const roomName = `interview_${interviewId}`;
      if (!socket.rooms.has(roomName)) return;

      socket.to(roomName).emit("code:cursor-update", {
        cursor,
        user: {
          userId: socket.user.id,
          name: socket.user.name,
          role: socket.user.role,
        },
      });
    });

    socket.on("code:execution-notify", ({ interviewId, executionData }) => {
      if (!interviewId) return;
      const roomName = `interview_${interviewId}`;
      if (!socket.rooms.has(roomName)) return;

      socket.to(roomName).emit("code:execution-received", {
        executionData,
        executedBy: {
          userId: socket.user.id,
          name: socket.user.name,
          role: socket.user.role,
        },
      });
    });

    // -------------------------------------------------------------
    // 8B. Interview Recording & Explicit Consent (Module E)
    // -------------------------------------------------------------
    socket.on("recording:request-consent", async ({ interviewId }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.requestRecordingConsent({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("recording:consent-requested", {
          hostId: socket.user.id,
          hostName: socket.user.name,
          currentConsents: result.currentConsents,
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("recording:submit-consent", async ({ interviewId, consentGiven, note }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.submitRecordingConsent({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userName: socket.user.name,
          consentGiven: Boolean(consentGiven),
          note,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("recording:consent-updated", result);
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("recording:revoke-consent", async ({ interviewId, reason }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.revokeRecordingConsent({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userName: socket.user.name,
          reason,
        });

        const roomName = `interview_${interviewId}`;
        if (result.recordingStopped) {
          io.to(roomName).emit("recording:stopped", {
            recordingId: result.activeRecordingId,
            reason: "Recording stopped because participant revoked consent",
            revoker: socket.user.name,
          });
        }
        io.to(roomName).emit("recording:consent-updated", {
          participantId: socket.user.id,
          name: socket.user.name,
          role: socket.user.role,
          status: "REVOKED",
          allConsented: false,
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("recording:start", async ({ interviewId, metadata }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.startRecordingSession({
          interviewId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
          metadata,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("recording:started", {
          recordingId: result.recording._id,
          startedAt: result.recording.startedAt,
          hostId: socket.user.id,
          hostName: socket.user.name,
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("recording:stop", async ({ interviewId, recordingId, reason }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.stopRecordingSession({
          interviewId,
          recordingId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
          reason,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("recording:stopped", {
          recordingId: result.recording._id,
          durationSeconds: result.durationSeconds,
          reason,
          stoppedBy: {
            userId: socket.user.id,
            name: socket.user.name,
          },
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("recording:pause", async ({ interviewId, recordingId }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.pauseRecordingSession({
          interviewId,
          recordingId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("recording:paused", {
          recordingId: result.recording?._id || recordingId,
          pausedBy: {
            userId: socket.user.id,
            name: socket.user.name,
          },
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    socket.on("recording:resume", async ({ interviewId, recordingId }) => {
      try {
        if (!interviewId) return;
        const result = await interviewRecordingService.resumeRecordingSession({
          interviewId,
          recordingId,
          userId: socket.user.id,
          userRole: socket.user.role,
          userCompanyId: socket.user.companyId,
          userName: socket.user.name,
        });

        const roomName = `interview_${interviewId}`;
        io.to(roomName).emit("recording:resumed", {
          recordingId: result.recording?._id || recordingId,
          resumedBy: {
            userId: socket.user.id,
            name: socket.user.name,
          },
        });
      } catch (err) {
        socket.emit("room:error", { message: err.message });
      }
    });

    // -------------------------------------------------------------
    // 9. Explicit Leave & Disconnect Handling
    // -------------------------------------------------------------
    const handleParticipantDeparture = async (reason = "left") => {
      const interviewId = socket.currentInterviewId;
      if (!interviewId) return;

      const roomName = `interview_${interviewId}`;

      // Clean up screen sharing if departing socket was active sharer
      if (roomSharers.has(roomName) && roomSharers.get(roomName)?.socketId === socket.id) {
        roomSharers.delete(roomName);
        socket.to(roomName).emit("screenshare:stopped", { sharerSocketId: socket.id });
      }

      // Check if was in waiting queue
      if (waitingQueues.has(roomName) && waitingQueues.get(roomName).has(socket.id)) {
        waitingQueues.get(roomName).delete(socket.id);

        const remainingWaiting = [];
        for (const [, w] of waitingQueues.get(roomName).entries()) {
          remainingWaiting.push(w);
        }
        io.to(roomName).emit("room:waiting-updated", { waitingCandidates: remainingWaiting });

        await InterviewSession.findOneAndUpdate(
          { interviewId },
          {
            $pull: { waitingParticipants: { socketId: socket.id } },
          }
        ).catch(() => {});
      }

      // Check if was in active participants
      if (activeRooms.has(roomName) && activeRooms.get(roomName).has(socket.id)) {
        activeRooms.get(roomName).delete(socket.id);

        socket.to(roomName).emit("room:participant-left", {
          socketId: socket.id,
          userId: socket.user.id,
          name: socket.user.name,
          role: socket.user.role,
          reason,
        });

        await InterviewSession.findOneAndUpdate(
          { interviewId },
          {
            $pull: { activeParticipants: { socketId: socket.id } },
            $push: {
              eventsLog: {
                action: reason === "disconnected" ? "USER_DISCONNECTED" : "USER_LEFT",
                userId: socket.user.id,
                role: socket.user.role,
                name: socket.user.name,
                timestamp: new Date(),
                metadata: { reason },
              },
            },
          }
        ).catch(() => {});

        if (activeRooms.has(roomName) && activeRooms.get(roomName).size === 0) {
          activeRooms.delete(roomName);
        }
      }
    };

    socket.on("room:leave", async () => {
      await handleParticipantDeparture("left");
    });

    socket.on("disconnect", async () => {
      await handleParticipantDeparture("disconnected");
    });
  });

  ioInstance = io;
  return io;
}

function getIO() {
  return ioInstance;
}

function emitNotificationToUser(userId, notification) {
  if (ioInstance && userId) {
    try {
      ioInstance.to(`user_${userId.toString()}`).emit("notification:new", notification);
    } catch (err) {
      console.error("Non-fatal: Failed to emit socket notification:", err.message);
    }
  }
}

/**
 * Emit a targeted event to a specific user's private room
 */
function emitToUser(userId, event, payload = {}) {
  if (ioInstance && userId) {
    try {
      ioInstance.to(`user_${userId.toString()}`).emit(event, payload);
    } catch (err) {
      console.error(`Non-fatal: Failed to emit ${event} to user ${userId}:`, err.message);
    }
  }
}

/**
 * Emit an event to all members within a tenant company
 */
function emitToCompany(companyId, event, payload = {}) {
  if (ioInstance && companyId) {
    try {
      ioInstance.to(`company_${companyId.toString()}`).emit(event, payload);
    } catch (err) {
      console.error(`Non-fatal: Failed to emit ${event} to company ${companyId}:`, err.message);
    }
  }
}

/**
 * Emit a platform-wide event to all connected Super Admins
 */
function emitToSuperAdmins(event, payload = {}) {
  if (ioInstance) {
    try {
      ioInstance.to("role_SUPER_ADMIN").emit(event, payload);
    } catch (err) {
      console.error(`Non-fatal: Failed to emit ${event} to super admins:`, err.message);
    }
  }
}

/**
 * Emit an event to all members of a specific platform role
 */
function emitToRole(role, event, payload = {}) {
  if (ioInstance && role) {
    try {
      ioInstance.to(`role_${role}`).emit(event, payload);
    } catch (err) {
      console.error(`Non-fatal: Failed to emit ${event} to role ${role}:`, err.message);
    }
  }
}

/**
 * Unified dashboard broadcaster
 */
function emitDashboardBroadcast({ target = "company", targetId = null, event, payload = {} }) {
  if (!ioInstance || !event) return;
  try {
    if (target === "user" && targetId) {
      emitToUser(targetId, event, payload);
    } else if (target === "company" && targetId) {
      emitToCompany(targetId, event, payload);
    } else if (target === "super_admin") {
      emitToSuperAdmins(event, payload);
    } else if (target === "role" && targetId) {
      emitToRole(targetId, event, payload);
    }
  } catch (err) {
    console.error(`Non-fatal: Dashboard broadcast error for ${event}:`, err.message);
  }
}

module.exports = {
  initInterviewSocket,
  getIO,
  emitNotificationToUser,
  emitToUser,
  emitToCompany,
  emitToSuperAdmins,
  emitToRole,
  emitDashboardBroadcast,
};
