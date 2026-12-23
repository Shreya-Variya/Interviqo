import { useState, useEffect, useRef } from "react";
import { getSocket } from "../services/socketService";

/**
 * Custom React hook for real-time dashboard updates via Socket.IO
 * 
 * @param {Object} eventHandlers - Map of socket event names to callback functions
 * @param {Array} dependencies - React dependency list for re-attaching handlers if needed
 * @returns {Object} { isConnected, lastEvent, lastUpdated }
 */
export function useDashboardSocket(eventHandlers = {}, dependencies = []) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Keep a stable ref to event handlers to prevent needless listener re-binds
  const handlersRef = useRef(eventHandlers);
  useEffect(() => {
    handlersRef.current = eventHandlers;
  }, [eventHandlers, ...dependencies]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleConnect = () => {
      setIsConnected(true);
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    if (socket.connected) {
      setIsConnected(true);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    // Dynamic listener wrapper for registered events
    const registeredEntries = Object.entries(handlersRef.current || {});
    const activeListeners = [];

    registeredEntries.forEach(([eventName, handler]) => {
      if (typeof handler === "function") {
        const listener = (payload) => {
          setLastEvent({ event: eventName, payload, timestamp: new Date() });
          setLastUpdated(new Date());
          try {
            handler(payload);
          } catch (err) {
            console.error(`Error in socket handler for ${eventName}:`, err);
          }
        };

        socket.on(eventName, listener);
        activeListeners.push({ eventName, listener });
      }
    });

    // Custom DOM refresh fallback listener (for local coordination)
    const handleDOMRefresh = (e) => {
      setLastUpdated(new Date());
      if (typeof handlersRef.current["dashboard:refresh"] === "function") {
        handlersRef.current["dashboard:refresh"](e.detail);
      }
    };
    window.addEventListener("interviqo:dashboard-refresh", handleDOMRefresh);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);

      activeListeners.forEach(({ eventName, listener }) => {
        socket.off(eventName, listener);
      });

      window.removeEventListener("interviqo:dashboard-refresh", handleDOMRefresh);
    };
  }, [...dependencies]);

  return {
    isConnected,
    lastEvent,
    lastUpdated,
  };
}

export default useDashboardSocket;
