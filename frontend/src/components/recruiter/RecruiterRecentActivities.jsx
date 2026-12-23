import { useState } from "react";

/**
 * RecruiterRecentActivities
 * Chronological stream of activities relevant to the recruiter.
 * Supports category filtering: All, Jobs, Applications, Interviews.
 */
export default function RecruiterRecentActivities({
  activities = [],
  loading = false,
}) {
  const [activeCategory, setActiveCategory] = useState("ALL");

  const categories = [
    { key: "ALL", label: "All Activity" },
    { key: "APPLICATIONS", label: "Applications" },
    { key: "INTERVIEWS", label: "Interviews" },
    { key: "JOBS", label: "Jobs" },
  ];

  const filteredActivities =
    activeCategory === "ALL"
      ? activities
      : activities.filter((a) => a.category === activeCategory);

  const formatTime = (ts) => {
    if (!ts) return "";
    const date = new Date(ts);
    if (isNaN(date.getTime())) return ts;
    const now = new Date();
    const diffSec = Math.floor((now - date) / 1000);

    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0 h-100">
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-clock-history text-primary" />
            Recent Recruitment Activities
          </h2>
          <p className="text-muted small mb-0">Live audit timeline across your candidate pipeline</p>
        </div>

        {/* Filter Pills */}
        <div className="btn-group btn-group-sm p-1 rounded-3 bg-light border iq-rec-mobile-pills" role="group">
          {categories.map((cat) => (
            <button
              key={cat.key}
              type="button"
              className={`btn px-2.5 py-1 rounded-2 fw-semibold border-0 ${
                activeCategory === cat.key ? "bg-white shadow-sm text-primary" : "text-muted"
              }`}
              style={{ fontSize: "11px" }}
              onClick={() => setActiveCategory(cat.key)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Fetching recent activities...</div>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="text-center py-5 text-muted small">
          <i className="bi bi-activity fs-3 d-block mb-2 opacity-50" />
          No recent recruitment activities found for this filter.
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {filteredActivities.map((act) => (
            <div key={act.id} className="d-flex align-items-start gap-3">
              <span
                className="rounded-circle d-flex align-items-center justify-content-center text-white flex-shrink-0"
                style={{
                  width: "36px",
                  height: "36px",
                  backgroundColor: act.iconColor || "#6366f1",
                  fontSize: "14px",
                }}
              >
                <i className={`bi ${act.icon || "bi-dot"}`} />
              </span>
              <div className="flex-grow-1">
                <div className="d-flex align-items-center justify-content-between gap-2 mb-0.5">
                  <span className="fw-semibold text-dark small">{act.title}</span>
                  <span className="text-muted" style={{ fontSize: "11px" }}>
                    {formatTime(act.timestamp)}
                  </span>
                </div>
                <p className="text-muted small mb-0" style={{ fontSize: "12px", lineHeight: "1.4" }}>
                  {act.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
