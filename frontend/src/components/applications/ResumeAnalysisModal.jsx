import { useState, useEffect, useCallback } from "react";
import {
  getApplicationResumeAnalysis,
  analyzeApplicationResume,
} from "../../services/applicationManagementService";

export default function ResumeAnalysisModal({ applicationId, isOpen, onClose, onOpenScore }) {
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState("analysis"); // "analysis" | "extracted"

  const loadAnalysis = useCallback(async () => {
    if (!applicationId) return;
    try {
      setLoading(true);
      setError("");
      const res = await getApplicationResumeAnalysis(applicationId);
      if (res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error("Failed to load resume analysis:", err);
      setError(err.response?.data?.message || "Failed to load resume analysis.");
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    if (isOpen && applicationId) {
      loadAnalysis();
    }
  }, [isOpen, applicationId, loadAnalysis]);

  const handleRunAnalysis = async () => {
    try {
      setAnalyzing(true);
      setError("");
      const res = await analyzeApplicationResume(applicationId);
      if (res.success && res.data) {
        setData((prev) => ({
          ...(prev || {}),
          analysis: res.data,
        }));
      }
    } catch (err) {
      console.error("Analysis execution failed:", err);
      const isTimeout =
        err.code === "ECONNABORTED" ||
        (err.message && err.message.toLowerCase().includes("timeout"));
      setError(
        err.response?.data?.message ||
          (isTimeout
            ? "Resume analysis timed out. The AI service is experiencing heavy load. Please retry."
            : "Failed to analyze resume. Please verify your AI provider credentials in backend/.env.")
      );
    } finally {
      setAnalyzing(false);
    }
  };

  if (!isOpen) return null;

  const analysisRecord = data?.analysis;
  const isCompleted = analysisRecord?.status === "COMPLETED";
  const isProcessing = analyzing || analysisRecord?.status === "PROCESSING";
  const isFailed = analysisRecord?.status === "FAILED";
  const hasNoAnalysis = !analysisRecord || analysisRecord.status === "PENDING";

  const extracted = analysisRecord?.extractedData;
  const analysis = analysisRecord?.analysis;
  const candidate = data?.candidate;
  const candidateName =
    extracted?.candidateName ||
    `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() ||
    "Candidate";

  const relevanceBadgeColor = (level) => {
    switch (level?.toUpperCase()) {
      case "HIGH":
        return "bg-success text-white";
      case "MODERATE":
        return "bg-info text-white";
      case "LOW":
        return "bg-warning text-dark";
      default:
        return "bg-secondary text-white";
    }
  };

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.75)", zIndex: 1250 }}
    >
      <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
        <div
          className="modal-content border-0 shadow-lg text-start"
          style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}
        >
          {/* Modal Header */}
          <div className="modal-header border-secondary border-opacity-25 py-3">
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <i className="bi bi-cpu-fill text-info fs-5" />
                <h5 className="modal-title fw-bold text-white mb-0">AI Resume Analyzer</h5>
                <span className="badge bg-info bg-opacity-25 text-info border border-info border-opacity-50 small">
                  Job-Match & Profile Extraction
                </span>
                {analysisRecord?.status && (
                  <span
                    className={`badge small ${
                      isCompleted
                        ? "bg-success-subtle text-success border border-success-subtle"
                        : isProcessing
                        ? "bg-warning-subtle text-warning border border-warning-subtle"
                        : isFailed
                        ? "bg-danger-subtle text-danger border border-danger-subtle"
                        : "bg-secondary-subtle text-secondary"
                    }`}
                  >
                    {analysisRecord.status}
                  </span>
                )}
              </div>
              <small className="text-secondary d-block mt-1">
                Candidate: <strong className="text-white">{candidateName}</strong> • Applied for:{" "}
                <strong className="text-light">{data?.job?.title || "Job Position"}</strong>
                {data?.resumeMetadata?.originalName && (
                  <span> ({data.resumeMetadata.originalName})</span>
                )}
              </small>
            </div>
            <div className="d-flex align-items-center gap-2">
              {isCompleted && (
                <button
                  type="button"
                  className="btn btn-xs btn-outline-info d-inline-flex align-items-center gap-1"
                  onClick={handleRunAnalysis}
                  disabled={isProcessing}
                  title="Re-run AI analysis with latest job description"
                >
                  <i className={`bi bi-arrow-clockwise ${isProcessing ? "spin" : ""}`} />
                  <span>Re-analyze</span>
                </button>
              )}
              {onOpenScore && (
                <button
                  type="button"
                  className="btn btn-xs btn-outline-success d-inline-flex align-items-center gap-1"
                  onClick={() => {
                    onClose();
                    onOpenScore(applicationId);
                  }}
                  title="Switch to AI Resume Score"
                >
                  <i className="bi bi-speedometer2" />
                  <span>View Score</span>
                </button>
              )}
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={onClose}
                aria-label="Close"
              />
            </div>
          </div>

          {/* Subheader Navigation (when completed) */}
          {isCompleted && (
            <div className="px-4 pt-2 border-bottom border-secondary border-opacity-25 bg-dark bg-opacity-25">
              <ul className="nav nav-pills gap-2 pb-2 small">
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-xs px-3 py-1 rounded-pill ${
                      activeTab === "analysis"
                        ? "btn-info text-white fw-semibold"
                        : "btn-outline-secondary text-light"
                    }`}
                    onClick={() => setActiveTab("analysis")}
                  >
                    <i className="bi bi-briefcase-fill me-1" />
                    Job Match Analysis
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-xs px-3 py-1 rounded-pill ${
                      activeTab === "extracted"
                        ? "btn-info text-white fw-semibold"
                        : "btn-outline-secondary text-light"
                    }`}
                    onClick={() => setActiveTab("extracted")}
                  >
                    <i className="bi bi-file-earmark-person-fill me-1" />
                    Extracted Resume Profile
                  </button>
                </li>
              </ul>
            </div>
          )}

          {/* Modal Body */}
          <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "75vh", overflowY: "auto" }}>
            {/* Global Error Banner */}
            {error && (
              <div className="alert alert-danger py-2.5 px-3 small mb-3 d-flex align-items-start gap-2 border-0 bg-danger bg-opacity-25 text-danger-emphasis">
                <i className="bi bi-exclamation-triangle-fill fs-5 mt-0.5 text-danger" />
                <div className="flex-grow-1">
                  <strong className="d-block text-white">Analysis Notice</strong>
                  <span>{error}</span>
                </div>
              </div>
            )}

            {/* 1. INITIAL LOADING STATE */}
            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-info mb-3" role="status" style={{ width: "2.5rem", height: "2.5rem" }} />
                <h6 className="text-white">Retrieving Resume Records</h6>
                <p className="text-secondary small">Checking parsing cache and AI analysis status...</p>
              </div>
            ) : isProcessing ? (
              /* 2. PROCESSING STATE */
              <div className="text-center py-5">
                <div className="spinner-border text-info mb-3" role="status" style={{ width: "3rem", height: "3rem" }} />
                <h5 className="text-white fw-bold">Analyzing Resume with AI</h5>
                <p className="text-secondary small max-w-md mx-auto mb-2">
                  Extracting candidate profile and comparing qualifications against{" "}
                  <strong className="text-light">{data?.job?.title || "Job Posting"}</strong>...
                </p>
                <div className="d-flex justify-content-center gap-3 text-secondary small mt-3">
                  <span>
                    <i className="bi bi-check2 text-success me-1" />
                    Document Parsing
                  </span>
                  <span>
                    <i className="bi bi-check2 text-success me-1" />
                    Skills Mapping
                  </span>
                  <span>
                    <i className="bi bi-arrow-repeat spin text-info me-1" />
                    AI Intelligence
                  </span>
                </div>
              </div>
            ) : hasNoAnalysis || isFailed ? (
              /* 3. EMPTY / FAILED STATE */
              <div className="p-4 p-md-5 text-center bg-dark bg-opacity-50 rounded-3 border border-secondary border-opacity-25">
                <div
                  className="rounded-circle bg-info bg-opacity-10 text-info d-inline-flex align-items-center justify-content-center mb-3"
                  style={{ width: 64, height: 64 }}
                >
                  <i className={`bi ${isFailed ? "bi-exclamation-octagon text-danger" : "bi-cpu"} fs-2`} />
                </div>
                <h5 className="text-white fw-bold">
                  {isFailed ? "Resume Analysis Failed" : "AI Resume Analysis Ready"}
                </h5>
                <p className="text-secondary small max-w-md mx-auto mb-4" style={{ maxWidth: 520 }}>
                  {isFailed
                    ? analysisRecord?.errorMessage ||
                      "The previous analysis attempt encountered an error. You can retry with current configuration."
                    : "Extract structured candidate credentials, evaluate relevant experience, map required skills, and discover key strengths and gaps against the job description."}
                </p>

                {data?.resumeMetadata && (
                  <div className="d-inline-flex align-items-center gap-2 p-2 px-3 rounded bg-dark border border-secondary border-opacity-25 mb-4 small text-secondary">
                    <i className="bi bi-file-earmark-text text-info" />
                    <span>Attached Document:</span>
                    <strong className="text-light">{data.resumeMetadata.originalName}</strong>
                    <span>({(data.resumeMetadata.size / 1024 / 1024).toFixed(2)} MB)</span>
                  </div>
                )}

                <div className="d-flex justify-content-center gap-2">
                  <button
                    type="button"
                    className="btn btn-info text-white px-4 d-inline-flex align-items-center gap-2"
                    onClick={handleRunAnalysis}
                    disabled={analyzing}
                  >
                    <i className="bi bi-stars" />
                    <span>{isFailed ? "Retry Analysis" : "Analyze Resume Now"}</span>
                  </button>
                </div>

                {!data?.aiConfigStatus?.isConfigured && (
                  <div className="mt-4 p-3 rounded bg-dark border border-warning border-opacity-25 text-start small">
                    <div className="d-flex align-items-center gap-2 text-warning mb-1">
                      <i className="bi bi-info-circle-fill" />
                      <strong>Configuration Requirement</strong>
                    </div>
                    <p className="text-secondary mb-0">
                      To run AI analysis, please configure <code>GEMINI_API_KEY</code> (or <code>OPENAI_API_KEY</code>) in{" "}
                      <code>backend/.env</code>.
                    </p>
                  </div>
                )}
              </div>
            ) : isCompleted && activeTab === "analysis" ? (
              /* 4. TAB 1: JOB MATCH ANALYSIS */
              <div className="d-flex flex-column gap-3">
                {/* Executive Summary Card */}
                <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <h6 className="fw-bold text-info mb-0 d-flex align-items-center gap-2">
                      <i className="bi bi-lightbulb-fill" />
                      <span>Match Assessment Overview</span>
                    </h6>
                    {analysis?.experienceRelevance?.relevanceLevel && (
                      <span
                        className={`badge small ${relevanceBadgeColor(
                          analysis.experienceRelevance.relevanceLevel
                        )}`}
                      >
                        {analysis.experienceRelevance.relevanceLevel} RELEVANCE
                      </span>
                    )}
                  </div>
                  <p className="small text-light mb-0" style={{ lineHeight: 1.6 }}>
                    {analysis?.overview || "No overview provided."}
                  </p>
                </div>

                {/* Experience Relevance Card */}
                {analysis?.experienceRelevance && (
                  <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                    <h6 className="fw-bold text-white mb-2 d-flex align-items-center gap-2">
                      <i className="bi bi-briefcase text-primary" />
                      <span>Experience Relevance & Alignment</span>
                    </h6>
                    <div className="row g-3 small">
                      <div className="col-12 col-md-4">
                        <div className="p-2.5 rounded bg-dark bg-opacity-75 border border-secondary border-opacity-25 h-100">
                          <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                            Relevant Experience
                          </span>
                          <span className="fw-bold text-info fs-6">
                            {analysis.experienceRelevance.yearsOfRelevantExperience || "Unspecified"}
                          </span>
                        </div>
                      </div>
                      <div className="col-12 col-md-8">
                        <div className="p-2.5 rounded bg-dark bg-opacity-75 border border-secondary border-opacity-25 h-100">
                          <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                            Relevance Narrative
                          </span>
                          <span className="text-light">
                            {analysis.experienceRelevance.summary || "No specific summary provided."}
                          </span>
                        </div>
                      </div>
                    </div>

                    {analysis.experienceRelevance.keyHighlights?.length > 0 && (
                      <div className="mt-3">
                        <span className="text-secondary small d-block mb-1.5 fw-semibold">
                          Key Role Highlights:
                        </span>
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-1 small">
                          {analysis.experienceRelevance.keyHighlights.map((hl, idx) => (
                            <li key={idx} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-check2 text-info mt-1" />
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Matched vs Missing Skills Grid */}
                <div className="row g-3">
                  {/* Matched Skills */}
                  <div className="col-12 col-md-6">
                    <div
                      className="p-3.5 rounded-3 bg-dark border h-100"
                      style={{ borderColor: "rgba(34, 197, 94, 0.35)" }}
                    >
                      <h6
                        className="fw-bold mb-2.5 d-flex align-items-center gap-2"
                        style={{ color: "#22c55e" }}
                      >
                        <i className="bi bi-check-circle-fill" style={{ color: "#22c55e" }} />
                        <span style={{ color: "#22c55e" }}>
                          Matched Required Skills ({analysis?.matchedSkills?.length || 0})
                        </span>
                      </h6>
                      {analysis?.matchedSkills?.length > 0 ? (
                        <div className="d-flex flex-wrap gap-1.5">
                          {analysis.matchedSkills.map((skill, idx) => (
                            <span
                              key={idx}
                              className="badge small border"
                              style={{
                                color: "#22c55e",
                                backgroundColor: "rgba(34, 197, 94, 0.12)",
                                borderColor: "rgba(34, 197, 94, 0.4)",
                                fontWeight: 600,
                                fontSize: "12px",
                              }}
                            >
                              <i className="bi bi-check me-1" style={{ color: "#22c55e" }} />
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-secondary small mb-0">No direct required skills matched.</p>
                      )}
                    </div>
                  </div>

                  {/* Missing Skills */}
                  <div className="col-12 col-md-6">
                    <div
                      className="p-3.5 rounded-3 bg-dark border h-100"
                      style={{ borderColor: "rgba(239, 68, 68, 0.35)" }}
                    >
                      <h6
                        className="fw-bold mb-2.5 d-flex align-items-center gap-2"
                        style={{ color: "#ef4444" }}
                      >
                        <i className="bi bi-dash-circle-fill" style={{ color: "#ef4444" }} />
                        <span style={{ color: "#ef4444" }}>
                          Unmatched / Missing Skills ({analysis?.missingSkills?.length || 0})
                        </span>
                      </h6>
                      {analysis?.missingSkills?.length > 0 ? (
                        <div className="d-flex flex-wrap gap-1.5">
                          {analysis.missingSkills.map((skill, idx) => (
                            <span
                              key={idx}
                              className="badge small border"
                              style={{
                                color: "#ef4444",
                                backgroundColor: "rgba(239, 68, 68, 0.12)",
                                borderColor: "rgba(239, 68, 68, 0.4)",
                                fontWeight: 600,
                                fontSize: "12px",
                              }}
                            >
                              <i className="bi bi-exclamation-circle me-1" style={{ color: "#ef4444" }} />
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-secondary small mb-0">
                          All key job requirements are evidenced in the candidate resume!
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Strengths & Missing Information Grid */}
                <div className="row g-3">
                  {/* Candidate Strengths */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 h-100">
                      <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-shield-check text-info" />
                        <span>Distinct Strengths</span>
                      </h6>
                      {analysis?.strengths?.length > 0 ? (
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                          {analysis.strengths.map((str, idx) => (
                            <li key={idx} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-star-fill text-warning mt-1 fs-6" />
                              <span>{str}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary small mb-0">No specific strengths documented.</p>
                      )}
                    </div>
                  </div>

                  {/* Missing Information / Gaps */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 h-100">
                      <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-question-circle text-warning" />
                        <span>Missing Information & Gaps</span>
                      </h6>
                      {analysis?.missingInformation?.length > 0 ? (
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                          {analysis.missingInformation.map((gap, idx) => (
                            <li key={idx} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-exclamation-triangle text-warning mt-1" />
                              <span>{gap}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary small mb-0">No prominent informational gaps identified.</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Suggestions & Interview Focus Areas */}
                <div className="row g-3">
                  {/* Improvement Suggestions */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 h-100">
                      <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-arrow-up-right-circle text-primary" />
                        <span>Improvement Suggestions</span>
                      </h6>
                      {analysis?.improvementSuggestions?.length > 0 ? (
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                          {analysis.improvementSuggestions.map((sug, idx) => (
                            <li key={idx} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-chevron-right text-info mt-1" />
                              <span>{sug}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary small mb-0">No improvement suggestions recorded.</p>
                      )}
                    </div>
                  </div>

                  {/* Recommended Interview Focus Areas */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 h-100">
                      <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-chat-left-dots text-info" />
                        <span>Recommended Interview Focus</span>
                      </h6>
                      {analysis?.interviewFocusAreas?.length > 0 ? (
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                          {analysis.interviewFocusAreas.map((foc, idx) => (
                            <li key={idx} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-dot text-info fs-5 mt-0.5" />
                              <span>{foc}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary small mb-0">No focus areas specified.</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Audit & Provider Metadata Footer */}
                <div className="d-flex align-items-center justify-content-between p-2.5 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 small text-secondary">
                  <span>
                    Analyzed via <strong className="text-light">{analysisRecord.aiProvider || "gemini"}</strong> (
                    {analysisRecord.aiModel || "flash"})
                  </span>
                  <span>
                    Completed:{" "}
                    <strong className="text-light">
                      {analysisRecord.completedAt
                        ? new Date(analysisRecord.completedAt).toLocaleString()
                        : "Just now"}
                    </strong>
                  </span>
                </div>
              </div>
            ) : isCompleted && activeTab === "extracted" ? (
              /* 5. TAB 2: EXTRACTED RESUME PROFILE */
              <div className="d-flex flex-column gap-3">
                {/* Candidate Summary */}
                {extracted?.summary && (
                  <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                    <h6 className="fw-bold text-white mb-2 d-flex align-items-center gap-2">
                      <i className="bi bi-person-lines-fill text-info" />
                      <span>Extracted Professional Summary</span>
                    </h6>
                    <p className="small text-light mb-0" style={{ lineHeight: 1.6 }}>
                      {extracted.summary}
                    </p>
                  </div>
                )}

                {/* Candidate Contact & Links */}
                <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                    <i className="bi bi-person-badge text-primary" />
                    <span>Candidate Identity Details</span>
                  </h6>
                  <div className="row g-2 small">
                    <div className="col-6 col-md-3">
                      <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                        Full Name
                      </span>
                      <strong className="text-white">{extracted?.candidateName || "Not extracted"}</strong>
                    </div>
                    <div className="col-6 col-md-3">
                      <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                        Email
                      </span>
                      <strong className="text-light">{extracted?.email || "Not extracted"}</strong>
                    </div>
                    <div className="col-6 col-md-3">
                      <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                        Phone
                      </span>
                      <strong className="text-light">{extracted?.phone || "Not extracted"}</strong>
                    </div>
                    <div className="col-6 col-md-3">
                      <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                        Location
                      </span>
                      <strong className="text-light">{extracted?.location || "Not extracted"}</strong>
                    </div>
                  </div>

                  {extracted?.links?.length > 0 && (
                    <div className="mt-2.5 pt-2 border-top border-secondary border-opacity-25 d-flex gap-2 flex-wrap small">
                      {extracted.links.map((link, idx) => (
                        <a
                          key={idx}
                          href={link.url?.startsWith("http") ? link.url : `https://${link.url}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-xs btn-outline-info text-decoration-none"
                        >
                          <i className="bi bi-link-45deg me-1" />
                          {link.label || "Link"}
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Extracted Skills */}
                <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                    <i className="bi bi-tags text-warning" />
                    <span>Skills Inventory</span>
                  </h6>
                  <div className="mb-2">
                    <span className="text-secondary small d-block mb-1.5 fw-semibold">
                      Technical Skills ({extracted?.skills?.technical?.length || 0}):
                    </span>
                    <div className="d-flex flex-wrap gap-1.5">
                      {extracted?.skills?.technical?.map((t, idx) => (
                        <span key={idx} className="badge bg-dark border border-secondary text-light small">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>

                  {extracted?.skills?.soft?.length > 0 && (
                    <div className="mt-3">
                      <span className="text-secondary small d-block mb-1.5 fw-semibold">
                        Soft & Professional Skills:
                      </span>
                      <div className="d-flex flex-wrap gap-1.5">
                        {extracted.skills.soft.map((s, idx) => (
                          <span
                            key={idx}
                            className="badge bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-50 small"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Work Experience */}
                <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                    <i className="bi bi-clock-history text-info" />
                    <span>Work Experience ({extracted?.workExperience?.length || 0})</span>
                  </h6>
                  {extracted?.workExperience?.length > 0 ? (
                    <div className="d-flex flex-column gap-3">
                      {extracted.workExperience.map((exp, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 small"
                        >
                          <div className="d-flex justify-content-between align-items-start mb-1">
                            <div>
                              <strong className="text-white d-block">{exp.role || "Role"}</strong>
                              <span className="text-info">{exp.company || "Company"}</span>
                            </div>
                            <span className="badge bg-secondary text-white">{exp.duration || "Dates"}</span>
                          </div>
                          {exp.description && (
                            <p className="text-light mb-2 mt-1.5" style={{ lineHeight: 1.5 }}>
                              {exp.description}
                            </p>
                          )}
                          {exp.technologies?.length > 0 && (
                            <div className="d-flex flex-wrap gap-1">
                              {exp.technologies.map((t, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="badge bg-dark border border-secondary border-opacity-50 text-secondary"
                                  style={{ fontSize: "10px" }}
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-secondary small mb-0">No past work experience extracted.</p>
                  )}
                </div>

                {/* Education, Certifications & Projects */}
                <div className="row g-3">
                  {/* Education */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 h-100">
                      <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-mortarboard text-primary" />
                        <span>Education</span>
                      </h6>
                      {extracted?.education?.length > 0 ? (
                        <div className="d-flex flex-column gap-2 small">
                          {extracted.education.map((edu, idx) => (
                            <div
                              key={idx}
                              className="p-2 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25"
                            >
                              <strong className="text-white d-block">{edu.institution || "Institution"}</strong>
                              <span className="text-light">
                                {edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ""}
                              </span>
                              {edu.graduationYear && (
                                <span className="text-secondary d-block" style={{ fontSize: "11px" }}>
                                  Class of {edu.graduationYear}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-secondary small mb-0">No education history extracted.</p>
                      )}
                    </div>
                  </div>

                  {/* Certifications & Projects */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 h-100 d-flex flex-column gap-3">
                      <div>
                        <h6 className="fw-bold text-white mb-2 d-flex align-items-center gap-2">
                          <i className="bi bi-award text-warning" />
                          <span>Certifications</span>
                        </h6>
                        {extracted?.certifications?.length > 0 ? (
                          <div className="d-flex flex-wrap gap-1.5">
                            {extracted.certifications.map((cert, idx) => (
                              <span key={idx} className="badge bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25 small">
                                {cert}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-secondary small mb-0">None extracted.</p>
                        )}
                      </div>

                      {extracted?.projects?.length > 0 && (
                        <div className="pt-2 border-top border-secondary border-opacity-25">
                          <h6 className="fw-bold text-white mb-2 d-flex align-items-center gap-2">
                            <i className="bi bi-kanban text-info" />
                            <span>Featured Projects</span>
                          </h6>
                          <div className="d-flex flex-column gap-2 small">
                            {extracted.projects.map((proj, idx) => (
                              <div
                                key={idx}
                                className="p-2 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25"
                              >
                                <strong className="text-white d-block">{proj.title}</strong>
                                <p className="text-light mb-1" style={{ fontSize: "11px" }}>
                                  {proj.description}
                                </p>
                                {proj.technologies?.length > 0 && (
                                  <div className="d-flex flex-wrap gap-1">
                                    {proj.technologies.map((t, tIdx) => (
                                      <span
                                        key={tIdx}
                                        className="badge bg-dark border border-secondary text-secondary"
                                        style={{ fontSize: "10px" }}
                                      >
                                        {t}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Modal Footer */}
          <div className="modal-footer border-secondary border-opacity-25 py-2.5">
            <button type="button" className="btn btn-sm btn-outline-light" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
