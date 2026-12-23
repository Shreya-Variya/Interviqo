import { Link } from "react-router-dom";

/**
 * RecruiterJobPerformance
 * Enterprise candidate progress matrix across all assigned jobs.
 */
export default function RecruiterJobPerformance({
  jobs = [],
  loading = false,
}) {
  const getStatusBadge = (status) => {
    switch (status) {
      case "PUBLISHED":
        return <span className="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 px-2 py-1">Active</span>;
      case "DRAFT":
        return <span className="badge bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25 px-2 py-1">Draft</span>;
      case "CLOSED":
        return <span className="badge bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25 px-2 py-1">Closed</span>;
      default:
        return <span className="badge bg-light text-muted border px-2 py-1">{status || "Unknown"}</span>;
    }
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-rec-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-briefcase text-primary" />
            Job Performance & Candidate Progress
          </h2>
          <p className="text-muted small mb-0">Applicant breakdown and hire conversion across your assigned jobs</p>
        </div>
        <Link
          to="/recruiter/jobs"
          className="btn btn-sm btn-outline-primary rounded-pill px-3 py-1 fw-semibold"
        >
          Manage Jobs <i className="bi bi-arrow-right ms-1" />
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading job performance breakdown...</div>
        </div>
      ) : !jobs || jobs.length === 0 ? (
        <div className="text-center py-5 text-muted small">
          <i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
          No assigned jobs found. Create or publish jobs to track applicant flow.
        </div>
      ) : (
        <div className="table-responsive iq-rec-mobile-scroll" style={{ WebkitOverflowScrolling: "touch" }}>
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr className="small text-muted text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                <th style={{ minWidth: "180px" }}>Job Role & Dept</th>
                <th className="text-center">Status</th>
                <th className="text-center">Total Applicants</th>
                <th style={{ minWidth: "220px" }}>Stage Progress</th>
                <th className="text-center">Hire Rate</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.jobId || job._id}>
                  <td>
                    <div className="fw-bold text-dark">{job.title}</div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>
                      <i className="bi bi-building me-1" />
                      {job.department || "General"}
                    </div>
                  </td>
                  <td className="text-center">
                    {getStatusBadge(job.status)}
                  </td>
                  <td className="text-center">
                    <span className="fw-bold fs-6 text-dark">{job.totalApplicants || 0}</span>
                  </td>
                  <td>
                    <div className="d-flex flex-wrap gap-1 align-items-center">
                      <span
                        className="badge bg-light text-dark border px-2 py-0.5"
                        title="Applied"
                        style={{ fontSize: "10px" }}
                      >
                        App: {job.applied || 0}
                      </span>
                      <span
                        className="badge bg-info bg-opacity-10 text-info border border-info border-opacity-25 px-2 py-0.5"
                        title="Under Review"
                        style={{ fontSize: "10px" }}
                      >
                        Rev: {job.underReview || 0}
                      </span>
                      <span
                        className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 px-2 py-0.5"
                        title="Shortlisted"
                        style={{ fontSize: "10px" }}
                      >
                        Short: {job.shortlisted || 0}
                      </span>
                      <span
                        className="badge bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25 px-2 py-0.5"
                        title="Interview"
                        style={{ fontSize: "10px" }}
                      >
                        Int: {job.interview || 0}
                      </span>
                      <span
                        className="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 px-2 py-0.5"
                        title="Hired"
                        style={{ fontSize: "10px" }}
                      >
                        Hired: {job.hired || 0}
                      </span>
                    </div>
                  </td>
                  <td className="text-center">
                    <div className="d-flex align-items-center justify-content-center gap-2">
                      <div className="progress flex-grow-1" style={{ width: "60px", height: "6px" }}>
                        <div
                          className="progress-bar bg-success rounded-pill"
                          role="progressbar"
                          style={{ width: `${job.hireRate || 0}%` }}
                        />
                      </div>
                      <span className="fw-bold small text-dark" style={{ fontSize: "11px", minWidth: "32px" }}>
                        {job.hireRate || 0}%
                      </span>
                    </div>
                  </td>
                  <td className="text-end">
                    <Link
                      to={`/recruiter/applications?jobId=${job.jobId || job._id}`}
                      className="btn btn-sm btn-light border py-1 px-2.5 text-primary fw-medium"
                      title="Review Applicants"
                      style={{ fontSize: "12px" }}
                    >
                      <i className="bi bi-people me-1" />
                      View Applicants
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
