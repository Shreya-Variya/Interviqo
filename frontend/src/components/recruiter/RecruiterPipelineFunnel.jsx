/**
 * RecruiterPipelineFunnel
 * Clean enterprise conversion funnel for applicant hiring stages.
 * Visualizes stage progression, volume drop-off, and efficiency ratios.
 */
export default function RecruiterPipelineFunnel({
  funnel = [],
  conversionRates = {},
  loading = false,
}) {
  const defaultFunnel = [
    { stage: "Applied", label: "Applications Received", count: 0, percentage: 100, color: "#6366f1", icon: "bi-file-earmark-arrow-up" },
    { stage: "Under Review", label: "Screened / In Review", count: 0, percentage: 0, color: "#0ea5e9", icon: "bi-search" },
    { stage: "Shortlisted", label: "Shortlisted for Interview", count: 0, percentage: 0, color: "#8b5cf6", icon: "bi-bookmark-check" },
    { stage: "Interview", label: "Interview Rounds", count: 0, percentage: 0, color: "#f59e0b", icon: "bi-camera-video" },
    { stage: "Hired", label: "Selected / Hired", count: 0, percentage: 0, color: "#10b981", icon: "bi-trophy" },
  ];

  const displayFunnel =
    Array.isArray(funnel) && funnel.length > 0
      ? funnel.map((f, i) => ({
          ...f,
          icon: defaultFunnel[i]?.icon || "bi-circle",
        }))
      : defaultFunnel;

  const totalApps = displayFunnel[0]?.count || 0;

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-rec-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-funnel-fill text-primary" />
            Recruitment Pipeline Funnel
          </h2>
          <p className="text-muted small mb-0">Candidate progression & stage conversion efficiency</p>
        </div>
        {totalApps > 0 && (
          <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 py-1 px-2.5 rounded-pill small">
            {totalApps} Total Applicants
          </span>
        )}
      </div>

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Calculating conversion rates...</div>
        </div>
      ) : totalApps === 0 ? (
        <div className="text-center py-4 text-muted small">
          <i className="bi bi-diagram-3 fs-3 d-block mb-2 opacity-50" />
          No application pipeline data recorded for your assigned jobs.
        </div>
      ) : (
        <>
          {/* Funnel Stage Rows */}
          <div className="d-flex flex-column gap-3 mb-4">
            {displayFunnel.map((stage, idx) => {
              const pct = Math.min(100, Math.max(0, stage.percentage || 0));
              return (
                <div key={stage.stage}>
                  <div className="d-flex align-items-center justify-content-between mb-1.5">
                    <div className="d-flex align-items-center gap-2">
                      <span
                        className="rounded-circle d-flex align-items-center justify-content-center text-white"
                        style={{
                          width: "24px",
                          height: "24px",
                          backgroundColor: stage.color,
                          fontSize: "11px",
                        }}
                      >
                        <i className={`bi ${stage.icon}`} />
                      </span>
                      <span className="fw-semibold small text-dark">{stage.label}</span>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <span className="fw-bold small text-dark">{stage.count}</span>
                      <span
                        className="badge bg-light text-muted border small px-2 py-0.5"
                        style={{ fontSize: "11px" }}
                      >
                        {pct}%
                      </span>
                    </div>
                  </div>

                  {/* Progress track */}
                  <div className="progress" style={{ height: "8px", backgroundColor: "#f1f5f9" }}>
                    <div
                      className="progress-bar rounded-pill"
                      role="progressbar"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: stage.color,
                        transition: "width 0.6s cubic-bezier(0.4, 0, 0.2, 1)",
                      }}
                      aria-valuenow={pct}
                      aria-valuemin="0"
                      aria-valuemax="100"
                    />
                  </div>

                  {/* Stage Drop-off indicator between steps */}
                  {idx < displayFunnel.length - 1 && stage.dropoffRate > 0 && (
                    <div className="d-flex justify-content-end mt-1">
                      <span className="text-muted" style={{ fontSize: "10px" }}>
                        <i className="bi bi-arrow-down-right me-0.5 text-danger" />
                        {stage.dropoffRate}% drop-off to next round
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom Conversion Efficiency Metrics */}
          <div className="row g-2 pt-3 border-top">
            <div className="col-6 col-md-3">
              <div className="p-2 rounded bg-light border text-center">
                <span className="text-muted d-block small" style={{ fontSize: "11px" }}>
                  Screening Rate
                </span>
                <span className="fw-bold text-dark fs-6">
                  {conversionRates.appliedToReview || 0}%
                </span>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded bg-light border text-center">
                <span className="text-muted d-block small" style={{ fontSize: "11px" }}>
                  Shortlist Rate
                </span>
                <span className="fw-bold text-dark fs-6">
                  {conversionRates.reviewToShortlist || 0}%
                </span>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded bg-light border text-center">
                <span className="text-muted d-block small" style={{ fontSize: "11px" }}>
                  Interview Rate
                </span>
                <span className="fw-bold text-dark fs-6">
                  {conversionRates.shortlistToInterview || 0}%
                </span>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded bg-light border text-center">
                <span className="text-muted d-block small" style={{ fontSize: "11px" }}>
                  Overall Hire Rate
                </span>
                <span className="fw-bold text-success fs-6">
                  {conversionRates.overallHireRate || 0}%
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
