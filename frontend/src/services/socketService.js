import { io } from "socket.io-client";
import { authStorage } from "../utils/authStorage";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.VITE_API_BASE_URL
    ? import.meta.env.VITE_API_BASE_URL.replace("/api", "")
    : "http://localhost:5000");

let socketInstance = null;
let activeToken = null;

/**
 * Initialize or retrieve active authenticated Socket.IO instance
 */
export function getSocket() {
  const token = authStorage.getAccessToken();

  if (!token) {
    if (socketInstance) {
      disconnectSocket();
    }
    return null;
  }

  // If token changed or socket disconnected, re-instantiate
  if (socketInstance && activeToken !== token) {
    disconnectSocket();
  }

  if (!socketInstance) {
    activeToken = token;
    socketInstance = io(SOCKET_URL, {
      auth: { token },
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    socketInstance.on("connect", () => {
      // Announce dashboard subscription to server
      socketInstance.emit("dashboard:subscribe", {
        timestamp: new Date().toISOString(),
      });
    });

    socketInstance.on("connect_error", (err) => {
      console.warn("Real-time socket connection warning:", err.message);
    });
  }

  return socketInstance;
}

/**
 * Cleanly disconnect and destroy active socket instance
 */
export function disconnectSocket() {
  if (socketInstance) {
    try {
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
    } catch {
      // Non-fatal cleanup
    }
    socketInstance = null;
    activeToken = null;
  }
}

/**
 * Subscribe a callback to a specific socket event
 */
export function onSocketEvent(event, callback) {
  const socket = getSocket();
  if (socket && typeof callback === "function") {
    socket.on(event, callback);
  }
  return () => offSocketEvent(event, callback);
}

/**
 * Unsubscribe a callback from a specific socket event
 */
export function offSocketEvent(event, callback) {
  if (socketInstance && typeof callback === "function") {
    socketInstance.off(event, callback);
  }
}

export default {
  getSocket,
  disconnectSocket,
  onSocketEvent,
  offSocketEvent,
};
