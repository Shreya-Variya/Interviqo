import { useState, useEffect, useCallback } from "react";
import { downloadApplicationResume, getResumePreviewUrl } from "../../services/applicationManagementService";

/**
 * ResumePreviewModal
 * Provides an in-app PDF/Document preview for Company Admin and Recruiter.
 * Fetches the document securely via authenticated API and renders it inline.
 */
export default function ResumePreviewModal({
  isOpen,
  onClose,
  application,
  onDownload,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [blobUrl, setBlobUrl] = useState(null);

  const applicationId = application?._id;
  const originalName = application?.resume?.originalName || "candidate_resume.pdf";
  const isPdf = originalName.toLowerCase().endsWith(".pdf") ||
    application?.resume?.mimeType === "application/pdf" ||
    !originalName.includes(".");

  const candidateName =
    application?.candidateId?.name ||
    application?.candidateName ||
    "Candidate";

  const jobTitle =
    application?.jobId?.title ||
    application?.jobTitle ||
    "Role Requisition";

  const loadResumeBlob = useCallback(async () => {
    if (!applicationId) return;
    try {
      setLoading(true);
      setError("");

      const res = await downloadApplicationResume(applicationId, { preview: true });
      const mimeType = isPdf ? "application/pdf" : (res.data?.type || "application/octet-stream");
      const blob = new Blob([res.data], { type: mimeType });
      const objectUrl = window.URL.createObjectURL(blob);
      setBlobUrl(objectUrl);
    } catch (err) {
      console.error("Failed to load resume preview:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load candidate resume. The document file may be missing or inaccessible."
      );
    } finally {
      setLoading(false);
    }
  }, [applicationId, isPdf]);

  useEffect(() => {
    if (isOpen && applicationId) {
      loadResumeBlob();
    }

    return () => {
      if (blobUrl) {
        window.URL.revokeObjectURL(blobUrl);
        setBlobUrl(null);
      }
    };
  }, [isOpen, applicationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup blob when modal unmounts or changes
  const handleClose = () => {
    if (blobUrl) {
      window.URL.revokeObjectURL(blobUrl);
      setBlobUrl(null);
    }
    onClose();
  };

  const handleOpenNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, "_blank");
    } else if (applicationId) {
      window.open(getResumePreviewUrl(applicationId), "_blank");
    }
  };

  const handleDownloadClick = () => {
    if (onDownload) {
      onDownload(applicationId, originalName);
    } else if (blobUrl) {
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = originalName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.75)", zIndex: 1260 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
        <div
          className="modal-content border-0 shadow-2xl text-start"
          style={{ backgroundColor: "#ffffff", color: "#0f172a", borderRadius: "12px", overflow: "hidden" }}
        >
          {/* Modal Header */}
          <div className="modal-header border-bottom py-3 px-4 bg-light d-flex align-items-center justify-content-between">
            <div className="d-flex align-items-center gap-3">
              <div
                className="rounded-circle bg-danger bg-opacity-10 text-danger d-flex align-items-center justify-content-center shadow-sm"
                style={{ width: "42px", height: "42px" }}
              >
                <i className="bi bi-file-earmark-pdf-fill fs-5" />
              </div>
              <div>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <h5 className="modal-title fw-bold text-dark mb-0">Candidate Resume Preview</h5>
                  <span className="badge bg-primary-subtle text-primary border border-primary-subtle small">
                    {isPdf ? "PDF Document" : "Word Document"}
                  </span>
                </div>
                <div className="text-muted small mt-0.5">
                  <strong className="text-secondary">{candidateName}</strong> • {jobTitle}
                  <span className="ms-1 text-muted">({originalName})</span>
                </div>
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1.5 rounded-pill px-3 py-1.5"
                onClick={handleOpenNewTab}
                title="Open resume in full browser tab"
              >
                <i className="bi bi-box-arrow-up-right" />
                <span className="d-none d-sm-inline">Open in Tab</span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary d-flex align-items-center gap-1.5 rounded-pill px-3 py-1.5 shadow-sm"
                onClick={handleDownloadClick}
                title="Download original document file"
              >
                <i className="bi bi-download" />
                <span className="d-none d-sm-inline">Download</span>
              </button>
              <button
                type="button"
                className="btn-close ms-2"
                aria-label="Close"
                onClick={handleClose}
              />
            </div>
          </div>

          {/* Modal Body */}
          <div
            className="modal-body p-3 bg-light"
            style={{ minHeight: "560px", maxHeight: "calc(88vh - 120px)", overflow: "hidden" }}
          >
            {loading && (
              <div
                className="d-flex flex-column align-items-center justify-content-center py-5 text-center"
                style={{ minHeight: "500px" }}
              >
                <div className="spinner-border text-primary mb-3" style={{ width: "3rem", height: "3rem" }} role="status">
                  <span className="visually-hidden">Loading preview...</span>
                </div>
                <h6 className="fw-semibold text-dark mb-1">Loading Candidate Resume</h6>
                <p className="text-muted small mb-0">Fetching document securely from authorized cloud storage...</p>
              </div>
            )}

            {error && !loading && (
              <div className="p-4 text-center" style={{ minHeight: "450px" }}>
                <div
                  className="rounded-circle bg-danger bg-opacity-10 text-danger mx-auto d-flex align-items-center justify-content-center mb-3"
                  style={{ width: "56px", height: "56px" }}
                >
                  <i className="bi bi-exclamation-triangle fs-3" />
                </div>
                <h6 className="fw-bold text-danger mb-2">Resume Preview Unavailable</h6>
                <p className="text-muted small mb-3 mx-auto" style={{ maxWidth: "450px" }}>
                  {error}
                </p>
                <div className="d-flex justify-content-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary rounded-pill px-3"
                    onClick={loadResumeBlob}
                  >
                    <i className="bi bi-arrow-clockwise me-1" />
                    Retry Loading
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary rounded-pill px-3"
                    onClick={handleDownloadClick}
                  >
                    <i className="bi bi-download me-1" />
                    Download File
                  </button>
                </div>
              </div>
            )}

            {!loading && !error && blobUrl && (
              isPdf ? (
                <div className="h-100 d-flex flex-column" style={{ height: "680px" }}>
                  <iframe
                    src={`${blobUrl}#toolbar=1&navpanes=0`}
                    title={`Resume Preview - ${candidateName}`}
                    width="100%"
                    height="100%"
                    className="w-100 border-0 rounded shadow-sm bg-white"
                    style={{ minHeight: "620px" }}
                  />
                  <div className="d-flex align-items-center justify-content-between pt-2 px-1 text-muted" style={{ fontSize: "11px" }}>
                    <span>
                      <i className="bi bi-shield-check text-success me-1" />
                      Secure inline document streaming • PDF Document
                    </span>
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-decoration-none p-0 text-muted"
                      style={{ fontSize: "11px" }}
                      onClick={handleOpenNewTab}
                    >
                      Trouble viewing? Open in standalone tab &rarr;
                    </button>
                  </div>
                </div>
              ) : (
                <div className="card border-0 bg-white shadow-sm p-5 text-center my-4 rounded-3">
                  <div
                    className="rounded-circle bg-primary bg-opacity-10 text-primary mx-auto d-flex align-items-center justify-content-center mb-3"
                    style={{ width: "60px", height: "60px" }}
                  >
                    <i className="bi bi-file-earmark-word fs-2 text-primary" />
                  </div>
                  <h5 className="fw-bold text-dark mb-1">Microsoft Word Resume Document</h5>
                  <p className="text-muted small mb-4 mx-auto" style={{ maxWidth: "480px" }}>
                    Candidate uploaded <strong>{originalName}</strong> in Word format. Word documents require downloading or viewing in Microsoft Office / Google Docs.
                  </p>
                  <div className="d-flex justify-content-center gap-2">
                    <button
                      type="button"
                      className="btn btn-primary rounded-pill px-4 py-2 fw-semibold d-flex align-items-center gap-2"
                      onClick={handleDownloadClick}
                    >
                      <i className="bi bi-download" />
                      Download Word Document
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
