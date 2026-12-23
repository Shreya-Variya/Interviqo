/**
 * InterviewerDistributionCharts
 * Displays Interview Type Distribution and Status Breakdown.
 */
export default function InterviewerDistributionCharts({
  typeDistribution = [],
  statusDistribution = [],
  loading = false,
}) {
  const defaultTypes = [
    { type: "ONLINE", label: "Online Rooms", count: 0, percentage: 0, color: "#3b82f6", icon: "bi-camera-video" },
    { type: "IN_PERSON", label: "In Person", count: 0, percentage: 0, color: "#10b981", icon: "bi-geo-alt" },
    { type: "PHONE", label: "Phone / Audio", count: 0, percentage: 0, color: "#f59e0b", icon: "bi-telephone" },
  ];

  const defaultStatuses = [
    { status: "SCHEDULED", label: "Scheduled", count: 0, percentage: 0, color: "#6366f1" },
    { status: "IN_PROGRESS", label: "In Progress", count: 0, percentage: 0, color: "#0ea5e9" },
    { status: "COMPLETED", label: "Completed", count: 0, percentage: 0, color: "#10b981" },
    { status: "CANCELLED", label: "Cancelled", count: 0, percentage: 0, color: "#ef4444" },
  ];

  const types = typeDistribution.length > 0 ? typeDistribution : defaultTypes;
  const statuses = statusDistribution.length > 0 ? statusDistribution : defaultStatuses;

  const totalTypeCount = types.reduce((sum, t) => sum + (t.count || 0), 0);
  const totalStatusCount = statuses.reduce((sum, s) => sum + (s.count || 0), 0);

  return (
    <div className="row g-4 mb-4">
      {/* 1. Interview Type Distribution */}
      <div className="col-12 col-lg-6">
        <div className="iq-card p-3 p-md-4 shadow-sm border-0 h-100">
          <div className="d-flex align-items-center justify-content-between mb-3 iq-int-mobile-card-header">
            <div>
              <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
                <i className="bi bi-pie-chart text-primary" />
                Interview Delivery Types
              </h2>
              <p className="text-muted small mb-0">Breakdown by online, in-person, and audio rounds</p>
            </div>
            {totalTypeCount > 0 && (
              <span className="badge bg-light text-muted border px-2 py-1 small">
                {totalTypeCount} Sessions
              </span>
            )}
          </div>

          {loading ? (
            <div className="text-center py-4 text-muted">
              <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
              <div className="small">Calculating type distribution...</div>
            </div>
          ) : totalTypeCount === 0 ? (
            <div className="text-center py-4 text-muted small">
              <i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
              No interviews recorded for this period.
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {types.map((t) => {
                const pct = Math.min(100, Math.max(0, t.percentage || 0));
                return (
                  <div key={t.type}>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <div className="d-flex align-items-center gap-2">
                        <span
                          className="rounded-circle d-inline-block"
                          style={{ width: "10px", height: "10px", backgroundColor: t.color || "#6366f1" }}
                        />
                        <span className="fw-semibold small text-dark">{t.label}</span>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className="fw-bold small text-dark">{t.count || 0}</span>
                        <span className="badge bg-light text-muted border small px-2 py-0.5" style={{ fontSize: "10px" }}>
                          {pct}%
                        </span>
                      </div>
                    </div>
                    <div className="progress" style={{ height: "6px", backgroundColor: "#f1f5f9" }}>
                      <div
                        className="progress-bar rounded-pill"
                        role="progressbar"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: t.color || "#6366f1",
                          transition: "width 0.5s ease-in-out",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 2. Interview Status Distribution */}
      <div className="col-12 col-lg-6">
        <div className="iq-card p-3 p-md-4 shadow-sm border-0 h-100">
          <div className="d-flex align-items-center justify-content-between mb-3 iq-int-mobile-card-header">
            <div>
              <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
                <i className="bi bi-check2-circle text-success" />
                Session Status Breakdown
              </h2>
              <p className="text-muted small mb-0">Scheduled, in progress, completed, and cancelled</p>
            </div>
            {totalStatusCount > 0 && (
              <span className="badge bg-light text-muted border px-2 py-1 small">
                {totalStatusCount} Total Rounds
              </span>
            )}
          </div>

          {loading ? (
            <div className="text-center py-4 text-muted">
              <div className="spinner-border spinner-border-sm text-success mb-2" role="status" />
              <div className="small">Calculating status breakdown...</div>
            </div>
          ) : totalStatusCount === 0 ? (
            <div className="text-center py-4 text-muted small">
              <i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
              No interview statuses recorded for this period.
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {statuses.map((s) => {
                const pct = Math.min(100, Math.max(0, s.percentage || 0));
                return (
                  <div key={s.status}>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <div className="d-flex align-items-center gap-2">
                        <span
                          className="rounded-circle d-inline-block"
                          style={{ width: "10px", height: "10px", backgroundColor: s.color || "#10b981" }}
                        />
                        <span className="fw-semibold small text-dark">{s.label}</span>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className="fw-bold small text-dark">{s.count || 0}</span>
                        <span className="badge bg-light text-muted border small px-2 py-0.5" style={{ fontSize: "10px" }}>
                          {pct}%
                        </span>
                      </div>
                    </div>
                    <div className="progress" style={{ height: "6px", backgroundColor: "#f1f5f9" }}>
                      <div
                        className="progress-bar rounded-pill"
                        role="progressbar"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: s.color || "#10b981",
                          transition: "width 0.5s ease-in-out",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
