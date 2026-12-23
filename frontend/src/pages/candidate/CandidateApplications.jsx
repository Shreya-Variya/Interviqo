import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import {
  getCandidateApplications,
  getCandidateApplicationById,
  withdrawApplication,
} from "../../services/candidateJobService";

const STATUS_CONFIG = {
  APPLIED: {
    label: "Applied",
    badgeClass: "bg-primary-subtle text-primary border border-primary-subtle",
    icon: "bi-send",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    badgeClass: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    icon: "bi-search",
  },
  SHORTLISTED: {
    label: "Shortlisted",
    badgeClass: "bg-info-subtle text-info-emphasis border border-info-subtle",
    icon: "bi-star",
  },
  INTERVIEW: {
    label: "Interview",
    badgeClass: "bg-purple-subtle text-purple border border-purple-subtle",
    icon: "bi-calendar-check",
  },
  INTERVIEW_SCHEDULED: {
    label: "Interview Scheduled",
    badgeClass: "bg-success-subtle text-success border border-success-subtle",
    icon: "bi-calendar-check",
  },
  SELECTED: {
    label: "Selected / Hired",
    badgeClass: "bg-success text-white border-0 fw-semibold",
    icon: "bi-check-all",
  },
  OFFERED: {
    label: "Offered",
    badgeClass: "bg-success-subtle text-success border border-success-subtle fw-semibold",
    icon: "bi-award",
  },
  HIRED: {
    label: "Hired",
    badgeClass: "bg-success text-white border-0 fw-semibold",
    icon: "bi-check-all",
  },
  REJECTED: {
    label: "Not Selected",
    badgeClass: "bg-danger-subtle text-danger border border-danger-subtle",
    icon: "bi-x-circle",
  },
  WITHDRAWN: {
    label: "Withdrawn",
    badgeClass: "bg-secondary-subtle text-secondary border border-secondary-subtle",
    icon: "bi-dash-circle",
  },
};

