/**
 * RecruitmentPipelineFunnel
 * Clean enterprise conversion funnel for applicant hiring stages
 */
export default function RecruitmentPipelineFunnel({ funnel = {}, loading = false }) {
  const stages = [
    { key: "applied", label: "Applied", color: "#3b82f6", icon: "bi-file-earmark-arrow-up" },
    { key: "underReview", label: "Under Review", color: "#0ea5e9", icon: "bi-search" },
    { key: "shortlisted", label: "Shortlisted", color: "#8b5cf6", icon: "bi-bookmark-check" },
    { key: "interviewed", label: "Interviewed", color: "#f59e0b", icon: "bi-camera-video" },
    { key: "hired", label: "Hired", color: "#10b981", icon: "bi-trophy" },
  ];

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-funnel text-primary" />
            Recruitment Conversion Funnel
          </h2>
          <p className="text-muted small mb-0">Candidate progression through hiring stages</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Calculating conversion rates...</div>
        </div>
      ) : !funnel?.applied?.count ? (
        <div className="text-center py-4 text-muted small">
          <i className="bi bi-diagram-3 fs-3 d-block mb-2 opacity-50" />
          No application pipeline data recorded for this period.
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {stages.map((st, idx) => {
            const stageData = funnel[st.key] || { count: 0, percentage: 0 };
            const pct = Math.min(100, Math.max(0, stageData.percentage || 0));

            return (
              <div key={st.key}>
                <div className="d-flex align-items-center justify-content-between mb-1">
                  <div className="d-flex align-items-center gap-2">
                    <span
                      className="rounded-circle d-flex align-items-center justify-content-center text-white"
                      style={{ width: "24px", height: "24px", backgroundColor: st.color, fontSize: "11px" }}
                    >
                      <i className={`bi ${st.icon}`} />
                    </span>
                    <span className="fw-semibold small text-dark">{st.label}</span>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <span className="fw-bold small text-dark">{stageData.count}</span>
                    <span className="badge bg-light text-muted border small" style={{ fontSize: "10px" }}>
                      {pct}%
                    </span>
                  </div>
                </div>

                <div className="progress" style={{ height: "6px", backgroundColor: "#f1f5f9" }}>
                  <div
                    className="progress-bar"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: st.color,
                      transition: "width 0.6s cubic-bezier(0.4, 0, 0.2, 1)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
