import { useState, useEffect } from "react";
import { getApplicationEvaluationSummary } from "../../services/evaluationService";

export default function EvaluationSummaryModal({ applicationId, isOpen, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summaryData, setSummaryData] = useState(null);

  useEffect(() => {
    if (!isOpen || !applicationId) return;

    async function loadSummary() {
      try {
        setLoading(true);
        setError("");
        const res = await getApplicationEvaluationSummary(applicationId);
        if (res.success && res.data) {
          setSummaryData(res.data);
        }
      } catch (err) {
        console.error("Failed to load evaluation summary:", err);
        setError(err.response?.data?.message || "Failed to load candidate evaluation summary.");
      } finally {
        setLoading(false);
      }
    }

    loadSummary();
  }, [isOpen, applicationId]);

  if (!isOpen) return null;

  const candidate = summaryData?.application?.candidate;
  const candidateName =
    candidate?.name || `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() || "Candidate";
  const metrics = summaryData?.metrics;
  const evaluations = summaryData?.evaluations || [];
  const codingSessions = summaryData?.codingSessions || [];

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.75)", zIndex: 1200 }}
    >
      <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
        <div
          className="modal-content border-0 shadow-lg text-start"
          style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}
        >
          {/* Header */}
          <div className="modal-header border-secondary border-opacity-25 py-3">
            <div>
              <div className="d-flex align-items-center gap-2">
                <i className="bi bi-bar-chart-fill text-primary fs-5" />
                <h5 className="modal-title fw-bold text-white mb-0">Candidate Interview Evaluation Summary</h5>
                <span className="badge bg-primary bg-opacity-25 text-primary border border-primary border-opacity-50 small">
                  Recruiter & Admin Intelligence
                </span>
              </div>
              <small className="text-secondary d-block mt-1">
                Candidate: <strong className="text-white">{candidateName}</strong> ({candidate?.email}) • Applied for:{" "}
                <strong className="text-light">{summaryData?.application?.job?.title || "Job Position"}</strong>
              </small>
            </div>
            <button type="button" className="btn-close btn-close-white" onClick={onClose} />
          </div>

          {/* Body */}
          <div className="modal-body p-4 custom-scroll">
            {error && (
              <div className="alert alert-danger py-2 px-3 small mb-3 d-flex align-items-center gap-2">
                <i className="bi bi-exclamation-triangle-fill fs-6" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary mb-2" role="status" />
                <p className="text-secondary small">Aggregating interview evaluations and metrics...</p>
              </div>
            ) : metrics && metrics.totalSubmittedEvaluations === 0 ? (
              <div className="text-center py-5 text-secondary">
                <i className="bi bi-clipboard-x fs-1 mb-2 opacity-50" />
                <h6 className="text-white">No Submitted Evaluations Yet</h6>
                <p className="small mb-2">
                  There are currently {metrics.totalDraftEvaluations} evaluation draft(s) in progress by assigned interviewers.
                </p>
                <small className="text-muted">
                  Evaluations will appear here once finalized and submitted by the interviewers.
                </small>
              </div>
            ) : (
              <>
                {/* 1. TOP OVERVIEW CARDS & CONSENSUS BANNER */}
                <div className="row g-3 mb-4">
                  {/* Consensus Recommendation Banner */}
                  <div className="col-12 col-md-4">
                    <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 h-100 d-flex flex-column justify-content-between">
                      <div className="text-secondary small fw-semibold mb-1">Consensus Recommendation</div>
                      <div className="d-flex align-items-center gap-2 my-2">
                        {metrics?.consensusRecommendation === "SELECT" && (
                          <span className="badge bg-success fs-6 py-2 px-3 d-flex align-items-center gap-1.5">
                            <i className="bi bi-check-circle-fill" />
                            <span>RECOMMENDED TO HIRE</span>
                          </span>
                        )}
                        {metrics?.consensusRecommendation === "REJECT" && (
                          <span className="badge bg-danger fs-6 py-2 px-3 d-flex align-items-center gap-1.5">
                            <i className="bi bi-x-circle-fill" />
                            <span>NOT RECOMMENDED</span>
                          </span>
                        )}
                        {metrics?.consensusRecommendation === "FURTHER_ROUND" && (
                          <span className="badge bg-primary fs-6 py-2 px-3 d-flex align-items-center gap-1.5">
                            <i className="bi bi-arrow-repeat" />
                            <span>FURTHER ROUND SUGGESTED</span>
                          </span>
                        )}
                        {metrics?.consensusRecommendation === "MIXED" && (
                          <span className="badge bg-warning text-dark fs-6 py-2 px-3 d-flex align-items-center gap-1.5">
                            <i className="bi bi-question-circle-fill" />
                            <span>SPLIT PANEL DECISION</span>
                          </span>
                        )}
                      </div>
                      <div className="small text-secondary font-monospace" style={{ fontSize: "11px" }}>
                        Breakdown: {metrics?.recommendationsBreakdown?.SELECT || 0} Select •{" "}
                        {metrics?.recommendationsBreakdown?.FURTHER_ROUND || 0} Further •{" "}
                        {metrics?.recommendationsBreakdown?.REJECT || 0} Reject
                      </div>
                    </div>
                  </div>

                  {/* Overall Average Rating */}
                  <div className="col-12 col-sm-6 col-md-4">
                    <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 h-100 d-flex flex-column justify-content-between">
                      <div className="text-secondary small fw-semibold">Overall Panel Rating</div>
                      <div className="d-flex align-items-baseline gap-2 my-2">
                        <span className="display-6 fw-bold text-warning">
                          {metrics?.averages?.overallRating || 0}
                        </span>
                        <span className="text-secondary small">/ 5.0</span>
                      </div>
                      <div className="small text-secondary" style={{ fontSize: "11px" }}>
                        Based on {metrics?.totalSubmittedEvaluations} submitted evaluation(s)
                      </div>
                    </div>
                  </div>

                  {/* Panel Participation */}
                  <div className="col-12 col-sm-6 col-md-4">
                    <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 h-100 d-flex flex-column justify-content-between">
                      <div className="text-secondary small fw-semibold">Interviews & Evaluations</div>
                      <div className="my-2">
                        <div className="text-white fw-bold fs-4">
                          {metrics?.totalSubmittedEvaluations} / {metrics?.totalInterviews} Completed
                        </div>
                      </div>
                      <div className="small text-secondary" style={{ fontSize: "11px" }}>
                        {metrics?.totalDraftEvaluations > 0
                          ? `${metrics?.totalDraftEvaluations} evaluation draft(s) currently open`
                          : "All assigned interviewers have finalized feedback"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. AGGREGATED COMPETENCY SCORE METRICS */}
                <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 mb-4">
                  <h6 className="fw-bold text-white mb-3 text-uppercase small" style={{ letterSpacing: "0.5px" }}>
                    Competency Breakdown & Averaged Ratings
                  </h6>
                  <div className="row g-3">
                    <div className="col-6 col-md-3">
                      <div className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 text-center">
                        <div className="text-secondary small mb-1">Technical Skills</div>
                        <div className="fs-4 fw-bold text-primary">{metrics?.averages?.technicalSkills}</div>
                        <div className="small text-muted" style={{ fontSize: "10px" }}>Avg out of 5.0</div>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 text-center">
                        <div className="text-secondary small mb-1">Communication</div>
                        <div className="fs-4 fw-bold text-info">{metrics?.averages?.communicationSkills}</div>
                        <div className="small text-muted" style={{ fontSize: "10px" }}>Avg out of 5.0</div>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 text-center">
                        <div className="text-secondary small mb-1">Problem Solving</div>
                        <div className="fs-4 fw-bold text-warning">{metrics?.averages?.problemSolving}</div>
                        <div className="small text-muted" style={{ fontSize: "10px" }}>Avg out of 5.0</div>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 text-center">
                        <div className="text-secondary small mb-1">Role Competencies</div>
                        <div className="fs-4 fw-bold text-success">{metrics?.averages?.roleSpecificSkills}</div>
                        <div className="small text-muted" style={{ fontSize: "10px" }}>Avg out of 5.0</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. MODULE C CODING PERFORMANCE INTEGRATION */}
                {codingSessions && codingSessions.length > 0 && (
                  <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 mb-4">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <h6 className="fw-bold text-white mb-0 text-uppercase small" style={{ letterSpacing: "0.5px" }}>
                        <i className="bi bi-code-slash text-info me-1.5" />
                        Online Coding Session Performance
                      </h6>
                      <span className="badge bg-secondary small">Real Sandbox Data</span>
                    </div>
                    <div className="row g-2">
                      {codingSessions.map((cs, idx) => (
                        <div key={idx} className="col-12 col-md-6">
                          <div className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 d-flex align-items-center justify-content-between">
                            <div>
                              <span className="fw-semibold text-white small d-block">
                                Language: <strong className="text-primary">{cs.language}</strong>
                              </span>
                              <span className="text-muted small" style={{ fontSize: "11px" }}>
                                {cs.snapshotsCount} Code Snapshot(s) Recorded
                              </span>
                            </div>
                            <div className="text-end">
                              <span
                                className={`badge ${
                                  cs.status === "PASSED" ? "bg-success" : "bg-danger"
                                } small mb-1 d-inline-block`}
                              >
                                {cs.status}
                              </span>
                              <div className="small text-secondary" style={{ fontSize: "11px" }}>
                                {cs.passedCount} / {cs.totalCount} Test Cases
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. INDIVIDUAL INTERVIEWER EVALUATION CARDS */}
                <div>
                  <h6 className="fw-bold text-white mb-3 text-uppercase small" style={{ letterSpacing: "0.5px" }}>
                    Individual Interviewer Evaluations ({evaluations.length})
                  </h6>
                  <div className="d-flex flex-column gap-3">
                    {evaluations.map((ev) => {
                      const reviewer = ev.interviewerId;
                      const reviewerName =
                        reviewer?.name ||
                        `${reviewer?.firstName || ""} ${reviewer?.lastName || ""}`.trim() ||
                        ev.interviewerName ||
                        "Interviewer";
                      const dateStr = ev.submittedAt
                        ? new Date(ev.submittedAt).toLocaleDateString([], {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Recently";

                      return (
                        <div
                          key={ev._id}
                          className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 shadow-sm"
                        >
                          {/* Evaluator Header */}
                          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3 pb-2 border-bottom border-secondary border-opacity-25">
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="rounded-circle bg-primary bg-opacity-25 text-primary fw-bold d-flex align-items-center justify-content-center"
                                style={{ width: "36px", height: "36px", fontSize: "13px" }}
                              >
                                {reviewerName.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="fw-bold text-white small">{reviewerName}</div>
                                <div className="text-muted" style={{ fontSize: "11px" }}>
                                  {ev.interviewId?.title || "Interview Round"} • Submitted {dateStr}
                                </div>
                              </div>
                            </div>
                            <div className="d-flex align-items-center gap-2">
                              <span
                                className={`badge px-2.5 py-1.5 ${
                                  ev.recommendation === "SELECT"
                                    ? "bg-success text-white"
                                    : ev.recommendation === "REJECT"
                                    ? "bg-danger text-white"
                                    : "bg-primary text-white"
                                }`}
                                style={{ fontSize: "11px" }}
                              >
                                {ev.recommendation}
                              </span>
                              <div className="bg-secondary bg-opacity-25 px-2 py-1 rounded small text-warning fw-bold">
                                {ev.ratings?.overallRating} ★
                              </div>
                            </div>
                          </div>

                          {/* Individual Ratings Pills */}
                          <div className="row g-2 mb-3 small">
                            <div className="col-6 col-sm-3">
                              <span className="text-secondary d-block" style={{ fontSize: "11px" }}>Technical:</span>
                              <strong className="text-light">{ev.ratings?.technicalSkills} / 5</strong>
                            </div>
                            <div className="col-6 col-sm-3">
                              <span className="text-secondary d-block" style={{ fontSize: "11px" }}>Communication:</span>
                              <strong className="text-light">{ev.ratings?.communicationSkills} / 5</strong>
                            </div>
                            <div className="col-6 col-sm-3">
                              <span className="text-secondary d-block" style={{ fontSize: "11px" }}>Problem Solving:</span>
                              <strong className="text-light">{ev.ratings?.problemSolving} / 5</strong>
                            </div>
                            <div className="col-6 col-sm-3">
                              <span className="text-secondary d-block" style={{ fontSize: "11px" }}>Role Skills:</span>
                              <strong className="text-light">{ev.ratings?.roleSpecificSkills} / 5</strong>
                            </div>
                          </div>

                          {/* Strengths & Weaknesses */}
                          {(ev.strengths || ev.weaknesses) && (
                            <div className="row g-2 mb-3 small">
                              {ev.strengths && (
                                <div className="col-12 col-md-6">
                                  <div className="p-2 rounded bg-slate-900 border border-success border-opacity-25 text-success">
                                    <strong className="d-block mb-1">Strengths:</strong>
                                    <span className="text-light">{ev.strengths}</span>
                                  </div>
                                </div>
                              )}
                              {ev.weaknesses && (
                                <div className="col-12 col-md-6">
                                  <div className="p-2 rounded bg-slate-900 border border-warning border-opacity-25 text-warning">
                                    <strong className="d-block mb-1">Areas for Improvement:</strong>
                                    <span className="text-light">{ev.weaknesses}</span>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Detailed Comments */}
                          {ev.feedback && (
                            <div className="p-2.5 rounded bg-slate-900 border border-secondary border-opacity-25 small">
                              <div className="text-secondary fw-semibold mb-1" style={{ fontSize: "11px" }}>
                                Detailed Feedback:
                              </div>
                              <div className="text-light" style={{ whiteSpace: "pre-line" }}>
                                {ev.feedback}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer border-secondary border-opacity-25 py-2.5">
            <button type="button" className="btn btn-sm btn-outline-light px-3" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
