/**
 * TeamProductivityCard
 * Breakdown of jobs posted by recruiters and interviews conducted by interviewers
 */
export default function TeamProductivityCard({
  recruiterActivity = [],
  interviewerActivity = [],
  loading = false,
}) {
  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-people text-primary" />
            Hiring Team Productivity
          </h2>
          <p className="text-muted small mb-0">Requisitions posted by recruiters and interviews conducted</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading team performance...</div>
        </div>
      ) : (
        <div className="row g-4">
          {/* Recruiter Activity */}
          <div className="col-12 col-md-6">
            <div className="fw-semibold small text-dark mb-2 d-flex align-items-center gap-2">
              <span className="badge bg-primary-subtle text-primary border">Recruiters</span>
              <span>Requisition Output</span>
            </div>

            {recruiterActivity.length === 0 ? (
              <div className="text-muted small py-3 text-center bg-light rounded-3">
                No recruiter requisition activity in this period.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {recruiterActivity.map((r) => (
                  <div
                    key={r._id}
                    className="p-2.5 rounded-3 bg-light border d-flex align-items-center justify-content-between iq-ca-mobile-wrap gap-2"
                  >
                    <div>
                      <div className="fw-semibold text-dark small">{r.name || "Recruiter"}</div>
                      <div className="text-muted" style={{ fontSize: "11px" }}>{r.email}</div>
                    </div>
                    <div className="text-end">
                      <span className="badge bg-primary me-1">{r.jobsCreated ?? 0} Created</span>
                      <span className="badge bg-success">{r.jobsPublished ?? 0} Published</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interviewer Activity */}
          <div className="col-12 col-md-6">
            <div className="fw-semibold small text-dark mb-2 d-flex align-items-center gap-2">
              <span className="badge bg-info-subtle text-info border">Interviewers</span>
              <span>Evaluation Throughput</span>
            </div>

            {interviewerActivity.length === 0 ? (
              <div className="text-muted small py-3 text-center bg-light rounded-3">
                No interviewer assessment activity in this period.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {interviewerActivity.map((i) => (
                  <div
                    key={i._id}
                    className="p-2.5 rounded-3 bg-light border d-flex align-items-center justify-content-between iq-ca-mobile-wrap gap-2"
                  >
                    <div>
                      <div className="fw-semibold text-dark small">{i.name || "Interviewer"}</div>
                      <div className="text-muted" style={{ fontSize: "11px" }}>{i.email}</div>
                    </div>
                    <div className="text-end">
                      <span className="badge bg-secondary me-1">{i.totalAssigned ?? i.assigned ?? 0} Assigned</span>
                      <span className="badge bg-success">{i.completed ?? 0} Completed</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
