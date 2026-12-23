import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../../hooks/useTheme";
import ThemeToggle from "../guest/ThemeToggle";
import EditProfileModal from "../common/EditProfileModal";
import useDashboardSocket from "../../hooks/useDashboardSocket";
import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../../services/notificationService";
import { resolveNotificationUrl } from "../../utils/notificationUrl";

const ROUTE_TITLES = {
  // Super Admin
  "/super-admin/dashboard": "Dashboard",
  "/super-admin/companies": "Companies",
  "/super-admin/users": "Users & Admins",
  "/super-admin/interviews": "Interviews",
  "/super-admin/analytics": "Analytics",
  "/super-admin/settings": "Settings",

  // Company Admin
  "/company-admin/dashboard": "Dashboard",
  "/company-admin/recruiters": "Recruiters",
  "/company-admin/interviewers": "Interviewers",
  "/company-admin/candidates": "Candidates",
  "/company-admin/jobs": "Job Postings",
  "/company-admin/applications": "Applications Pipeline",
  "/company-admin/interviews": "Interview Rounds",
  "/company-admin/subscription": "Subscription",
  "/company-admin/settings": "Settings",

  // Recruiter
  "/recruiter/dashboard": "Dashboard",
  "/recruiter/jobs": "Active Jobs",
  "/recruiter/candidates": "Candidate Pool",
  "/recruiter/applications": "Applications Pipeline",
  "/recruiter/interviews": "Interviews",
  "/recruiter/analytics": "Analytics",

  // Interviewer
  "/interviewer/dashboard": "Dashboard",
  "/interviewer/upcoming": "Upcoming Rounds",
  "/interviewer/interviews": "Interview History",
  "/interviewer/candidates": "Scorecards",

  // Candidate
  "/candidate/dashboard": "Dashboard",
  "/candidate/analytics": "Analytics",
  "/candidate/jobs": "Find Open Jobs",
  "/jobs": "Find Open Jobs",
  "/candidate/applications": "My Applications",
  "/candidate/interviews": "Scheduled Rounds",
  "/candidate/profile": "Profile",

  // Security
  "/change-password": "Change Password",
};

function getNavbarTitle(pathname) {
  if (ROUTE_TITLES[pathname]) {
    return ROUTE_TITLES[pathname];
  }

  // Dynamic fallback checks
  const path = pathname.toLowerCase();
  if (path.includes("/companies")) return "Companies";
  if (path.includes("/subscription")) return "Subscription";
  if (path.includes("/change-password")) return "Change Password";
  if (path.includes("/dashboard")) return "Dashboard";

  // Capitalize last route segment
  const segments = pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1];
  if (last) {
    return last
      .split("-")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  return "Dashboard";
}

