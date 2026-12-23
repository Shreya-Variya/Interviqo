import { useState, useEffect } from "react";
import {
  getCodingEvaluation,
  evaluateCurrentInterviewSession,
  evaluateCodingSubmission,
} from "../../services/codingEvaluationService";

export default function CodingEvaluationModal({
  isOpen,
  onClose,
  interviewId,
  submissionId = null,
}) {
  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState("");
  const [evaluationData, setEvaluationData] = useState(null);
  const [showRawEvidence, setShowRawEvidence] = useState(false);

  // Re-run evaluation with forceRecalculate
  const handleEvaluate = async (forceRecalculate = false) => {
    try {
      setEvaluating(true);
      setError("");

      let res;
      if (submissionId) {
        res = await evaluateCodingSubmission(submissionId, forceRecalculate);
      } else if (interviewId) {
        res = await evaluateCurrentInterviewSession(interviewId, forceRecalculate);
      }

      if (res && res.success && res.data) {
        const evalObj = res.data.evaluation || res.data;
        setEvaluationData(evalObj);
      }
    } catch (err) {
      console.error("Evaluation request failed:", err);
      setError(err.response?.data?.message || "AI Coding Evaluation failed to process");
    } finally {
      setEvaluating(false);
    }
  };

  // Fetch or trigger evaluation on modal open
  useEffect(() => {
    if (!isOpen) return;

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        if (submissionId) {
          const res = await getCodingEvaluation(submissionId);
          if (res.success && res.data) {
            if (res.data.evaluation) {
              setEvaluationData(res.data.evaluation);
            } else {
              // Trigger AI evaluation if not yet evaluated
              handleEvaluate();
            }
          }
        } else if (interviewId) {
          // If no specific submissionId, evaluate current live code from interview session
          const res = await evaluateCurrentInterviewSession(interviewId, false);
          if (res.success && res.data) {
            setEvaluationData(res.data.evaluation || res.data);
          }
        }
      } catch (err) {
        console.error("Failed to load coding evaluation:", err);
        setError(err.response?.data?.message || err.message || "Failed to load coding evaluation details");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [isOpen, interviewId, submissionId]);

  if (!isOpen) return null;

  const score = evaluationData?.score ?? 0;
  const scoreTier = evaluationData?.scoreTier || "MODERATE";
  const criteria = evaluationData?.criteriaBreakdown || [];
  const complexity = evaluationData?.complexityAnalysis || {};
  const testSummary = evaluationData?.testCaseSummary || {};
  const strengths = evaluationData?.strengths || [];
  const weaknesses = evaluationData?.weaknesses || [];
  const suggestions = evaluationData?.actionableSuggestions || [];
  const evidence = evaluationData?.executionEvidence || {};

  const getTierBadgeClass = (tier) => {
    switch (tier) {
      case "EXCELLENT":
        return "bg-success text-white border-success";
      case "STRONG":
        return "bg-primary text-white border-primary";
      case "MODERATE":
        return "bg-warning text-dark border-warning";
      case "EXECUTION_FAILED":
        return "bg-danger text-white border-danger";
      case "NEEDS_IMPROVEMENT":
      default:
        return "bg-secondary text-white border-secondary";
    }
  };

  const getScoreColorClass = (val) => {
    if (val >= 85) return "text-success";
    if (val >= 70) return "text-primary";
    if (val >= 50) return "text-warning";
    return "text-danger";
  };

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.8)", zIndex: 1300 }}
    >
      <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content bg-slate-900 text-light border border-secondary border-opacity-50 shadow-lg">
          {/* Header */}
          <div className="modal-header border-bottom border-secondary border-opacity-25 px-4 py-3 bg-dark">
            <div className="d-flex align-items-center gap-2.5">
              <span
                className="p-2 rounded-3 d-inline-flex align-items-center justify-content-center shadow-sm"
                style={{
                  background: "linear-gradient(135deg, rgba(168, 85, 247, 0.25) 0%, rgba(99, 102, 241, 0.25) 100%)",
                  border: "1px solid rgba(168, 85, 247, 0.45)",
                }}
              >
                <i className="bi bi-cpu-fill fs-5" style={{ color: "#d946ef" }} />
              </span>
              <div>
                <h2 className="modal-title h5 fw-bold mb-0 text-white d-flex align-items-center gap-2">
                  <span>AI Coding Evaluation</span>
                  {evaluationData?.aiModel && (
                    <span className="badge bg-secondary bg-opacity-25 text-info border border-info border-opacity-25 fw-normal small">
                      <i className="bi bi-stars me-1" />
                      {evaluationData.aiModel}
                    </span>
                  )}
                </h2>
                <p className="text-secondary small mb-0">
                  Comprehensive automated sandbox verification and deep architectural assessment
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn-close btn-close-white"
              aria-label="Close"
              onClick={onClose}
              disabled={evaluating}
            />
          </div>

          {/* Body */}
          <div className="modal-body p-4" style={{ backgroundColor: "#0f172a" }}>
            {/* Loading / Spinner */}
            {(loading || evaluating) && (
              <div className="text-center py-5">
                <div
                  className="spinner-border text-primary mb-3"
                  role="status"
                  style={{ width: "3rem", height: "3rem" }}
                />
                <h3 className="h6 text-white fw-semibold mb-1">
                  {evaluating ? "Evaluating Code Submission..." : "Loading Evaluation Details..."}
                </h3>
                <p className="text-secondary small mb-0">
                  Running isolated sandbox verification, calculating Big-O complexity, and analyzing code quality.
                </p>
              </div>
            )}

            {/* Info / Error Banner */}
            {!loading && !evaluating && error && (
              <div
                className={`alert d-flex align-items-center justify-content-between p-3 mb-4 rounded-3 ${
                  error.toLowerCase().includes("no code")
                    ? "alert-warning border-warning bg-warning bg-opacity-10 text-warning"
                    : "alert-danger border-danger bg-danger bg-opacity-10 text-danger"
                }`}
              >
                <div className="d-flex align-items-center gap-2.5">
                  <i
                    className={`bi fs-5 ${
                      error.toLowerCase().includes("no code")
                        ? "bi-info-circle-fill text-warning"
                        : "bi-exclamation-triangle-fill text-danger"
                    }`}
                  />
                  <div>
                    <div className="fw-semibold text-white">{error}</div>
                    {error.toLowerCase().includes("no code") && (
                      <div className="small text-secondary mt-0.5">
                        Write your code in the coding editor and click &quot;Run Code&quot; or click &quot;Check Again&quot; once code is ready.
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ms-3 d-inline-flex align-items-center gap-1.5 flex-shrink-0 ${
                    error.toLowerCase().includes("no code")
                      ? "btn-outline-warning"
                      : "btn-outline-danger"
                  }`}
                  onClick={() => handleEvaluate(true)}
                >
                  <i className="bi bi-arrow-repeat" />
                  <span>{error.toLowerCase().includes("no code") ? "Check Again" : "Retry Evaluation"}</span>
                </button>
              </div>
            )}

            {/* Evaluation Content */}
            {!loading && !evaluating && evaluationData && (
              <div className="d-flex flex-column gap-4">
                {/* 1. TOP STATS BANNER: Overall Score, Tier, Sandbox Summary */}
                <div className="row g-3">
                  {/* Overall Score */}
                  <div className="col-12 col-md-4">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 p-3.5 rounded-3 text-center d-flex flex-column justify-content-center">
                      <div className="text-secondary small fw-semibold text-uppercase mb-1" style={{ letterSpacing: "0.5px" }}>
                        Overall Technical Score
                      </div>
                      <div className={`display-4 fw-bold ${getScoreColorClass(score)} mb-1`}>
                        {score}
                        <span className="fs-5 text-secondary fw-normal">/100</span>
                      </div>
                      <div className="d-flex justify-content-center align-items-center gap-2 mt-1">
                        <span className={`badge rounded-pill px-3 py-1.5 border small ${getTierBadgeClass(scoreTier)}`}>
                          {scoreTier.replace("_", " ")}
                        </span>
                        {evaluationData.confidenceLevel && (
                          <span className="badge bg-secondary bg-opacity-25 text-light border border-secondary border-opacity-50 small">
                            {evaluationData.confidenceLevel} CONFIDENCE
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Automated Sandbox Ground Truth */}
                  <div className="col-12 col-md-4">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 p-3.5 rounded-3 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <span className="text-secondary small fw-semibold text-uppercase" style={{ letterSpacing: "0.5px" }}>
                            Sandbox Verification
                          </span>
                          <span
                            className={`badge ${
                              testSummary.sandboxStatus === "PASSED"
                                ? "bg-success"
                                : testSummary.sandboxStatus === "TIMEOUT"
                                ? "bg-warning text-dark"
                                : "bg-danger"
                            }`}
                          >
                            {testSummary.sandboxStatus || "UNKNOWN"}
                          </span>
                        </div>
                        <div className="d-flex align-items-baseline justify-content-between mb-1.5">
                          <span className="fs-5 fw-bold text-white">
                            {testSummary.passedCount} / {testSummary.totalCount}
                          </span>
                          <span className="small text-secondary">
                            {testSummary.passRate}% Pass Rate
                          </span>
                        </div>
                        <div className="progress bg-secondary bg-opacity-25 mb-3" style={{ height: "6px" }}>
                          <div
                            className={`progress-bar ${testSummary.passRate === 100 ? "bg-success" : "bg-warning"}`}
                            style={{ width: `${testSummary.passRate}%` }}
                          />
                        </div>
                      </div>
                      <div className="d-flex justify-content-between text-secondary small border-top border-secondary border-opacity-25 pt-2">
                        <span>
                          <i className="bi bi-clock me-1" />
                          {testSummary.executionTimeMs} ms
                        </span>
                        <span>
                          <i className="bi bi-memory me-1" />
                          {testSummary.memoryKb} KB
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Complexity Analysis */}
                  <div className="col-12 col-md-4">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 p-3.5 rounded-3 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <span className="text-secondary small fw-semibold text-uppercase" style={{ letterSpacing: "0.5px" }}>
                            Complexity Profile
                          </span>
                          <span className={`badge ${complexity.isOptimal ? "bg-info text-dark" : "bg-secondary text-light"}`}>
                            {complexity.isOptimal ? "Optimal" : "Acceptable"}
                          </span>
                        </div>
                        <div className="d-flex align-items-center gap-3 mb-2">
                          <div>
                            <span className="text-secondary d-block small" style={{ fontSize: "11px" }}>Time</span>
                            <span className="font-monospace fw-bold text-info fs-6">
                              {complexity.timeComplexity || "O(n)"}
                            </span>
                          </div>
                          <div className="border-start border-secondary border-opacity-25 ps-3">
                            <span className="text-secondary d-block small" style={{ fontSize: "11px" }}>Space</span>
                            <span className="font-monospace fw-bold text-warning fs-6">
                              {complexity.spaceComplexity || "O(1)"}
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="small text-secondary mb-0 text-truncate" title={complexity.explanation} style={{ fontSize: "12px" }}>
                        {complexity.explanation || "Asymptotic complexity validated."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. EXECUTIVE SUMMARY */}
                {evaluationData.summary && (
                  <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-50">
                    <h3 className="h6 fw-bold text-white mb-1.5 d-flex align-items-center gap-2">
                      <i className="bi bi-card-text text-primary" />
                      <span>Executive Evaluation Summary</span>
                    </h3>
                    <p className="text-light small mb-0" style={{ lineHeight: "1.6" }}>
                      {evaluationData.summary}
                    </p>
                  </div>
                )}

                {/* 3. CRITERIA BREAKDOWN (5 Weighted Pillars) */}
                <div className="card bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                  <h3 className="h6 fw-bold text-white mb-3 d-flex align-items-center gap-2">
                    <i className="bi bi-bar-chart-steps text-info" />
                    <span>Weighted Evaluation Breakdown</span>
                  </h3>
                  <div className="d-flex flex-column gap-3">
                    {criteria.map((c, idx) => {
                      const pct = Math.round((c.score / c.maxScore) * 100);
                      return (
                        <div key={idx} className="p-3 rounded-2 bg-slate-900 border border-secondary border-opacity-25">
                          <div className="d-flex align-items-center justify-content-between mb-1.5 flex-wrap gap-2">
                            <span className="fw-semibold text-white small">
                              {c.criterion}
                              <span className="text-secondary fw-normal ms-2 small">({c.weight}% Weight)</span>
                            </span>
                            <span className="small fw-bold font-monospace">
                              <span className={c.score === c.maxScore ? "text-success" : "text-white"}>{c.score}</span>
                              <span className="text-secondary"> / {c.maxScore} pts</span>
                            </span>
                          </div>
                          <div className="progress bg-secondary bg-opacity-25 mb-2" style={{ height: "6px" }}>
                            <div
                              className={`progress-bar ${
                                pct >= 80 ? "bg-success" : pct >= 50 ? "bg-primary" : "bg-danger"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="small text-secondary mb-2" style={{ fontSize: "12px" }}>
                            {c.explanation}
                          </p>
                          <div className="row g-2 small" style={{ fontSize: "11px" }}>
                            {c.awardedNotes && (
                              <div className="col-12 col-md-6 text-success d-flex align-items-start gap-1">
                                <i className="bi bi-plus-circle me-1" />
                                <span>{c.awardedNotes}</span>
                              </div>
                            )}
                            {c.deductedNotes && (
                              <div className="col-12 col-md-6 text-secondary d-flex align-items-start gap-1">
                                <i className="bi bi-dash-circle me-1" />
                                <span>{c.deductedNotes}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 4. STRENGTHS & WEAKNESSES */}
                <div className="row g-3">
                  {/* Strengths */}
                  <div className="col-12 col-md-6">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 p-3.5 rounded-3">
                      <h4 className="h6 fw-bold text-success mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-check2-circle" />
                        <span>Identified Strengths</span>
                      </h4>
                      <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                        {strengths.map((str, idx) => (
                          <li key={idx} className="d-flex align-items-start gap-2 text-light">
                            <i className="bi bi-check-lg text-success mt-0.5" />
                            <span>{str}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Weaknesses / Deficiencies */}
                  <div className="col-12 col-md-6">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 p-3.5 rounded-3">
                      <h4 className="h6 fw-bold text-warning mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-exclamation-triangle" />
                        <span>Areas for Improvement</span>
                      </h4>
                      <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                        {weaknesses.map((weak, idx) => (
                          <li key={idx} className="d-flex align-items-start gap-2 text-light">
                            <i className="bi bi-dash text-warning mt-0.5" />
                            <span>{weak}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* 5. ACTIONABLE IMPROVEMENT SUGGESTIONS */}
                {suggestions.length > 0 && (
                  <div className="card bg-dark border-secondary border-opacity-50 p-3.5 rounded-3">
                    <h4 className="h6 fw-bold text-info mb-2.5 d-flex align-items-center gap-2">
                      <i className="bi bi-lightbulb" />
                      <span>Actionable Next Steps & Optimization Advice</span>
                    </h4>
                    <div className="d-flex flex-column gap-2">
                      {suggestions.map((sug, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 small text-light d-flex align-items-start gap-2"
                        >
                          <span className="badge bg-info bg-opacity-20 text-info border border-info border-opacity-25 rounded-circle p-1">
                            {idx + 1}
                          </span>
                          <span>{sug}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. RAW EXECUTION EVIDENCE COLLAPSIBLE */}
                <div className="card bg-dark border-secondary border-opacity-50 rounded-3">
                  <div
                    className="p-3 d-flex align-items-center justify-content-between cursor-pointer"
                    onClick={() => setShowRawEvidence(!showRawEvidence)}
                  >
                    <span className="small fw-semibold text-secondary d-flex align-items-center gap-2">
                      <i className="bi bi-terminal" />
                      <span>Automated Sandbox Logs & Verdict ({evidence.testCaseVerdict || "Available"})</span>
                    </span>
                    <i className={`bi ${showRawEvidence ? "bi-chevron-up" : "bi-chevron-down"} text-secondary`} />
                  </div>
                  {showRawEvidence && (
                    <div className="p-3 border-top border-secondary border-opacity-25 bg-slate-950 font-monospace small">
                      {evidence.stdout && (
                        <div className="mb-2">
                          <strong className="text-secondary d-block">Standard Output:</strong>
                          <pre className="text-light bg-black p-2 rounded mb-0" style={{ fontSize: "11px" }}>
                            {evidence.stdout}
                          </pre>
                        </div>
                      )}
                      {evidence.stderr ? (
                        <div>
                          <strong className="text-danger d-block">Error Output:</strong>
                          <pre className="text-danger bg-black p-2 rounded mb-0" style={{ fontSize: "11px" }}>
                            {evidence.stderr}
                          </pre>
                        </div>
                      ) : (
                        <div className="text-muted" style={{ fontSize: "11px" }}>No runtime error output recorded.</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer border-top border-secondary border-opacity-25 px-4 py-3 bg-dark d-flex justify-content-between">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1.5"
              onClick={() => handleEvaluate(true)}
              disabled={evaluating || loading}
            >
              {evaluating ? (
                <>
                  <span className="spinner-border spinner-border-sm" />
                  <span>Re-evaluating...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-arrow-repeat" />
                  <span>Re-Evaluate Code</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary px-4 fw-medium"
              onClick={onClose}
              disabled={evaluating}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
