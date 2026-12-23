import { Link } from "react-router-dom";

/**
 * TodayInterviewsCard
 * High-priority list of interview rounds scheduled for today.
 * Provides immediate one-click room joining and session details.
 */
export default function TodayInterviewsCard({
  interviews = [],
  loading = false,
}) {
  const formatTime = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleTimeString("en-US", {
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
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0 border-start border-primary border-3">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-int-mobile-card-header">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary text-white rounded-pill px-2.5 py-0.5 small fw-semibold">
              Today's Schedule
            </span>
            <span className="text-muted small">
              {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", weekday: "short" })}
            </span>
          </div>
          <h2 className="h6 fw-bold mb-0 text-dark">
            Today's Interview Sessions
          </h2>
        </div>
        <Link
          to="/interviewer/schedule"
          className="btn btn-sm btn-outline-primary rounded-pill px-3 py-1 fw-semibold"
        >
          View Full Desk <i className="bi bi-arrow-right ms-1" />
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading today's schedule...</div>
        </div>
      ) : !interviews || interviews.length === 0 ? (
        <div className="text-center py-4 text-muted small bg-light rounded-3 p-3">
          <i className="bi bi-calendar2-check fs-3 d-block mb-1 text-success opacity-75" />
          <span className="fw-medium text-dark d-block">No interviews scheduled for today</span>
          <span className="text-muted">You are completely free today. Upcoming rounds will appear here.</span>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {interviews.map((item) => {
            const candName = item.candidateId
              ? `${item.candidateId.firstName || ""} ${item.candidateId.lastName || ""}`.trim() || item.candidateId.email
              : "Candidate";
            const jobTitle = item.jobId?.title || "Assigned Position";
            const dept = item.jobId?.department || "General";

            return (
              <div
                key={item._id}
                className="p-3 rounded-3 border bg-white hover-shadow transition-all d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3"
              >
                <div className="d-flex align-items-start gap-3">
                  <div
                    className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center flex-shrink-0 fw-bold fs-6"
                    style={{ width: "42px", height: "42px" }}
                  >
                    {candName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="d-flex align-items-center gap-2 mb-0.5 iq-int-mobile-wrap">
                      <span className="fw-bold text-dark text-break">{candName}</span>
                      {getTypeBadge(item.interviewType)}
                      <span className="badge bg-light text-muted border small" style={{ fontSize: "10px" }}>
                        {item.status}
                      </span>
                    </div>
                    <div className="text-muted small" style={{ fontSize: "12px" }}>
                      <span className="fw-medium text-secondary">{item.title}</span> • {jobTitle} ({dept})
                    </div>
                    <div className="text-muted small mt-1" style={{ fontSize: "11px" }}>
                      <i className="bi bi-clock me-1 text-primary" />
                      {formatTime(item.scheduledAt)} • {item.duration || 45} mins
                    </div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-2 flex-shrink-0 iq-int-mobile-full-btn">
                  {item.meetingLink ? (
                    <a
                      href={item.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-primary rounded-pill px-3 py-1.5 fw-semibold d-flex align-items-center gap-1.5 shadow-sm"
                    >
                      <i className="bi bi-box-arrow-up-right" />
                      Join Link
                    </a>
                  ) : (
                    <Link
                      to="/interviewer/schedule"
                      className="btn btn-sm btn-light border rounded-pill px-3 py-1.5 fw-medium text-dark"
                    >
                      Session Details
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
