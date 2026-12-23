/**
 * RecruiterProductivityCards
 * Displays individual recruiter productivity metrics and hiring velocity.
 */
export default function RecruiterProductivityCards({
  productivity = {},
  loading = false,
}) {
  const cards = [
    {
      title: "Jobs Created / Published",
      value: `${productivity.jobsCreated || 0} / ${productivity.jobsPublished || 0}`,
      desc: "Job postings authored in period",
      icon: "bi-file-earmark-plus",
      color: "#6366f1",
      bg: "rgba(99, 102, 241, 0.08)",
    },
    {
      title: "Applications Screened",
      value: productivity.applicationsScreened || 0,
      desc: "Candidates moved past initial stage",
      icon: "bi-check2-all",
      color: "#0ea5e9",
      bg: "rgba(14, 165, 233, 0.08)",
    },
    {
      title: "Interviews Coordinated",
      value: `${productivity.interviewsScheduled || 0} / ${productivity.interviewsCompleted || 0}`,
      desc: "Scheduled vs completed rounds",
      icon: "bi-calendar-check",
      color: "#f59e0b",
      bg: "rgba(245, 158, 11, 0.08)",
    },
    {
      title: "Candidates Hired",
      value: productivity.candidatesHired || 0,
      desc: "Successful offers accepted",
      icon: "bi-trophy",
      color: "#10b981",
      bg: "rgba(16, 185, 129, 0.08)",
    },
    {
      title: "Avg Time to Hire",
      value: productivity.avgTimeToHireDays ? `${productivity.avgTimeToHireDays}d` : "N/A",
      desc: "Application to selection velocity",
      icon: "bi-speedometer2",
      color: "#8b5cf6",
      bg: "rgba(139, 92, 246, 0.08)",
    },
  ];

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-rec-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-lightning-charge-fill text-warning" />
            Recruiter Productivity & Hiring Velocity
          </h2>
          <p className="text-muted small mb-0">Individual workload output and turnaround time</p>
        </div>
      </div>

      <div className="row g-3">
        {cards.map((c, i) => (
          <div key={i} className="col-12 col-sm-6 col-lg">
            <div className="p-3 rounded-3 border bg-light bg-opacity-50 h-100 d-flex flex-column justify-content-between">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="text-muted small fw-medium" style={{ fontSize: "12px" }}>
                  {c.title}
                </span>
                <span
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{
                    width: "32px",
                    height: "32px",
                    backgroundColor: c.bg,
                    color: c.color,
                    fontSize: "14px",
                  }}
                >
                  <i className={`bi ${c.icon}`} />
                </span>
              </div>
              <div>
                <div className="fs-4 fw-bold text-dark mb-0.5">
                  {loading ? (
                    <span className="spinner-border spinner-border-sm text-secondary" />
                  ) : (
                    c.value
                  )}
                </div>
                <div className="text-muted small" style={{ fontSize: "11px" }}>
                  {c.desc}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
