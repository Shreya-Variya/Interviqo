import { Link } from "react-router-dom";

/**
 * RecruiterUpcomingInterviews
 * Clean card listing scheduled upcoming interview rounds for the recruiter.
 */
export default function RecruiterUpcomingInterviews({
  interviews = [],
  loading = false,
}) {
  const formatDateTime = (dateStr) => {
    if (!dateStr) return "TBD";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case "ONLINE":
        return <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 px-2 py-0.5"><i className="bi bi-camera-video me-1" />Online</span>;
      case "IN_PERSON":
        return <span className="badge bg-info bg-opacity-10 text-info border border-info border-opacity-25 px-2 py-0.5"><i className="bi bi-geo-alt me-1" />In Person</span>;
      case "PHONE":
        return <span className="badge bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25 px-2 py-0.5"><i className="bi bi-telephone me-1" />Phone</span>;
      default:
        return <span className="badge bg-light text-muted border px-2 py-0.5">{type || "Live"}</span>;
    }
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0 h-100">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-rec-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-calendar-event text-primary" />
            Upcoming Interviews
          </h2>
          <p className="text-muted small mb-0">Scheduled candidate sessions and evaluations</p>
        </div>
        <Link
          to="/recruiter/interviews"
          className="btn btn-sm btn-outline-primary rounded-pill px-3 py-1 fw-semibold"
        >
          View All <i className="bi bi-arrow-right ms-1" />
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Fetching upcoming rounds...</div>
        </div>
      ) : !interviews || interviews.length === 0 ? (
        <div className="text-center py-5 text-muted small">
          <i className="bi bi-calendar-x fs-3 d-block mb-2 opacity-50" />
          No upcoming interviews scheduled for your positions.
        </div>
      ) : (
        <div className="d-flex flex-column gap-2.5">
          {interviews.map((item) => {
            const candName = item.candidateId
              ? `${item.candidateId.firstName || ""} ${item.candidateId.lastName || ""}`.trim() || item.candidateId.email
              : "Candidate";
            const jobTitle = item.jobId?.title || "Assigned Position";
            const interviewerNames =
              item.interviewers && item.interviewers.length > 0
                ? item.interviewers
                    .map((intv) => `${intv.firstName || ""} ${intv.lastName || ""}`.trim() || intv.email)
                    .join(", ")
                : "No panel assigned";

            return (
              <div
                key={item._id}
                className="p-3 rounded-3 border bg-light bg-opacity-50 hover-shadow transition-all d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3"
              >
                <div className="d-flex align-items-start gap-3">
                  <div
                    className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center flex-shrink-0 fw-bold"
                    style={{ width: "40px", height: "40px", fontSize: "14px" }}
                  >
                    {candName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="d-flex align-items-center gap-2 mb-0.5 iq-rec-mobile-wrap">
                      <span className="fw-bold text-dark small text-break">{candName}</span>
                      {getTypeBadge(item.interviewType)}
                    </div>
                    <div className="text-muted small" style={{ fontSize: "12px" }}>
                      <span className="fw-medium text-secondary">{item.title}</span> • {jobTitle}
                    </div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>
                      <i className="bi bi-person-badge me-1" />
                      Interviewer: {interviewerNames}
                    </div>
                  </div>
                </div>

                <div className="d-flex flex-sm-column align-items-sm-end justify-content-between gap-1 flex-shrink-0">
                  <span className="fw-bold text-dark small">
                    <i className="bi bi-clock me-1 text-primary" />
                    {formatDateTime(item.scheduledAt)}
                  </span>
                  <span className="badge bg-white text-muted border px-2 py-0.5 small" style={{ fontSize: "10px" }}>
                    {item.duration || 45} mins
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
