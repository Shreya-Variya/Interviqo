import { Link } from "react-router-dom";

/**
 * PendingEvaluationsCard
 * Action-oriented card highlighting completed rounds awaiting feedback.
 */
export default function PendingEvaluationsCard({
  pendingInterviews = [],
  loading = false,
}) {
  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0 h-100">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1 iq-int-mobile-wrap">
            <h2 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
              <i className="bi bi-exclamation-circle text-warning" />
              Pending Evaluations
            </h2>
            {pendingInterviews.length > 0 && (
              <span className="badge bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25 rounded-pill px-2 py-0.5 small">
                {pendingInterviews.length} Action Required
              </span>
            )}
          </div>
          <p className="text-muted small mb-0">Completed rounds awaiting your candidate rating and feedback</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-warning mb-2" role="status" />
          <div className="small">Checking pending evaluations...</div>
        </div>
      ) : !pendingInterviews || pendingInterviews.length === 0 ? (
        <div className="text-center py-5 text-muted small bg-light rounded-3 p-3">
          <i className="bi bi-check-circle-fill fs-3 d-block mb-1 text-success" />
          <span className="fw-semibold text-dark d-block">All evaluations submitted!</span>
          <span className="text-muted">You have no pending evaluation forms for any completed rounds.</span>
        </div>
      ) : (
        <div className="d-flex flex-column gap-2.5">
          {pendingInterviews.map((item) => {
            const candName = item.candidateId
              ? `${item.candidateId.firstName || ""} ${item.candidateId.lastName || ""}`.trim() || item.candidateId.email
              : "Candidate";
            const jobTitle = item.jobId?.title || "Assigned Position";

            return (
              <div
                key={item._id}
                className="p-3 rounded-3 border border-warning border-opacity-25 bg-warning bg-opacity-10 hover-shadow transition-all d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3"
              >
                <div className="d-flex align-items-start gap-3">
                  <div
                    className="rounded-circle bg-warning text-white d-flex align-items-center justify-content-center flex-shrink-0 fw-bold"
                    style={{ width: "38px", height: "38px", fontSize: "14px" }}
                  >
                    {candName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="fw-bold text-dark small text-break">{candName}</div>
                    <div className="text-muted small" style={{ fontSize: "12px" }}>
                      <span className="fw-medium text-dark">{item.title}</span> • {jobTitle}
                    </div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>
                      <i className="bi bi-clock me-1 text-warning" />
                      Conducted: {formatDate(item.scheduledAt)}
                    </div>
                  </div>
                </div>

                <div className="flex-shrink-0 iq-int-mobile-full-btn">
                  <Link
                    to={`/interviews/room/${item.roomId || item._id}?tab=evaluation`}
                    className="btn btn-sm btn-warning text-dark fw-bold rounded-pill px-3 py-1.5 shadow-sm d-flex align-items-center gap-1.5"
                    style={{ fontSize: "12px" }}
                  >
                    <i className="bi bi-pencil-square" />
                    Submit Feedback
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
