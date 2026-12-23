import { useState, useEffect, useCallback } from "react";
import {
  getApplicationResumeScore,
  scoreApplicationResume,
} from "../../services/applicationManagementService";

export default function ResumeScoreModal({
  applicationId,
  isOpen,
  onClose,
  onOpenAnalysis,
}) {
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  const loadScore = useCallback(async () => {
    if (!applicationId) return;
    try {
      setLoading(true);
      setError("");
      const res = await getApplicationResumeScore(applicationId);
      if (res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error("Failed to load resume score:", err);
      setError(err.response?.data?.message || "Failed to load resume score.");
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    if (isOpen && applicationId) {
      loadScore();
    }
  }, [isOpen, applicationId, loadScore]);

  const handleRunScoring = async (forceRecalculate = false) => {
    try {
      setScoring(true);
      setError("");
      const res = await scoreApplicationResume(applicationId, { forceRecalculate });
      if (res.success && res.data) {
        setData((prev) => ({
          ...(prev || {}),
          score: res.data,
        }));
      }
    } catch (err) {
      console.error("Scoring execution failed:", err);
      const isTimeout =
        err.code === "ECONNABORTED" ||
        (err.message && err.message.toLowerCase().includes("timeout"));
      setError(
        err.response?.data?.message ||
          (isTimeout
            ? "Resume scoring timed out. The AI service is experiencing heavy load. Please retry."
            : "Failed to generate resume score. Please verify your AI provider credentials in backend/.env.")
      );
    } finally {
      setScoring(false);
    }
  };

  if (!isOpen) return null;

  const scoreRecord = data?.score;
  const isCompleted = scoreRecord?.status === "COMPLETED";
  const isProcessing = scoring || scoreRecord?.status === "PROCESSING";
  const isFailed = scoreRecord?.status === "FAILED";
  const hasNoScore = !scoreRecord || scoreRecord.status === "PENDING";

  const candidate = data?.candidate;
  const candidateName =
    `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() ||
    "Candidate";

  const overallScore = Number(scoreRecord?.overallScore ?? 0);
  const scoreTier = scoreRecord?.scoreTier || "MODERATE";

  const getTierBadge = (tier, score) => {
    if (scoreRecord?.insufficientData) {
      return {
        label: "INSUFFICIENT DATA",
        bg: "rgba(245, 158, 11, 0.15)",
        color: "#fbbf24",
        border: "rgba(245, 158, 11, 0.4)",
      };
    }
    if (score >= 85) {
      return {
        label: "EXCELLENT MATCH",
        bg: "rgba(34, 197, 94, 0.15)",
        color: "#22c55e",
        border: "rgba(34, 197, 94, 0.4)",
      };
    }
    if (score >= 70) {
      return {
        label: "STRONG FIT",
        bg: "rgba(14, 165, 233, 0.15)",
        color: "#38bdf8",
        border: "rgba(14, 165, 233, 0.4)",
      };
    }
    if (score >= 50) {
      return {
        label: "MODERATE ALIGNMENT",
        bg: "rgba(245, 158, 11, 0.15)",
        color: "#fbbf24",
        border: "rgba(245, 158, 11, 0.4)",
      };
    }
    return {
      label: "LOW ALIGNMENT",
      bg: "rgba(239, 68, 68, 0.15)",
      color: "#f87171",
      border: "rgba(239, 68, 68, 0.4)",
    };
  };

  const tierBadge = getTierBadge(scoreTier, overallScore);

  const getCategoryColor = (category) => {
    switch (category) {
      case "SKILLS":
        return "#38bdf8"; // cyan
      case "EXPERIENCE":
        return "#818cf8"; // indigo
      case "PROJECTS":
        return "#a855f7"; // purple
      case "EDUCATION":
        return "#34d399"; // emerald
      case "COMPLETENESS":
        return "#fbbf24"; // amber
      default:
        return "#94a3b8"; // slate
    }
  };

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.8)", zIndex: 1260 }}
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
                <i className="bi bi-speedometer2 text-success fs-5" />
                <h5 className="modal-title fw-bold text-white mb-0">AI Resume Score</h5>
                <span
                  className="badge small border"
                  style={{
                    color: "#4ade80",
                    backgroundColor: "rgba(34, 197, 94, 0.15)",
                    borderColor: "rgba(74, 222, 128, 0.45)",
                    fontWeight: 600,
                  }}
                >
                  0–100 Weighted Evaluation
                </span>
                {scoreRecord?.status && (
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
                    {scoreRecord.status}
                  </span>
                )}
                {scoreRecord?.analysisVersion > 1 && (
                  <span className="badge bg-dark border border-secondary text-secondary small">
                    v{scoreRecord.analysisVersion}
                  </span>
                )}
              </div>
              <small className="text-secondary d-block mt-1">
                Candidate: <strong className="text-white">{candidateName}</strong> • Target Role:{" "}
                <strong className="text-light">{data?.job?.title || "Job Position"}</strong>
                {data?.application?.resumeMetadata?.originalName && (
                  <span> ({data.application.resumeMetadata.originalName})</span>
                )}
              </small>
            </div>
            <div className="d-flex align-items-center gap-2">
              {isCompleted && (
                <button
                  type="button"
                  className="btn btn-xs btn-outline-success d-inline-flex align-items-center gap-1.5"
                  onClick={() => handleRunScoring(true)}
                  disabled={isProcessing}
                  title="Recalculate AI Resume Score with latest criteria"
                >
                  <i className={`bi bi-arrow-clockwise ${isProcessing ? "spin" : ""}`} />
                  <span>Recalculate Score</span>
                </button>
              )}
              {onOpenAnalysis && (
                <button
                  type="button"
                  className="btn btn-xs btn-outline-info d-inline-flex align-items-center gap-1"
                  onClick={() => {
                    onClose();
                    onOpenAnalysis(applicationId);
                  }}
                  title="Switch to detailed AI Resume Analysis"
                >
                  <i className="bi bi-cpu-fill" />
                  <span>View Analysis</span>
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

          {/* Modal Body */}
          <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "75vh", overflowY: "auto" }}>
            {/* Error Banner */}
            {error && (
              <div className="alert alert-danger py-2.5 px-3 small mb-3 d-flex align-items-start gap-2 border-0 bg-danger bg-opacity-25 text-danger-emphasis">
                <i className="bi bi-exclamation-triangle-fill fs-5 mt-0.5 text-danger" />
                <div className="flex-grow-1">
                  <strong className="d-block text-white">Scoring Notice</strong>
                  <span>{error}</span>
                </div>
              </div>
            )}

            {/* 1. INITIAL LOADING STATE */}
            {loading ? (
              <div className="text-center py-5">
                <div
                  className="spinner-border text-success mb-3"
                  role="status"
                  style={{ width: "2.5rem", height: "2.5rem" }}
                />
                <h6 className="text-white">Retrieving Resume Score Records</h6>
                <p className="text-secondary small">Checking evaluated score cache...</p>
              </div>
            ) : isProcessing ? (
              /* 2. PROCESSING STATE */
              <div className="text-center py-5">
                <div
                  className="spinner-border text-success mb-3"
                  role="status"
                  style={{ width: "3rem", height: "3rem" }}
                />
                <h5 className="text-white fw-bold">Calculating AI Resume Score</h5>
                <p className="text-secondary small max-w-md mx-auto mb-2">
                  Evaluating skills match, experience seniority, projects, education, and resume quality against{" "}
                  <strong className="text-light">{data?.job?.title || "Job Requirements"}</strong>...
                </p>
                <div className="d-flex justify-content-center gap-3 text-secondary small mt-3">
                  <span>
                    <i className="bi bi-check2 text-success me-1" />
                    Criteria Weighting
                  </span>
                  <span>
                    <i className="bi bi-check2 text-success me-1" />
                    Points Verification
                  </span>
                  <span>
                    <i className="bi bi-arrow-repeat spin text-success me-1" />
                    Scoring Intelligence
                  </span>
                </div>
              </div>
            ) : hasNoScore || isFailed ? (
              /* 3. EMPTY / FAILED STATE */
              <div className="p-4 p-md-5 text-center bg-dark bg-opacity-50 rounded-3 border border-secondary border-opacity-25">
                <div
                  className="rounded-circle bg-success bg-opacity-10 text-success d-inline-flex align-items-center justify-content-center mb-3"
                  style={{ width: 64, height: 64 }}
                >
                  <i className={`bi ${isFailed ? "bi-exclamation-octagon text-danger" : "bi-speedometer2"} fs-2`} />
                </div>
                <h5 className="text-white fw-bold">
                  {isFailed ? "Resume Scoring Failed" : "Standardized AI Resume Scoring Ready"}
                </h5>
                <p className="text-secondary small max-w-md mx-auto mb-4" style={{ maxWidth: 520 }}>
                  {isFailed
                    ? scoreRecord?.errorMessage ||
                      "The previous scoring attempt encountered an error. You can retry with current configuration."
                    : "Generate an objective 0–100 resume match score with a transparent breakdown across skills, experience, projects, education, and resume completeness."}
                </p>

                {data?.aiConfigStatus?.isConfigured ? (
                  <button
                    type="button"
                    className="btn btn-success px-4 py-2 fw-semibold d-inline-flex align-items-center gap-2"
                    onClick={() => handleRunScoring(false)}
                    disabled={isProcessing}
                  >
                    <i className="bi bi-speedometer2" />
                    <span>Calculate Resume Score</span>
                  </button>
                ) : (
                  <div className="p-3 bg-warning bg-opacity-10 border border-warning border-opacity-25 rounded-3 max-w-md mx-auto small text-start">
                    <strong className="text-warning d-block mb-1">
                      <i className="bi bi-exclamation-triangle-fill me-1" />
                      AI Scoring Provider Required
                    </strong>
                    <p className="text-secondary mb-0">
                      To run AI resume scoring, please configure <code>GEMINI_API_KEY</code> (or{" "}
                      <code>OPENAI_API_KEY</code>) in <code>backend/.env</code>.
                    </p>
                  </div>
                )}
              </div>
            ) : isCompleted ? (
              /* 4. COMPLETED STATE */
              <div className="d-flex flex-column gap-3">
                {/* Hero Card: Overall Score & Confidence */}
                <div className="p-4 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <div className="row g-4 align-items-center">
                    {/* Left: Prominent Circular Score Gauge */}
                    <div className="col-12 col-md-4 text-center border-end-md border-secondary border-opacity-25">
                      <div
                        className="d-inline-flex flex-column align-items-center justify-content-center p-3 rounded-circle mb-2"
                        style={{
                          width: "128px",
                          height: "128px",
                          backgroundColor: tierBadge.bg,
                          border: `3px solid ${tierBadge.color}`,
                          boxShadow: `0 0 24px ${tierBadge.bg}`,
                        }}
                      >
                        <span className="display-5 fw-bold" style={{ color: tierBadge.color, lineHeight: 1 }}>
                          {overallScore}
                        </span>
                        <span className="text-secondary small fw-bold" style={{ fontSize: "11px" }}>
                          OUT OF 100
                        </span>
                      </div>
                      <div>
                        <span
                          className="badge px-3 py-1.5 small fw-bold"
                          style={{
                            backgroundColor: tierBadge.bg,
                            color: tierBadge.color,
                            border: `1px solid ${tierBadge.border}`,
                          }}
                        >
                          {tierBadge.label}
                        </span>
                      </div>
                      <div className="mt-2 text-secondary small" style={{ fontSize: "11px" }}>
                        Confidence:{" "}
                        <strong className="text-light">
                          {scoreRecord.confidenceLevel || "HIGH"}
                        </strong>
                      </div>
                    </div>

                    {/* Right: Scoring Summary & Decision Support */}
                    <div className="col-12 col-md-8">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold text-white mb-0 d-flex align-items-center gap-2">
                          <i className="bi bi-card-checklist text-success" />
                          <span>Executive Scoring Synthesis</span>
                        </h6>
                        <span className="badge bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-25 small">
                          Decision-Support Only
                        </span>
                      </div>
                      <p className="small text-light mb-3" style={{ lineHeight: 1.6 }}>
                        {scoreRecord?.summary || "Objective resume scoring evaluated against target role."}
                      </p>

                      {/* Insufficient Data Warning Banner */}
                      {scoreRecord?.insufficientData && (
                        <div className="p-2.5 rounded bg-warning bg-opacity-10 border border-warning border-opacity-25 small text-warning mb-2 d-flex align-items-start gap-2">
                          <i className="bi bi-info-circle-fill mt-0.5" />
                          <div>
                            <strong>Sparse Resume Notice:</strong>{" "}
                            {scoreRecord.insufficientDataReason ||
                              "The candidate's resume lacks sufficient depth to assess all criteria definitively. Missing points reflect unstated evidence rather than confirmed lack of capability."}
                          </div>
                        </div>
                      )}

                      <div className="p-2 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 text-secondary small" style={{ fontSize: "11px" }}>
                        <i className="bi bi-shield-check me-1 text-info" />
                        <strong>Hiring Policy Note:</strong> This AI score serves as an advisory evaluation tool for recruiters. It does not automate hiring decisions or replace comprehensive interviewer evaluations.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Criteria Breakdown Card */}
                <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <h6 className="fw-bold text-white mb-0 d-flex align-items-center gap-2">
                      <i className="bi bi-bar-chart-steps text-info" />
                      <span>Weighted Scoring Criteria Breakdown</span>
                    </h6>
                    <span className="text-secondary small">
                      Total Allocated: <strong>100 Points</strong>
                    </span>
                  </div>

                  <div className="d-flex flex-column gap-3">
                    {(scoreRecord?.criteriaBreakdown || []).map((crit, idx) => {
                      const maxPts = crit.maxScore || crit.weight || 20;
                      const awardedPts = crit.score ?? 0;
                      const percentage = Math.round((awardedPts / maxPts) * 100);
                      const catColor = getCategoryColor(crit.category);

                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-2 bg-dark bg-opacity-75 border border-secondary border-opacity-25"
                        >
                          <div className="d-flex align-items-center justify-content-between mb-1.5 flex-wrap gap-2">
                            <div className="d-flex align-items-center gap-2">
                              <span
                                className="badge small px-2 py-0.5"
                                style={{
                                  backgroundColor: `${catColor}20`,
                                  color: catColor,
                                  border: `1px solid ${catColor}50`,
                                  fontSize: "10px",
                                }}
                              >
                                {crit.category || "CRITERION"}
                              </span>
                              <strong className="text-white small">{crit.criterion}</strong>
                            </div>
                            <div className="d-flex align-items-center gap-2">
                              <span className="fw-bold text-white small">
                                {awardedPts} <span className="text-secondary">/ {maxPts} pts</span>
                              </span>
                              <span
                                className="badge small"
                                style={{
                                  backgroundColor: percentage >= 75 ? "rgba(34,197,94,0.15)" : percentage >= 50 ? "rgba(245,158,11,0.15)" : "rgba(239,68,68,0.15)",
                                  color: percentage >= 75 ? "#22c55e" : percentage >= 50 ? "#fbbf24" : "#f87171",
                                }}
                              >
                                {percentage}%
                              </span>
                            </div>
                          </div>

                          {/* Progress Meter */}
                          <div className="progress mb-2" style={{ height: "6px", backgroundColor: "#334155" }}>
                            <div
                              className="progress-bar rounded"
                              role="progressbar"
                              style={{
                                width: `${percentage}%`,
                                backgroundColor: percentage >= 75 ? "#22c55e" : percentage >= 50 ? "#fbbf24" : "#ef4444",
                              }}
                              aria-valuenow={percentage}
                              aria-valuemin="0"
                              aria-valuemax="100"
                            />
                          </div>

                          {/* Criterion Explanation Narrative */}
                          {crit.explanation && (
                            <p className="text-light small mb-2" style={{ fontSize: "12px", lineHeight: 1.5 }}>
                              {crit.explanation}
                            </p>
                          )}

                          {/* Awarded vs Deducted Notes */}
                          <div className="row g-2 small" style={{ fontSize: "11px" }}>
                            {crit.awardedNotes && (
                              <div className="col-12 col-md-6">
                                <div
                                  className="p-1.5 rounded border"
                                  style={{
                                    backgroundColor: "rgba(34, 197, 94, 0.08)",
                                    borderColor: "rgba(34, 197, 94, 0.25)",
                                    color: "#4ade80",
                                  }}
                                >
                                  <i className="bi bi-plus-circle-fill me-1 text-success" />
                                  <span>{crit.awardedNotes}</span>
                                </div>
                              </div>
                            )}
                            {crit.deductedNotes && (
                              <div className="col-12 col-md-6">
                                <div
                                  className="p-1.5 rounded border"
                                  style={{
                                    backgroundColor: "rgba(239, 68, 68, 0.08)",
                                    borderColor: "rgba(239, 68, 68, 0.25)",
                                    color: "#f87171",
                                  }}
                                >
                                  <i className="bi bi-dash-circle-fill me-1 text-danger" />
                                  <span>{crit.deductedNotes}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Strengths & Skill Gaps Grid */}
                <div className="row g-3">
                  {/* Candidate Strengths */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-success border-opacity-25 h-100">
                      <h6
                        className="fw-bold mb-2.5 d-flex align-items-center gap-2"
                        style={{ color: "#22c55e" }}
                      >
                        <i className="bi bi-star-fill" />
                        <span>Key Score Strengths ({scoreRecord?.strengths?.length || 0})</span>
                      </h6>
                      {scoreRecord?.strengths?.length > 0 ? (
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                          {scoreRecord.strengths.map((str, idx) => (
                            <li key={idx} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-check-circle-fill text-success mt-1" />
                              <span>{str}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary small mb-0">No prominent strengths documented.</p>
                      )}
                    </div>
                  </div>

                  {/* Skill Gaps & Missing Qualifications */}
                  <div className="col-12 col-md-6">
                    <div className="p-3.5 rounded-3 bg-dark border border-danger border-opacity-25 h-100">
                      <h6
                        className="fw-bold mb-2.5 d-flex align-items-center gap-2"
                        style={{ color: "#ef4444" }}
                      >
                        <i className="bi bi-exclamation-triangle-fill" />
                        <span>
                          Skill Gaps & Missing Qualifications (
                          {(scoreRecord?.skillGaps?.length || 0) +
                            (scoreRecord?.missingQualifications?.length || 0)}
                          )
                        </span>
                      </h6>
                      {scoreRecord?.skillGaps?.length > 0 ||
                      scoreRecord?.missingQualifications?.length > 0 ? (
                        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                          {(scoreRecord.skillGaps || []).map((gap, idx) => (
                            <li key={`gap-${idx}`} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-dash-circle text-danger mt-1" />
                              <span style={{ color: "#fca5a5" }}>{gap}</span>
                            </li>
                          ))}
                          {(scoreRecord.missingQualifications || []).map((qual, idx) => (
                            <li key={`qual-${idx}`} className="d-flex align-items-start gap-2 text-light">
                              <i className="bi bi-dash-circle text-danger mt-1" />
                              <span style={{ color: "#fca5a5" }}>{qual}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary small mb-0">
                          No significant skill gaps or missing qualifications identified!
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Improvement Suggestions Card */}
                {scoreRecord?.improvementSuggestions?.length > 0 && (
                  <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                    <h6 className="fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                      <i className="bi bi-arrow-up-right-circle text-info" />
                      <span>Actionable Candidate Improvement Suggestions</span>
                    </h6>
                    <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                      {scoreRecord.improvementSuggestions.map((sug, idx) => (
                        <li key={idx} className="d-flex align-items-start gap-2 text-light">
                          <i className="bi bi-lightbulb text-warning mt-1" />
                          <span>{sug}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Audit & Provider Metadata Footer */}
                <div className="d-flex align-items-center justify-content-between p-2.5 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 small text-secondary">
                  <span>
                    Scored via <strong className="text-light">{scoreRecord.aiProvider || "gemini"}</strong> (
                    {scoreRecord.aiModel || "flash"})
                  </span>
                  <span>
                    Completed:{" "}
                    <strong className="text-light">
                      {scoreRecord.completedAt
                        ? new Date(scoreRecord.completedAt).toLocaleString()
                        : "Just now"}
                    </strong>
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