function formatRole(role) {
  return (role || "User")
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatRelativeTime(date) {
  if (!date) return "";
  const now = Date.now();
  const diffMs = now - new Date(date).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHrs = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHrs / 24);

  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHrs < 24) return `${diffHrs}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(date).toLocaleDateString([], { month: "short", day: "numeric" });
}

function getInitials(user) {
  return (
    `${user?.firstName?.charAt(0) || ""}${user?.lastName?.charAt(0) || ""}`.toUpperCase() ||
    "U"
  );
}

function TopNavbar({ onMenuClick }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [showDropdown, setShowDropdown] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const dropdownRef = useRef(null);

  // In-app notifications state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false);
  const notificationDropdownRef = useRef(null);

  const title = getNavbarTitle(location.pathname);

  // Fetch notifications
  const currentUserId = user?._id || user?.id;
  const fetchNotifications = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const res = await getNotifications({ limit: 15 });
      if (res.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.error("Non-fatal: Failed to fetch notifications:", err.message);
    }
  }, [currentUserId]);

  // Initial load, 15s interval sync & live event listeners
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);

    const handleRefresh = () => fetchNotifications();
    window.addEventListener("interviqo:notification-refresh", handleRefresh);
    window.addEventListener("interviqo:interview-updated", handleRefresh);

    return () => {
      clearInterval(interval);
      window.removeEventListener("interviqo:notification-refresh", handleRefresh);
      window.removeEventListener("interviqo:interview-updated", handleRefresh);
    };
  }, [fetchNotifications]);

  // Real-time socket event listener for instant incoming notifications
  useDashboardSocket({
    "notification:new": (newNotif) => {
      if (newNotif) {
        setNotifications((prev) => [
          newNotif,
          ...prev.filter((n) => n._id !== newNotif._id),
        ].slice(0, 15));
        setUnreadCount((prev) => prev + 1);
        window.dispatchEvent(new CustomEvent("interviqo:notification-refresh"));
      }
    },
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
      if (
        notificationDropdownRef.current &&
        !notificationDropdownRef.current.contains(event.target)
      ) {
        setShowNotificationDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkAsRead = async (notificationId) => {
    try {
      const res = await markNotificationAsRead(notificationId);
      if (res.success) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === notificationId ? { ...n, isRead: true } : n))
        );
        setUnreadCount(res.data.unreadCount ?? Math.max(0, unreadCount - 1));
      }
    } catch (err) {
      console.error("Failed to mark notification as read:", err.message);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const res = await markAllNotificationsAsRead();
      if (res.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.error("Failed to mark all as read:", err.message);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <header className="iq-navbar">
        {/* Left: Mobile Toggle & Dynamic Route Title */}
        <div className="iq-navbar-left d-flex align-items-center gap-3">
          <button
            type="button"
            className="iq-mobile-menu"
            onClick={onMenuClick}
            aria-label="Open sidebar"
            title="Toggle Navigation"
          >
            <span className="fs-5">☰</span>
          </button>

          <span className="fw-bold fs-5 text-dark" style={{ letterSpacing: "-0.3px" }}>
            {title}
          </span>
        </div>

        {/* Right: Notifications, Theme Toggle & Profile Menu */}
        <div className="iq-navbar-right d-flex align-items-center gap-3">
          {/* Notification Bell Dropdown */}
          <div className="position-relative" ref={notificationDropdownRef}>
            <button
              type="button"
              className="btn btn-sm btn-light border-0 position-relative p-2 rounded-circle text-muted d-flex align-items-center justify-content-center shadow-none"
              style={{
                width: "36px",
                height: "36px",
                backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "#f3f4f6",
              }}
              onClick={() => {
                setShowNotificationDropdown((prev) => !prev);
                if (!showNotificationDropdown) {
                  fetchNotifications();
                }
              }}
              title="Notifications"
              aria-label="Notifications"
            >
              <i
                className={`bi ${unreadCount > 0 ? "bi-bell-fill text-primary" : "bi-bell"} fs-5`}
              />
              {unreadCount > 0 && (
                <span
                  className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger border border-white"
                  style={{ fontSize: "10px", padding: "3px 6px" }}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                  <span className="visually-hidden">unread notifications</span>
                </span>
              )}
            </button>

            {/* Notification Menu Card */}
            {showNotificationDropdown && (
              <div
                className="dropdown-menu dropdown-menu-end show border p-0 mt-2 custom-scroll"
                style={{
                  width: "320px",
                  maxWidth: "calc(100vw - 32px)",
                  borderRadius: "10px",
                  zIndex: 1060,
                  boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
                }}
              >
                <div className="px-3 py-2 border-bottom d-flex align-items-center justify-content-between bg-light rounded-top">
                  <div className="d-flex align-items-center gap-1.5">
                    <span className="fw-bold text-dark" style={{ fontSize: "13px" }}>Notifications</span>
                    {unreadCount > 0 && (
                      <span className="badge bg-primary-subtle text-primary rounded-pill" style={{ fontSize: "10px", padding: "2px 6px" }}>
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-link p-0 text-decoration-none text-primary"
                      style={{ fontSize: "11px" }}
                      onClick={handleMarkAllAsRead}
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                <div style={{ maxHeight: "300px", overflowY: "auto" }}>
                  {loadingNotifications ? (
                    <div className="text-center py-4 text-muted small">
                      <span className="spinner-border spinner-border-sm me-2" />
                      Loading notifications...
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="text-center py-4 text-muted small">
                      <i className="bi bi-bell-slash fs-3 d-block mb-1 text-secondary opacity-50" />
                      No notifications yet
                    </div>
                  ) : (
                    notifications.map((notif) => {
                      const isUnread = !notif.isRead;
                      const isScheduled = notif.type === "INTERVIEW_SCHEDULED";
                      const isRescheduled = notif.type === "INTERVIEW_RESCHEDULED";
                      const isCancelled = notif.type === "INTERVIEW_CANCELLED";
                      const isReminder = notif.type === "INTERVIEW_REMINDER";
                      const isAppUpdate =
                        notif.type === "APPLICATION_STATUS_UPDATED" ||
                        notif.type === "APPLICATION_STATUS_CHANGED";

                      const iconBg = isScheduled
                        ? "bg-primary-subtle text-primary"
                        : isRescheduled
                        ? "bg-warning-subtle text-warning-emphasis"
                        : isCancelled
                        ? "bg-danger-subtle text-danger"
                        : isReminder
                        ? "bg-info-subtle text-info-emphasis"
                        : isAppUpdate
                        ? "bg-success-subtle text-success"
                        : "bg-light text-secondary";

                      const iconClass = isScheduled
                        ? "bi-calendar-check"
                        : isRescheduled
                        ? "bi-arrow-repeat"
                        : isCancelled
                        ? "bi-x-circle"
                        : isReminder
                        ? "bi-clock-history"
                        : isAppUpdate
                        ? "bi-file-earmark-check"
                        : "bi-bell";

                      return (
                        <div
                          key={notif._id}
                          className={`px-3 py-2 border-bottom d-flex align-items-start gap-2.5 transition-colors ${
                            isUnread ? "bg-primary-subtle bg-opacity-10" : ""
                          }`}
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            if (isUnread) handleMarkAsRead(notif._id);
                            const targetUrl = resolveNotificationUrl(notif, user?.role);
                            if (targetUrl) {
                              navigate(targetUrl);
                              setShowNotificationDropdown(false);
                            }
                          }}
                        >
                          <div
                            className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${iconBg}`}
                            style={{ width: "28px", height: "28px", fontSize: "12px" }}
                          >
                            <i className={`bi ${iconClass}`} />
                          </div>

                          <div className="flex-grow-1 min-w-0">
                            <div className="d-flex align-items-center justify-content-between gap-1 mb-0.5">
                              <span
                                className={`text-dark text-truncate ${
                                  isUnread ? "fw-bold" : "fw-medium"
                                }`}
                                style={{ fontSize: "12px", maxWidth: "180px" }}
                              >
                                {notif.title}
                              </span>
                              <span
                                className="text-muted flex-shrink-0"
                                style={{ fontSize: "9.5px" }}
                              >
                                {formatRelativeTime(notif.createdAt)}
                              </span>
                            </div>
                            <p
                              className="text-muted mb-0"
                              style={{ fontSize: "11px", lineHeight: "1.3", wordBreak: "break-word" }}
                            >
                              {notif.message}
                            </p>
                          </div>

                          {isUnread && (
                            <span
                              className="rounded-circle bg-primary flex-shrink-0 mt-1.5"
                              style={{ width: "6px", height: "6px" }}
                              title="Unread"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-2 border-top bg-light text-center rounded-bottom">
                  <Link
                    to="/notifications"
                    className="btn btn-sm btn-link text-decoration-none text-primary fw-semibold p-0"
                    style={{ fontSize: "11px" }}
                    onClick={() => setShowNotificationDropdown(false)}
                  >
                    View All in Notification Center →
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Theme Toggle (Light & Dark Mode) */}
          <ThemeToggle isDark={isDark} onToggle={toggleTheme} />

          {/* User Profile Menu */}
          <div className="position-relative" ref={dropdownRef}>
            <button
              type="button"
              className="btn p-1 d-flex align-items-center gap-2 border-0 bg-transparent text-decoration-none shadow-none"
              onClick={() => setShowDropdown((prev) => !prev)}
              aria-expanded={showDropdown}
              title="Account Menu"
            >
              {user?.profileImage ? (
                <img
                  src={user.profileImage}
                  alt={user.firstName || "Profile"}
                  className="rounded-circle object-fit-cover border shadow-sm"
                  style={{ width: "38px", height: "38px" }}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                  style={{
                    width: "38px",
                    height: "38px",
                    background: "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                    fontSize: "14px",
                  }}
                >
                  {getInitials(user)}
                </div>
              )}

              <div className="text-start d-none d-md-block lh-sm">
                <div className="fw-semibold text-dark small text-truncate" style={{ maxWidth: "130px" }}>
                  {user ? `${user.firstName} ${user.lastName}` : "User"}
                </div>
                <div className="text-muted" style={{ fontSize: "11px" }}>
                  {formatRole(user?.role)}
                </div>
              </div>

              <i
                className="bi bi-chevron-down text-muted small ms-1"
                style={{
                  fontSize: "11px",
                  transition: "transform 0.2s ease",
                  transform: showDropdown ? "rotate(180deg)" : "rotate(0deg)",
                }}
              />
            </button>

            {/* Profile Dropdown Menu */}
            {showDropdown && (
              <div
                className="dropdown-menu dropdown-menu-end show shadow-lg border p-2 position-absolute end-0 mt-2"
                style={{
                  minWidth: "240px",
                  borderRadius: "12px",
                  zIndex: 1050,
                }}
              >
                {/* User Summary Header */}
                <div className="px-3 py-2 mb-1">
                  <div className="fw-bold text-dark text-truncate">
                    {user ? `${user.firstName} ${user.lastName}` : "User"}
                  </div>
                  <div className="text-muted small text-truncate" style={{ fontSize: "12px" }}>
                    {user?.email}
                  </div>
                  <span
                    className="badge bg-primary-subtle text-primary border border-primary-subtle mt-1"
                    style={{ fontSize: "10px" }}
                  >
                    {formatRole(user?.role)}
                  </span>
                </div>

                <hr className="my-1 border-secondary border-opacity-10" />

                {/* Option 1: Edit Profile */}
                <button
                  type="button"
                  className="dropdown-item py-2 px-3 rounded-2 d-flex align-items-center gap-2"
                  onClick={() => {
                    setShowDropdown(false);
                    setIsEditProfileOpen(true);
                  }}
                >
                  <i className="bi bi-person-gear text-primary fs-6" />
                  <span className="small fw-medium">Edit Profile</span>
                </button>

                {/* Option 2: Change Password */}
                <button
                  type="button"
                  className="dropdown-item py-2 px-3 rounded-2 d-flex align-items-center gap-2"
                  onClick={() => {
                    setShowDropdown(false);
                    navigate("/change-password");
                  }}
                >
                  <i className="bi bi-shield-lock text-info fs-6" />
                  <span className="small fw-medium">Change Password</span>
                </button>

                <hr className="my-1 border-secondary border-opacity-10" />

                {/* Option 3: Logout */}
                <button
                  type="button"
                  className="dropdown-item py-2 px-3 rounded-2 d-flex align-items-center gap-2 text-danger"
                  onClick={() => {
                    setShowDropdown(false);
                    handleLogout();
                  }}
                >
                  <i className="bi bi-box-arrow-right text-danger fs-6" />
                  <span className="small fw-medium">Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Edit Profile Modal */}
      <EditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
      />
    </>
  );
}

export default TopNavbar;
