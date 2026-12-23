import { useState, useEffect, useCallback } from "react";
import {
  getCandidateScore,
  scoreCandidateApplication,
} from "../../services/candidateScoringService";

export default function CandidateScoreModal({
  applicationId,
  isOpen,
  onClose,
  onOpenResumeScore,
}) {
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [showHistory, setShowHistory] = useState(false);

  const loadScore = useCallback(async () => {
    if (!applicationId) return;
    try {
      setLoading(true);
      setError("");
      const res = await getCandidateScore(applicationId);
      if (res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error("Failed to load candidate score:", err);
      setError(err.response?.data?.message || "Failed to load candidate score.");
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
      const res = await scoreCandidateApplication(applicationId, { forceRecalculate });
      if (res.success && res.data) {
        setData((prev) => ({
          ...(prev || {}),
          score: res.data,
        }));
      }
    } catch (err) {
      console.error("Candidate scoring execution failed:", err);
      const isTimeout =
        err.code === "ECONNABORTED" ||
        (err.message && err.message.toLowerCase().includes("timeout"));
      setError(
        err.response?.data?.message ||
          (isTimeout
            ? "Candidate scoring timed out under heavy AI load. Please retry."
            : "Failed to generate candidate score. Please check your AI configuration in backend/.env.")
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

  const candidate = data?.application?.candidate;
  const candidateName =
    `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() ||
    "Candidate";
  const job = data?.application?.job;
  const jobTitle = job?.title || "Target Position";

  const overallScore = Number(scoreRecord?.overallScore ?? 0);
  const scoreTier = scoreRecord?.scoreTier || "MODERATE";
  const assessmentCompleteness = scoreRecord?.assessmentCompleteness || "PRELIMINARY";

  // Score tier appearance
  const getTierBadge = (tier, score) => {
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
        label: "STRONG MATCH",
        bg: "rgba(14, 165, 233, 0.15)",
        color: "#0ea5e9",
        border: "rgba(14, 165, 233, 0.4)",
      };
    }
    if (score >= 50) {
      return {
        label: "MODERATE FIT",
        bg: "rgba(245, 158, 11, 0.15)",
        color: "#fbbf24",
        border: "rgba(245, 158, 11, 0.4)",
      };
    }
    return {
      label: "NEEDS REVIEW",
      bg: "rgba(239, 68, 68, 0.15)",
      color: "#ef4444",
      border: "rgba(239, 68, 68, 0.4)",
    };
  };

  const getCompletenessBadge = (completeness) => {
    if (completeness === "COMPREHENSIVE") {
      return {
        label: "COMPREHENSIVE (Full Funnel)",
        bg: "rgba(34, 197, 94, 0.15)",
        color: "#22c55e",
        icon: "bi-check-all",
        desc: "Resume, Coding Assessment, and Interview Feedback all verified.",
      };
    }
    if (completeness === "PARTIAL") {
      return {
        label: "PARTIAL FUNNEL",
        bg: "rgba(14, 165, 233, 0.15)",
        color: "#0ea5e9",
        icon: "bi-pie-chart",
        desc: "Resume + Coding or Interview Feedback verified.",
      };
    }
    return {
      label: "PRELIMINARY (Screening)",
      bg: "rgba(168, 85, 247, 0.15)",
      color: "#a855f7",
      icon: "bi-hourglass-split",
      desc: "Resume & profile only. Pending stages re-weighted with zero penalty.",
    };
  };

  const tierBadge = getTierBadge(scoreTier, overallScore);
  const completenessBadge = getCompletenessBadge(assessmentCompleteness);

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.7)", zIndex: 1060 }}
    >
      <div className="modal-dialog modal-xl modal-dialog-scrollable">
        <div
          className="modal-content shadow-lg border-0"
          style={{
            background: "linear-gradient(135deg, #111827 0%, #1f2937 100%)",
            color: "#e5e7eb",
          }}
        >
          {/* Modal Header */}
          <div
            className="modal-header border-bottom border-secondary d-flex justify-content-between align-items-center"
            style={{ borderColor: "rgba(255,255,255,0.1)" }}
          >
            <div>
              <div className="d-flex align-items-center gap-2 mb-1">
                <span
                  className="badge border shadow-sm d-inline-flex align-items-center gap-1.5 px-2.5 py-1"
                  style={{
                    background: "linear-gradient(135deg, rgba(168, 85, 247, 0.2) 0%, rgba(99, 102, 241, 0.2) 100%)",
                    borderColor: "rgba(168, 85, 247, 0.4)",
                    color: "#e9d5ff",
                  }}
                >
                  <i className="bi bi-award-fill" style={{ color: "#d946ef" }}></i>
                  <span>AI Candidate Scoring</span>
                </span>
                <span className="badge bg-secondary bg-opacity-25 text-light border border-secondary border-opacity-50">
                  Holistic Evaluation
                </span>
              </div>
              <h5 className="modal-title fw-bold text-white mb-0">
                {candidateName} – Holistic Candidate Score
              </h5>
              <div className="text-secondary small mt-1">
                Target Role: <strong className="text-info">{jobTitle}</strong>
              </div>
            </div>
            <button
              type="button"
              className="btn-close btn-close-white"
              onClick={onClose}
              disabled={isProcessing}
            ></button>
          </div>

          {/* Modal Body */}
          <div className="modal-body p-4" style={{ minHeight: "360px" }}>
            {/* Error Banner */}
            {error && (
              <div className="alert alert-danger d-flex align-items-center justify-content-between mb-4 border-0 shadow-sm">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={() => handleRunScoring(true)}
                  disabled={isProcessing}
                >
                  <i className="bi bi-arrow-repeat me-1"></i> Retry
                </button>
              </div>
            )}

            {/* Initial Loading */}
            {loading && (
              <div className="text-center py-5">
                <div
                  className="spinner-border text-primary"
                  role="status"
                  style={{ width: "3rem", height: "3rem" }}
                >
                  <span className="visually-hidden">Loading...</span>
                </div>
                <p className="mt-3 text-secondary">Loading candidate assessment data...</p>
              </div>
            )}

            {/* Processing / In-Progress AI State */}
            {!loading && isProcessing && (
              <div className="text-center py-5">
                <div
                  className="spinner-border text-info mb-3"
                  role="status"
                  style={{ width: "3.5rem", height: "3.5rem" }}
                >
                  <span className="visually-hidden">Processing AI Candidate Score...</span>
                </div>
                <h5 className="text-white fw-bold">Synthesizing Candidate Hiring Funnel</h5>
                <p
                  className="text-secondary mx-auto mt-2"
                  style={{ maxWidth: "560px", fontSize: "0.95rem" }}
                >
                  Aggregating resume analysis, job skill matches, verified experience,
                  coding evaluation results, interviewer feedback, and AI interview
                  summaries. Dynamically balancing weights so pending stages are not penalized...
                </p>
              </div>
            )}

            {/* Empty State / Not Yet Scored */}
            {!loading && !isProcessing && hasNoScore && (
              <div className="text-center py-5">
                <div
                  className="rounded-circle d-inline-flex p-4 mb-3"
                  style={{ background: "rgba(59, 130, 246, 0.1)" }}
                >
                  <i className="bi bi-calculator fs-1 text-primary"></i>
                </div>
                <h4 className="fw-bold text-white mb-2">No Candidate Score Generated Yet</h4>
                <p
                  className="text-secondary mx-auto mb-4"
                  style={{ maxWidth: "520px", fontSize: "0.95rem" }}
                >
                  Generate an objective 0–100 candidate score against <strong>{jobTitle}</strong>.
                  The AI synthesizes verified funnel evidence across 5 key pillars (Resume Fit,
                  Skills Match, Experience, Coding, and Interview Feedback) without penalizing
                  unconducted stages.
                </p>
                <button
                  className="btn btn-primary btn-lg px-4 shadow"
                  onClick={() => handleRunScoring(false)}
                  disabled={scoring}
                >
                  <i className="bi bi-stars me-2"></i>
                  Generate AI Candidate Score
                </button>
              </div>
            )}

            {/* Failed State */}
            {!loading && !isProcessing && isFailed && (
              <div className="text-center py-5">
                <div
                  className="rounded-circle d-inline-flex p-4 mb-3"
                  style={{ background: "rgba(239, 68, 68, 0.1)" }}
                >
                  <i className="bi bi-exclamation-circle fs-1 text-danger"></i>
                </div>
                <h4 className="fw-bold text-danger mb-2">Scoring Generation Failed</h4>
                <p className="text-secondary mx-auto mb-4" style={{ maxWidth: "480px" }}>
                  {scoreRecord?.errorMessage ||
                    "An error occurred while generating the candidate score. Please check your Gemini AI API key."}
                </p>
                <button
                  className="btn btn-outline-danger px-4"
                  onClick={() => handleRunScoring(true)}
                  disabled={scoring}
                >
                  <i className="bi bi-arrow-repeat me-2"></i>
                  Retry Candidate Scoring
                </button>
              </div>
            )}

            {/* Completed AI Candidate Score View */}
            {!loading && !isProcessing && isCompleted && (
              <div>
                {/* Top Overall Score Card */}
                <div
                  className="card border-0 mb-4 shadow-sm"
                  style={{
                    background: "rgba(255, 255, 255, 0.04)",
                    borderRadius: "16px",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                  }}
                >
                  <div className="card-body p-4">
                    <div className="row align-items-center gy-3">
                      {/* Left: Overall Score Dial */}
                      <div className="col-12 col-md-4 text-center border-end-md border-secondary">
                        <div
                          className="d-inline-flex flex-column align-items-center justify-content-center rounded-circle p-3 shadow"
                          style={{
                            width: "140px",
                            height: "140px",
                            background: `radial-gradient(circle, ${tierBadge.bg} 0%, rgba(17, 24, 39, 0.8) 70%)`,
                            border: `3px solid ${tierBadge.color}`,
                          }}
                        >
                          <span
                            className="display-5 fw-bold"
                            style={{ color: tierBadge.color, lineHeight: "1" }}
                          >
                            {overallScore}
                          </span>
                          <span className="text-secondary small mt-1">out of 100</span>
                        </div>
                        <div className="mt-2">
                          <span
                            className="badge px-3 py-1 fw-bold"
                            style={{
                              backgroundColor: tierBadge.bg,
                              color: tierBadge.color,
                              border: `1px solid ${tierBadge.border}`,
                              fontSize: "0.85rem",
                            }}
                          >
                            {tierBadge.label}
                          </span>
                        </div>
                      </div>

                      {/* Right: Funnel Metadata & Action */}
                      <div className="col-12 col-md-8 ps-md-4">
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                          <div className="d-flex flex-wrap align-items-center gap-2">
                            <span
                              className="badge px-2 py-1"
                              style={{
                                backgroundColor: completenessBadge.bg,
                                color: completenessBadge.color,
                              }}
                            >
                              <i className={`bi ${completenessBadge.icon} me-1`}></i>
                              {completenessBadge.label}
                            </span>
                            <span className="badge bg-secondary-subtle text-secondary border border-secondary-subtle">
                              Confidence: {scoreRecord?.confidenceLevel || "HIGH"}
                            </span>
                            <span className="badge bg-dark border border-secondary text-secondary">
                              v{scoreRecord?.scoringVersion || 1}
                            </span>
                          </div>
                          <button
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => handleRunScoring(true)}
                            disabled={isProcessing}
                            title="Recalculate score with updated funnel data"
                          >
                            <i className="bi bi-arrow-repeat me-1"></i> Recalculate
                          </button>
                        </div>

                        <p className="text-light mb-2" style={{ fontSize: "0.95rem" }}>
                          {scoreRecord?.summary}
                        </p>

                        <div className="text-secondary small">
                          <i className="bi bi-info-circle me-1"></i>
                          {completenessBadge.desc}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Missing Assessments Banner (if applicable) */}
                {scoreRecord?.missingAssessments && scoreRecord.missingAssessments.length > 0 && (
                  <div
                    className="alert alert-dark d-flex align-items-start gap-3 mb-4 border-0 shadow-sm"
                    style={{
                      background: "rgba(59, 130, 246, 0.08)",
                      borderLeft: "4px solid #3b82f6",
                      color: "#93c5fd",
                    }}
                  >
                    <i className="bi bi-shield-check fs-4 text-info mt-1"></i>
                    <div>
                      <div className="fw-semibold text-white">
                        Zero-Penalty Dynamic Re-weighting Active
                      </div>
                      <div className="small text-secondary mt-1">
                        The candidate has not completed all pipeline stages yet:
                        <ul className="mb-0 mt-1 ps-3 text-light">
                          {scoreRecord.missingAssessments.map((missing, idx) => (
                            <li key={idx}>{missing}</li>
                          ))}
                        </ul>
                        Weights for unconducted rounds were dynamically redistributed across
                        available rounds so the candidate is evaluated fairly without penalization.
                      </div>
                    </div>
                  </div>
                )}

                {/* 5 Assessment Pillars */}
                <h6 className="fw-bold text-white mb-3 d-flex align-items-center gap-2">
                  <i className="bi bi-bar-chart-steps text-primary"></i>
                  Weighted Assessment Breakdown (5 Pillars)
                </h6>

                <div className="row g-3 mb-4">
                  {(scoreRecord?.criteriaBreakdown || []).map((criterion, idx) => {
                    const isAvail = criterion.isAvailable;
                    const score = Number(criterion.score ?? 0);
                    const barColor =
                      score >= 80 ? "#22c55e" : score >= 60 ? "#0ea5e9" : "#fbbf24";

                    return (
                      <div key={idx} className="col-12 col-md-6 col-lg-4">
                        <div
                          className="card h-100 border-0 shadow-sm"
                          style={{
                            background: isAvail
                              ? "rgba(255, 255, 255, 0.04)"
                              : "rgba(255, 255, 255, 0.015)",
                            borderRadius: "12px",
                            border: isAvail
                              ? "1px solid rgba(255, 255, 255, 0.08)"
                              : "1px dashed rgba(255, 255, 255, 0.15)",
                            opacity: isAvail ? 1 : 0.75,
                          }}
                        >
                          <div className="card-body p-3 d-flex flex-column justify-content-between">
                            <div>
                              <div className="d-flex justify-content-between align-items-start mb-2">
                                <span className="fw-semibold text-white small">
                                  {criterion.criterion}
                                </span>
                                {isAvail ? (
                                  <span className="badge bg-success-subtle text-success small">
                                    Verified
                                  </span>
                                ) : (
                                  <span className="badge bg-secondary-subtle text-secondary small">
                                    Pending
                                  </span>
                                )}
                              </div>

                              <div className="d-flex align-items-baseline justify-content-between mb-1">
                                {isAvail ? (
                                  <div>
                                    <span className="fs-4 fw-bold text-white">{score}</span>
                                    <span className="text-secondary small">/100</span>
                                  </div>
                                ) : (
                                  <span className="text-secondary small fst-italic">
                                    Not assessed
                                  </span>
                                )}
                                <span className="small text-info">
                                  Weight: {criterion.normalizedWeight}%
                                  {criterion.normalizedWeight !== criterion.baseWeight && (
                                    <span className="text-secondary ms-1">
                                      (base: {criterion.baseWeight}%)
                                    </span>
                                  )}
                                </span>
                              </div>

                              {/* Progress bar */}
                              <div
                                className="progress mb-2"
                                style={{ height: "6px", backgroundColor: "rgba(255,255,255,0.1)" }}
                              >
                                <div
                                  className="progress-bar"
                                  role="progressbar"
                                  style={{
                                    width: isAvail ? `${score}%` : "0%",
                                    backgroundColor: barColor,
                                  }}
                                ></div>
                              </div>

                              <p
                                className="text-secondary small mb-2"
                                style={{ fontSize: "0.82rem" }}
                              >
                                {criterion.explanation}
                              </p>
                            </div>

                            {/* Awarded & Deducted Notes */}
                            <div
                              className="p-2 rounded mt-2"
                              style={{
                                background: "rgba(0, 0, 0, 0.25)",
                                fontSize: "0.78rem",
                              }}
                            >
                              {criterion.awardedNotes && (
                                <div className="text-success mb-1">
                                  <i className="bi bi-check-circle me-1"></i>
                                  {criterion.awardedNotes}
                                </div>
                              )}
                              {criterion.deductedNotes && (
                                <div className="text-warning">
                                  <i className="bi bi-exclamation-circle me-1"></i>
                                  {criterion.deductedNotes}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Strengths & Skill Gaps */}
                <div className="row g-3 mb-4">
                  {/* Verified Strengths */}
                  <div className="col-12 col-md-6">
                    <div
                      className="card h-100 border-0 shadow-sm"
                      style={{
                        background: "rgba(34, 197, 94, 0.05)",
                        borderRadius: "12px",
                        border: "1px solid rgba(34, 197, 94, 0.2)",
                      }}
                    >
                      <div className="card-body p-3">
                        <h6 className="fw-bold text-success mb-2 d-flex align-items-center gap-2">
                          <i className="bi bi-hand-thumbs-up"></i> Verified Candidate Strengths
                        </h6>
                        <ul className="mb-0 ps-3 small text-light">
                          {(scoreRecord?.strengths || []).map((strength, idx) => (
                            <li key={idx} className="mb-1">
                              {strength}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Identified Skill Gaps */}
                  <div className="col-12 col-md-6">
                    <div
                      className="card h-100 border-0 shadow-sm"
                      style={{
                        background: "rgba(239, 68, 68, 0.05)",
                        borderRadius: "12px",
                        border: "1px solid rgba(239, 68, 68, 0.2)",
                      }}
                    >
                      <div className="card-body p-3">
                        <h6 className="fw-bold text-warning mb-2 d-flex align-items-center gap-2">
                          <i className="bi bi-exclamation-triangle"></i> Identified Skill Gaps
                        </h6>
                        {scoreRecord?.skillGaps && scoreRecord.skillGaps.length > 0 ? (
                          <ul className="mb-0 ps-3 small text-light">
                            {scoreRecord.skillGaps.map((gap, idx) => (
                              <li key={idx} className="mb-1">
                                {gap}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-secondary small mb-0">
                            No critical skill gaps identified against mandatory job requirements.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Experience & Seniority Evaluation */}
                <div
                  className="card border-0 mb-4 shadow-sm"
                  style={{
                    background: "rgba(255, 255, 255, 0.04)",
                    borderRadius: "12px",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                  }}
                >
                  <div className="card-body p-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-2">
                      <h6 className="fw-bold text-white mb-0 d-flex align-items-center gap-2">
                        <i className="bi bi-briefcase text-info"></i> Experience & Seniority Alignment
                      </h6>
                      <div className="d-flex align-items-center gap-2">
                        <span className="badge bg-info-subtle text-info border border-info-subtle">
                          {scoreRecord?.experienceEvaluation?.relevantYears || "Experience Assessed"}
                        </span>
                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                          Seniority: {scoreRecord?.experienceEvaluation?.seniorityMatch || "ADEQUATE"}
                        </span>
                      </div>
                    </div>
                    <p className="text-secondary small mb-0">
                      {scoreRecord?.experienceEvaluation?.summary ||
                        "Experience assessed across past work history, project depth, and role scope."}
                    </p>
                  </div>
                </div>

                {/* Improvement Areas */}
                {scoreRecord?.improvementAreas && scoreRecord.improvementAreas.length > 0 && (
                  <div
                    className="card border-0 mb-4 shadow-sm"
                    style={{
                      background: "rgba(255, 255, 255, 0.04)",
                      borderRadius: "12px",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                    }}
                  >
                    <div className="card-body p-3">
                      <h6 className="fw-bold text-white mb-2 d-flex align-items-center gap-2">
                        <i className="bi bi-arrow-up-right-circle text-primary"></i> Actionable Areas for Improvement
                      </h6>
                      <ul className="mb-0 ps-3 small text-secondary">
                        {scoreRecord.improvementAreas.map((area, idx) => (
                          <li key={idx} className="mb-1 text-light">
                            {area}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Verified Funnel Source Badges */}
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-3 rounded mb-3" style={{ background: "rgba(0,0,0,0.2)" }}>
                  <div className="small text-secondary">
                    <strong className="text-light">Verified Evidence Sources:</strong>
                    <span className="ms-2 badge bg-dark border border-secondary text-secondary me-1">
                      Resume Analysis: {scoreRecord?.sourceReferences?.resumeAnalysisId ? "Linked" : "None"}
                    </span>
                    <span className="badge bg-dark border border-secondary text-secondary me-1">
                      Resume Score: {scoreRecord?.sourceReferences?.resumeScoreId ? "Linked" : "None"}
                    </span>
                    <span className="badge bg-dark border border-secondary text-secondary me-1">
                      Coding Submissions: {scoreRecord?.sourceReferences?.codingEvaluationIds?.length || 0}
                    </span>
                    <span className="badge bg-dark border border-secondary text-secondary me-1">
                      Interviews: {scoreRecord?.sourceReferences?.interviewIds?.length || 0}
                    </span>
                    <span className="badge bg-dark border border-secondary text-secondary">
                      Interviewer Evaluations: {scoreRecord?.sourceReferences?.evaluationIds?.length || 0}
                    </span>
                  </div>

                  {scoreRecord?.history && scoreRecord.history.length > 0 && (
                    <button
                      className="btn btn-sm btn-link text-info text-decoration-none"
                      onClick={() => setShowHistory(!showHistory)}
                    >
                      <i className={`bi bi-${showHistory ? "chevron-up" : "clock-history"} me-1`}></i>
                      {showHistory ? "Hide History" : `Version History (${scoreRecord.history.length})`}
                    </button>
                  )}
                </div>

                {/* History Drawer */}
                {showHistory && scoreRecord?.history && scoreRecord.history.length > 0 && (
                  <div
                    className="p-3 rounded mb-3 border border-secondary"
                    style={{ background: "rgba(0,0,0,0.3)" }}
                  >
                    <h6 className="small fw-bold text-white mb-2">Previous Scoring Versions</h6>
                    <div className="table-responsive">
                      <table className="table table-sm table-dark table-borderless small mb-0">
                        <thead>
                          <tr className="text-secondary border-bottom border-secondary">
                            <th>Version</th>
                            <th>Score</th>
                            <th>Tier</th>
                            <th>Completeness</th>
                            <th>Scored Date</th>
                            <th>Triggered By</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scoreRecord.history.map((hist, idx) => (
                            <tr key={idx}>
                              <td>v{hist.scoringVersion}</td>
                              <td className="fw-bold">{hist.overallScore}/100</td>
                              <td>{hist.scoreTier}</td>
                              <td>{hist.assessmentCompleteness}</td>
                              <td>
                                {hist.scoredAt ? new Date(hist.scoredAt).toLocaleDateString() : "N/A"}
                              </td>
                              <td>{hist.triggeredBy?.name || "System"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div
            className="modal-header border-top border-secondary d-flex justify-content-between align-items-center"
            style={{ borderColor: "rgba(255,255,255,0.1)" }}
          >
            <div className="small text-secondary">
              <i className="bi bi-shield-lock me-1"></i> AI Decision-Support only. Does not make automated hiring decisions.
            </div>
            <button type="button" className="btn btn-secondary px-4" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
