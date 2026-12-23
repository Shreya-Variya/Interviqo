import { useState } from "react";
import { Link } from "react-router-dom";

function CandidateRecentActivities({ activities = [], loading, onCategoryChange, selectedCategory }) {
  const categories = [
    { key: "ALL", label: "All" },
    { key: "APPLICATIONS", label: "Applications" },
    { key: "INTERVIEWS", label: "Interviews" },
  ];

  const getActivityIcon = (type) => {
    switch (type) {
      case "APPLICATION_SUBMITTED":
        return <i className="bi bi-send-check text-primary" />;
      case "APPLICATION_STATUS_UPDATED":
        return <i className="bi bi-arrow-repeat text-info" />;
      case "INTERVIEW_SCHEDULED":
        return <i className="bi bi-calendar-plus text-warning" />;
      case "INTERVIEW_RESCHEDULED":
        return <i className="bi bi-clock-history text-secondary" />;
      case "INTERVIEW_CANCELLED":
        return <i className="bi bi-x-circle text-danger" />;
      default:
        return <i className="bi bi-bell text-secondary" />;
    }
  };

  return (
    <div className="iq-card p-4 mb-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h3 className="h6 fw-bold mb-0 text-dark">Recent Activity</h3>
          <p className="text-secondary small mb-0">Updates on applications and interview rounds</p>
        </div>

        {/* Category Pills */}
        <div className="btn-group btn-group-sm iq-cand-mobile-pills">
          {categories.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`btn btn-sm ${
                selectedCategory === c.key ? "btn-dark text-white fw-semibold" : "btn-light border"
              }`}
              style={{ fontSize: "11px", padding: "2px 8px" }}
              onClick={() => onCategoryChange(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="p-4 text-center">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="text-secondary small">Loading activities...</div>
        </div>
      ) : activities.length === 0 ? (
        <div className="p-4 text-center text-secondary small bg-light rounded border border-dashed">
          No recent activity recorded yet.
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {activities.map((act) => (
            <div key={act.id} className="d-flex align-items-start gap-3">
              <div
                className="rounded-circle bg-light border d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: "32px", height: "32px" }}
              >
                {getActivityIcon(act.type)}
              </div>
              <div className="flex-grow-1 text-truncate">
                <div className="fw-semibold text-dark small text-truncate">{act.title}</div>
                <div className="text-secondary small text-truncate" style={{ fontSize: "11px" }}>
                  {act.description}
                </div>
                <div className="text-muted" style={{ fontSize: "10px" }}>
                  {act.timestamp ? new Date(act.timestamp).toLocaleString() : ""}
                </div>
              </div>
              {act.actionUrl && (
                <Link
                  to={act.actionUrl}
                  className="btn btn-sm btn-link text-decoration-none p-0 flex-shrink-0"
                  style={{ fontSize: "11px" }}
                >
                  View
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default CandidateRecentActivities;
