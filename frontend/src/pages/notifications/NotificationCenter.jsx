import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import usePageTitle from "../../hooks/usePageTitle";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  getNotificationPreferences,
  updateNotificationPreferences,
  getNotificationAnalytics,
} from "../../services/notificationService";
import { resolveNotificationUrl } from "../../utils/notificationUrl";

function NotificationCenter() {
  usePageTitle("Notification Center");
  const { user } = useAuth();
  const navigate = useNavigate();

  // Active top-level tab: "inbox" | "preferences" | "analytics"
  const [activeTab, setActiveTab] = useState("inbox");

  // Inbox state
  const [notifications, setNotifications] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);

  // Preferences state
  const [preferences, setPreferences] = useState(null);
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSuccessMsg, setPrefsSuccessMsg] = useState("");

  // Analytics state
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [selectedRange, setSelectedRange] = useState("30d");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [hoverIndex, setHoverIndex] = useState(null);

  const [actionMessage, setActionMessage] = useState({ text: "", type: "success" });

  const showFeedback = (text, type = "success") => {
    setActionMessage({ text, type });
    setTimeout(() => setActionMessage({ text: "", type: "success" }), 3500);
  };

  // Fetch notifications
  const fetchNotifications = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await getNotifications({
        page,
        limit: 15,
        unreadOnly,
        category: selectedCategory !== "ALL" ? selectedCategory : undefined,
        search: searchQuery.trim() || undefined,
      });

      if (res?.success) {
        setNotifications(res.data?.notifications || []);
        if (res.data?.pagination) setPagination(res.data.pagination);
        setUnreadCount(res.data?.unreadCount || 0);
      }
    } catch (err) {
      console.error("Failed to fetch notifications:", err);
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, selectedCategory, searchQuery]);

  // Fetch preferences
  const fetchPreferences = useCallback(async () => {
    try {
      setPrefsLoading(true);
      const res = await getNotificationPreferences();
      if (res?.success) {
        setPreferences(res.data?.preferences);
      }
    } catch (err) {
      console.error("Failed to load preferences:", err);
    } finally {
      setPrefsLoading(false);
    }
  }, []);

  // Fetch analytics
  const fetchAnalytics = useCallback(async () => {
    try {
      setAnalyticsLoading(true);
      const params = { range: selectedRange };
      if (selectedRange === "custom" && customStartDate && customEndDate) {
        params.startDate = customStartDate;
        params.endDate = customEndDate;
      }
      const res = await getNotificationAnalytics(params);
      if (res?.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      console.error("Failed to load notification analytics:", err);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [selectedRange, customStartDate, customEndDate]);

  // Load data based on active tab
  useEffect(() => {
    if (activeTab === "inbox") {
      fetchNotifications(1);
    } else if (activeTab === "preferences") {
      fetchPreferences();
    } else if (activeTab === "analytics") {
      fetchAnalytics();
    }
  }, [activeTab, fetchNotifications, fetchPreferences, fetchAnalytics]);

  // Mark single notification as read
  const handleMarkAsRead = async (notificationId) => {
    try {
      const res = await markNotificationAsRead(notificationId);
      if (res?.success) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === notificationId ? { ...n, isRead: true, readAt: new Date() } : n))
        );
        setUnreadCount(res.data?.unreadCount ?? Math.max(0, unreadCount - 1));
        window.dispatchEvent(new Event("interviqo:notification-refresh"));
      }
    } catch (err) {
      console.error("Failed to mark as read:", err);
    }
  };

  // Mark all as read
  const handleMarkAllAsRead = async () => {
    try {
      const res = await markAllNotificationsAsRead();
      if (res?.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: new Date() })));
        setUnreadCount(0);
        showFeedback("All notifications marked as read");
        window.dispatchEvent(new Event("interviqo:notification-refresh"));
      }
    } catch (err) {
      console.error("Failed to mark all as read:", err);
    }
  };

  // Delete notification
  const handleDeleteNotification = async (notificationId) => {
    try {
      const res = await deleteNotification(notificationId);
      if (res?.success) {
        setNotifications((prev) => prev.filter((n) => n._id !== notificationId));
        setUnreadCount(res.data?.unreadCount ?? unreadCount);
        showFeedback("Notification deleted");
        window.dispatchEvent(new Event("interviqo:notification-refresh"));
      }
    } catch (err) {
      showFeedback("Failed to delete notification", "danger");
    }
  };

  // Save Preferences
  const handleSavePreferences = async (e) => {
    e.preventDefault();
    if (!preferences) return;
    try {
      setSavingPrefs(true);
      setPrefsSuccessMsg("");
      const res = await updateNotificationPreferences(preferences);
      if (res?.success) {
        setPreferences(res.data?.preferences);
        setPrefsSuccessMsg("Notification preferences updated successfully!");
        setTimeout(() => setPrefsSuccessMsg(""), 4000);
      }
    } catch (err) {
      console.error("Failed to update preferences:", err);
    } finally {
      setSavingPrefs(false);
    }
  };

  const getCategoryIcon = (category, type) => {
    switch (category) {
      case "INTERVIEWS":
        return <i className="bi bi-calendar-check text-primary" />;
      case "APPLICATIONS":
        return <i className="bi bi-briefcase text-info" />;
      case "EVALUATIONS":
        return <i className="bi bi-clipboard-check text-success" />;
      case "SUBSCRIPTIONS":
        return <i className="bi bi-award text-warning" />;
      case "SYSTEM":
        return <i className="bi bi-shield-check text-danger" />;
      default:
        return <i className="bi bi-bell text-secondary" />;
    }
  };

  const categories = [
    { key: "ALL", label: "All Categories" },
    { key: "APPLICATIONS", label: "Applications" },
    { key: "INTERVIEWS", label: "Interviews" },
    { key: "EVALUATIONS", label: "Evaluations" },
    { key: "SUBSCRIPTIONS", label: "Subscriptions" },
    { key: "SYSTEM", label: "System & Alerts" },
  ];

  return (
    <div className="container-fluid py-4" style={{ paddingBottom: "110px" }}>
      {/* Top Header Card */}
      <div className="iq-card p-4 mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center"
              style={{ width: "48px", height: "48px" }}
            >
              <i className="bi bi-bell fs-4" />
            </div>
            <div>
              <h1 className="h5 fw-bold text-dark mb-1">Notification Center</h1>
              <p className="text-secondary small mb-0">
                Manage your real-time alerts, email subscriptions, and delivery history
              </p>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="d-flex align-items-center gap-2 bg-light p-1 rounded border">
            <button
              type="button"
              className={`btn btn-sm ${
                activeTab === "inbox" ? "btn-primary text-white" : "btn-light border-0 text-secondary"
              }`}
              style={{ fontSize: "13px", padding: "5px 14px" }}
              onClick={() => setActiveTab("inbox")}
            >
              <i className="bi bi-inbox me-1" />
              Inbox {unreadCount > 0 && <span className="badge bg-white text-primary ms-1">{unreadCount}</span>}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${
                activeTab === "preferences" ? "btn-primary text-white" : "btn-light border-0 text-secondary"
              }`}
              style={{ fontSize: "13px", padding: "5px 14px" }}
              onClick={() => setActiveTab("preferences")}
            >
              <i className="bi bi-sliders me-1" />
              Preferences
            </button>
            {(user?.role === "SUPER_ADMIN" || user?.role === "COMPANY_ADMIN") && (
              <button
                type="button"
                className={`btn btn-sm ${
                  activeTab === "analytics" ? "btn-primary text-white" : "btn-light border-0 text-secondary"
                }`}
                style={{ fontSize: "13px", padding: "5px 14px" }}
                onClick={() => setActiveTab("analytics")}
              >
                <i className="bi bi-graph-up me-1" />
                Delivery Analytics
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Action feedback toast */}
      {actionMessage.text && (
        <div className={`alert alert-${actionMessage.type} py-2 px-3 small mb-3 d-flex align-items-center gap-2`}>
          <i className="bi bi-check-circle-fill" />
          <span>{actionMessage.text}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: INBOX & NOTIFICATION CENTER                       */}
      {/* ======================================================== */}
      {activeTab === "inbox" && (
        <div className="iq-card p-4">
          {/* Controls bar: search, category pills, unread toggle */}
          <div className="row g-2 align-items-center justify-content-between mb-3 border-bottom pb-3">
            <div className="col-12 col-md-6 d-flex flex-wrap align-items-center gap-1">
              <button
                type="button"
                className={`btn btn-sm ${!unreadOnly ? "btn-dark text-white fw-semibold" : "btn-light border"}`}
                style={{ fontSize: "12px" }}
                onClick={() => setUnreadOnly(false)}
              >
                All
              </button>
              <button
                type="button"
                className={`btn btn-sm ${unreadOnly ? "btn-dark text-white fw-semibold" : "btn-light border"}`}
                style={{ fontSize: "12px" }}
                onClick={() => setUnreadOnly(true)}
              >
                Unread Only ({unreadCount})
              </button>

              <div className="vr mx-1 d-none d-sm-block" style={{ height: "20px" }} />

              {/* Category Dropdown */}
              <select
                className="form-select form-select-sm"
                style={{ width: "auto", fontSize: "12px" }}
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-12 col-md-6 d-flex align-items-center justify-content-md-end gap-2">
              <div className="input-group input-group-sm" style={{ maxWidth: "240px" }}>
                <span className="input-group-text bg-white border-end-0">
                  <i className="bi bi-search text-secondary" />
                </span>
                <input
                  type="text"
                  className="form-control border-start-0"
                  placeholder="Search alerts..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary text-nowrap"
                  style={{ fontSize: "12px" }}
                  onClick={handleMarkAllAsRead}
                >
                  <i className="bi bi-check2-all me-1" />
                  Mark All Read
                </button>
              )}
            </div>
          </div>

          {/* Notifications List */}
          {loading ? (
            <div className="p-5 text-center">
              <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
              <div className="text-secondary small">Loading your notifications...</div>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-5 text-center bg-light rounded border border-dashed">
              <i className="bi bi-bell-slash text-secondary fs-1 d-block mb-2" />
              <h5 className="h6 fw-bold text-dark mb-1">No Notifications Found</h5>
              <p className="text-secondary small mb-0">
                {unreadOnly
                  ? "You have caught up with all your notifications!"
                  : searchQuery || selectedCategory !== "ALL"
                  ? "No notifications match your current search or category filter."
                  : "You do not have any notifications at the moment."}
              </p>
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {notifications.map((notif) => {
                const isUnread = !notif.isRead;
                return (
                  <div
                    key={notif._id}
                    className={`p-3 rounded border d-flex align-items-start gap-3 transition-colors ${
                      isUnread ? "bg-primary-subtle bg-opacity-10 border-primary-subtle" : "bg-white"
                    }`}
                  >
                    <div
                      className="rounded-circle bg-light border d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: "36px", height: "36px" }}
                    >
                      {getCategoryIcon(notif.category, notif.type)}
                    </div>

                    <div className="flex-grow-1 min-w-0">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-1 mb-1">
                        <div className="d-flex align-items-center gap-2">
                          <span className={`text-dark small ${isUnread ? "fw-bold" : "fw-semibold"}`}>
                            {notif.title}
                          </span>
                          <span className="badge bg-light text-secondary border" style={{ fontSize: "10px" }}>
                            {notif.category}
                          </span>
                        </div>
                        <span className="text-muted" style={{ fontSize: "11px" }}>
                          {notif.createdAt ? new Date(notif.createdAt).toLocaleString() : ""}
                        </span>
                      </div>

                      <p className="text-secondary small mb-2" style={{ lineHeight: "1.4" }}>
                        {notif.message}
                      </p>

                      <div className="d-flex align-items-center gap-2">
                        {(() => {
                          const targetUrl = resolveNotificationUrl(notif, user?.role);
                          return targetUrl ? (
                            <Link
                              to={targetUrl}
                              className="btn btn-sm btn-link p-0 text-decoration-none small text-primary fw-medium"
                              onClick={() => {
                                if (isUnread) handleMarkAsRead(notif._id);
                              }}
                            >
                              Open Link →
                            </Link>
                          ) : null;
                        })()}

                        {isUnread && (
                          <button
                            type="button"
                            className="btn btn-sm btn-link p-0 text-decoration-none small text-secondary"
                            onClick={() => handleMarkAsRead(notif._id)}
                          >
                            Mark Read
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Delete action */}
                    <button
                      type="button"
                      className="btn btn-sm btn-light border text-danger opacity-75 hover-opacity-100 flex-shrink-0"
                      style={{ padding: "4px 8px" }}
                      title="Delete Notification"
                      onClick={() => handleDeleteNotification(notif._id)}
                    >
                      <i className="bi bi-trash" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="d-flex align-items-center justify-content-between pt-3 border-top mt-3">
              <span className="text-secondary small">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} Total)
              </span>
              <div className="btn-group btn-group-sm">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchNotifications(pagination.page - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchNotifications(pagination.page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: PREFERENCES & SETTINGS                            */}
      {/* ======================================================== */}
      {activeTab === "preferences" && (
        <div className="iq-card p-4">
          <div className="mb-4">
            <h2 className="h6 fw-bold mb-1 text-dark">Notification & Communication Preferences</h2>
            <p className="text-secondary small mb-0">
              Customize which alerts you receive inside Interviqo and via email
            </p>
          </div>

          {prefsSuccessMsg && (
            <div className="alert alert-success py-2 px-3 small mb-3 d-flex align-items-center gap-2">
              <i className="bi bi-check-circle-fill" />
              <span>{prefsSuccessMsg}</span>
            </div>
          )}

          {prefsLoading ? (
            <div className="p-5 text-center">
              <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
              <div className="text-secondary small">Loading your preferences...</div>
            </div>
          ) : preferences ? (
            <form onSubmit={handleSavePreferences}>
              {/* Master Switches */}
              <div className="p-3 bg-light rounded border mb-4">
                <h6 className="fw-bold text-dark small mb-3">Master Delivery Switches</h6>
                <div className="row g-3">
                  <div className="col-12 col-sm-6">
                    <div className="form-check form-switch">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        role="switch"
                        id="inAppMaster"
                        checked={preferences.inAppEnabled}
                        onChange={(e) =>
                          setPreferences({ ...preferences, inAppEnabled: e.target.checked })
                        }
                      />
                      <label className="form-check-label small fw-semibold text-dark" htmlFor="inAppMaster">
                        In-App Notifications
                      </label>
                      <div className="text-secondary small" style={{ fontSize: "11px" }}>
                        Receive real-time alerts and badges inside the Interviqo app
                      </div>
                    </div>
                  </div>

                  <div className="col-12 col-sm-6">
                    <div className="form-check form-switch">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        role="switch"
                        id="emailMaster"
                        checked={preferences.emailEnabled}
                        onChange={(e) =>
                          setPreferences({ ...preferences, emailEnabled: e.target.checked })
                        }
                      />
                      <label className="form-check-label small fw-semibold text-dark" htmlFor="emailMaster">
                        Email Notifications
                      </label>
                      <div className="text-secondary small" style={{ fontSize: "11px" }}>
                        Receive schedule confirmations and status updates in your email inbox
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Category-wise settings */}
              <h6 className="fw-bold text-dark small mb-3">Channel Preferences by Event Category</h6>
              <div className="table-responsive mb-4">
                <table className="table table-bordered align-middle mb-0">
                  <thead className="table-light small">
                    <tr>
                      <th>Event Category</th>
                      <th className="text-center" style={{ width: "140px" }}>In-App Alert</th>
                      <th className="text-center" style={{ width: "140px" }}>Email Notification</th>
                    </tr>
                  </thead>
                  <tbody className="small">
                    {[
                      {
                        key: "applicationUpdates",
                        label: "Application Updates & Submissions",
                        desc: "New applicant submissions, status changes, and stage advances",
                      },
                      {
                        key: "interviewSchedules",
                        label: "Interview Scheduling & Assignments",
                        desc: "New interview round booked, rescheduled, or cancelled",
                      },
                      {
                        key: "interviewReminders",
                        label: "Upcoming Interview Reminders",
                        desc: "Automated reminders before an interview session starts",
                      },
                      {
                        key: "evaluationReminders",
                        label: "Evaluations & Feedback Reminders",
                        desc: "Interviewer scorecards submitted or pending evaluations",
                      },
                      {
                        key: "systemAnnouncements",
                        label: "System Alerts & Platform Notices",
                        desc: "Security notifications, company registrations, and subscription notices",
                      },
                    ].map((cat) => {
                      const catPrefs = preferences.categories?.[cat.key] || { inApp: true, email: true };
                      return (
                        <tr key={cat.key}>
                          <td>
                            <div className="fw-semibold text-dark">{cat.label}</div>
                            <div className="text-secondary" style={{ fontSize: "11px" }}>{cat.desc}</div>
                          </td>
                          <td className="text-center">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={catPrefs.inApp}
                              onChange={(e) =>
                                setPreferences({
                                  ...preferences,
                                  categories: {
                                    ...preferences.categories,
                                    [cat.key]: {
                                      ...catPrefs,
                                      inApp: e.target.checked,
                                    },
                                  },
                                })
                              }
                            />
                          </td>
                          <td className="text-center">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={catPrefs.email}
                              onChange={(e) =>
                                setPreferences({
                                  ...preferences,
                                  categories: {
                                    ...preferences.categories,
                                    [cat.key]: {
                                      ...catPrefs,
                                      email: e.target.checked,
                                    },
                                  },
                                })
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Reminder Lead Time */}
              <div className="row g-3 mb-4">
                <div className="col-12 col-md-6">
                  <label className="form-label small fw-semibold text-dark">
                    Automated Interview Reminder Lead Time
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={preferences.reminderLeadHours || 24}
                    onChange={(e) =>
                      setPreferences({
                        ...preferences,
                        reminderLeadHours: parseInt(e.target.value, 10),
                      })
                    }
                  >
                    <option value={1}>1 hour before session</option>
                    <option value={2}>2 hours before session</option>
                    <option value={6}>6 hours before session</option>
                    <option value={12}>12 hours before session</option>
                    <option value={24}>24 hours before session (Recommended)</option>
                    <option value={48}>48 hours before session</option>
                  </select>
                  <div className="text-secondary small mt-1" style={{ fontSize: "11px" }}>
                    Interviqo's reminder service scans upcoming sessions and delivers automated alerts.
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-sm d-flex align-items-center gap-2"
                disabled={savingPrefs}
              >
                {savingPrefs ? (
                  <>
                    <span className="spinner-border spinner-border-sm" role="status" />
                    <span>Saving Preferences...</span>
                  </>
                ) : (
                  <>
                    <i className="bi bi-check2" />
                    <span>Save Preferences</span>
                  </>
                )}
              </button>
            </form>
          ) : null}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: ANALYTICS & DELIVERY PERFORMANCE                  */}
      {/* ======================================================== */}
      {activeTab === "analytics" && (
        <div>
          {/* Header & Date Range Filter */}
          <div className="iq-card p-4 mb-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div>
                <h2 className="h6 fw-bold mb-0 text-dark">Notification & Email Delivery Performance</h2>
                <p className="text-secondary small mb-0">
                  Database-verified metrics across in-app alerts and email dispatches
                </p>
              </div>

              <div className="d-flex align-items-center gap-1 bg-light p-1 rounded border">
                {["7d", "30d", "90d"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`btn btn-sm ${
                      selectedRange === r ? "btn-primary text-white" : "btn-light border-0 text-secondary"
                    }`}
                    style={{ fontSize: "12px", padding: "3px 10px" }}
                    onClick={() => setSelectedRange(r)}
                  >
                    {r.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Summary KPI Cards */}
          <div className="row g-3 mb-4">
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="text-secondary small">Total Notifications</span>
                <div className="fs-3 fw-bold text-dark mt-1">
                  {analytics?.overview?.totalNotifications ?? 0}
                </div>
                <div className="text-secondary small" style={{ fontSize: "11px" }}>
                  In selected date window
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="text-secondary small">Read Rate</span>
                <div className="fs-3 fw-bold text-success mt-1">
                  {analytics?.overview?.readRatePercent ?? 0}%
                </div>
                <div className="text-secondary small" style={{ fontSize: "11px" }}>
                  {analytics?.overview?.totalRead ?? 0} read / {analytics?.overview?.totalUnread ?? 0} unread
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="text-secondary small">Emails Tracked</span>
                <div className="fs-3 fw-bold text-primary mt-1">
                  {analytics?.overview?.totalEmailsTracked ?? 0}
                </div>
                <div className="text-secondary small" style={{ fontSize: "11px" }}>
                  Schedule, reminder & status updates
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="text-secondary small">Email Delivery Success Rate</span>
                <div className="fs-3 fw-bold text-info mt-1">
                  {analytics?.overview?.emailSuccessRate ?? 100}%
                </div>
                <div className="text-secondary small" style={{ fontSize: "11px" }}>
                  {analytics?.overview?.emailSent ?? 0} sent • {analytics?.overview?.emailFailed ?? 0} failed
                </div>
              </div>
            </div>
          </div>

          {/* Time Series SVG Chart */}
          <div className="iq-card p-4 mb-4">
            <h6 className="fw-bold text-dark small mb-3">Daily Notification & Email Volume Trends</h6>
            {analyticsLoading ? (
              <div className="p-5 text-center">
                <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
                <div className="text-secondary small">Loading trends...</div>
              </div>
            ) : analytics?.timeSeries?.length > 0 ? (
              <div>
                <svg
                  viewBox="0 0 700 180"
                  className="w-100"
                  style={{ maxHeight: "200px", overflow: "visible" }}
                >
                  {analytics.timeSeries.map((d, i) => {
                    const max = Math.max(...analytics.timeSeries.map((t) => t.total || 0), 5);
                    const x = 40 + (i / Math.max(1, analytics.timeSeries.length - 1)) * 620;
                    const y = 155 - ((d.total || 0) / max) * 130;
                    return (
                      <g key={i}>
                        <circle
                          cx={x}
                          cy={y}
                          r={hoverIndex === i ? 5 : 3}
                          fill="#6366f1"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                          style={{ cursor: "pointer" }}
                          onMouseEnter={() => setHoverIndex(i)}
                          onMouseLeave={() => setHoverIndex(null)}
                        />
                      </g>
                    );
                  })}
                </svg>

                {hoverIndex !== null && analytics?.timeSeries?.[hoverIndex] && (
                  <div className="p-2 bg-dark text-white rounded small text-center mt-2" style={{ fontSize: "11px" }}>
                    <span className="fw-bold me-2">{analytics.timeSeries[hoverIndex].date}:</span>
                    <span>Total: {analytics.timeSeries[hoverIndex].total}</span> •{" "}
                    <span className="text-success">Read: {analytics.timeSeries[hoverIndex].read}</span> •{" "}
                    <span className="text-info">Emails: {analytics.timeSeries[hoverIndex].emailSent}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 text-center text-secondary small bg-light rounded border border-dashed">
                No notification trends recorded in this date range.
              </div>
            )}
          </div>

          {/* Recent Delivery Logs */}
          <div className="iq-card p-4">
            <h6 className="fw-bold text-dark small mb-3">Recent Notification & Email Delivery Audit Log</h6>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th>Alert Title</th>
                    <th>Category</th>
                    <th>In-App Status</th>
                    <th>Email Status</th>
                    <th>Recipient</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics?.recentLogs || []).map((log) => (
                    <tr key={log._id}>
                      <td className="fw-semibold text-dark">{log.title}</td>
                      <td>
                        <span className="badge bg-light text-secondary border">{log.category}</span>
                      </td>
                      <td>
                        <span className={`badge ${log.isRead ? "bg-success" : "bg-warning text-dark"}`}>
                          {log.isRead ? "Read" : "Unread"}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            log.emailStatus === "SENT" || log.emailStatus === "DELIVERED"
                              ? "bg-success"
                              : log.emailStatus === "FAILED"
                              ? "bg-danger"
                              : "bg-light text-secondary border"
                          }`}
                        >
                          {log.emailStatus}
                        </span>
                      </td>
                      <td className="text-secondary">{log.emailRecipient || "—"}</td>
                      <td className="text-muted">{new Date(log.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationCenter;
