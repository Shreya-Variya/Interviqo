import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import api from "../../services/api";
import {
  getInterviewSessions,
  getRecordingStreamUrl,
  getRecordingDownloadUrl,
  downloadRecordingFile,
  deleteRecording,
} from "../../services/interviewRecordingService";

export default function RecordingSessionModal({ interviewId, isOpen, onClose }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState("recordings"); // "recordings" | "audit"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionData, setSessionData] = useState(null);
  const [recordings, setRecordings] = useState([]);
  const [selectedRecordingId, setSelectedRecordingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [videoBlobUrl, setVideoBlobUrl] = useState(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const handleDownload = async (recording) => {
    if (!recording) return;
    try {
      setDownloadingId(recording._id);
      await downloadRecordingFile(
        recording._id,
        recording.fileName || `recording_${recording._id}.webm`
      );
    } catch (err) {
      console.error("Failed to download recording:", err);
      showToast(
        "Download failed: " + (err.response?.data?.message || err.message),
        "danger"
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const fetchSessionAudit = useCallback(async () => {
    if (!interviewId) return;
    setLoading(true);
    setError("");
    try {
      const res = await getInterviewSessions(interviewId);
      if (res.success && res.data) {
        setSessionData(res.data);
        const recList = res.data.recordings || [];
        setRecordings(recList);
        if (recList.length > 0) {
          setSelectedRecordingId(recList[0]._id);
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to load session recordings and audit history";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [interviewId, showToast]);

  useEffect(() => {
    if (isOpen && interviewId) {
      fetchSessionAudit();
    }
  }, [isOpen, interviewId, fetchSessionAudit]);

  // Authenticated video stream buffer effect
  useEffect(() => {
    let active = true;
    let objectUrl = null;

    if (!selectedRecordingId) {
      setVideoBlobUrl(null);
      setVideoError(false);
      return;
    }

    setVideoLoading(true);
    setVideoError(false);

    api
      .get(`/recordings/${selectedRecordingId}/stream`, { responseType: "blob" })
      .then((res) => {
        if (!active) return;
        const contentType = res.headers["content-type"] || "video/webm";
        const blob = new Blob([res.data], { type: contentType });
        objectUrl = window.URL.createObjectURL(blob);
        setVideoBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (!active) return;
        console.warn("Direct blob stream buffer failed, falling back to direct stream URL:", err);
        setVideoBlobUrl(getRecordingStreamUrl(selectedRecordingId));
      })
      .finally(() => {
        if (active) setVideoLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) {
        try {
          window.URL.revokeObjectURL(objectUrl);
        } catch (_) {}
      }
    };
  }, [selectedRecordingId]);

  if (!isOpen) return null;

  const currentRecording = recordings.find((r) => r._id === selectedRecordingId) || recordings[0];
  const canDelete = ["SUPER_ADMIN", "COMPANY_ADMIN", "RECRUITER"].includes(user?.role);

  const handleDeleteRecording = async (recId) => {
    if (!window.confirm("Are you sure you want to delete this interview recording? This action cannot be undone.")) {
      return;
    }
    setDeletingId(recId);
    try {
      await deleteRecording(recId);
      showToast("Interview recording deleted successfully", "success");
      setRecordings((prev) => prev.filter((r) => r._id !== recId));
      if (selectedRecordingId === recId) {
        setSelectedRecordingId(null);
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to delete recording", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const formatSeconds = (sec) => {
    if (!sec && sec !== 0) return "--";
    const total = Math.max(0, Math.round(sec));
    const mins = Math.floor(total / 60);
    const remainingSecs = total % 60;
    if (mins === 0) return `${remainingSecs} sec`;
    return `${mins} min ${remainingSecs} sec`;
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case "COMPLETED":
        return <span className="badge bg-success-subtle text-success border border-success-subtle">Completed</span>;
      case "IN_PROGRESS":
        return <span className="badge bg-primary-subtle text-primary border border-primary-subtle">In Progress</span>;
      case "WAITING":
        return <span className="badge bg-warning-subtle text-warning border border-warning-subtle">Waiting Room</span>;
      case "SCHEDULED":
        return <span className="badge bg-info-subtle text-info border border-info-subtle">Scheduled</span>;
      case "CANCELLED":
        return <span className="badge bg-danger-subtle text-danger border border-danger-subtle">Cancelled</span>;
      default:
        return <span className="badge bg-secondary-subtle text-secondary">{status || "Unknown"}</span>;
    }
  };

  const getEventIcon = (action) => {
    switch (action) {
      case "RECORDING_STARTED":
        return "bi-camera-reels-fill text-danger";
      case "RECORDING_STOPPED":
        return "bi-stop-circle-fill text-warning";
      case "RECORDING_UPLOADED":
        return "bi-cloud-arrow-up-fill text-success";
      case "RECORDING_CONSENT_GIVEN":
        return "bi-shield-check text-success";
      case "RECORDING_CONSENT_DECLINED":
      case "RECORDING_CONSENT_REVOKED":
        return "bi-shield-x text-danger";
      case "SESSION_STARTED":
        return "bi-play-circle-fill text-success";
      case "SESSION_ENDED":
        return "bi-check-circle-fill text-primary";
      case "USER_JOINED":
        return "bi-box-arrow-in-right text-info";
      case "USER_LEFT":
      case "USER_DISCONNECTED":
        return "bi-box-arrow-right text-muted";
      case "USER_ADMITTED":
        return "bi-person-check-fill text-primary";
      default:
        return "bi-circle-fill text-secondary";
    }
  };

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.75)", zIndex: 1060 }}
    >
      <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content shadow-lg border-0 rounded-4">
          {/* Modal Header */}
          <div className="modal-header bg-dark text-white border-0 py-3 px-4 rounded-top-4 d-flex align-items-center justify-content-between">
            <div className="d-flex align-items-center gap-2.5">
              <div
                className="rounded-3 bg-danger bg-opacity-25 p-2 d-flex align-items-center justify-content-center"
                style={{ width: "38px", height: "38px" }}
              >
                <i className="bi bi-camera-reels-fill text-danger fs-5" />
              </div>
              <div>
                <h5 className="modal-title fw-bold mb-0 text-white fs-6">
                  Interview Recordings & Session Audit
                </h5>
                <span className="text-white-50 small" style={{ fontSize: "12px" }}>
                  {sessionData?.interview?.title || "Candidate Session"} • Candidate:{" "}
                  {sessionData?.interview?.candidate?.firstName} {sessionData?.interview?.candidate?.lastName}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn-close btn-close-white"
              aria-label="Close"
              onClick={onClose}
            />
          </div>

          {/* Navigation Tabs */}
          <div className="border-bottom bg-light px-4 pt-2 d-flex align-items-center gap-3">
            <button
              type="button"
              className={`btn btn-link text-decoration-none px-3 py-2 fw-semibold border-bottom border-2 rounded-0 ${
                activeTab === "recordings"
                  ? "border-primary text-primary"
                  : "border-transparent text-secondary"
              }`}
              style={{ fontSize: "13px" }}
              onClick={() => setActiveTab("recordings")}
            >
              <i className="bi bi-play-btn-fill me-1.5" />
              Recordings ({recordings.length})
            </button>
            <button
              type="button"
              className={`btn btn-link text-decoration-none px-3 py-2 fw-semibold border-bottom border-2 rounded-0 ${
                activeTab === "audit"
                  ? "border-primary text-primary"
                  : "border-transparent text-secondary"
              }`}
              style={{ fontSize: "13px" }}
              onClick={() => setActiveTab("audit")}
            >
              <i className="bi bi-clock-history me-1.5" />
              Session Lifecycle & Events Audit
            </button>
          </div>

          {/* Modal Body */}
          <div className="modal-body p-4 bg-white custom-scroll" style={{ minHeight: "420px" }}>
            {loading ? (
              <div className="d-flex flex-column align-items-center justify-content-center py-5">
                <div className="spinner-border text-primary mb-3" role="status" />
                <p className="text-muted small mb-0">Loading recordings and session history...</p>
              </div>
            ) : error ? (
              <div className="alert alert-danger d-flex align-items-center gap-2 mb-0" role="alert">
                <i className="bi bi-exclamation-triangle-fill fs-5" />
                <div>{error}</div>
              </div>
            ) : activeTab === "recordings" ? (
              /* TAB 1: RECORDINGS & VIDEO PLAYER */
              recordings.length === 0 ? (
                <div className="text-center py-5 my-3">
                  <div className="display-4 text-muted mb-3">
                    <i className="bi bi-camera-video-off text-secondary opacity-50" />
                  </div>
                  <h6 className="fw-bold text-dark">No Recordings Found</h6>
                  <p className="text-muted small mx-auto" style={{ maxWidth: "420px" }}>
                    No video recordings have been uploaded for this interview session. Recordings are
                    created when an interviewer initiates recording with explicit participant consent.
                  </p>
                </div>
              ) : (
                <div className="row g-4">
                  {/* Left Column: Video Player & Details */}
                  <div className="col-lg-8">
                    {currentRecording ? (
                      <div className="d-flex flex-column gap-3">
                        {/* HTML5 Video Player */}
                        <div
                          className="w-100 rounded-3 overflow-hidden bg-black shadow-sm position-relative d-flex align-items-center justify-content-center"
                          style={{ aspectRatio: "16 / 9" }}
                        >
                          {videoLoading ? (
                            <div className="text-center text-white py-4">
                              <div className="spinner-border text-primary mb-2" role="status" />
                              <div className="small text-muted">Buffering recording stream...</div>
                            </div>
                          ) : videoError ? (
                            <div className="text-center text-white px-4 py-3">
                              <i className="bi bi-exclamation-triangle text-warning fs-2 mb-2" />
                              <div className="fw-semibold text-white mb-1">Playback Unavailable</div>
                              <p className="small text-muted mb-3" style={{ maxWidth: "420px" }}>
                                {currentRecording.fileSize < 1024
                                  ? "This recording has minimal or zero recorded media frames (under 1 KB). Future recordings will capture audio and video properly."
                                  : "The browser encountered an error while playing this recording stream."}
                              </p>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-light"
                                onClick={() => handleDownload(currentRecording)}
                              >
                                <i className="bi bi-download me-1" /> Try Download
                              </button>
                            </div>
                          ) : (
                            <video
                              key={selectedRecordingId + (videoBlobUrl || "")}
                              controls
                              playsInline
                              className="w-100 h-100 object-fit-contain"
                              src={videoBlobUrl || getRecordingStreamUrl(currentRecording._id)}
                              preload="metadata"
                              onError={() => setVideoError(true)}
                            >
                              Your browser does not support HTML5 video streaming.
                            </video>
                          )}
                        </div>

                        {/* Player Header / Metadata info */}
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-3 bg-light rounded-3 border">
                          <div>
                            <div className="fw-bold text-dark small mb-1">
                              {currentRecording.fileName || `Recording_${currentRecording._id}`}
                            </div>
                            <div className="text-muted small d-flex flex-wrap align-items-center gap-2" style={{ fontSize: "11px" }}>
                              <span>
                                <i className="bi bi-calendar3 me-1" />
                                {new Date(currentRecording.createdAt).toLocaleDateString([], {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                              <span>•</span>
                              <span>
                                <i className="bi bi-clock me-1" />
                                Duration: {formatSeconds(currentRecording.durationSeconds)}
                              </span>
                              <span>•</span>
                              <span>
                                <i className="bi bi-file-earmark-play me-1" />
                                {currentRecording.formattedFileSize || "WebM"}
                              </span>
                            </div>
                          </div>

                          <div className="d-flex align-items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDownload(currentRecording)}
                              disabled={downloadingId === currentRecording._id}
                              className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1.5"
                            >
                              {downloadingId === currentRecording._id ? (
                                <span className="spinner-border spinner-border-sm" />
                              ) : (
                                <i className="bi bi-download" />
                              )}
                              <span>
                                {downloadingId === currentRecording._id ? "Downloading..." : "Download"}
                              </span>
                            </button>

                            {canDelete && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
                                onClick={() => handleDeleteRecording(currentRecording._id)}
                                disabled={deletingId === currentRecording._id}
                              >
                                {deletingId === currentRecording._id ? (
                                  <span className="spinner-border spinner-border-sm" />
                                ) : (
                                  <i className="bi bi-trash3" />
                                )}
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Participant Consent Audit Trail */}
                        <div className="card border rounded-3 p-3 shadow-none">
                          <h6 className="fw-bold text-dark small mb-2 d-flex align-items-center gap-2">
                            <i className="bi bi-shield-check text-success" />
                            <span>Explicit Participant Consent Audit Trail</span>
                          </h6>
                          <div className="table-responsive">
                            <table className="table table-sm table-borderless mb-0 align-middle" style={{ fontSize: "12px" }}>
                              <thead className="table-light text-muted">
                                <tr>
                                  <th>Participant</th>
                                  <th>Role</th>
                                  <th>Status</th>
                                  <th>Timestamp</th>
                                  <th>Note</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(currentRecording.consentLog || []).length === 0 ? (
                                  <tr>
                                    <td colSpan="5" className="text-muted text-center py-2">
                                      Explicit consent was recorded on session start.
                                    </td>
                                  </tr>
                                ) : (
                                  currentRecording.consentLog.map((c, idx) => (
                                    <tr key={c.userId || idx}>
                                      <td className="fw-semibold text-dark">{c.name || "Participant"}</td>
                                      <td>
                                        <span className="badge bg-secondary-subtle text-secondary" style={{ fontSize: "10px" }}>
                                          {c.role}
                                        </span>
                                      </td>
                                      <td>
                                        {c.status === "GIVEN" ? (
                                          <span className="badge bg-success-subtle text-success" style={{ fontSize: "10px" }}>
                                            Consented
                                          </span>
                                        ) : c.status === "REVOKED" ? (
                                          <span className="badge bg-danger-subtle text-danger" style={{ fontSize: "10px" }}>
                                            Revoked
                                          </span>
                                        ) : (
                                          <span className="badge bg-warning-subtle text-warning" style={{ fontSize: "10px" }}>
                                            Declined
                                          </span>
                                        )}
                                      </td>
                                      <td className="text-muted">
                                        {c.respondedAt ? new Date(c.respondedAt).toLocaleTimeString() : "--"}
                                      </td>
                                      <td className="text-muted">{c.note || "--"}</td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Right Column: Recording Takes Selector */}
                  <div className="col-lg-4">
                    <div className="card border rounded-3 p-3 shadow-none h-100">
                      <div className="fw-bold text-dark small mb-2">
                        All Recorded Clips ({recordings.length})
                      </div>
                      <div className="d-flex flex-column gap-2 overflow-auto" style={{ maxHeight: "450px" }}>
                        {recordings.map((r, index) => {
                          const isSelected = r._id === selectedRecordingId;
                          return (
                            <button
                              key={r._id}
                              type="button"
                              className={`p-2.5 rounded-3 border text-start transition-all ${
                                isSelected
                                  ? "border-primary bg-primary bg-opacity-10"
                                  : "border-light-subtle bg-light hover-bg-secondary"
                              }`}
                              onClick={() => setSelectedRecordingId(r._id)}
                            >
                              <div className="d-flex align-items-center justify-content-between mb-1">
                                <span className="fw-bold small text-dark">
                                  Take #{recordings.length - index}
                                </span>
                                <span className="badge bg-success-subtle text-success small" style={{ fontSize: "10px" }}>
                                  {r.status}
                                </span>
                              </div>
                              <div className="text-muted small" style={{ fontSize: "11px" }}>
                                <i className="bi bi-clock me-1" />
                                {formatSeconds(r.durationSeconds)} • {r.formattedFileSize || "WebM"}
                              </div>
                              <div className="text-muted small mt-1" style={{ fontSize: "10px" }}>
                                {new Date(r.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )
            ) : (
              /* TAB 2: SESSION LIFECYCLE & EVENTS AUDIT */
              <div className="d-flex flex-column gap-4">
                {/* Session Summary Cards */}
                <div className="row g-3">
                  <div className="col-sm-6 col-md-3">
                    <div className="p-3 bg-light rounded-3 border">
                      <span className="text-muted small d-block mb-1">Session Status</span>
                      <div>{getStatusBadge(sessionData?.session?.status || sessionData?.interview?.status)}</div>
                    </div>
                  </div>
                  <div className="col-sm-6 col-md-3">
                    <div className="p-3 bg-light rounded-3 border">
                      <span className="text-muted small d-block mb-1">Scheduled Time</span>
                      <div className="fw-bold text-dark small">
                        {sessionData?.interview?.scheduledAt
                          ? new Date(sessionData.interview.scheduledAt).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "--"}
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-6 col-md-3">
                    <div className="p-3 bg-light rounded-3 border">
                      <span className="text-muted small d-block mb-1">Actual Start Time</span>
                      <div className="fw-bold text-dark small">
                        {sessionData?.session?.startedAt
                          ? new Date(sessionData.session.startedAt).toLocaleTimeString()
                          : "Not started yet"}
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-6 col-md-3">
                    <div className="p-3 bg-light rounded-3 border">
                      <span className="text-muted small d-block mb-1">Actual Duration</span>
                      <div className="fw-bold text-primary small">
                        {formatSeconds(sessionData?.session?.actualDurationSeconds)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Chronological Events Log */}
                <div className="card border rounded-3 p-3 shadow-none">
                  <h6 className="fw-bold text-dark small mb-3 d-flex align-items-center gap-2">
                    <i className="bi bi-list-nested text-primary" />
                    <span>Chronological Room & Participant Events Audit</span>
                  </h6>

                  {(!sessionData?.session?.eventsLog || sessionData.session.eventsLog.length === 0) ? (
                    <div className="text-muted text-center py-4 small">
                      No room events recorded yet.
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2.5">
                      {sessionData.session.eventsLog.map((evt, idx) => (
                        <div
                          key={idx}
                          className="d-flex align-items-start gap-3 p-2.5 rounded-3 bg-light border border-light-subtle"
                        >
                          <div className="mt-0.5">
                            <i className={`bi ${getEventIcon(evt.action)} fs-5`} />
                          </div>
                          <div className="flex-grow-1">
                            <div className="d-flex align-items-center justify-content-between">
                              <span className="fw-bold text-dark small">
                                {evt.action.replace(/_/g, " ")}
                              </span>
                              <span className="text-muted" style={{ fontSize: "11px" }}>
                                {new Date(evt.timestamp).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                })}
                              </span>
                            </div>
                            <div className="text-muted small" style={{ fontSize: "12px" }}>
                              Triggered by: <strong>{evt.name || "System"}</strong>
                              {evt.role ? ` (${evt.role})` : ""}
                              {evt.metadata?.reason ? ` • Reason: "${evt.metadata.reason}"` : ""}
                              {evt.metadata?.fileSize ? ` • Size: ${Math.round(evt.metadata.fileSize / 1024)} KB` : ""}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="modal-footer bg-light border-0 py-2.5 px-4 rounded-bottom-4 d-flex align-items-center justify-content-between">
            <span className="text-muted small" style={{ fontSize: "11px" }}>
              Room ID: {sessionData?.session?.roomId || sessionData?.interview?._id}
            </span>
            <button type="button" className="btn btn-sm btn-secondary px-3" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
