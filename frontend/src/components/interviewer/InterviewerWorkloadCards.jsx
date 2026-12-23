/**
 * InterviewerWorkloadCards
 * Displays workload velocity and completion metrics.
 */
export default function InterviewerWorkloadCards({
  workload = {},
  loading = false,
}) {
  const cards = [
    {
      title: "Interviews Assigned",
      value: workload.totalInterviewsAssigned || 0,
      desc: "Sessions in period",
      icon: "bi-calendar-range",
      color: "#6366f1",
      bg: "rgba(99, 102, 241, 0.08)",
    },
    {
      title: "Hours Conducted",
      value: `${workload.totalHoursConducted || 0}h`,
      desc: "Live interview time spent",
      icon: "bi-stopwatch",
      color: "#0ea5e9",
      bg: "rgba(14, 165, 233, 0.08)",
    },
    {
      title: "Completion Rate",
      value: `${workload.completionRate || 100}%`,
      desc: "Completed vs cancelled rounds",
      icon: "bi-check2-circle",
      color: "#10b981",
      bg: "rgba(16, 185, 129, 0.08)",
    },
    {
      title: "Evaluations Submitted",
      value: workload.evaluationsSubmitted || 0,
      desc: "Submitted rating rubrics",
      icon: "bi-clipboard-check",
      color: "#8b5cf6",
      bg: "rgba(139, 92, 246, 0.08)",
    },
    {
      title: "Avg Turnaround",
      value: workload.averageTurnaroundHours ? `${workload.averageTurnaroundHours}h` : "N/A",
      desc: "Round end to feedback time",
      icon: "bi-lightning-charge",
      color: "#f59e0b",
      bg: "rgba(245, 158, 11, 0.08)",
    },
  ];

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-int-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-speedometer2 text-primary" />
            Interviewer Workload & Delivery Velocity
          </h2>
          <p className="text-muted small mb-0">Interview execution hours, turnarounds, and completion efficiency</p>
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