export default function CandidateApplications() {
  usePageTitle("My Job Applications");
  const { showToast } = useToast();

  const [applications, setApplications] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [loading, setLoading] = useState(true);

  // Selected Application Details Modal
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Withdraw Application State
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawTargetId, setWithdrawTargetId] = useState(null);
  const [withdrawTargetTitle, setWithdrawTargetTitle] = useState("");
  const [withdrawReason, setWithdrawReason] = useState("");
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);

  // Fetch candidate applications
  const fetchApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 10,
      };
      if (statusFilter !== "ALL") {
        params.status = statusFilter;
      }

      const res = await getCandidateApplications(params);
      if (res.success) {
        setApplications(res.data.applications || []);
        setPagination(
          res.data.pagination || {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          }
        );
      }
    } catch (err) {
      console.error("Failed to load candidate applications:", err);
      showToast(err.response?.data?.message || "Failed to load applications", "error");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, showToast]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Open Application Details Modal
  const handleViewDetails = async (applicationId) => {
    setDetailsLoading(true);
    setShowModal(true);
    try {
      const res = await getCandidateApplicationById(applicationId);
      if (res.success) {
        setSelectedApplication(res.data);
      }
    } catch (err) {
      console.error("Failed to load application details:", err);
      showToast(err.response?.data?.message || "Failed to load details", "error");
      setShowModal(false);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Open Withdraw Confirmation Modal
  const handleOpenWithdrawModal = (app) => {
    setWithdrawTargetId(app._id);
    setWithdrawTargetTitle(app.jobId?.title || "Application");
    setWithdrawReason("");
    setWithdrawModalOpen(true);
  };

  // Confirm Withdraw Application
  const handleConfirmWithdraw = async () => {
    if (!withdrawTargetId) return;
    setWithdrawSubmitting(true);
    try {
      const res = await withdrawApplication(withdrawTargetId, {
        reason: withdrawReason.trim() || undefined,
      });
      if (res.success) {
        showToast(res.message || "Application withdrawn successfully", "success");
        setWithdrawModalOpen(false);
        setWithdrawTargetId(null);
        setWithdrawReason("");

        if (selectedApplication && selectedApplication._id === withdrawTargetId) {
          setSelectedApplication((prev) => ({
            ...prev,
            applicationStatus: "WITHDRAWN",
          }));
        }

        fetchApplications();
      }
    } catch (err) {
      console.error("Failed to withdraw application:", err);
      showToast(err.response?.data?.message || "Failed to withdraw application", "error");
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const getResumeDownloadUrl = (url) => {
    if (!url) return "#";
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    const backendOrigin = import.meta.env.VITE_API_URL?.replace("/api", "") || "http://localhost:5000";
    return `${backendOrigin}${url}`;
  };

  return (
    <div className="iq-page-content">
      {/* Page Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">My Job Applications</h1>
          <p className="text-muted small mb-0">
            Monitor the status of your submitted applications and interview progression.
          </p>
        </div>

        <Link
          to="/candidate/jobs"
          className="btn btn-sm btn-primary d-inline-flex align-items-center gap-2 text-decoration-none"
        >
          <i className="bi bi-search" />
          <span>Browse Open Roles</span>
        </Link>
      </div>

      {/* Filter and Overview Card */}
      <div className="iq-card p-3 p-md-4 mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          {/* Status Filter Tabs / Select */}
          <div className="d-flex flex-wrap gap-2">
            {[
              { key: "ALL", label: "All Applications" },
              { key: "APPLIED", label: "Applied" },
              { key: "UNDER_REVIEW", label: "In Review" },
              { key: "SHORTLISTED", label: "Shortlisted" },
              { key: "INTERVIEW", label: "Interview" },
              { key: "SELECTED", label: "Selected" },
              { key: "WITHDRAWN", label: "Withdrawn" },
              { key: "REJECTED", label: "Rejected" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`btn btn-sm ${
                  statusFilter === tab.key
                    ? "btn-dark"
                    : "btn-outline-secondary"
                }`}
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="small text-muted">
            Total Submissions: <strong className="text-dark">{pagination.total}</strong>
          </div>
        </div>
      </div>

      {/* Applications Table / Cards */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary mb-3" role="status" />
          <p className="text-muted small">Loading your applications...</p>
        </div>
      ) : applications.length === 0 ? (
        <div className="iq-card p-5 text-center">
          <div
            className="iq-icon-pill iq-icon-pill-primary mx-auto mb-3"
            style={{ width: 56, height: 56 }}
          >
            <i className="bi bi-inbox fs-3" />
          </div>
          <h2 className="h5 fw-bold text-dark mb-1">No Applications Found</h2>
          <p className="text-muted small mb-3">
            {statusFilter !== "ALL"
              ? "You do not have any applications matching the selected status filter."
              : "You haven't submitted any job applications yet. Discover open roles and apply today!"}
          </p>
          <Link to="/candidate/jobs" className="btn btn-sm btn-primary text-decoration-none">
            Explore Open Roles
          </Link>
        </div>
      ) : (
        <div className="iq-card overflow-hidden mb-4">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light small">
                <tr>
                  <th scope="col" className="ps-3">Target Role & Company</th>
                  <th scope="col">Department & Location</th>
                  <th scope="col">Applied Date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Resume</th>
                  <th scope="col" className="text-end pe-3">Action</th>
                </tr>
              </thead>
              <tbody className="small">
                {applications.map((app) => {
                  const cfg = STATUS_CONFIG[app.applicationStatus] || STATUS_CONFIG.APPLIED;
                  return (
                    <tr key={app._id}>
                      <td className="ps-3 py-3">
                        <div className="d-flex align-items-center gap-2">
                          <div
                            className="rounded bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center"
                            style={{ width: 36, height: 36, fontSize: "14px" }}
                          >
                            {app.companyId?.name?.[0]?.toUpperCase() || "C"}
                          </div>
                          <div>
                            <div className="fw-semibold text-dark">{app.jobId?.title || "Requisition"}</div>
                            <span className="text-muted small">{app.companyId?.name || "Company"}</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="text-dark">{app.jobId?.department || "General"}</div>
                        <span className="text-muted small">{app.jobId?.location || "Remote"}</span>
                      </td>

                      <td className="text-muted">
                        {new Date(app.appliedAt).toLocaleDateString(undefined, {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>

                      <td>
                        <span className={`badge rounded-pill px-2 py-1 ${cfg.badgeClass}`}>
                          <i className={`bi ${cfg.icon} me-1`} />
                          {cfg.label}
                        </span>
                      </td>

                      <td>
                        {app.resume?.url ? (
                          <a
                            href={getResumeDownloadUrl(app.resume.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-1"
                          >
                            <i className="bi bi-file-earmark-pdf text-danger" />
                            <span className="text-truncate" style={{ maxWidth: 120 }}>
                              {app.resume.originalName || "Resume"}
                            </span>
                          </a>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>

                      <td className="text-end pe-3">
                        <div className="d-inline-flex align-items-center gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => handleViewDetails(app._id)}
                          >
                            View Details
                          </button>
                          {app.applicationStatus !== "WITHDRAWN" && app.applicationStatus !== "REJECTED" && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              title="Withdraw Application"
                              onClick={() => handleOpenWithdrawModal(app)}
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="d-flex align-items-center justify-content-between p-3 iq-card">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={!pagination.hasPrevPage}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <i className="bi bi-chevron-left me-1" />
            Previous
          </button>

          <span className="small text-muted">
            Page <strong className="text-dark">{pagination.page}</strong> of{" "}
            <strong className="text-dark">{pagination.totalPages}</strong>
          </span>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={!pagination.hasNextPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <i className="bi bi-chevron-right ms-1" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* APPLICATION DETAILS MODAL */}
      {/* ========================================================= */}
      {showModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <div>
                  <h2 className="modal-title h5 fw-bold text-dark mb-0">Application Overview</h2>
                  <span className="text-muted small">
                    {selectedApplication?.jobId?.title} • {selectedApplication?.companyId?.name}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowModal(false)}
                />
              </div>

              <div className="modal-body p-4">
                {detailsLoading || !selectedApplication ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status" />
                  </div>
                ) : (
                  <div>
                    {/* Status & Timestamp Header Banner */}
                    <div className="p-3 bg-light rounded border mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
                      <div>
                        <span className="small text-muted d-block mb-1">Current Application Status:</span>
                        <span
                          className={`badge rounded-pill px-3 py-2 ${
                            (STATUS_CONFIG[selectedApplication.applicationStatus] || STATUS_CONFIG.APPLIED).badgeClass
                          }`}
                        >
                          {(STATUS_CONFIG[selectedApplication.applicationStatus] || STATUS_CONFIG.APPLIED).label}
                        </span>
                      </div>
                      <div className="text-md-end">
                        <span className="small text-muted d-block">Submitted On</span>
                        <strong className="text-dark">
                          {new Date(selectedApplication.appliedAt).toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    {/* Target Job Summary */}
                    <div className="mb-4">
                      <h3 className="h6 fw-bold text-dark mb-2">Job Requisition Details</h3>
                      <div className="p-3 bg-white rounded border">
                        <div className="row g-2 mb-2">
                          <div className="col-6 col-md-3">
                            <span className="small text-muted d-block">Department</span>
                            <span className="fw-semibold text-dark">{selectedApplication.jobId?.department || "General"}</span>
                          </div>
                          <div className="col-6 col-md-3">
                            <span className="small text-muted d-block">Workplace</span>
                            <span className="fw-semibold text-dark">{selectedApplication.jobId?.workplaceType}</span>
                          </div>
                          <div className="col-6 col-md-3">
                            <span className="small text-muted d-block">Employment</span>
                            <span className="fw-semibold text-dark">
                              {selectedApplication.jobId?.employmentType?.replace("_", " ")}
                            </span>
                          </div>
                          <div className="col-6 col-md-3">
                            <span className="small text-muted d-block">Location</span>
                            <span className="fw-semibold text-dark">{selectedApplication.jobId?.location || "Remote"}</span>
                          </div>
                        </div>

                        {selectedApplication.jobId?.description && (
                          <div className="pt-2 border-top">
                            <span className="small text-muted d-block mb-1">Description:</span>
                            <p className="text-muted small mb-0" style={{ whiteSpace: "pre-line" }}>
                              {selectedApplication.jobId?.description}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Resume Details Card */}
                    <div className="mb-4">
                      <h3 className="h6 fw-bold text-dark mb-2">Attached Resume</h3>
                      <div className="p-3 bg-light rounded border d-flex align-items-center justify-content-between">
                        <div className="d-flex align-items-center gap-2">
                          <i className="bi bi-file-earmark-pdf fs-3 text-danger" />
                          <div>
                            <div className="fw-semibold text-dark">
                              {selectedApplication.resume?.originalName || "Resume Document"}
                            </div>
                            <span className="text-muted small">
                              {selectedApplication.resume?.size
                                ? `${(selectedApplication.resume.size / 1024 / 1024).toFixed(2)} MB`
                                : "Document File"}
                            </span>
                          </div>
                        </div>

                        {selectedApplication.resume?.url && (
                          <a
                            href={getResumeDownloadUrl(selectedApplication.resume.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                          >
                            <i className="bi bi-box-arrow-up-right" />
                            <span>Open Resume</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Cover Letter */}
                    {selectedApplication.coverLetter ? (
                      <div className="mb-4">
                        <h3 className="h6 fw-bold text-dark mb-2">Submitted Cover Letter</h3>
                        <div
                          className="p-3 bg-light rounded border text-muted small"
                          style={{ whiteSpace: "pre-line", maxHeight: 200, overflowY: "auto" }}
                        >
                          {selectedApplication.coverLetter}
                        </div>
                      </div>
                    ) : (
                      <div className="mb-4 text-muted small fst-italic">
                        No cover letter was submitted with this application.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="modal-footer border-top d-flex justify-content-between">
                <div>
                  {selectedApplication &&
                    selectedApplication.applicationStatus !== "WITHDRAWN" &&
                    selectedApplication.applicationStatus !== "REJECTED" && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
                        onClick={() => {
                          setShowModal(false);
                          handleOpenWithdrawModal(selectedApplication);
                        }}
                      >
                        <i className="bi bi-dash-circle" />
                        <span>Withdraw Application</span>
                      </button>
                    )}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* WITHDRAW APPLICATION CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {withdrawModalOpen && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-danger-subtle border-bottom">
                <h5 className="modal-title fw-bold text-danger">
                  <i className="bi bi-exclamation-triangle me-2" />
                  Withdraw Job Application
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setWithdrawModalOpen(false)}
                  disabled={withdrawSubmitting}
                />
              </div>
              <div className="modal-body p-4">
                <p className="text-dark mb-2">
                  Are you sure you want to withdraw your application for:
                </p>
                <div className="alert alert-light border fw-semibold text-dark mb-3">
                  {withdrawTargetTitle}
                </div>
                <p className="text-muted small mb-3">
                  Withdrawing your application is permanent and cannot be undone. Once withdrawn, recruiters will no longer be able to advance your candidacy for this specific posting.
                </p>
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-dark">
                    Reason for Withdrawal <span className="text-muted fw-normal">(Optional)</span>
                  </label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="3"
                    placeholder="e.g., Accepted another offer, personal reasons, timing conflict..."
                    value={withdrawReason}
                    onChange={(e) => setWithdrawReason(e.target.value)}
                    disabled={withdrawSubmitting}
                  />
                </div>
              </div>
              <div className="modal-footer border-top">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setWithdrawModalOpen(false)}
                  disabled={withdrawSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger d-inline-flex align-items-center gap-2"
                  onClick={handleConfirmWithdraw}
                  disabled={withdrawSubmitting}
                >
                  {withdrawSubmitting ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" />
                      <span>Withdrawing...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-dash-circle" />
                      <span>Confirm Withdrawal</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
