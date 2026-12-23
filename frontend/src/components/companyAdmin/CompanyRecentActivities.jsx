import { useState, useMemo } from "react";

/**
 * CompanyRecentActivities
 * Real-time event stream within the company
 */
export default function CompanyRecentActivities({ activities = [], loading = false }) {
  const [filterType, setFilterType] = useState("ALL");

  const filterOptions = [
    { key: "ALL", label: "All" },
    { key: "HIRING", label: "Jobs" },
    { key: "APPLICATIONS", label: "Applications" },
    { key: "INTERVIEWS", label: "Interviews" },
    { key: "TEAM", label: "Team" },
  ];

  const filteredActivities = useMemo(() => {
    if (filterType === "ALL") return activities;
    return activities.filter((act) => {
      const cat = (act.category || "").toUpperCase();
      const type = (act.type || "").toUpperCase();
      return cat.includes(filterType) || type.includes(filterType);
    });
  }, [activities, filterType]);

  const getActivityIcon = (type) => {
    const t = (type || "").toUpperCase();
    if (t.includes("JOB") || t.includes("HIRING")) {
      return { icon: "bi-briefcase", colorClass: "text-success bg-success-subtle" };
    }
    if (t.includes("APP") || t.includes("APPLICATION")) {
      return { icon: "bi-file-earmark-person", colorClass: "text-warning bg-warning-subtle" };
    }
    if (t.includes("INTERVIEW")) {
      return { icon: "bi-camera-video", colorClass: "text-primary bg-primary-subtle" };
    }
    if (t.includes("TEAM") || t.includes("USER")) {
      return { icon: "bi-person-badge", colorClass: "text-info bg-info-subtle" };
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
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0 h-100">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-clock-history text-primary" />
            Company Activity Stream
          </h2>
          <p className="text-muted small mb-0">Live hiring events recorded within your organization</p>
        </div>

        {/* Filter Pills */}
        <div className="d-flex flex-wrap gap-1 iq-ca-mobile-pills">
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

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading activity stream...</div>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="text-center py-4 text-muted small">
          <i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
          No activities recorded for this filter.
        </div>
      ) : (
        <div className="timeline-container pe-1" style={{ maxHeight: "360px", overflowY: "auto" }}>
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
                    <span className="fw-semibold text-dark small text-truncate">{act.title}</span>
                    <span className="text-muted flex-shrink-0" style={{ fontSize: "11px" }}>
                      {formatTimeAgo(act.timestamp)}
                    </span>
                  </div>
                  <div className="text-muted small mt-1">{act.description}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
