import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import { getInterviewerInterviews } from "../../services/interviewService";
import EvaluationModal from "../../components/evaluations/EvaluationModal";
import RecordingSessionModal from "../../components/recordings/RecordingSessionModal";
import InterviewSummaryModal from "../../components/interviews/InterviewSummaryModal";

export default function InterviewerSchedule() {
  usePageTitle("My Interview Schedule");
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTimeframe = searchParams.get("timeframe") || "upcoming";
  const [timeframe, setTimeframe] = useState(initialTimeframe);
  const [interviews, setInterviews] = useState([]);
  const [stats, setStats] = useState({
    totalAssigned: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedInterview, setSelectedInterview] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [evaluationInterviewId, setEvaluationInterviewId] = useState(null);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [selectedRecordingInterviewId, setSelectedRecordingInterviewId] = useState(null);
  const [showRecordingModal, setShowRecordingModal] = useState(false);
  const [selectedSummaryInterview, setSelectedSummaryInterview] = useState(null);
  const [showSummaryModal, setShowSummaryModal] = useState(false);

  const fetchSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInterviewerInterviews({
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
      showToast(err.response?.data?.message || "Failed to load interviewer schedule", "error");
    } finally {
      setLoading(false);
    }
  }, [timeframe, showToast]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const handleTimeframeChange = (tf) => {
    setTimeframe(tf);
    setSearchParams({ timeframe: tf });
  };

  const filteredInterviews = interviews.filter((iv) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    const title = (iv.title || "").toLowerCase();
    const candName = `${iv.candidateId?.firstName || ""} ${iv.candidateId?.lastName || ""}`.toLowerCase();
    const candEmail = (iv.candidateId?.email || "").toLowerCase();
    const job = (iv.jobId?.title || "").toLowerCase();
    return title.includes(term) || candName.includes(term) || candEmail.includes(term) || job.includes(term);
  });

  return (
    <div className="iq-page-content">
      {/* Header Banner */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">My Interview Schedule & Evaluation Desk</h1>
          <p className="text-muted small mb-0">
            Assigned candidate interviews, live technical evaluation rooms, and assessment criteria.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2"
            onClick={fetchSchedule}
          >
            <i className="bi bi-arrow-clockwise" />
            <span>Refresh</span>
          </button>
          <Link
            to="/interviewer/dashboard"
            className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-2 text-decoration-none"
          >
            <i className="bi bi-speedometer2" />
            <span>Dashboard</span>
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
                  Upcoming Sessions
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
            <div className="pt-2 border-top small text-muted">Active evaluation rooms</div>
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
                  Total Assigned
                </span>
                <div className="fs-3 fw-bold text-dark mt-1 mb-0">{stats.totalAssigned}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-info">
                <i className="bi bi-calendar-event" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Total panel assignments</div>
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
              onClick={() => handleTimeframeChange("upcoming")}
            >
              Upcoming ({stats.scheduled + stats.inProgress})
            </button>
            <button
              type="button"
              className={`btn ${timeframe === "past" ? "btn-primary text-white" : "btn-outline-secondary"}`}
              onClick={() => handleTimeframeChange("past")}
            >
              Past / Completed ({stats.completed + stats.cancelled})
            </button>
            <button
              type="button"
              className={`btn ${timeframe === "all" ? "btn-primary text-white" : "btn-outline-secondary"}`}
              onClick={() => handleTimeframeChange("all")}
            >
              All Assigned ({stats.totalAssigned})
            </button>
          </div>

          <div className="input-group input-group-sm" style={{ maxWidth: "320px" }}>
            <span className="input-group-text bg-white border-end-0 text-muted">
              <i className="bi bi-search" />
            </span>
            <input
              type="text"
              className="form-control border-start-0 ps-0"
              placeholder="Search candidate, role or title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Interview List Card */}
      <div className="iq-card p-3 p-md-4">
        {loading ? (
          <div className="text-center py-5 text-muted">
            <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
            Loading assigned interviews...
          </div>
        ) : filteredInterviews.length === 0 ? (
          <div className="text-center py-5">
            <div className="iq-icon-pill iq-icon-pill-primary mx-auto mb-3" style={{ width: "54px", height: "54px" }}>
              <i className="bi bi-calendar2-x fs-3" />
            </div>
            <h3 className="h6 fw-bold text-dark">No interviews found</h3>
            <p className="text-muted small mb-0">
              {timeframe === "upcoming"
                ? "You have no upcoming interview rounds scheduled right now."
                : "No past interview records found for your account."}
            </p>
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
              const candName =
                iv.candidateId?.fullName ||
                (iv.candidateId?.firstName
                  ? `${iv.candidateId.firstName} ${iv.candidateId.lastName || ""}`.trim()
                  : iv.candidateId?.email || "Candidate");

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
                          Candidate: <strong className="text-dark">{candName}</strong>
                          {iv.candidateId?.email && <span> ({iv.candidateId.email})</span>}
                          {iv.candidateId?.phone && <span> • Phone: {iv.candidateId.phone}</span>}
                          <span> • Target Role: <strong>{iv.jobId?.title || "Requisition"}</strong></span>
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
                          {iv.interviewers?.length > 1 && (
                            <span>
                              <i className="bi bi-people me-1 text-primary" />
                              Panel: {iv.interviewers.map((i) => i.firstName || i.email).join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-column align-items-end gap-2">
                      <div className="d-flex align-items-center gap-2">
                        {iv.interviewType === "ONLINE" && (
                          <Link
                            to={`/interview-room/${iv._id}`}
                            className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                          >
                            <i className="bi bi-camera-video" />
                            <span>Join Room</span>
                          </Link>
                        )}

                        <Link
                          to={`/interviewer/question-generator?jobId=${iv.jobId?._id || iv.jobId}&applicationId=${iv.applicationId?._id || iv.applicationId}`}
                          className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1.5"
                          title="Generate tailored AI interview questions for this candidate"
                        >
                          <i className="bi bi-patch-question-fill" />
                          <span>AI Questions</span>
                        </Link>

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            setSelectedInterview(iv);
                            setShowDetailsModal(true);
                          }}
                        >
                          <i className="bi bi-info-circle me-1" />
                          Candidate Brief
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-warning text-warning-emphasis d-inline-flex align-items-center gap-1.5"
                          onClick={() => {
                            setEvaluationInterviewId(iv._id);
                            setShowEvaluationModal(true);
                          }}
                          title="Evaluate candidate performance & skills"
                        >
                          <i className="bi bi-clipboard-check-fill" />
                          <span>Evaluate</span>
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1.5"
                          onClick={() => {
                            setSelectedRecordingInterviewId(iv._id);
                            setShowRecordingModal(true);
                          }}
                          title="View Session Recordings & Audit Trail"
                        >
                          <i className="bi bi-camera-reels-fill" />
                          <span>Recordings</span>
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm d-inline-flex align-items-center gap-1.5"
                          style={{
                            background: "linear-gradient(135deg, rgba(168, 85, 247, 0.15) 0%, rgba(99, 102, 241, 0.15) 100%)",
                            border: "1px solid rgba(217, 70, 239, 0.5)",
                            color: "#d946ef",
                            fontWeight: "600",
                          }}
                          onClick={() => {
                            setSelectedSummaryInterview(iv);
                            setShowSummaryModal(true);
                          }}
                          title="Generate or view AI Interview Summary"
                        >
                          <i className="bi bi-file-earmark-text-fill" style={{ color: "#d946ef" }} />
                          <span>AI Summary</span>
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

      {/* Candidate Brief & Instructions Modal */}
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
                  <i className="bi bi-person-badge text-primary" />
                  <span>Interview Brief: {selectedInterview.title}</span>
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
                    <label className="text-muted small fw-semibold">Candidate Information</label>
                    <div className="fw-semibold text-dark">
                      {selectedInterview.candidateId?.fullName ||
                        `${selectedInterview.candidateId?.firstName || ""} ${selectedInterview.candidateId?.lastName || ""}`.trim() ||
                        "Candidate"}
                    </div>
                    <div className="text-muted small">{selectedInterview.candidateId?.email}</div>
                    {selectedInterview.candidateId?.phone && (
                      <div className="text-muted small">{selectedInterview.candidateId.phone}</div>
                    )}
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="text-muted small fw-semibold">Target Position</label>
                    <div className="fw-semibold text-dark">{selectedInterview.jobId?.title || "Requisition"}</div>
                    <div className="text-muted small">
                      {selectedInterview.jobId?.department || "General"} • {selectedInterview.jobId?.workplaceType || "Office"}
                    </div>
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="text-muted small fw-semibold">Session Timing</label>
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
                    <label className="text-muted small fw-semibold">Meeting Room / Access</label>
                    {selectedInterview.interviewType === "ONLINE" ? (
                      <div>
                        <Link
                          to={`/interview-room/${selectedInterview._id}`}
                          className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                        >
                          <i className="bi bi-camera-video me-1" />
                          <span>Join Room</span>
                        </Link>
                      </div>
                    ) : (
                      <div className="text-dark small">
                        {selectedInterview.location || "Room / Location not specified"}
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
                    <label className="text-muted small fw-semibold d-block mb-1">Interviewer Notes & Agenda</label>
                    <p className="text-dark small mb-0" style={{ whiteSpace: "pre-line" }}>
                      {selectedInterview.instructions}
                    </p>
                  </div>
                )}
              </div>

              <div className="modal-footer border-top d-flex justify-content-between">
                <Link
                  to={`/interviewer/question-generator?jobId=${selectedInterview.jobId?._id || selectedInterview.jobId}&applicationId=${selectedInterview.applicationId?._id || selectedInterview.applicationId}`}
                  className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                  onClick={() => setShowDetailsModal(false)}
                >
                  <i className="bi bi-patch-question-fill" />
                  <span>Generate AI Questions</span>
                </Link>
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
      {/* Candidate Evaluation Modal (Module D) */}
      <EvaluationModal
        interviewId={evaluationInterviewId}
        isOpen={showEvaluationModal}
        onClose={() => {
          setShowEvaluationModal(false);
          setEvaluationInterviewId(null);
          fetchSchedule();
        }}
        onSubmitted={() => fetchSchedule()}
      />

      {/* Interview Recordings & Session Audit Modal (Module E) */}
      <RecordingSessionModal
        interviewId={selectedRecordingInterviewId}
        isOpen={showRecordingModal}
        onClose={() => {
          setShowRecordingModal(false);
          setSelectedRecordingInterviewId(null);
        }}
      />

      {/* AI Interview Summary Modal (Module E) */}
      <InterviewSummaryModal
        isOpen={showSummaryModal}
        onClose={() => {
          setShowSummaryModal(false);
          setSelectedSummaryInterview(null);
        }}
        interviewId={selectedSummaryInterview?._id}
        candidateName={
          selectedSummaryInterview?.candidateId?.fullName ||
          selectedSummaryInterview?.candidateId?.name ||
          (selectedSummaryInterview?.candidateId?.firstName
            ? `${selectedSummaryInterview.candidateId.firstName} ${selectedSummaryInterview.candidateId.lastName || ""}`.trim()
            : "Candidate")
        }
        jobTitle={selectedSummaryInterview?.jobId?.title || "Target Role"}
      />
    </div>
  );
}
