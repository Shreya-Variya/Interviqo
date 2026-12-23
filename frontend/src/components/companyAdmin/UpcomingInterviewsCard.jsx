import { useNavigate } from "react-router-dom";

/**
 * UpcomingInterviewsCard
 * List of scheduled and in-progress interviews within the company
 */
export default function UpcomingInterviewsCard({ interviews = [], loading = false }) {
  const navigate = useNavigate();

  const formatScheduledTime = (dateStr) => {
    if (!dateStr) return "TBD";
    const d = new Date(dateStr);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getInterviewTypeBadge = (type) => {
    switch (type) {
      case "ONLINE":
        return <span className="badge bg-primary-subtle text-primary border border-primary-subtle">Online Room</span>;
      case "IN_PERSON":
        return <span className="badge bg-success-subtle text-success border border-success-subtle">In Person</span>;
      case "PHONE":
        return <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">Phone</span>;
      default:
        return <span className="badge bg-secondary-subtle text-secondary">{type}</span>;
    }
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0 h-100">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-calendar-event text-primary" />
            Upcoming Interviews
          </h2>
          <p className="text-muted small mb-0">Scheduled assessment rounds for client jobs</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-link text-decoration-none p-0 small"
          onClick={() => navigate("/company-admin/interviews")}
        >
          View All <i className="bi bi-chevron-right" />
        </button>
      </div>

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading upcoming interviews...</div>
        </div>
      ) : interviews.length === 0 ? (
        <div className="text-center py-4 text-muted small">
          <i className="bi bi-calendar-check fs-3 d-block mb-2 opacity-50" />
          No upcoming interviews scheduled.
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {interviews.slice(0, 5).map((iv) => {
            const candName = iv.candidateId
              ? `${iv.candidateId.firstName} ${iv.candidateId.lastName}`
              : "Candidate";
            const interviewerNames = iv.interviewers?.length
              ? iv.interviewers.map((i) => `${i.firstName} ${i.lastName}`).join(", ")
              : "Unassigned";

            return (
              <div
                key={iv._id}
                className="p-3 rounded-3 bg-light border d-flex flex-wrap align-items-center justify-content-between gap-3"
              >
                <div className="d-flex align-items-center gap-3">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center fw-bold text-white shadow-sm flex-shrink-0"
                    style={{
                      width: "38px",
                      height: "38px",
                      background: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
                      fontSize: "14px",
                    }}
                  >
                    {candName.charAt(0).toUpperCase()}
                  </div>

                  <div>
                    <div className="fw-semibold text-dark small">{candName}</div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>
                      Role: <strong>{iv.jobId?.title || "Role"}</strong> • {iv.title}
                    </div>
                    <div className="text-muted small mt-1" style={{ fontSize: "11px" }}>
                      <i className="bi bi-person me-1" />
                      Interviewer: {interviewerNames}
                    </div>
                  </div>
                </div>

                <div className="d-flex flex-column align-items-end gap-1">
                  <div className="d-flex align-items-center gap-2">
                    {getInterviewTypeBadge(iv.interviewType)}
                    <span className="badge bg-light text-dark border small" style={{ fontSize: "11px" }}>
                      <i className="bi bi-clock me-1" />
                      {formatScheduledTime(iv.scheduledAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
