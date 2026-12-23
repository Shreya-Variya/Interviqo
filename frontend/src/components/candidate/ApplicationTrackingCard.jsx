import { useState } from "react";
import { Link } from "react-router-dom";

function ApplicationTrackingCard({
  applications = [],
  pagination,
  loading,
  statusFilter,
  onStatusChange,
  searchTerm,
  onSearchChange,
  onPageChange,
}) {
  const [selectedApp, setSelectedApp] = useState(null);

  const getStatusBadge = (status) => {
    switch (status) {
      case "APPLIED":
        return <span className="badge bg-secondary">Applied</span>;
      case "UNDER_REVIEW":
        return <span className="badge bg-info text-dark">Under Review</span>;
      case "SHORTLISTED":
        return <span className="badge bg-primary">Shortlisted</span>;
      case "INTERVIEW":
      case "INTERVIEW_SCHEDULED":
        return <span className="badge bg-purple-subtle text-purple border border-purple-subtle">Interview</span>;
      case "SELECTED":
      case "OFFERED":
      case "HIRED":
        return <span className="badge bg-success">Selected</span>;
      case "REJECTED":
        return <span className="badge bg-danger">Rejected</span>;
      case "WITHDRAWN":
        return <span className="badge bg-dark">Withdrawn</span>;
      default:
        return <span className="badge bg-light text-dark">{status}</span>;
    }
  };

  const statusOptions = [
    { key: "ALL", label: "All Applications" },
    { key: "APPLIED", label: "Applied" },
    { key: "UNDER_REVIEW", label: "Review" },
    { key: "SHORTLISTED", label: "Shortlisted" },
    { key: "INTERVIEW_SCHEDULED", label: "Interviews" },
    { key: "SELECTED", label: "Selected" },
    { key: "REJECTED", label: "Rejected" },
  ];

  return (
    <div className="iq-card p-4 mb-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3 iq-cand-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-briefcase text-primary" />
            <span>Application Tracking Desk</span>
          </h2>
          <p className="text-secondary small mb-0">
            Real-time stage progression across your submitted job applications
          </p>
        </div>

        <Link
          to="/candidate/jobs"
          className="btn btn-sm btn-primary d-flex align-items-center gap-1 text-decoration-none"
        >
          <i className="bi bi-search" />
          <span>Explore Open Roles</span>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="row g-2 mb-3 align-items-center">
        <div className="col-12 col-md-7">
          <div className="d-flex flex-wrap gap-1 iq-cand-mobile-pills">
            {statusOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={`btn btn-sm ${
                  statusFilter === opt.key ? "btn-dark text-white fw-semibold" : "btn-light border"
                }`}
                style={{ fontSize: "12px", padding: "4px 10px" }}
                onClick={() => onStatusChange(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="col-12 col-md-5">
          <div className="input-group input-group-sm">
            <span className="input-group-text bg-white border-end-0">
              <i className="bi bi-search text-secondary" />
            </span>
            <input
              type="text"
              className="form-control border-start-0"
              placeholder="Search by job title or company..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Applications Table / Empty State */}
      {loading ? (
        <div className="p-4 text-center">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="text-secondary small">Loading your applications...</div>
        </div>
      ) : applications.length === 0 ? (
        <div className="p-5 text-center bg-light rounded border border-dashed">
          <i className="bi bi-inbox text-secondary fs-1 d-block mb-2" />
          <h4 className="h6 fw-bold text-dark mb-1">No Applications Found</h4>
          <p className="text-secondary small mb-3">
            {searchTerm || statusFilter !== "ALL"
              ? "No applications match your current filters."
              : "You haven't submitted any job applications yet."}
          </p>
          <Link to="/candidate/jobs" className="btn btn-sm btn-primary">
            Browse Published Openings
          </Link>
        </div>
      ) : (
        <div className="table-responsive iq-cand-mobile-scroll" style={{ WebkitOverflowScrolling: "touch" }}>
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light small">
              <tr>
                <th>Job & Company</th>
                <th>Applied Date</th>
                <th>Current Status</th>
                <th>Pipeline Progress</th>
                <th>Upcoming Interview</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((app) => {
                const stageIdx = app.pipelineProgress?.currentStageIndex ?? 0;
                const isRejected = app.pipelineProgress?.isRejected;
                const isWithdrawn = app.pipelineProgress?.isWithdrawn;

                return (
                  <tr key={app._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        {app.company?.logo ? (
                          <img
                            src={app.company.logo}
                            alt=""
                            className="rounded border"
                            style={{ width: "32px", height: "32px", objectFit: "cover" }}
                          />
                        ) : (
                          <div
                            className="rounded bg-primary bg-opacity-10 text-primary fw-bold d-flex align-items-center justify-content-center"
                            style={{ width: "32px", height: "32px", fontSize: "12px" }}
                          >
                            {(app.company?.name || "C")[0]}
                          </div>
                        )}
                        <div>
                          <div className="fw-semibold text-dark small">
                            {app.job?.title || "Role"}
                          </div>
                          <div className="text-secondary" style={{ fontSize: "11px" }}>
                            {app.company?.name || "Company"}
                            {app.job?.department ? ` • ${app.job.department}` : ""}
                            {app.job?.workplaceType ? ` (${app.job.workplaceType})` : ""}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="small text-secondary">
                        {app.appliedAt
                          ? new Date(app.appliedAt).toLocaleDateString()
                          : "Recently"}
                      </span>
                    </td>

                    <td>{getStatusBadge(app.applicationStatus)}</td>

                    <td style={{ minWidth: "150px" }}>
                      {isRejected ? (
                        <span className="badge bg-danger-subtle text-danger border border-danger small">
                          Application Terminated
                        </span>
                      ) : isWithdrawn ? (
                        <span className="badge bg-secondary-subtle text-secondary border small">
                          Withdrawn
                        </span>
                      ) : (
                        <div>
                          <div
                            className="progress"
                            style={{ height: "5px", borderRadius: "3px" }}
                          >
                            <div
                              className="progress-bar bg-primary"
                              role="progressbar"
                              style={{ width: `${Math.min(100, (stageIdx + 1) * 20)}%` }}
                            />
                          </div>
                          <div
                            className="d-flex justify-content-between text-secondary mt-1"
                            style={{ fontSize: "10px" }}
                          >
                            <span>Applied</span>
                            <span>Review</span>
                            <span>Shortlist</span>
                            <span>Round</span>
                            <span>Offer</span>
                          </div>
                        </div>
                      )}
                    </td>

                    <td>
                      {app.upcomingInterview ? (
                        <div className="d-flex align-items-center gap-1 text-warning-emphasis bg-warning bg-opacity-10 px-2 py-1 rounded small border border-warning border-opacity-25">
                          <i className="bi bi-camera-video text-warning" />
                          <span style={{ fontSize: "11px" }}>
                            {new Date(app.upcomingInterview.scheduledAt).toLocaleDateString()}{" "}
                            ({app.upcomingInterview.interviewType})
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted small">—</span>
                      )}
                    </td>

                    <td className="text-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        style={{ fontSize: "12px" }}
                        onClick={() => setSelectedApp(app)}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {pagination && pagination.totalPages > 1 && (
        <div className="d-flex align-items-center justify-content-between pt-3 border-top mt-3">
          <span className="text-secondary small">
            Showing Page {pagination.page} of {pagination.totalPages} ({pagination.total} Total)
          </span>
          <div className="btn-group btn-group-sm">
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Application Details Modal */}
      {selectedApp && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title h6 fw-bold">
                    {selectedApp.job?.title || "Application Details"}
                  </h5>
                  <p className="text-secondary small mb-0">
                    {selectedApp.company?.name || "Company"} • Applied on{" "}
                    {new Date(selectedApp.appliedAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setSelectedApp(null)}
                />
              </div>
              <div className="modal-body">
                {/* Status overview */}
                <div className="p-3 bg-light rounded border mb-3 d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-secondary small d-block">Current Status</span>
                    <div className="mt-1">{getStatusBadge(selectedApp.applicationStatus)}</div>
                  </div>
                  {selectedApp.upcomingInterview && (
                    <div className="text-end">
                      <span className="text-secondary small d-block">Upcoming Round</span>
                      <span className="fw-semibold text-dark small">
                        {selectedApp.upcomingInterview.title} (
                        {new Date(selectedApp.upcomingInterview.scheduledAt).toLocaleDateString()})
                      </span>
                    </div>
                  )}
                </div>

                {/* Status Timeline */}
                <h6 className="fw-bold small mb-2 text-dark">Application Stage History</h6>
                {selectedApp.timeline && selectedApp.timeline.length > 0 ? (
                  <div className="border-start ps-3 ms-2 mb-3">
                    {selectedApp.timeline.map((entry, idx) => (
                      <div key={idx} className="position-relative mb-3">
                        <div
                          className="position-absolute rounded-circle bg-primary"
                          style={{
                            width: "10px",
                            height: "10px",
                            left: "-21px",
                            top: "4px",
                          }}
                        />
                        <div className="fw-semibold small text-dark">
                          {entry.toStatus?.replace(/_/g, " ")}
                        </div>
                        <div className="text-secondary" style={{ fontSize: "11px" }}>
                          {new Date(entry.changedAt).toLocaleString()}
                          {entry.note ? ` • "${entry.note}"` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-secondary small mb-3">
                    Application successfully received by the hiring team.
                  </p>
                )}
              </div>
              <div className="modal-footer">
                <Link
                  to="/candidate/applications"
                  className="btn btn-outline-primary btn-sm"
                  onClick={() => setSelectedApp(null)}
                >
                  Go to Applications Desk
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedApp(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ApplicationTrackingCard;
