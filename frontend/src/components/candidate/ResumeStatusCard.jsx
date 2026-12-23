import { useState, useRef } from "react";
import {
  uploadCandidateResume,
  downloadCandidateResume,
} from "../../services/candidateJobService";

function ResumeStatusCard({ resume, hasResume, onResumeUpdated }) {
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!validTypes.includes(file.type)) {
      setErrorMessage("Please upload a PDF or Word document (.pdf, .doc, .docx)");
      return;
    }

    // Validate size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage("Resume file size cannot exceed 5MB");
      return;
    }

    try {
      setUploading(true);
      setErrorMessage("");
      const formData = new FormData();
      formData.append("resume", file);

      await uploadCandidateResume(formData);
      setUploadSuccess(true);
      setTimeout(() => setUploadSuccess(false), 4000);
      if (onResumeUpdated) onResumeUpdated();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || "Failed to upload resume. Please try again.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const res = await downloadCandidateResume();
      const blob = new Blob([res.data], {
        type: res.headers["content-type"] || "application/pdf",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", resume?.originalName || "resume.pdf");
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMessage("Failed to download resume. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return "";
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  };

  return (
    <div className="iq-card p-4 mb-4">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-cand-mobile-card-header">
        <div className="d-flex align-items-center gap-2">
          <div
            className="rounded-circle bg-info bg-opacity-10 text-info d-flex align-items-center justify-content-center"
            style={{ width: "36px", height: "36px" }}
          >
            <i className="bi bi-file-earmark-text fs-5" />
          </div>
          <div>
            <h3 className="h6 fw-bold mb-0">Active Resume</h3>
            <p className="text-secondary small mb-0">Your primary job application CV</p>
          </div>
        </div>
        <span
          className={`badge ${hasResume ? "bg-success" : "bg-warning text-dark"} rounded-pill px-3 py-1`}
        >
          {hasResume ? "Active" : "Missing"}
        </span>
      </div>

      {hasResume ? (
        <div className="p-3 bg-light rounded border mb-3">
          <div className="d-flex align-items-center gap-3">
            <i className="bi bi-file-earmark-pdf-fill text-danger fs-3" />
            <div className="flex-grow-1 text-truncate">
              <div className="fw-semibold text-truncate small">
                {resume?.originalName || "Resume.pdf"}
              </div>
              <div className="text-secondary" style={{ fontSize: "11px" }}>
                {resume?.uploadedAt
                  ? `Updated ${new Date(resume.uploadedAt).toLocaleDateString()}`
                  : "Uploaded"}
                {resume?.size ? ` • ${formatFileSize(resume.size)}` : ""}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3 bg-light rounded border border-dashed mb-3 text-center">
          <i className="bi bi-cloud-arrow-up text-secondary fs-3 d-block mb-1" />
          <span className="small text-secondary">
            No resume uploaded yet. Upload one to streamline your applications.
          </span>
        </div>
      )}

      {/* Success alert */}
      {uploadSuccess && (
        <div className="alert alert-success py-2 px-3 small mb-2 d-flex align-items-center gap-2">
          <i className="bi bi-check-circle-fill" />
          <span>Resume updated successfully!</span>
        </div>
      )}

      {/* Error alert */}
      {errorMessage && (
        <div className="alert alert-danger py-2 px-3 small mb-2 d-flex align-items-center gap-2">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Actions */}
      <div className="d-flex gap-2">
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: "none" }}
          accept=".pdf,.doc,.docx"
          onChange={handleFileChange}
        />
        <button
          type="button"
          className="btn btn-outline-primary btn-sm flex-grow-1 d-flex align-items-center justify-content-center gap-1"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? (
            <>
              <span className="spinner-border spinner-border-sm" role="status" />
              <span>Uploading...</span>
            </>
          ) : (
            <>
              <i className="bi bi-cloud-arrow-up" />
              <span>{hasResume ? "Replace Resume" : "Upload Resume"}</span>
            </>
          )}
        </button>

        {hasResume && (
          <button
            type="button"
            className="btn btn-light btn-sm border d-flex align-items-center gap-1"
            onClick={handleDownload}
            disabled={downloading}
            title="Download resume"
          >
            {downloading ? (
              <span className="spinner-border spinner-border-sm" role="status" />
            ) : (
              <i className="bi bi-download" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export default ResumeStatusCard;
