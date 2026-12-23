import { useState, useMemo } from "react";

/**
 * RecentActivitiesFeed
 * Real-time timeline feed of cross-platform events
 */
export default function RecentActivitiesFeed({ activities = [], loading = false }) {
  const [filterType, setFilterType] = useState("ALL");

  const filterOptions = [
    { key: "ALL", label: "All" },
    { key: "COMPANY", label: "Companies" },
    { key: "USER", label: "Users" },
    { key: "JOB", label: "Jobs" },
    { key: "APPLICATION", label: "Applications" },
    { key: "INTERVIEW", label: "Interviews" },
    { key: "SUBSCRIPTION", label: "Subscriptions" },
  ];

  const filteredActivities = useMemo(() => {
    if (filterType === "ALL") return activities;
    return activities.filter((act) => {
      const typeStr = (act.type || "").toUpperCase();
      const catStr = (act.category || "").toUpperCase();
      const titleStr = (act.title || "").toUpperCase();
      return (
        typeStr.includes(filterType) ||
        catStr.includes(filterType) ||
        titleStr.includes(filterType)
      );
    });
  }, [activities, filterType]);

  const getActivityIcon = (type) => {
    const t = (type || "").toUpperCase();
    if (t.includes("COMPANY") || t.includes("ORGANIZATION")) {
      return { icon: "bi-buildings", colorClass: "text-primary bg-primary-subtle" };
    }
    if (t.includes("USER")) {
      return { icon: "bi-person-plus", colorClass: "text-info bg-info-subtle" };
    }
    if (t.includes("JOB") || t.includes("HIRING")) {
      return { icon: "bi-briefcase", colorClass: "text-success bg-success-subtle" };
    }
    if (t.includes("APPLICATION")) {
      return { icon: "bi-file-earmark-person", colorClass: "text-warning bg-warning-subtle" };
    }
    if (t.includes("INTERVIEW")) {
      return { icon: "bi-camera-video", colorClass: "text-danger bg-danger-subtle" };
    }
    if (t.includes("SUBSCRIPTION")) {
      return { icon: "bi-credit-card", colorClass: "text-purple bg-purple-subtle" };
    }
    return { icon: "bi-bell", colorClass: "text-secondary bg-secondary-subtle" };
  };

  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return "Recently";
    const now = new Date();
    const past = new Date(timestamp);
    const diffSecs = Math.floor((now - past) / 1000);

    if (diffSecs < 60) return "Just now";
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return past.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4 h-100">
      {/* Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-clock-history text-primary" />
            Live Platform Activity
          </h2>
          <p className="text-muted small mb-0">Cross-tenant activity stream recorded in real time</p>
        </div>

        {/* Filter Pills */}
        <div className="d-flex flex-wrap gap-1 iq-sa-mobile-pills">
          {filterOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`btn btn-sm rounded-pill px-2 py-0 ${
                filterType === opt.key
                  ? "btn-primary shadow-sm"
                  : "btn-outline-secondary border-0 text-muted"
              }`}
              style={{ fontSize: "11px" }}
              onClick={() => setFilterType(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Activities Timeline */}
      {loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading activity stream...</div>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="text-center py-5 text-muted small">
          <i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
          No activities found for this filter.
        </div>
      ) : (
        <div
          className="timeline-container pe-1"
          style={{ maxHeight: "420px", overflowY: "auto" }}
        >
          {filteredActivities.map((act) => {
            const { icon, colorClass } = getActivityIcon(act.type);
            return (
              <div
                key={act.id}
                className="d-flex align-items-start gap-3 py-2 border-bottom border-light position-relative"
              >
                <div
                  className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${colorClass}`}
                  style={{ width: "32px", height: "32px", fontSize: "14px" }}
                >
                  <i className={`bi ${icon}`} />
                </div>

                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex align-items-center justify-content-between gap-2">
                    <span className="fw-semibold text-dark small text-truncate">
                      {act.title}
                    </span>
                    <span
                      className="text-muted flex-shrink-0"
                      style={{ fontSize: "11px" }}
                    >
                      {formatTimeAgo(act.timestamp)}
                    </span>
                  </div>
                  <div className="text-muted small mt-1">{act.description}</div>
                  {act.metadata?.company && (
                    <span
                      className="badge bg-light text-muted border mt-1"
                      style={{ fontSize: "10px" }}
                    >
                      <i className="bi bi-building me-1" />
                      {act.metadata.company}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
