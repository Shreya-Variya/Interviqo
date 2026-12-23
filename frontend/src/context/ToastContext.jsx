import { createContext, useContext, useState, useCallback, useRef } from "react";

/**
 * FIX: Toast notification system — replaces inline alert banners.
 * Usage:
 *   const { showToast } = useToast();
 *   showToast("Company created!", "success");
 *   showToast("Something failed", "error");
 *   showToast("Heads up", "info");
 *   showToast("Warning!", "warning");
 */

const ToastContext = createContext(null);

let toastIdCounter = 0;

const TOAST_ICONS = {
  success: "✅",
  error: "❌",
  warning: "⚠️",
  info: "ℹ️",
};

const TOAST_CLASSES = {
  success: "bg-success text-white",
  error: "bg-danger text-white",
  warning: "bg-warning text-dark",
  info: "bg-info text-dark",
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef({});

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  }, []);

  const showToast = useCallback(
    (message, type = "info", duration = 4000) => {
      const id = ++toastIdCounter;
      setToasts((prev) => [...prev, { id, message, type }]);

      timersRef.current[id] = setTimeout(() => {
        removeToast(id);
      }, duration);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      {/* Toast Stack */}
      <div
        aria-live="polite"
        aria-atomic="false"
        style={{
          position: "fixed",
          bottom: "1.5rem",
          right: "1.5rem",
          zIndex: 9999,
          display: "flex",
          flexDirection: "column",
          gap: "0.5rem",
          maxWidth: "380px",
          width: "100%",
        }}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`d-flex align-items-start gap-2 p-3 rounded shadow ${TOAST_CLASSES[toast.type]}`}
            role="alert"
            style={{ animation: "fadeInUp 0.25s ease" }}
          >
            <span style={{ fontSize: "1.1rem", lineHeight: 1.4 }}>
              {TOAST_ICONS[toast.type]}
            </span>
            <span className="flex-grow-1 small fw-medium">{toast.message}</span>
            <button
              type="button"
              className="btn-close btn-close-white ms-1"
              style={{ fontSize: "0.65rem" }}
              aria-label="Dismiss"
              onClick={() => removeToast(toast.id)}
            />
          </div>
        ))}
      </div>

      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
