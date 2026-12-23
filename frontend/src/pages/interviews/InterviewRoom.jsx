import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { io } from "socket.io-client";
import { useAuth } from "../../hooks/useAuth";
import { authStorage } from "../../utils/authStorage";
import {
  getRoomAccess,
  startSession,
  endSession,
  getInterviewMessages,
} from "../../services/interviewRoomService";
import {
  requestRecordingConsent,
  submitRecordingConsent,
  revokeRecordingConsent,
  startRecording,
  pauseRecording,
  resumeRecording,
  stopRecording,
  uploadRecordingFile,
} from "../../services/interviewRecordingService";
import BrandMark from "../../components/common/BrandMark";
import CodingWorkspace from "./CodingWorkspace";
import EvaluationModal from "../../components/evaluations/EvaluationModal";
import RecordingSessionModal from "../../components/recordings/RecordingSessionModal";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.VITE_API_BASE_URL
    ? import.meta.env.VITE_API_BASE_URL.replace("/api", "")
    : "http://localhost:5000");

export default function InterviewRoom() {
  const { id: interviewId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Room access & metadata states
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [isWaitingRoom, setIsWaitingRoom] = useState(false);
  const [waitingMessage, setWaitingMessage] = useState("");

  const isHost = Boolean(roomData?.isHost);

  // Session lifecycle states
  const [sessionStatus, setSessionStatus] = useState("WAITING"); // "WAITING" | "IN_PROGRESS" | "COMPLETED"
  const [sessionStartedAt, setSessionStartedAt] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startingSession, setStartingSession] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);

  // Real-time participant & waiting queues
  const [connectionStatus, setConnectionStatus] = useState("connecting"); // "connected" | "connecting" | "disconnected"
  const [remotePeers, setRemotePeers] = useState(new Map()); // socketId => { participant, stream, micEnabled, videoEnabled }
  const [waitingCandidates, setWaitingCandidates] = useState([]);
  const [showParticipantsDrawer, setShowParticipantsDrawer] = useState(false);

  // Audio / Video Media states
  const [localStream, setLocalStream] = useState(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [mediaError, setMediaError] = useState("");
  const [availableDevices, setAvailableDevices] = useState({ audio: [], video: [] });
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Module B: Real-Time Chat states
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const chatMessagesEndRef = useRef(null);

  // Module B: Screen Sharing states
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [screenStream, setScreenStream] = useState(null);
  const [activeSharer, setActiveSharer] = useState(null); // { socketId, userId, name, role }
  const screenTrackRef = useRef(null);
  const screenPreviewRef = useRef(null);

  // Module C: Online Coding Workspace mode ("video" | "coding")
  const [activeViewMode, setActiveViewMode] = useState("video");

  // Module D: Candidate Evaluation Modal state
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);

  // Module E: Interview Recording & Explicit Consent states
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingStartedAt, setRecordingStartedAt] = useState(null);
  const [recordingDurationSeconds, setRecordingDurationSeconds] = useState(0);
  const [activeRecordingId, setActiveRecordingId] = useState(null);
  const activeRecordingIdRef = useRef(null);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [isStoppingRecording, setIsStoppingRecording] = useState(false);
  const [isUploadingRecording, setIsUploadingRecording] = useState(false);
  const [showConsentPromptModal, setShowConsentPromptModal] = useState(false);
  const [consentPromptData, setConsentPromptData] = useState(null);
  const [consentRoster, setConsentRoster] = useState([]);
  const [showConsentManagerModal, setShowConsentManagerModal] = useState(false);
  const [showRecordingAuditModal, setShowRecordingAuditModal] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  // References
  const socketRef = useRef(null);
  const localVideoRef = useRef(null);
  const peerConnectionsRef = useRef(new Map()); // socketId => RTCPeerConnection
  const localStreamRef = useRef(null);
  const iceServersRef = useRef([{ urls: "stun:stun.l.google.com:19302" }]);

  // ---------------------------------------------------------------------------
  // 1. Initialize User Media (Camera & Microphone)
  // ---------------------------------------------------------------------------
  const initUserMedia = useCallback(async () => {
    try {
      setMediaError("");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      localStreamRef.current = stream;
      setLocalStream(stream);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Enumerate media devices for settings modal
      if (navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        setAvailableDevices({
          audio: devices.filter((d) => d.kind === "audioinput"),
          video: devices.filter((d) => d.kind === "videoinput"),
        });
      }

      return stream;
    } catch (err) {
      console.warn("Camera/mic access warning:", err);
      let errorDesc = "Unable to access camera or microphone.";
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        errorDesc = "Camera & microphone permission was denied. Please allow permissions in your browser URL bar.";
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        errorDesc = "No camera or microphone hardware found on your device.";
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        errorDesc = "Your camera or microphone is in use by another application.";
      }
      setMediaError(errorDesc);
      return null;
    }
  }, []);

  // ---------------------------------------------------------------------------
  // 2. Fetch Room Access & Check Permissions
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;

    async function verifyAndLoadRoom() {
      try {
        setLoading(true);
        setAccessError("");
        const res = await getRoomAccess(interviewId);
        if (!isMounted) return;

        if (res.success && res.data) {
          setRoomData(res.data);
          setSessionStatus(res.data.session?.status || "WAITING");
          if (res.data.session?.startedAt) {
            setSessionStartedAt(new Date(res.data.session.startedAt));
          }
          if (res.data.iceServers && res.data.iceServers.length > 0) {
            iceServersRef.current = res.data.iceServers;
          }

          if (res.data.requiresWaitingRoom) {
            setIsWaitingRoom(true);
            setWaitingMessage("You are in the waiting room. The interviewer will admit you shortly.");
          } else {
            setIsWaitingRoom(false);
          }
        }

        // Module B: Load persistent chat history
        try {
          const chatRes = await getInterviewMessages(interviewId);
          if (isMounted && chatRes.success && Array.isArray(chatRes.data?.messages)) {
            setMessages(chatRes.data.messages);
          }
        } catch (chatErr) {
          console.warn("Non-fatal: Failed to load chat history:", chatErr.message);
        }
      } catch (err) {
        if (!isMounted) return;
        const msg = err.response?.data?.message || "Failed to verify room permissions";
        setAccessError(msg);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    verifyAndLoadRoom();
    initUserMedia();

    return () => {
      isMounted = false;
    };
  }, [interviewId, initUserMedia]);

  // Keep local video element synced with localStream
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  // Keep screen preview element synced with screenStream
  useEffect(() => {
    if (screenPreviewRef.current && screenStream) {
      screenPreviewRef.current.srcObject = screenStream;
    }
  }, [screenStream]);

  // Auto-scroll chat to bottom on new message
  useEffect(() => {
    if (showChatDrawer && chatMessagesEndRef.current) {
      chatMessagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, showChatDrawer]);

  // Reset unread count when chat drawer opens
  useEffect(() => {
    if (showChatDrawer) {
      setUnreadChatCount(0);
    }
  }, [showChatDrawer]);

  // ---------------------------------------------------------------------------
  // 3. WebRTC Peer Connection Helper
  // ---------------------------------------------------------------------------
  const createPeerConnection = useCallback(
    (targetSocketId, participant) => {
      // Reuse existing if already present
      if (peerConnectionsRef.current.has(targetSocketId)) {
        return peerConnectionsRef.current.get(targetSocketId);
      }

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
      });

      // Add local media tracks (screen track if sharing, else camera track)
      const currentStream = screenStream || localStreamRef.current;
      if (currentStream) {
        currentStream.getTracks().forEach((track) => {
          pc.addTrack(track, currentStream);
        });
      }

      // Handle remote media track
      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        setRemotePeers((prev) => {
          const next = new Map(prev);
          const existing = next.get(targetSocketId) || {};
          next.set(targetSocketId, {
            ...existing,
            participant,
            stream: remoteStream,
            micEnabled: existing.micEnabled ?? true,
            videoEnabled: existing.videoEnabled ?? true,
          });
          return next;
        });
      };

      // Handle ICE Candidate generation
      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit("webrtc:ice-candidate", {
            targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      // Handle ICE Connection State Changes
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed") {
          console.warn(`Peer ${targetSocketId} ICE state:`, pc.iceConnectionState);
        }
      };

      peerConnectionsRef.current.set(targetSocketId, pc);
      return pc;
    },
    [screenStream]
  );

  // ---------------------------------------------------------------------------
  // 4. Socket.IO Signaling Lifecycle
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (loading || accessError || !roomData) return;

    const token = authStorage.getAccessToken();
    const socket = io(SOCKET_URL, {
      auth: { token },
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
      reconnectionDelay: 1500,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnectionStatus("connected");
      // Join Room
      socket.emit("room:join", { interviewId });
    });

    socket.on("connect_error", (err) => {
      console.warn("Socket connect error:", err.message);
      setConnectionStatus("disconnected");
    });

    socket.on("disconnect", () => {
      setConnectionStatus("disconnected");
    });

    // Received when candidate is placed in Waiting Room
    socket.on("room:waiting", (data) => {
      setIsWaitingRoom(true);
      setWaitingMessage(data.message || "Waiting for admission by the interviewer...");
      if (data.session) setSessionStatus(data.session.status);
    });

    // Received when host admits waiting candidate
    socket.on("room:admitted", async (data) => {
      setIsWaitingRoom(false);
      setWaitingMessage("");
      if (data.session) setSessionStatus(data.session.status);
      if (data.activeSharer) setActiveSharer(data.activeSharer);

      // Connect to existing participants
      for (const p of data.participants || []) {
        const pc = createPeerConnection(p.socketId, p);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("webrtc:offer", {
            targetSocketId: p.socketId,
            sdp: offer,
          });
        } catch (err) {
          console.error("Failed to create offer for admitted peer:", err);
        }
      }
    });

    // Received when room is ready for direct joiner (Host or previously admitted)
    socket.on("room:ready", async (data) => {
      setIsWaitingRoom(false);
      if (data.session) setSessionStatus(data.session.status);
      if (data.waitingCandidates) setWaitingCandidates(data.waitingCandidates);
      if (data.activeSharer) setActiveSharer(data.activeSharer);

      // Create WebRTC Offer for each existing participant
      for (const p of data.participants || []) {
        const pc = createPeerConnection(p.socketId, p);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("webrtc:offer", {
            targetSocketId: p.socketId,
            sdp: offer,
          });
        } catch (err) {
          console.error("Failed to create offer to existing peer:", err);
        }
      }
    });

    // A new participant entered the room
    socket.on("room:participant-joined", ({ participant }) => {
      setRemotePeers((prev) => {
        const next = new Map(prev);
        if (!next.has(participant.socketId)) {
          next.set(participant.socketId, {
            participant,
            stream: null,
            micEnabled: participant.micEnabled ?? true,
            videoEnabled: participant.videoEnabled ?? true,
          });
        }
        return next;
      });
      createPeerConnection(participant.socketId, participant);
    });

    // Candidate joined the waiting queue (Host listener)
    socket.on("room:candidate-waiting", ({ candidate }) => {
      setWaitingCandidates((prev) => {
        const exists = prev.some((c) => c.socketId === candidate.socketId);
        return exists ? prev : [...prev, candidate];
      });
    });

    // Waiting queue updated
    socket.on("room:waiting-updated", ({ waitingCandidates: updatedList }) => {
      setWaitingCandidates(updatedList || []);
    });

    // WebRTC Offer
    socket.on("webrtc:offer", async ({ senderSocketId, sdp, sender }) => {
      const pc = createPeerConnection(senderSocketId, sender);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc:answer", {
          targetSocketId: senderSocketId,
          sdp: answer,
        });
      } catch (err) {
        console.error("Failed to handle WebRTC offer:", err);
      }
    });

    // WebRTC Answer
    socket.on("webrtc:answer", async ({ senderSocketId, sdp }) => {
      const pc = peerConnectionsRef.current.get(senderSocketId);
      if (pc) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        } catch (err) {
          console.error("Failed to set remote description answer:", err);
        }
      }
    });

    // WebRTC ICE Candidate
    socket.on("webrtc:ice-candidate", async ({ senderSocketId, candidate }) => {
      const pc = peerConnectionsRef.current.get(senderSocketId);
      if (pc && candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn("Failed to add ICE candidate:", err);
        }
      }
    });

    // Peer Media Toggle (Mic / Video)
    socket.on("media:peer-toggle", ({ socketId, micEnabled: peerMic, videoEnabled: peerVid }) => {
      setRemotePeers((prev) => {
        if (!prev.has(socketId)) return prev;
        const next = new Map(prev);
        const item = next.get(socketId);
        next.set(socketId, {
          ...item,
          micEnabled: peerMic,
          videoEnabled: peerVid,
        });
        return next;
      });
    });

    // Module B: Real-Time Chat Message incoming
    socket.on("chat:message", ({ message }) => {
      setMessages((prev) => {
        // Prevent duplicate append
        const exists = prev.some(
          (m) =>
            (message._id && m._id === message._id) ||
            (message.clientMessageId && m.clientMessageId === message.clientMessageId)
        );
        return exists ? prev : [...prev, message];
      });

      // Increment unread count if chat drawer is closed and message is not from self
      setShowChatDrawer((isOpen) => {
        if (!isOpen && message.senderId !== (user?._id || user?.id)) {
          setUnreadChatCount((count) => count + 1);
        }
        return isOpen;
      });
    });

    // Module B: Screen Sharing started by peer
    socket.on("screenshare:started", ({ sharer }) => {
      setActiveSharer(sharer);
    });

    // Module B: Screen Sharing stopped by peer
    socket.on("screenshare:stopped", () => {
      setActiveSharer(null);
    });

    // Participant Left
    socket.on("room:participant-left", ({ socketId, name }) => {
      if (peerConnectionsRef.current.has(socketId)) {
        const pc = peerConnectionsRef.current.get(socketId);
        pc.close();
        peerConnectionsRef.current.delete(socketId);
      }
      setRemotePeers((prev) => {
        const next = new Map(prev);
        next.delete(socketId);
        return next;
      });

      // If active sharer was the leaving participant, clear presentation mode
      setActiveSharer((sharer) => (sharer?.socketId === socketId ? null : sharer));
    });

    // Session Started
    socket.on("session:started", ({ startedAt }) => {
      setSessionStatus("IN_PROGRESS");
      setSessionStartedAt(new Date(startedAt));
    });

    // Session Ended
    socket.on("session:ended", () => {
      setSessionStatus("COMPLETED");
      setIsRecording(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch (_) {}
      }
      alert("This interview session has concluded. You will now be redirected to your dashboard.");
      handleExit();
    });

    // Module E: Recording Consent Requested
    socket.on("recording:consent-requested", ({ hostId, hostName, currentConsents }) => {
      setConsentPromptData({ hostId, hostName });
      if (Array.isArray(currentConsents)) {
        setConsentRoster(currentConsents);
      }
      if (String(user?._id) !== String(hostId)) {
        setShowConsentPromptModal(true);
      }
    });

    // Module E: Recording Consent Updated
    socket.on("recording:consent-updated", (data) => {
      if (data?.consentLog) {
        setConsentRoster(data.consentLog);
      } else if (data?.participantId) {
        setConsentRoster((prev) => {
          const next = [...prev.filter((p) => String(p.userId || p.participantId) !== String(data.participantId))];
          next.push({
            userId: data.participantId,
            name: data.name,
            role: data.role,
            status: data.status,
          });
          return next;
        });
      }
    });

    // Module B/C: Interview View Mode Updated (Video Grid vs Coding Workspace)
    socket.on("interview:view-mode-updated", ({ viewMode }) => {
      if (viewMode) {
        setActiveViewMode(viewMode);
      }
    });

    // Module E: Recording Started
    socket.on("recording:started", ({ recordingId, startedAt, hostName, hostId }) => {
      setIsRecording(true);
      setIsRecordingPaused(false);
      setActiveRecordingId(recordingId);
      activeRecordingIdRef.current = recordingId;
      setRecordingStartedAt(new Date(startedAt));
      setShowConsentPromptModal(false);
      setShowConsentManagerModal(false);
      if (String(user?._id) === String(hostId)) {
        startClientRecording();
      }
    });

    // Module E: Recording Paused
    socket.on("recording:paused", () => {
      setIsRecordingPaused(true);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        try {
          mediaRecorderRef.current.pause();
        } catch (_) {}
      }
    });

    // Module E: Recording Resumed
    socket.on("recording:resumed", () => {
      setIsRecordingPaused(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "paused") {
        try {
          mediaRecorderRef.current.resume();
        } catch (_) {}
      }
    });

    // Module E: Recording Stopped
    socket.on("recording:stopped", ({ recordingId, reason }) => {
      setIsRecording(false);
      setIsRecordingPaused(false);
      activeRecordingIdRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch (_) {}
      }
    });

    // Generic Room Error
    socket.on("room:error", ({ message }) => {
      console.error("Room error:", message);
      if (message.includes("cancelled") || message.includes("completed") || message.includes("Forbidden")) {
        setAccessError(message);
      }
    });

    return () => {
      // Cleanup WebRTC & Socket
      for (const [, pc] of peerConnectionsRef.current.entries()) {
        pc.close();
      }
      peerConnectionsRef.current.clear();
      socket.emit("room:leave");
      socket.disconnect();
    };
  }, [interviewId, loading, accessError, roomData, createPeerConnection, user]);

  // ---------------------------------------------------------------------------
  // 5. Cleanup Tracks on Unmount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
      }
    };
  }, []);

  // ---------------------------------------------------------------------------
  // 6. Elapsed Session Timer
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (sessionStatus !== "IN_PROGRESS" || !sessionStartedAt) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const diffSec = Math.max(0, Math.floor((now - sessionStartedAt.getTime()) / 1000));
      setElapsedSeconds(diffSec);
    }, 1000);

    return () => clearInterval(interval);
  }, [sessionStatus, sessionStartedAt]);

  const formattedTimer = useMemo(() => {
    const hrs = Math.floor(elapsedSeconds / 3600);
    const mins = Math.floor((elapsedSeconds % 3600) / 60);
    const secs = elapsedSeconds % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [elapsedSeconds]);

  // ---------------------------------------------------------------------------
  // 6B. Recording Elapsed Timer (Module E)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!isRecording || !recordingStartedAt) {
      setRecordingDurationSeconds(0);
      return;
    }
    if (isRecordingPaused) {
      return;
    }
    const interval = setInterval(() => {
      setRecordingDurationSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isRecording, isRecordingPaused, recordingStartedAt]);

  const formattedRecordingTimer = useMemo(() => {
    const mins = Math.floor(recordingDurationSeconds / 60);
    const secs = recordingDurationSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [recordingDurationSeconds]);

  // ---------------------------------------------------------------------------
  // 7. Media Controls (Mic, Camera & Screen Sharing Toggles)
  // ---------------------------------------------------------------------------
  const toggleMicrophone = () => {
    if (localStreamRef.current) {
      const audioTracks = localStreamRef.current.getAudioTracks();
      const nextState = !micEnabled;
      audioTracks.forEach((track) => {
        track.enabled = nextState;
      });
      setMicEnabled(nextState);

      if (socketRef.current) {
        socketRef.current.emit("media:toggle", {
          interviewId,
          micEnabled: nextState,
          videoEnabled,
        });
      }
    }
  };

  const toggleCamera = () => {
    if (localStreamRef.current) {
      const videoTracks = localStreamRef.current.getVideoTracks();
      const nextState = !videoEnabled;
      videoTracks.forEach((track) => {
        track.enabled = nextState;
      });
      setVideoEnabled(nextState);

      if (socketRef.current) {
        socketRef.current.emit("media:toggle", {
          interviewId,
          micEnabled,
          videoEnabled: nextState,
        });
      }
    }
  };

  // Module B: Screen Share Start
  const startScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      alert("Screen sharing is not supported by your browser");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" },
        audio: false,
      });

      const track = stream.getVideoTracks()[0];
      screenTrackRef.current = track;
      setScreenStream(stream);
      setIsSharingScreen(true);

      // Automatically handle user clicking browser's "Stop sharing" bar
      track.onended = () => {
        stopScreenShare();
      };

      // Seamlessly replace video track on all existing peer connections
      for (const [, pc] of peerConnectionsRef.current.entries()) {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === "video");
        if (videoSender) {
          videoSender.replaceTrack(track);
        }
      }

      if (socketRef.current) {
        socketRef.current.emit("screenshare:start", { interviewId });
      }
    } catch (err) {
      if (err.name !== "NotAllowedError") {
        console.error("Screen share error:", err);
      }
    }
  };

  // Module B: Screen Share Stop
  const stopScreenShare = () => {
    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
    }
    setScreenStream(null);
    setIsSharingScreen(false);

    // Restore camera video track on all active peer connections
    const cameraTrack = localStreamRef.current ? localStreamRef.current.getVideoTracks()[0] : null;
    if (cameraTrack) {
      for (const [, pc] of peerConnectionsRef.current.entries()) {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === "video");
        if (videoSender) {
          videoSender.replaceTrack(cameraTrack);
        }
      }
    }

    if (socketRef.current) {
      socketRef.current.emit("screenshare:stop", { interviewId });
    }
  };

  // Module B: Send Real-Time Chat Message
  const handleSendMessage = (e) => {
    e?.preventDefault();
    const text = chatInput.trim();
    if (!text) return;

    const clientMessageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (socketRef.current) {
      socketRef.current.emit("chat:send", {
        interviewId,
        message: text,
        clientMessageId,
      });
    }

    setChatInput("");
  };

  // ---------------------------------------------------------------------------
  // 8. Host Actions: Admit Candidate, Start Session, End Session
  // ---------------------------------------------------------------------------
  const handleAdmitCandidate = (candidate) => {
    if (!socketRef.current) return;
    socketRef.current.emit("room:admit-candidate", {
      interviewId,
      candidateSocketId: candidate.socketId,
      candidateUserId: candidate.userId,
    });
  };

  const handleStartSession = async () => {
    setStartingSession(true);
    try {
      if (socketRef.current) {
        socketRef.current.emit("session:start", { interviewId });
      } else {
        await startSession(interviewId);
      }
      setSessionStatus("IN_PROGRESS");
      setSessionStartedAt(new Date());
    } catch (err) {
      alert(err.response?.data?.message || "Failed to start interview session");
    } finally {
      setStartingSession(false);
    }
  };

  const handleEndSession = async () => {
    setEndingSession(true);
    try {
      if (isRecording) {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          try {
            mediaRecorderRef.current.stop();
          } catch (_) {}
        }
        setIsRecording(false);
      }

      if (socketRef.current) {
        socketRef.current.emit("session:end", { interviewId });
      } else {
        await endSession(interviewId);
      }
      setSessionStatus("COMPLETED");
      setShowEndModal(false);
      handleExit();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to end interview session");
    } finally {
      setEndingSession(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 8B. Module E: Recording & Explicit Consent Actions
  // ---------------------------------------------------------------------------
  const uploadRecordingBlob = useCallback(
    async (blob) => {
      if (!blob || blob.size === 0) return;
      setIsUploadingRecording(true);
      try {
        const formData = new FormData();
        const filename = `recording_${interviewId}_${Date.now()}.webm`;
        formData.append("recording", blob, filename);
        formData.append("durationSeconds", String(recordingDurationSeconds || 0));
        const recId = activeRecordingIdRef.current || activeRecordingId;
        if (recId) {
          formData.append("recordingId", recId);
        }
        await uploadRecordingFile(interviewId, formData);
        activeRecordingIdRef.current = null;
        setActiveRecordingId(null);
      } catch (err) {
        console.error("Failed to upload recording blob:", err);
      } finally {
        setIsUploadingRecording(false);
      }
    },
    [interviewId, recordingDurationSeconds, activeRecordingId]
  );

  const startClientRecording = useCallback(() => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      const destination = audioCtx.createMediaStreamDestination();

      if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
        const source = audioCtx.createMediaStreamSource(localStreamRef.current);
        source.connect(destination);
      }

      for (const [, peer] of remotePeers.entries()) {
        if (peer.stream && peer.stream.getAudioTracks().length > 0) {
          try {
            const peerSource = audioCtx.createMediaStreamSource(peer.stream);
            peerSource.connect(destination);
          } catch (_) {}
        }
      }

      const mixedAudioTrack = destination.stream.getAudioTracks()[0];
      let videoTrack = null;

      if (screenStream && screenStream.getVideoTracks().length > 0) {
        videoTrack = screenStream.getVideoTracks()[0];
      } else {
        // Capture remote candidate stream if available
        for (const [, peer] of remotePeers.entries()) {
          if (peer.stream && peer.stream.getVideoTracks().length > 0) {
            videoTrack = peer.stream.getVideoTracks()[0];
            break;
          }
        }
        // Fallback to local camera track
        if (!videoTrack && localStreamRef.current && localStreamRef.current.getVideoTracks().length > 0) {
          videoTrack = localStreamRef.current.getVideoTracks()[0];
        }
      }

      const tracksToRecord = [];
      if (videoTrack) tracksToRecord.push(videoTrack);
      if (mixedAudioTrack) tracksToRecord.push(mixedAudioTrack);

      if (tracksToRecord.length === 0) {
        console.warn("No active tracks available to record");
        return;
      }

      const combinedStream = new MediaStream(tracksToRecord);
      let mimeType = "video/webm;codecs=vp8,opus";
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "video/webm";
      }

      const recorder = new MediaRecorder(combinedStream, { mimeType });
      recordedChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (recordedChunksRef.current.length > 0) {
          const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
          await uploadRecordingBlob(blob);
        }
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
    } catch (err) {
      console.error("Failed to start MediaRecorder:", err);
    }
  }, [remotePeers, screenStream, uploadRecordingBlob]);

  const handleToggleRecording = async () => {
    if (isRecording) {
      setIsStoppingRecording(true);
      try {
        const currentRecId = activeRecordingIdRef.current || activeRecordingId;
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          try {
            mediaRecorderRef.current.requestData();
          } catch (_) {}
          mediaRecorderRef.current.stop();
        }
        if (socketRef.current) {
          socketRef.current.emit("recording:stop", {
            interviewId,
            recordingId: currentRecId,
            reason: "Stopped by host",
          });
        } else {
          await stopRecording(interviewId, currentRecId);
        }
        setIsRecording(false);
        setIsRecordingPaused(false);
      } catch (err) {
        console.error("Error stopping recording:", err);
      } finally {
        setIsStoppingRecording(false);
      }
    } else {
      // Starting recording - check explicit candidate consent
      const candidateIdStr = roomData?.interview?.candidate?._id?.toString();
      const candidateConsent = consentRoster.find(
        (c) => String(c.userId || c.participantId) === candidateIdStr
      );

      if (!candidateConsent || candidateConsent.status !== "GIVEN") {
        setIsStartingRecording(true);
        try {
          if (socketRef.current) {
            socketRef.current.emit("recording:request-consent", { interviewId });
          } else {
            await requestRecordingConsent(interviewId);
          }
          setShowConsentManagerModal(true);
        } catch (err) {
          alert(err.response?.data?.message || "Failed to request recording consent");
        } finally {
          setIsStartingRecording(false);
        }
        return;
      }

      // Candidate has consented! Start recording!
      setIsStartingRecording(true);
      try {
        if (socketRef.current) {
          socketRef.current.emit("recording:start", {
            interviewId,
            metadata: { resolution: "720p" },
          });
        } else {
          const res = await startRecording(interviewId);
          if (res.data) {
            setActiveRecordingId(res.data._id);
            activeRecordingIdRef.current = res.data._id;
            setIsRecording(true);
            setIsRecordingPaused(false);
            setRecordingStartedAt(new Date(res.data.startedAt));
          }
        }
        startClientRecording();
      } catch (err) {
        alert(err.response?.data?.message || "Failed to start recording");
      } finally {
        setIsStartingRecording(false);
      }
    }
  };

  const handleTogglePauseRecording = async () => {
    if (!isRecording) return;
    const currentRecId = activeRecordingIdRef.current || activeRecordingId;
    try {
      if (isRecordingPaused) {
        // Resume
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "paused") {
          try {
            mediaRecorderRef.current.resume();
          } catch (_) {}
        }
        setIsRecordingPaused(false);
        if (socketRef.current) {
          socketRef.current.emit("recording:resume", {
            interviewId,
            recordingId: currentRecId,
          });
        } else {
          await resumeRecording(interviewId, currentRecId);
        }
      } else {
        // Pause
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          try {
            mediaRecorderRef.current.pause();
          } catch (_) {}
        }
        setIsRecordingPaused(true);
        if (socketRef.current) {
          socketRef.current.emit("recording:pause", {
            interviewId,
            recordingId: currentRecId,
          });
        } else {
          await pauseRecording(interviewId, currentRecId);
        }
      }
    } catch (err) {
      console.error("Error toggling pause/resume on recording:", err);
    }
  };

  const handleSwitchViewMode = useCallback(
    (newMode) => {
      setActiveViewMode(newMode);
      if (isHost && socketRef.current) {
        socketRef.current.emit("interview:view-mode-change", {
          interviewId,
          viewMode: newMode,
        });
      }
    },
    [isHost, interviewId]
  );

  const handleRespondConsent = async (consentGiven) => {
    setShowConsentPromptModal(false);
    try {
      if (socketRef.current) {
        socketRef.current.emit("recording:submit-consent", {
          interviewId,
          consentGiven,
          note: consentGiven ? "Participant gave explicit consent" : "Participant declined consent",
        });
      } else {
        await submitRecordingConsent(interviewId, { consentGiven });
      }
    } catch (err) {
      console.error("Error submitting consent:", err);
    }
  };

  const handleRevokeConsent = async () => {
    if (
      !window.confirm(
        "Are you sure you want to revoke your consent? This will immediately stop any active recording."
      )
    ) {
      return;
    }
    try {
      if (socketRef.current) {
        socketRef.current.emit("recording:revoke-consent", {
          interviewId,
          reason: "Consent revoked by participant",
        });
      } else {
        await revokeRecordingConsent(interviewId, "Consent revoked by participant");
      }
    } catch (err) {
      console.error("Error revoking consent:", err);
    }
  };

  // Exit & redirect back to user's respective dashboard
  const handleExit = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
    }
    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
    }
    if (user?.role === "CANDIDATE") {
      navigate("/candidate/interviews");
    } else if (user?.role === "INTERVIEWER") {
      navigate("/interviewer/schedule");
    } else {
      navigate("/company-admin/interviews");
    }
  };

  // ---------------------------------------------------------------------------
  // RENDER: Loading / Error States
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="iq-centered-page" style={{ backgroundColor: "#0f172a", color: "#f8fafc" }}>
        <div className="text-center">
          <div className="spinner-border text-primary mb-3" style={{ width: "3rem", height: "3rem" }} role="status" />
          <h2 className="h5 fw-bold mb-1">Verifying Room Access...</h2>
          <p className="text-muted small">Validating secure credentials and scheduled time window</p>
        </div>
      </div>
    );
  }

  if (accessError) {
    return (
      <div className="iq-centered-page" style={{ backgroundColor: "#0f172a", color: "#f8fafc" }}>
        <div className="iq-card p-4 text-center shadow-lg border-0" style={{ maxWidth: "480px", backgroundColor: "#1e293b" }}>
          <div className="iq-icon-pill bg-danger-subtle text-danger mx-auto mb-3" style={{ width: "56px", height: "56px" }}>
            <i className="bi bi-shield-x fs-2" />
          </div>
          <h2 className="h5 fw-bold text-white mb-2">Room Access Blocked</h2>
          <p className="text-muted small mb-4">{accessError}</p>
          <button type="button" className="btn btn-primary w-100" onClick={handleExit}>
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!roomData) {
    return (
      <div className="iq-centered-page" style={{ backgroundColor: "#0f172a", color: "#f8fafc" }}>
        <div className="text-center">
          <div className="spinner-border text-primary mb-3" style={{ width: "3rem", height: "3rem" }} role="status" />
          <h2 className="h5 fw-bold mb-1">Loading Room Details...</h2>
        </div>
      </div>
    );
  }

  const { interview } = roomData;
  const isCandidate = user?.role === "CANDIDATE";
  const remotePeersList = Array.from(remotePeers.values());
  const currentUserId = user?._id || user?.id;

  // Find the stream for presentation mode (either local screenStream if self sharing, or activeSharer's stream)
  const presentingPeer = activeSharer ? remotePeers.get(activeSharer.socketId) : null;
  const isPresentationMode = isSharingScreen || (activeSharer && presentingPeer);
  const currentUserName =
    user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || user?.email || "Participant";

  // Persistent docked video filmstrip for Coding Workspace (Module C)
  const renderDockedVideoFilmstrip = () => (
    <div
      className="d-flex align-items-center gap-2 px-3 py-1.5 bg-black bg-opacity-75 overflow-auto custom-scroll"
      style={{ maxHeight: "115px" }}
    >
      {/* Local Video */}
      <div
        className="position-relative rounded-2 overflow-hidden border border-secondary border-opacity-50 flex-shrink-0 bg-dark"
        style={{ width: "140px", height: "80px" }}
      >
        <video
          ref={(node) => {
            if (node && localStreamRef.current) {
              node.srcObject = localStreamRef.current;
            }
          }}
          autoPlay
          playsInline
          muted
          className={`w-100 h-100 object-fit-cover ${videoEnabled ? "" : "d-none"}`}
        />
        {!videoEnabled && (
          <div
            className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-secondary"
            style={{ fontSize: "10px" }}
          >
            <i className="bi bi-camera-video-off mb-0.5" />
            <span>Camera Off</span>
          </div>
        )}
        <div
          className="position-absolute bottom-0 start-0 w-100 px-1.5 py-0.5 d-flex align-items-center justify-content-between bg-dark bg-opacity-75"
          style={{ fontSize: "10px" }}
        >
          <span className="text-white text-truncate" style={{ maxWidth: "80px" }}>
            You ({isHost ? "Host" : "Candidate"})
          </span>
          {!micEnabled && <i className="bi bi-mic-mute-fill text-danger" />}
        </div>
      </div>

      {/* Remote Peers */}
      {remotePeersList.map(({ participant, stream, micEnabled: peerMic, videoEnabled: peerVid }) => (
        <div
          key={participant.socketId}
          className="position-relative rounded-2 overflow-hidden border border-secondary border-opacity-50 flex-shrink-0 bg-dark"
          style={{ width: "140px", height: "80px" }}
        >
          <video
            ref={(node) => {
              if (node && stream) {
                node.srcObject = stream;
              }
            }}
            autoPlay
            playsInline
            className={`w-100 h-100 object-fit-cover ${peerVid && stream ? "" : "d-none"}`}
          />
          {(!peerVid || !stream) && (
            <div
              className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-secondary"
              style={{ fontSize: "10px" }}
            >
              <i className="bi bi-camera-video-off mb-0.5" />
              <span>Camera Off</span>
            </div>
          )}
          <div
            className="position-absolute bottom-0 start-0 w-100 px-1.5 py-0.5 d-flex align-items-center justify-content-between bg-dark bg-opacity-75"
            style={{ fontSize: "10px" }}
          >
            <span className="text-white text-truncate" style={{ maxWidth: "80px" }}>
              {participant.name}
            </span>
            {!peerMic && <i className="bi bi-mic-mute-fill text-danger" />}
          </div>
        </div>
      ))}
    </div>
  );

  // ---------------------------------------------------------------------------
  // RENDER: Waiting Room View (Candidate)
  // ---------------------------------------------------------------------------
  if (isWaitingRoom && isCandidate) {
    return (
      <div className="d-flex flex-column vh-100" style={{ backgroundColor: "#0f172a", color: "#f8fafc" }}>
        {/* Top Header */}
        <header className="px-4 py-3 border-bottom border-secondary border-opacity-25 d-flex align-items-center justify-content-between">
          <div className="d-flex align-items-center gap-2">
            <Link to="/" className="text-decoration-none">
              <BrandMark textColor="#ffffff" />
            </Link>
            <span className="badge bg-secondary-subtle text-secondary small border">Waiting Room</span>
          </div>
          <button type="button" className="btn btn-sm btn-outline-light" onClick={handleExit}>
            <i className="bi bi-box-arrow-left me-1" />
            Exit
          </button>
        </header>

        {/* Center Stage */}
        <div className="flex-grow-1 d-flex align-items-center justify-content-center p-3">
          <div className="row g-4 align-items-center w-100" style={{ maxWidth: "980px" }}>
            {/* Self Video Check Preview */}
            <div className="col-12 col-md-7">
              <div
                className="position-relative rounded-4 overflow-hidden border border-secondary border-opacity-25 shadow-lg bg-black"
                style={{ aspectRatio: "16 / 9" }}
              >
                <LocalVideoTile stream={localStream} videoEnabled={videoEnabled} />

                {!videoEnabled && (
                  <div className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-muted">
                    <div
                      className="rounded-circle bg-secondary bg-opacity-25 d-flex align-items-center justify-content-center mb-2"
                      style={{ width: "72px", height: "72px" }}
                    >
                      <i className="bi bi-person-fill fs-1 text-secondary" />
                    </div>
                    <span className="small">Camera is off</span>
                  </div>
                )}

                {/* Overlaid Name & Mic status */}
                <div className="position-absolute bottom-0 start-0 p-3 d-flex align-items-center gap-2">
                  <span className="badge bg-dark bg-opacity-75 text-white border border-secondary border-opacity-25">
                    {user?.firstName || "Candidate"} (You)
                  </span>
                  {!micEnabled && (
                    <span className="badge bg-danger text-white">
                      <i className="bi bi-mic-mute-fill" />
                    </span>
                  )}
                </div>

                {/* Media Controls Preview Dock */}
                <div className="position-absolute bottom-0 end-0 p-3 d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className={`btn btn-sm rounded-circle p-2 ${micEnabled ? "btn-light" : "btn-danger"}`}
                    style={{ width: "38px", height: "38px" }}
                    onClick={toggleMicrophone}
                    title={micEnabled ? "Mute Microphone" : "Unmute Microphone"}
                  >
                    <i className={`bi ${micEnabled ? "bi-mic-fill" : "bi-mic-mute-fill"}`} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm rounded-circle p-2 ${videoEnabled ? "btn-light" : "btn-danger"}`}
                    style={{ width: "38px", height: "38px" }}
                    onClick={toggleCamera}
                    title={videoEnabled ? "Turn Off Camera" : "Turn On Camera"}
                  >
                    <i className={`bi ${videoEnabled ? "bi-camera-video-fill" : "bi-camera-video-off-fill"}`} />
                  </button>
                </div>
              </div>

              {mediaError && (
                <div className="alert alert-warning small py-2 px-3 mt-3 border-0 rounded-3 mb-0">
                  <i className="bi bi-exclamation-triangle-fill me-2" />
                  {mediaError}
                </div>
              )}
            </div>

            {/* Waiting Notice & Details */}
            <div className="col-12 col-md-5">
              <div className="iq-card p-4 border-0 shadow-lg text-start" style={{ backgroundColor: "#1e293b" }}>
                <div className="spinner-grow text-primary mb-3" style={{ width: "2rem", height: "2rem" }} role="status" />
                <h1 className="h5 fw-bold text-white mb-2">You're in the Waiting Room</h1>
                <p className="text-secondary small mb-4">{waitingMessage}</p>

                <div className="border-top border-secondary border-opacity-25 pt-3">
                  <div className="text-muted small fw-semibold text-uppercase mb-2" style={{ fontSize: "11px" }}>
                    Interview Details
                  </div>
                  <div className="fw-semibold text-white mb-1">{interview.title}</div>
                  <div className="small mb-1" style={{ color: "#e2e8f0" }}>
                    <i className="bi bi-briefcase me-1" />
                    {interview.job?.title || "Requisition"} • {interview.company?.name || "Company"}
                  </div>
                  <div className="text-secondary small">
                    <i className="bi bi-clock me-1" />
                    {new Date(interview.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{" "}
                    ({interview.duration} mins)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER: Active Real-Time Video Room with Collaboration Tools
  // ---------------------------------------------------------------------------
  return (
    <div className="d-flex flex-column vh-100" style={{ backgroundColor: "#0b1329", color: "#f8fafc" }}>
      {/* 1. TOP HEADER BAR */}
      <header className="px-3 px-md-4 py-2.5 border-bottom border-secondary border-opacity-25 d-flex align-items-center justify-content-between flex-wrap gap-2">
        <div className="d-flex align-items-center gap-3">
          <Link to="/" className="text-decoration-none">
            <BrandMark textColor="#ffffff" />
          </Link>
          <div className="vr bg-secondary opacity-50 d-none d-sm-block" style={{ height: "20px" }} />
          <div>
            <div className="fw-semibold text-white small d-flex align-items-center gap-2">
              <span>{interview.title}</span>
              <span
                className={`badge rounded-pill small ${
                  sessionStatus === "IN_PROGRESS"
                    ? "bg-success-subtle text-success border border-success-subtle"
                    : "bg-warning-subtle text-warning-emphasis border border-warning-subtle"
                }`}
                style={{ fontSize: "10px" }}
              >
                {sessionStatus === "IN_PROGRESS" ? "Live Session" : "Ready / Waiting"}
              </span>
            </div>
            <div style={{ fontSize: "11px", color: "#e2e8f0" }}>
              {interview.job?.title} • {interview.company?.name}
            </div>
          </div>
        </div>

        {/* Live Call Elapsed Timer & Connection Status */}
        <div className="d-flex align-items-center gap-2.5">
          {sessionStatus === "IN_PROGRESS" && (
            <div className="badge bg-dark bg-opacity-75 text-white border border-secondary border-opacity-25 px-2.5 py-1.5 font-monospace small">
              <i className="bi bi-stopwatch text-danger me-1.5" />
              {formattedTimer}
            </div>
          )}

          {/* Module E: Active Recording Indicator (Visible to ALL participants) */}
          {isRecording && (
            <div
              className={`badge ${
                isRecordingPaused
                  ? "bg-warning bg-opacity-20 border border-warning border-opacity-50 text-warning"
                  : "bg-danger bg-opacity-20 border border-danger border-opacity-50 text-danger"
              } px-2.5 py-1.5 d-flex align-items-center gap-1.5 small`}
            >
              {isRecordingPaused ? (
                <i className="bi bi-pause-circle-fill" />
              ) : (
                <span className="spinner-grow spinner-grow-sm text-danger" style={{ width: "8px", height: "8px" }} />
              )}
              <span className="fw-bold">{isRecordingPaused ? "REC PAUSED" : "REC"}</span>
              <span className="font-monospace text-white">{formattedRecordingTimer}</span>
            </div>
          )}

          {isUploadingRecording && (
            <div className="badge bg-info bg-opacity-20 border border-info border-opacity-50 text-info px-2.5 py-1.5 d-flex align-items-center gap-1.5 small">
              <span className="spinner-border spinner-border-sm" style={{ width: "10px", height: "10px" }} />
              <span>Saving Rec...</span>
            </div>
          )}

          <div
            className={`d-flex align-items-center gap-1.5 px-2 py-1 rounded-pill small ${
              connectionStatus === "connected"
                ? "bg-success bg-opacity-10 text-success"
                : "bg-danger bg-opacity-10 text-danger"
            }`}
            style={{ fontSize: "11px" }}
          >
            <span
              className={`rounded-circle d-inline-block ${
                connectionStatus === "connected" ? "bg-success" : "bg-danger"
              }`}
              style={{ width: "7px", height: "7px" }}
            />
            <span className="text-capitalize">{connectionStatus}</span>
          </div>

          {/* Module C: Video / Coding View Switcher Pill */}
          <div className="btn-group btn-group-sm bg-dark p-0.5 rounded-pill border border-secondary border-opacity-50 me-1">
            <button
              type="button"
              className={`btn btn-xs rounded-pill px-2.5 py-1 ${
                activeViewMode === "video" ? "btn-primary text-white" : "btn-link text-secondary text-decoration-none"
              }`}
              style={{ fontSize: "11px" }}
              onClick={() => handleSwitchViewMode("video")}
            >
              <i className="bi bi-camera-video me-1" /> Video
            </button>
            <button
              type="button"
              className={`btn btn-xs rounded-pill px-2.5 py-1 ${
                activeViewMode === "coding" ? "btn-info text-white" : "btn-link text-secondary text-decoration-none"
              }`}
              style={{ fontSize: "11px" }}
              onClick={() => handleSwitchViewMode("coding")}
            >
              <i className="bi bi-code-slash me-1" /> Coding
            </button>
          </div>

          {/* Chat Toggle Button */}
          <button
            type="button"
            className={`btn btn-sm position-relative ${
              showChatDrawer ? "btn-primary text-white" : "btn-outline-secondary text-white border-opacity-50"
            }`}
            onClick={() => {
              setShowChatDrawer((prev) => !prev);
              setShowParticipantsDrawer(false);
            }}
            title="Interview Chat"
          >
            <i className="bi bi-chat-left-text-fill me-1" />
            <span>Chat</span>
            {unreadChatCount > 0 && !showChatDrawer && (
              <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger border border-dark">
                {unreadChatCount}
              </span>
            )}
          </button>

          {/* Participants Toggle Button */}
          <button
            type="button"
            className={`btn btn-sm position-relative ${
              showParticipantsDrawer ? "btn-primary text-white" : "btn-outline-secondary text-white border-opacity-50"
            }`}
            onClick={() => {
              setShowParticipantsDrawer((prev) => !prev);
              setShowChatDrawer(false);
            }}
            title="Toggle Participants"
          >
            <i className="bi bi-people-fill me-1" />
            <span>{remotePeersList.length + 1}</span>
            {waitingCandidates.length > 0 && isHost && (
              <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-warning text-dark">
                {waitingCandidates.length}
              </span>
            )}
          </button>

          {/* Module D: Host Evaluation Trigger */}
          {isHost && (
            <button
              type="button"
              className="btn btn-sm iq-room-btn-evaluate d-flex align-items-center gap-1.5"
              onClick={() => setShowEvaluationModal(true)}
              title="Evaluate Candidate Feedback"
            >
              <i className="bi bi-clipboard-check-fill" />
              <span className="d-none d-md-inline">Evaluate</span>
            </button>
          )}

          {/* Module E: Host Session Recordings Audit Trigger */}
          {isHost && (
            <button
              type="button"
              className="btn btn-sm iq-room-btn-recording d-flex align-items-center gap-1.5"
              onClick={() => setShowRecordingAuditModal(true)}
              title="View Interview Recordings & Session Audit"
            >
              <i className="bi bi-camera-reels" />
              <span className="d-none d-md-inline">Recordings</span>
            </button>
          )}

          {/* Module E: Candidate Consent Revoke Trigger */}
          {!isHost && isRecording && (
            <button
              type="button"
              className="btn btn-xs btn-outline-danger py-1 px-2.5 rounded-pill d-flex align-items-center gap-1"
              onClick={handleRevokeConsent}
              title="Revoke recording consent and stop recording"
              style={{ fontSize: "11px" }}
            >
              <i className="bi bi-shield-x" />
              <span>Revoke Consent</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. HOST NOTIFICATION BANNER: CANDIDATE IN WAITING ROOM */}
      {isHost && waitingCandidates.length > 0 && (
        <div className="bg-primary bg-opacity-15 border-bottom border-primary border-opacity-25 px-4 py-2 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center gap-2 text-white small">
            <i className="bi bi-person-plus-fill text-primary fs-5" />
            <span>
              <strong>{waitingCandidates[0].name}</strong> ({waitingCandidates[0].email}) is waiting to enter the interview room.
            </span>
          </div>
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-primary py-1 px-3 d-flex align-items-center gap-1.5"
              onClick={() => handleAdmitCandidate(waitingCandidates[0])}
            >
              <i className="bi bi-check-lg" />
              <span>Admit to Room</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. MAIN VIDEO STAGE OR ONLINE CODING WORKSPACE */}
      <main className="flex-grow-1 position-relative p-0 overflow-hidden d-flex flex-column">
        {/* Preloaded Coding Workspace for instant zero-lag switching */}
        <div
          className="w-100 h-100 flex-column"
          style={{ display: activeViewMode === "coding" ? "flex" : "none" }}
        >
          <CodingWorkspace
            interviewId={interviewId}
            socket={socketRef.current}
            currentUser={{
              id: currentUserId,
              name: currentUserName,
              role: user?.role,
            }}
            isHost={isHost}
            videoHeader={renderDockedVideoFilmstrip()}
          />
        </div>

        {/* Main Video / Presentation Stage */}
        <div
          className="flex-grow-1 position-relative p-3 overflow-hidden d-flex align-items-center justify-content-center"
          style={{ display: activeViewMode !== "coding" ? "flex" : "none" }}
        >
            {/* PRESENTATION MODE: WHEN SOMEONE IS SHARING SCREEN */}
            {isPresentationMode ? (
          <div className="w-100 h-100 d-flex flex-column flex-lg-row gap-3 overflow-hidden">
            {/* Primary Presentation Screen Canvas */}
            <div className="flex-grow-1 position-relative rounded-4 overflow-hidden border border-secondary border-opacity-25 bg-black shadow-lg d-flex align-items-center justify-content-center">
              {isSharingScreen ? (
                // Local user presentation preview
                <video
                  ref={screenPreviewRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-100 h-100 object-fit-contain"
                />
              ) : (
                // Remote presenter screen
                <RemoteVideoTile
                  participant={presentingPeer?.participant || activeSharer}
                  stream={presentingPeer?.stream}
                  micEnabled={presentingPeer?.micEnabled ?? true}
                  videoEnabled={true}
                  isPresentation={true}
                />
              )}

              {/* Presenter Pill Badge */}
              <div className="position-absolute top-0 start-0 m-3 px-3 py-1.5 rounded-pill bg-dark bg-opacity-80 border border-secondary border-opacity-25 d-flex align-items-center gap-2 small">
                <i className="bi bi-display text-primary" />
                <span className="text-white fw-semibold">
                  {isSharingScreen ? "You are presenting your screen" : `${activeSharer?.name} is presenting`}
                </span>
                {isSharingScreen && (
                  <button
                    type="button"
                    className="btn btn-xs btn-danger ms-2 py-0.5 px-2"
                    style={{ fontSize: "11px" }}
                    onClick={stopScreenShare}
                  >
                    Stop Presenting
                  </button>
                )}
              </div>
            </div>

            {/* Sidebar Webcam Filmstrip */}
            <div
              className="d-flex flex-lg-column gap-2 overflow-auto custom-scroll"
              style={{ width: "260px", minWidth: "220px", maxHeight: "100%" }}
            >
              {/* Local Webcam tile */}
              <div
                className="position-relative rounded-3 overflow-hidden border border-secondary border-opacity-25 bg-black shadow-sm"
                style={{ aspectRatio: "16 / 9", minHeight: "130px" }}
              >
                <LocalVideoTile stream={localStream} videoEnabled={videoEnabled} />
                {!videoEnabled && (
                  <div className="w-100 h-100 d-flex align-items-center justify-content-center text-secondary small">
                    Camera Off
                  </div>
                )}
                <div className="position-absolute bottom-0 start-0 p-1.5 small text-white bg-dark bg-opacity-75 rounded-top-end" style={{ fontSize: "10px" }}>
                  You
                </div>
              </div>

              {/* Remote Webcams */}
              {remotePeersList
                .filter((p) => p.participant.socketId !== activeSharer?.socketId)
                .map(({ participant, stream, micEnabled: peerMic, videoEnabled: peerVid }) => (
                  <div
                    key={participant.socketId}
                    className="position-relative rounded-3 overflow-hidden border border-secondary border-opacity-25 bg-black shadow-sm"
                    style={{ aspectRatio: "16 / 9", minHeight: "130px" }}
                  >
                    <RemoteVideoTile
                      participant={participant}
                      stream={stream}
                      micEnabled={peerMic}
                      videoEnabled={peerVid}
                      compact={true}
                    />
                  </div>
                ))}
            </div>
          </div>
        ) : (
          /* STANDARD GRID MODE */
          <div
            className={`w-100 h-100 d-grid gap-3 align-items-center justify-content-center`}
            style={{
              gridTemplateColumns:
                remotePeersList.length === 0
                  ? "1fr"
                  : remotePeersList.length === 1
                  ? "repeat(auto-fit, minmax(320px, 1fr))"
                  : "repeat(auto-fit, minmax(280px, 1fr))",
              maxHeight: "calc(100vh - 150px)",
            }}
          >
            {/* SELF VIDEO TILE */}
            <div
              className="position-relative w-100 h-100 rounded-4 overflow-hidden border border-secondary border-opacity-25 bg-black shadow-lg d-flex align-items-center justify-content-center"
              style={{ minHeight: "220px", maxHeight: "100%" }}
            >
              <LocalVideoTile stream={localStream} videoEnabled={videoEnabled} />

              {!videoEnabled && (
                <div className="d-flex flex-column align-items-center justify-content-center text-muted">
                  <div
                    className="rounded-circle bg-secondary bg-opacity-25 d-flex align-items-center justify-content-center mb-2"
                    style={{ width: "64px", height: "64px" }}
                  >
                    <i className="bi bi-person-fill fs-2 text-secondary" />
                  </div>
                  <span className="small text-secondary">You (Camera off)</span>
                </div>
              )}

              {/* Overlay Tag */}
              <div className="position-absolute bottom-0 start-0 p-3 d-flex align-items-center gap-2">
                <span className="badge bg-dark bg-opacity-75 text-white border border-secondary border-opacity-25 small px-2 py-1">
                  You ({user?.role === "CANDIDATE" ? "Candidate" : "Interviewer"})
                </span>
                {!micEnabled && (
                  <span className="badge bg-danger rounded-pill px-2 py-1">
                    <i className="bi bi-mic-mute-fill" />
                  </span>
                )}
              </div>
            </div>

            {/* REMOTE PARTICIPANT VIDEO TILES */}
            {remotePeersList.map(({ participant, stream, micEnabled: peerMic, videoEnabled: peerVid }) => (
              <RemoteVideoTile
                key={participant.socketId}
                participant={participant}
                stream={stream}
                micEnabled={peerMic}
                videoEnabled={peerVid}
              />
            ))}

            {/* If alone in room */}
            {remotePeersList.length === 0 && (
              <div
                className="position-relative w-100 h-100 rounded-4 overflow-hidden border border-secondary border-opacity-25 bg-secondary bg-opacity-10 d-flex flex-column align-items-center justify-content-center text-center p-4"
                style={{ minHeight: "220px" }}
              >
                <div
                  className="rounded-circle bg-secondary bg-opacity-25 d-flex align-items-center justify-content-center mb-3"
                  style={{ width: "64px", height: "64px" }}
                >
                  <i className="bi bi-person-video fs-2 text-primary" />
                </div>
                <h3 className="h6 fw-semibold text-white mb-1">
                  {isHost ? "Waiting for Candidate to Connect" : "Waiting for Interviewer"}
                </h3>
                <p className="text-secondary small mb-0" style={{ maxWidth: "340px" }}>
                  {isHost
                    ? "When candidate joins, they will appear in the waiting room notification above for admission."
                    : "The panel interviewers will join the session shortly."}
                </p>
              </div>
            )}
          </div>
        )}
        </div>

        {/* 4. REAL-TIME CHAT DRAWER (MODULE B) */}
        {showChatDrawer && (
          <aside
            className="position-absolute top-0 end-0 h-100 border-start border-secondary border-opacity-25 shadow-lg d-flex flex-column"
            style={{ width: "340px", maxWidth: "100%", backgroundColor: "#1e293b", zIndex: 1050 }}
          >
            {/* Drawer Header */}
            <div className="p-3 border-bottom border-secondary border-opacity-25 d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center gap-2">
                <i className="bi bi-chat-left-text-fill text-primary" />
                <span className="fw-bold text-white small text-uppercase">Interview Chat</span>
              </div>
              <button
                type="button"
                className="btn-close btn-close-white small"
                onClick={() => setShowChatDrawer(false)}
              />
            </div>

            {/* Message History List */}
            <div className="flex-grow-1 p-3 overflow-auto custom-scroll d-flex flex-column gap-2.5">
              {messages.length === 0 ? (
                <div className="text-center text-muted my-auto py-5">
                  <i className="bi bi-chat-square-dots fs-3 d-block mb-2 text-secondary opacity-50" />
                  <p className="small mb-0">No messages yet. Send a message to start the conversation.</p>
                </div>
              ) : (
                messages.map((m, index) => {
                  const isSelf = String(m.senderId) === String(currentUserId);
                  const formattedTime = new Date(m.createdAt || Date.now()).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  return (
                    <div
                      key={m._id || m.clientMessageId || index}
                      className={`d-flex flex-column ${isSelf ? "align-items-end" : "align-items-start"}`}
                    >
                      <div className="d-flex align-items-center gap-1.5 mb-1" style={{ fontSize: "11px" }}>
                        <span className="fw-semibold text-white">{isSelf ? "You" : m.senderName}</span>
                        <span className="text-muted">• {formattedTime}</span>
                      </div>
                      <div
                        className={`py-2 px-3 rounded-3 small text-break ${
                          isSelf
                            ? "bg-primary text-white"
                            : "bg-dark bg-opacity-75 text-white border border-secondary border-opacity-25"
                        }`}
                        style={{ maxWidth: "85%", lineHeight: "1.4" }}
                      >
                        {m.message}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatMessagesEndRef} />
            </div>

            {/* Message Input Box */}
            <form onSubmit={handleSendMessage} className="p-3 border-top border-secondary border-opacity-25">
              <div className="input-group">
                <input
                  type="text"
                  className="form-control bg-dark border-secondary border-opacity-50 text-white small"
                  placeholder="Type a message..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={2000}
                />
                <button
                  type="submit"
                  className="btn btn-primary d-flex align-items-center"
                  disabled={!chatInput.trim()}
                >
                  <i className="bi bi-send-fill" />
                </button>
              </div>
            </form>
          </aside>
        )}

        {/* 5. PARTICIPANTS DRAWER */}
        {showParticipantsDrawer && (
          <aside
            className="position-absolute top-0 end-0 h-100 p-3 border-start border-secondary border-opacity-25 shadow-lg d-flex flex-column"
            style={{ width: "320px", maxWidth: "100%", backgroundColor: "#1e293b", zIndex: 1050 }}
          >
            <div className="d-flex align-items-center justify-content-between pb-3 border-bottom border-secondary border-opacity-25 mb-3">
              <span className="fw-bold text-white small text-uppercase">
                Participants ({remotePeersList.length + 1})
              </span>
              <button
                type="button"
                className="btn-close btn-close-white small"
                onClick={() => setShowParticipantsDrawer(false)}
              />
            </div>

            <div className="flex-grow-1 overflow-auto custom-scroll d-flex flex-column gap-2">
              {/* You */}
              <div className="p-2.5 rounded-3 bg-dark bg-opacity-50 d-flex align-items-center justify-content-between">
                <div>
                  <div className="fw-semibold text-white small d-flex align-items-center gap-1.5">
                    <span>{user?.firstName} {user?.lastName || ""}</span>
                    <span className="text-muted">(You)</span>
                    {isSharingScreen && (
                      <span className="badge bg-primary-subtle text-primary" style={{ fontSize: "10px" }}>
                        Sharing
                      </span>
                    )}
                  </div>
                  <div className="text-muted" style={{ fontSize: "11px" }}>
                    {user?.role}
                  </div>
                </div>
                <div className="d-flex align-items-center gap-1 text-muted">
                  <i className={`bi ${micEnabled ? "bi-mic-fill text-success" : "bi-mic-mute-fill text-danger"}`} />
                  <i className={`bi ${videoEnabled ? "bi-camera-video-fill text-success" : "bi-camera-video-off-fill text-danger"}`} />
                </div>
              </div>

              {/* Connected Peers */}
              {remotePeersList.map(({ participant, micEnabled: peerMic, videoEnabled: peerVid }) => (
                <div
                  key={participant.socketId}
                  className="p-2.5 rounded-3 bg-dark bg-opacity-50 d-flex align-items-center justify-content-between"
                >
                  <div>
                    <div className="fw-semibold text-white small d-flex align-items-center gap-1.5">
                      <span>{participant.name}</span>
                      {activeSharer?.socketId === participant.socketId && (
                        <span className="badge bg-primary-subtle text-primary" style={{ fontSize: "10px" }}>
                          Sharing
                        </span>
                      )}
                    </div>
                    <div className="text-muted" style={{ fontSize: "11px" }}>
                      {participant.role}
                    </div>
                  </div>
                  <div className="d-flex align-items-center gap-1 text-muted">
                    <i className={`bi ${peerMic ? "bi-mic-fill text-success" : "bi-mic-mute-fill text-danger"}`} />
                    <i className={`bi ${peerVid ? "bi-camera-video-fill text-success" : "bi-camera-video-off-fill text-danger"}`} />
                  </div>
                </div>
              ))}

              {/* Waiting List (for Host) */}
              {isHost && waitingCandidates.length > 0 && (
                <>
                  <div className="text-uppercase text-muted fw-bold mt-3 mb-1" style={{ fontSize: "10px" }}>
                    Waiting Room ({waitingCandidates.length})
                  </div>
                  {waitingCandidates.map((c) => (
                    <div
                      key={c.socketId}
                      className="p-2.5 rounded-3 border border-warning border-opacity-50 bg-warning bg-opacity-10 d-flex align-items-center justify-content-between"
                    >
                      <div>
                        <div className="fw-semibold text-white small">{c.name}</div>
                        <div className="text-secondary" style={{ fontSize: "11px" }}>
                          Waiting for admission
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-xs btn-primary py-1 px-2.5"
                        style={{ fontSize: "11px" }}
                        onClick={() => handleAdmitCandidate(c)}
                      >
                        Admit
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          </aside>
        )}
      </main>

      {/* 6. BOTTOM CONTROL DOCK */}
      <footer className="px-4 py-3 border-top border-secondary border-opacity-25 d-flex align-items-center justify-content-between flex-wrap gap-3">
        {/* Left: Device & Room Details info */}
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary text-secondary rounded-circle p-2"
            style={{ width: "38px", height: "38px" }}
            onClick={() => setShowSettingsModal(true)}
            title="Audio & Video Settings"
          >
            <i className="bi bi-gear-fill" />
          </button>
          <span className="text-muted small d-none d-md-inline" style={{ fontSize: "11px" }}>
            Room ID: {interview.roomId}
          </span>
        </div>

        {/* Center: Primary Audio / Video / Screen Share Controls */}
        <div className="d-flex align-items-center gap-2.5">
          {/* Mute Microphone */}
          <button
            type="button"
            className={`btn rounded-circle p-2.5 shadow-sm ${
              micEnabled ? "btn-light text-dark" : "btn-danger text-white"
            }`}
            style={{ width: "44px", height: "44px" }}
            onClick={toggleMicrophone}
            title={micEnabled ? "Mute Microphone" : "Unmute Microphone"}
          >
            <i className={`bi ${micEnabled ? "bi-mic-fill" : "bi-mic-mute-fill"} fs-5`} />
          </button>

          {/* Turn Off Camera */}
          <button
            type="button"
            className={`btn rounded-circle p-2.5 shadow-sm ${
              videoEnabled ? "btn-light text-dark" : "btn-danger text-white"
            }`}
            style={{ width: "44px", height: "44px" }}
            onClick={toggleCamera}
            title={videoEnabled ? "Turn Off Camera" : "Turn On Camera"}
          >
            <i className={`bi ${videoEnabled ? "bi-camera-video-fill" : "bi-camera-video-off-fill"} fs-5`} />
          </button>

          {/* Module B: Screen Share Button */}
          <button
            type="button"
            className={`btn rounded-circle p-2.5 shadow-sm ${
              isSharingScreen ? "btn-primary text-white" : "btn-light text-dark"
            }`}
            style={{ width: "44px", height: "44px" }}
            onClick={isSharingScreen ? stopScreenShare : startScreenShare}
            title={isSharingScreen ? "Stop Screen Sharing" : "Share Your Screen"}
          >
            <i className={`bi ${isSharingScreen ? "bi-display-fill" : "bi-display"} fs-5`} />
          </button>

          {/* Module C: Coding Workspace Toggle Button */}
          <button
            type="button"
            className={`btn rounded-circle p-2.5 shadow-sm ${
              activeViewMode === "coding" ? "btn-info text-white" : "btn-light text-dark"
            }`}
            style={{ width: "44px", height: "44px" }}
            onClick={() => handleSwitchViewMode(activeViewMode === "coding" ? "video" : "coding")}
            title={activeViewMode === "coding" ? "Switch to Video Grid" : "Open Coding Workspace"}
          >
            <i className="bi bi-code-slash fs-5" />
          </button>

          {/* Module E: Recording Controls (Host Only) */}
          {isHost && sessionStatus === "IN_PROGRESS" && (
            <>
              {isRecording ? (
                <>
                  {/* Pause / Resume Button */}
                  <button
                    type="button"
                    className={`btn rounded-circle p-2.5 shadow-sm ${
                      isRecordingPaused ? "btn-warning text-dark" : "btn-secondary text-white"
                    }`}
                    style={{ width: "44px", height: "44px" }}
                    onClick={handleTogglePauseRecording}
                    title={isRecordingPaused ? "Resume Recording" : "Pause Recording"}
                  >
                    <i className={`bi ${isRecordingPaused ? "bi-play-fill" : "bi-pause-fill"} fs-5`} />
                  </button>

                  {/* Stop Recording Button */}
                  <button
                    type="button"
                    className="btn rounded-circle p-2.5 shadow-sm btn-danger text-white animate-pulse"
                    style={{ width: "44px", height: "44px" }}
                    onClick={handleToggleRecording}
                    disabled={isStoppingRecording || isUploadingRecording}
                    title="Stop Recording Session"
                  >
                    {isStoppingRecording || isUploadingRecording ? (
                      <span className="spinner-border spinner-border-sm" />
                    ) : (
                      <i className="bi bi-stop-circle-fill fs-5" />
                    )}
                  </button>
                </>
              ) : (
                /* Start Recording Button */
                <button
                  type="button"
                  className="btn rounded-circle p-2.5 shadow-sm iq-room-bottom-record"
                  style={{ width: "44px", height: "44px" }}
                  onClick={handleToggleRecording}
                  disabled={isStartingRecording || isUploadingRecording}
                  title="Record Interview Session"
                >
                  {isStartingRecording ? (
                    <span className="spinner-border spinner-border-sm" />
                  ) : (
                    <i className="bi bi-record-circle-fill text-danger fs-5" />
                  )}
                </button>
              )}
            </>
          )}

          {/* Start Session (Host Only) */}
          {isHost && sessionStatus === "WAITING" && (
            <button
              type="button"
              className="btn btn-success d-inline-flex align-items-center gap-2 px-3.5 py-2 fw-semibold"
              onClick={handleStartSession}
              disabled={startingSession}
            >
              {startingSession ? (
                <span className="spinner-border spinner-border-sm" />
              ) : (
                <i className="bi bi-play-circle-fill" />
              )}
              <span>Start Interview</span>
            </button>
          )}

          {/* End Interview Session (Host Only) */}
          {isHost && sessionStatus === "IN_PROGRESS" && (
            <button
              type="button"
              className="btn btn-danger d-inline-flex align-items-center gap-2 px-3.5 py-2 fw-semibold"
              onClick={() => setShowEndModal(true)}
            >
              <i className="bi bi-stop-circle-fill" />
              <span>End Interview</span>
            </button>
          )}

          {/* Module D: Evaluate Candidate Button */}
          {isHost && (
            <button
              type="button"
              className="btn iq-room-bottom-evaluate d-inline-flex align-items-center gap-1.5 px-3 py-2 fw-semibold"
              onClick={() => setShowEvaluationModal(true)}
              title="Evaluate Candidate Feedback"
            >
              <i className="bi bi-clipboard-check-fill" />
              <span className="d-none d-sm-inline">Evaluate</span>
            </button>
          )}

          {/* Leave Session */}
          <button
            type="button"
            className="btn btn-outline-danger d-inline-flex align-items-center gap-1.5 px-3 py-2 fw-medium"
            onClick={handleExit}
          >
            <i className="bi bi-telephone-x-fill" />
            <span>Leave</span>
          </button>
        </div>

        {/* Right: Security & Encryption pill */}
        <div className="d-none d-sm-flex align-items-center gap-1.5 text-secondary" style={{ fontSize: "11px" }}>
          <i className="bi bi-shield-check text-success" />
          <span>Peer-to-Peer Encrypted</span>
        </div>
      </footer>

      {/* 7. END INTERVIEW CONFIRMATION MODAL */}
      {showEndModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.7)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg text-start" style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}>
              <div className="modal-header border-secondary border-opacity-25">
                <h5 className="modal-title fw-bold text-white">End Interview Session</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowEndModal(false)}
                />
              </div>
              <div className="modal-body">
                <p className="text-secondary small mb-3">
                  Are you sure you want to conclude this interview session?
                </p>
                <div className="p-3 rounded-3 bg-dark bg-opacity-50 small mb-2">
                  <div className="text-white fw-semibold mb-1">Session Outcomes:</div>
                  <ul className="text-secondary mb-0 ps-3">
                    <li>Session status will be recorded as <strong>COMPLETED</strong>.</li>
                    <li>All active participants will be notified and redirected.</li>
                    <li>Elapsed duration ({formattedTimer}) will be saved to audit history.</li>
                  </ul>
                </div>
              </div>
              <div className="modal-footer border-secondary border-opacity-25">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={() => setShowEndModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger px-3"
                  onClick={handleEndSession}
                  disabled={endingSession}
                >
                  {endingSession ? <span className="spinner-border spinner-border-sm me-1" /> : null}
                  Confirm & End Interview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. SETTINGS MODAL */}
      {showSettingsModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.7)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg text-start" style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}>
              <div className="modal-header border-secondary border-opacity-25">
                <h5 className="modal-title fw-bold text-white">Device Diagnostics</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowSettingsModal(false)}
                />
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="text-secondary small fw-semibold d-block mb-1">Microphone Devices</label>
                  {availableDevices.audio.length > 0 ? (
                    <ul className="list-group list-group-flush bg-transparent">
                      {availableDevices.audio.map((d, i) => (
                        <li key={d.deviceId || i} className="list-group-item bg-transparent text-white small border-secondary border-opacity-25 px-0">
                          <i className="bi bi-mic me-2 text-primary" />
                          {d.label || `Microphone ${i + 1}`}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted small">Default System Microphone</p>
                  )}
                </div>

                <div className="mb-3">
                  <label className="text-secondary small fw-semibold d-block mb-1">Camera Devices</label>
                  {availableDevices.video.length > 0 ? (
                    <ul className="list-group list-group-flush bg-transparent">
                      {availableDevices.video.map((d, i) => (
                        <li key={d.deviceId || i} className="list-group-item bg-transparent text-white small border-secondary border-opacity-25 px-0">
                          <i className="bi bi-camera-video me-2 text-primary" />
                          {d.label || `Camera ${i + 1}`}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted small">Default System Camera</p>
                  )}
                </div>

                <div className="p-3 bg-dark bg-opacity-50 rounded-3 small">
                  <span className="text-muted fw-semibold">STUN Server:</span>{" "}
                  <span className="text-white font-monospace">{iceServersRef.current[0]?.urls || "Google STUN"}</span>
                </div>
              </div>
              <div className="modal-footer border-secondary border-opacity-25">
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setShowSettingsModal(false)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9. CANDIDATE EVALUATION MODAL (MODULE D) */}
      <EvaluationModal
        interviewId={interviewId}
        isOpen={showEvaluationModal}
        onClose={() => setShowEvaluationModal(false)}
      />

      {/* 10. INTERVIEW RECORDINGS & SESSION AUDIT MODAL (MODULE E) */}
      <RecordingSessionModal
        interviewId={interviewId}
        isOpen={showRecordingAuditModal}
        onClose={() => setShowRecordingAuditModal(false)}
      />

      {/* 11. PARTICIPANT RECORDING CONSENT PROMPT (MODULE E) */}
      {showConsentPromptModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.85)", zIndex: 1070 }}
        >
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "460px" }}>
            <div className="modal-content shadow-lg border-0 rounded-4 bg-dark text-white p-4">
              <div className="d-flex align-items-center gap-3 mb-3">
                <div
                  className="rounded-3 bg-danger bg-opacity-25 p-2.5 d-flex align-items-center justify-content-center"
                  style={{ width: "42px", height: "42px" }}
                >
                  <i className="bi bi-camera-reels-fill text-danger fs-4" />
                </div>
                <div>
                  <h6 className="fw-bold text-white mb-0">Interview Recording Consent</h6>
                  <span className="text-secondary small" style={{ fontSize: "11px" }}>
                    Explicit Participant Authorization
                  </span>
                </div>
              </div>

              <p className="text-white-50 small mb-3">
                The interviewer (<strong>{consentPromptData?.hostName || "Host"}</strong>) has requested to record this technical interview for evaluation and quality audit.
                Microphone audio and webcam video will be recorded.
              </p>

              <div className="alert alert-warning bg-warning bg-opacity-10 border-warning border-opacity-25 text-warning small p-2.5 mb-4 d-flex align-items-center gap-2">
                <i className="bi bi-shield-lock-fill fs-5" />
                <div style={{ fontSize: "11px" }}>
                  Recording requires your explicit consent. You may decline or revoke your consent at any time during the interview.
                </div>
              </div>

              <div className="d-flex align-items-center justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary px-3"
                  onClick={() => handleRespondConsent(false)}
                >
                  Decline
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-success px-3.5 fw-semibold d-inline-flex align-items-center gap-1.5"
                  onClick={() => handleRespondConsent(true)}
                >
                  <i className="bi bi-check2-circle" />
                  <span>Grant Consent & Allow</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 12. HOST RECORDING CONSENT MANAGER MODAL (MODULE E) */}
      {showConsentManagerModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.8)", zIndex: 1070 }}
        >
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "480px" }}>
            <div className="modal-content shadow-lg border-0 rounded-4 bg-dark text-white p-4">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-shield-check text-primary fs-5" />
                  <h6 className="fw-bold text-white mb-0">Participant Recording Consent</h6>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowConsentManagerModal(false)}
                />
              </div>

              <p className="text-secondary small mb-3">
                Recording consent request has been sent to participants. The candidate must explicitly approve before recording can begin.
              </p>

              <div className="d-flex flex-column gap-2 mb-4">
                <div className="p-2.5 rounded-3 bg-black bg-opacity-40 border border-secondary border-opacity-25 d-flex align-items-center justify-content-between">
                  <div>
                    <div className="fw-semibold text-white small">
                      {roomData?.interview?.candidate?.firstName} {roomData?.interview?.candidate?.lastName} (Candidate)
                    </div>
                    <div className="text-secondary" style={{ fontSize: "11px" }}>
                      Mandatory explicit authorization
                    </div>
                  </div>
                  <div>
                    {consentRoster.find(
                      (c) => String(c.userId || c.participantId) === String(roomData?.interview?.candidate?._id)
                    )?.status === "GIVEN" ? (
                      <span className="badge bg-success-subtle text-success">Consent Granted</span>
                    ) : (
                      <span className="badge bg-warning-subtle text-warning d-inline-flex align-items-center gap-1">
                        <span className="spinner-border spinner-border-sm" style={{ width: "9px", height: "9px" }} />
                        <span>Awaiting Consent</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="d-flex align-items-center justify-content-between">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowConsentManagerModal(false)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                  onClick={handleToggleRecording}
                >
                  <i className="bi bi-record-circle" />
                  <span>Check & Start</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SUB-COMPONENT: Local Self Video Tile with synchronous stream binding
// ---------------------------------------------------------------------------
function LocalVideoTile({ stream, videoEnabled, isMirrored = true, style = {}, className = "" }) {
  const videoRef = useRef(null);

  const setNode = useCallback(
    (node) => {
      videoRef.current = node;
      if (node && stream && node.srcObject !== stream) {
        node.srcObject = stream;
      }
    },
    [stream]
  );

  useEffect(() => {
    if (videoRef.current && stream && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={setNode}
      autoPlay
      playsInline
      muted
      className={`w-100 h-100 object-fit-cover ${!videoEnabled || !stream ? "d-none" : ""} ${className}`}
      style={{
        transform: isMirrored ? "scaleX(-1)" : "none",
        ...style,
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// SUB-COMPONENT: Remote Peer Video Tile with stream binding
// ---------------------------------------------------------------------------
function RemoteVideoTile({ participant, stream, micEnabled, videoEnabled, isPresentation = false, compact = false }) {
  const videoRef = useRef(null);

  const setNode = useCallback(
    (node) => {
      videoRef.current = node;
      if (node && stream && node.srcObject !== stream) {
        node.srcObject = stream;
      }
    },
    [stream]
  );

  useEffect(() => {
    if (videoRef.current && stream && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div
      className={`position-relative w-100 h-100 rounded-4 overflow-hidden border border-secondary border-opacity-25 bg-black shadow-lg d-flex align-items-center justify-content-center`}
      style={{
        minHeight: compact ? "110px" : "220px",
        maxHeight: "100%",
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`w-100 h-100 ${isPresentation ? "object-fit-contain" : "object-fit-cover"} ${
          !videoEnabled || !stream ? "d-none" : ""
        }`}
      />

      {(!videoEnabled || !stream) && (
        <div className="d-flex flex-column align-items-center justify-content-center text-muted">
          <div
            className={`rounded-circle bg-secondary bg-opacity-25 d-flex align-items-center justify-content-center mb-1`}
            style={{ width: compact ? "36px" : "64px", height: compact ? "36px" : "64px" }}
          >
            <i className={`bi bi-person-fill ${compact ? "fs-5" : "fs-2"} text-secondary`} />
          </div>
          <span className="small text-secondary" style={{ fontSize: compact ? "10px" : "12px" }}>
            {participant?.name || "Participant"} {isPresentation ? "(Presenting)" : "(Camera off)"}
          </span>
        </div>
      )}

      {/* Participant Name & Status Overlay */}
      <div className="position-absolute bottom-0 start-0 p-2 d-flex align-items-center gap-1.5">
        <span
          className="badge bg-dark bg-opacity-75 text-white border border-secondary border-opacity-25 px-2 py-0.5"
          style={{ fontSize: compact ? "10px" : "12px" }}
        >
          {participant?.name || "Participant"}{" "}
          {participant?.role ? `(${participant.role === "CANDIDATE" ? "Candidate" : "Interviewer"})` : ""}
        </span>
        {!micEnabled && (
          <span className="badge bg-danger rounded-pill px-1.5 py-0.5" style={{ fontSize: compact ? "9px" : "11px" }}>
            <i className="bi bi-mic-mute-fill" />
          </span>
        )}
      </div>
    </div>
  );
}
