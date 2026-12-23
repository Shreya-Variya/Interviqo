import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import { getCandidateInterviews } from "../../services/interviewService";

export default function CandidateInterviews() {
  usePageTitle("My Scheduled Interviews");
  const { showToast } = useToast();

  const [interviews, setInterviews] = useState([]);
  const [stats, setStats] = useState({
    totalRounds: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState("upcoming"); // "upcoming" | "past" | "all"
  const [search, setSearch] = useState("");
  const [selectedInterview, setSelectedInterview] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  const fetchInterviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCandidateInterviews({
        timeframe,
        limit: 50,
      });

      if (res.success) {
        setInterviews(res.data.interviews || []);
        if (res.data.stats) {
          setStats(res.data.stats);
        }
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to load interviews", "error");
    } finally {
      setLoading(false);
    }
  }, [timeframe, showToast]);

  useEffect(() => {
    fetchInterviews();
  }, [fetchInterviews]);

  const filteredInterviews = interviews.filter((iv) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    const title = (iv.title || "").toLowerCase();
    const company = (iv.companyId?.name || "").toLowerCase();
    const job = (iv.jobId?.title || "").toLowerCase();
    return title.includes(term) || company.includes(term) || job.includes(term);
  });

  return (
    <div className="iq-page-content">
      {/* Page Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">Scheduled Interview Rounds</h1>
          <p className="text-muted small mb-0">
            View scheduled technical assessments, live video sessions, and preparation guidelines.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2"
            onClick={fetchInterviews}
          >
            <i className="bi bi-arrow-clockwise" />
            <span>Refresh</span>
          </button>
          <Link
            to="/candidate/applications"
            className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-2 text-decoration-none"
          >
            <i className="bi bi-folder-check" />
            <span>My Applications</span>
          </Link>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Upcoming Rounds
                </span>
                <div className="fs-3 fw-bold text-primary mt-1 mb-0">{stats.scheduled}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-primary">
                <i className="bi bi-calendar-check" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Confirmed on schedule</div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  In Progress
                </span>
                <div className="fs-3 fw-bold text-warning mt-1 mb-0">{stats.inProgress}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-warning">
                <i className="bi bi-play-circle" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Active evaluation sessions</div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Completed Rounds
                </span>
                <div className="fs-3 fw-bold text-success mt-1 mb-0">{stats.completed}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-success">
                <i className="bi bi-check-circle" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Evaluations finished</div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Total Scheduled
                </span>
                <div className="fs-3 fw-bold text-dark mt-1 mb-0">{stats.totalRounds}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-info">
                <i className="bi bi-calendar-event" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Across all applied positions</div>
          </div>
        </div>
      </div>

      {/* Filter and Tab Bar */}
      <div className="iq-card p-3 mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="btn-group btn-group-sm" role="group">
            <button
              type="button"
              className={`btn ${timeframe === "upcoming" ? "btn-primary text-white" : "btn-outline-secondary"}`}
              onClick={() => setTimeframe("upcoming")}
            >
              Upcoming Rounds ({stats.scheduled + stats.inProgress})
            </button>
            <button
              type="button"
              className={`btn ${timeframe === "past" ? "btn-primary text-white" : "btn-outline-secondary"}`}
              onClick={() => setTimeframe("past")}
            >
              Past / Completed ({stats.completed + stats.cancelled})
            </button>
            <button
              type="button"
              className={`btn ${timeframe === "all" ? "btn-primary text-white" : "btn-outline-secondary"}`}
              onClick={() => setTimeframe("all")}
            >
              All Rounds ({stats.totalRounds})
            </button>
          </div>

          <div className="input-group input-group-sm" style={{ maxWidth: "320px" }}>
            <span className="input-group-text bg-white border-end-0 text-muted">
              <i className="bi bi-search" />
            </span>
            <input
              type="text"
              className="form-control border-start-0 ps-0"
              placeholder="Search by title, role or company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Main Interviews List */}
      <div className="iq-card p-3 p-md-4">
        {loading ? (
          <div className="text-center py-5 text-muted">
            <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
            Loading scheduled rounds...
          </div>
        ) : filteredInterviews.length === 0 ? (
          <div className="text-center py-5">
            <div className="iq-icon-pill iq-icon-pill-primary mx-auto mb-3" style={{ width: "54px", height: "54px" }}>
              <i className="bi bi-calendar2-check fs-3" />
            </div>
            <h3 className="h6 fw-bold text-dark">No interview rounds found</h3>
            <p className="text-muted small mb-3">
              {timeframe === "upcoming"
                ? "You have no upcoming interview rounds scheduled at this time. Once shortlisted, recruiters will schedule sessions with panel interviewers."
                : "No past interview rounds recorded."}
            </p>
            <Link to="/candidate/jobs" className="btn btn-sm btn-primary">
              <i className="bi bi-search me-1" />
              Explore Job Openings
            </Link>
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {filteredInterviews.map((iv) => {
              const scheduledDate = new Date(iv.scheduledAt);
              const formattedDate = scheduledDate.toLocaleDateString(undefined, {
                weekday: "long",
                year: "numeric",
                month: "short",
                day: "numeric",
              });
              const formattedTime = scheduledDate.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              });
              const isUpcoming = scheduledDate.getTime() > Date.now();

              const statusBadgeClass =
                iv.status === "SCHEDULED"
                  ? "bg-primary-subtle text-primary border-primary-subtle"
                  : iv.status === "IN_PROGRESS"
                  ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                  : iv.status === "COMPLETED"
                  ? "bg-success-subtle text-success border-success-subtle"
                  : iv.status === "CANCELLED"
                  ? "bg-danger-subtle text-danger border-danger-subtle"
                  : "bg-secondary-subtle text-secondary border-secondary-subtle";

              return (
                <div key={iv._id} className="p-3 p-md-4 bg-white rounded-3 border shadow-xs mb-3">
                  <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
                    <div className="d-flex align-items-start gap-3">
                      <div className="iq-icon-pill iq-icon-pill-primary">
                        <i
                          className={`bi ${
                            iv.interviewType === "ONLINE"
                              ? "bi-camera-video"
                              : iv.interviewType === "PHONE"
                              ? "bi-telephone"
                              : "bi-geo-alt"
                          }`}
                        />
                      </div>

                      <div>
                        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                          <h2 className="h6 fw-bold mb-0 text-dark">{iv.title}</h2>
                          <span className={`badge rounded-pill border px-2.5 py-1 small fw-semibold ${statusBadgeClass}`}>
                            {iv.status ? iv.status.replace("_", " ") : "SCHEDULED"}
                          </span>
                          <span className="badge bg-light text-dark border px-2 py-1 small fw-medium">
                            {iv.interviewType === "ONLINE"
                              ? "Online Video"
                              : iv.interviewType === "PHONE"
                              ? "Phone Screen"
                              : "In-Person"}
                          </span>
                        </div>

                        <div className="text-muted small mb-2">
                          <span className="fw-semibold text-dark">{iv.companyId?.name || "Company"}</span>
                          <span> • Target Position: <strong>{iv.jobId?.title || "Role"}</strong></span>
                          {iv.jobId?.department && <span> ({iv.jobId.department})</span>}
                        </div>

                        {iv.description && (
                          <p className="text-secondary small mb-2" style={{ maxWidth: "700px" }}>
                            {iv.description}
                          </p>
                        )}

                        <div className="d-flex flex-wrap align-items-center gap-3 small text-muted">
                          <span>
                            <i className="bi bi-calendar3 me-1 text-primary" />
                            <strong>{formattedDate}</strong>
                          </span>
                          <span>
                            <i className="bi bi-clock me-1 text-primary" />
                            <strong>{formattedTime}</strong> ({iv.duration} mins) [{iv.timezone || "Asia/Kolkata"}]
                          </span>
                          {iv.interviewers?.length > 0 && (
                            <span>
                              <i className="bi bi-people me-1 text-primary" />
                              Panel: {iv.interviewers.map((i) => `${i.firstName || ""} ${i.lastName || ""}`.trim() || i.email).join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-column align-items-end gap-2">
                      <div className="d-flex align-items-center gap-2">
                        {iv.interviewType === "ONLINE" && (iv.status === "SCHEDULED" || iv.status === "IN_PROGRESS") && (
                          <Link
                            to={`/interview-room/${iv._id}`}
                            className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                          >
                            <i className="bi bi-camera-video" />
                            <span>Join Room</span>
                          </Link>
                        )}

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            setSelectedInterview(iv);
                            setShowDetailsModal(true);
                          }}
                        >
                          <i className="bi bi-info-circle me-1" />
                          View Instructions
                        </button>
                      </div>

                      {iv.interviewType === "IN_PERSON" && iv.location && (
                        <div className="text-muted small text-end" style={{ fontSize: "11px", maxWidth: "240px" }}>
                          <i className="bi bi-geo-alt me-1 text-danger" />
                          {iv.location}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Details & Instructions Modal */}
      {showDetailsModal && selectedInterview && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1050 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-calendar-event text-primary" />
                  <span>{selectedInterview.title}</span>
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowDetailsModal(false)}
                />
              </div>

              <div className="modal-body p-4">
                <div className="row g-3 mb-3">
                  <div className="col-12 col-md-6">
                    <label className="text-muted small fw-semibold">Company & Job Requisition</label>
                    <div className="fw-semibold text-dark">{selectedInterview.companyId?.name}</div>
                    <div className="text-muted small">
                      {selectedInterview.jobId?.title} • {selectedInterview.jobId?.department || "General"}
                    </div>
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="text-muted small fw-semibold">Schedule Time</label>
                    <div className="fw-semibold text-dark">
                      {new Date(selectedInterview.scheduledAt).toLocaleDateString([], {
                        weekday: "short",
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                    <div className="text-muted small">
                      {new Date(selectedInterview.scheduledAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      ({selectedInterview.duration} mins) [{selectedInterview.timezone}]
                    </div>
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="text-muted small fw-semibold">Format</label>
                    <div>
                      <span className="badge bg-light text-dark border me-2">
                        {selectedInterview.interviewType}
                      </span>
                      <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                        {selectedInterview.status}
                      </span>
                    </div>
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="text-muted small fw-semibold">Join Info / Location</label>
                    {selectedInterview.interviewType === "ONLINE" && (selectedInterview.status === "SCHEDULED" || selectedInterview.status === "IN_PROGRESS") ? (
                      <div>
                        <Link
                          to={`/interview-room/${selectedInterview._id}`}
                          className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                        >
                          <i className="bi bi-camera-video" />
                          <span>Join Room</span>
                        </Link>
                      </div>
                    ) : (
                      <div className="text-dark small">
                        {selectedInterview.location || "Location will be shared by recruiter"}
                      </div>
                    )}
                  </div>
                </div>

                {selectedInterview.description && (
                  <div className="mb-3 p-3 bg-light rounded border">
                    <label className="text-muted small fw-semibold d-block mb-1">Session Scope</label>
                    <p className="text-dark small mb-0">{selectedInterview.description}</p>
                  </div>
                )}

                {selectedInterview.instructions && (
                  <div className="mb-3 p-3 bg-light rounded border">
                    <label className="text-muted small fw-semibold d-block mb-1">
                      Candidate Instructions & Preparation Guidelines
                    </label>
                    <p className="text-dark small mb-0" style={{ whiteSpace: "pre-line" }}>
                      {selectedInterview.instructions}
                    </p>
                  </div>
                )}

                {selectedInterview.interviewers?.length > 0 && (
                  <div>
                    <label className="text-muted small fw-semibold d-block mb-2">Panel Interviewers</label>
                    <div className="d-flex flex-column gap-2">
                      {selectedInterview.interviewers.map((u) => (
                        <div key={u._id || u.email} className="p-2 bg-light rounded border d-flex align-items-center gap-2">
                          <div
                            className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                            style={{ width: "32px", height: "32px", fontSize: "12px" }}
                          >
                            {u.firstName?.charAt(0) || "I"}
                          </div>
                          <div>
                            <div className="fw-semibold text-dark small">
                              {`${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email}
                            </div>
                            {u.headline && <div className="text-muted" style={{ fontSize: "11px" }}>{u.headline}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer border-top">
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setShowDetailsModal(false)}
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
