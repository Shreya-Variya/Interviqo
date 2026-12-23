import { useState, useEffect } from "react";
import {
  getInterviewSummary,
  generateInterviewSummary,
} from "../../services/interviewSummaryService";

export default function InterviewSummaryModal({
  isOpen,
  onClose,
  interviewId,
  candidateName = "Candidate",
  jobTitle = "Position",
}) {
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [summaryData, setSummaryData] = useState(null);

  // Load summary on open
  const handleGenerate = async (forceRegenerate = false) => {
    try {
      setGenerating(true);
      setError("");
      const res = await generateInterviewSummary(interviewId, { forceRegenerate });
      if (res.success && res.data) {
        setSummaryData(res.data);
      }
    } catch (err) {
      console.error("Failed to generate summary:", err);
      setError(err.response?.data?.message || "Failed to generate AI interview summary");
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !interviewId) return;

    async function loadSummary() {
      try {
        setLoading(true);
        setError("");
        const res = await getInterviewSummary(interviewId);
        if (res.success && res.data) {
          setSummaryData(res.data);
        } else {
          // If no summary exists yet, automatically trigger generation
          handleGenerate(false);
        }
      } catch (err) {
        console.error("Failed to load interview summary:", err);
        setError(err.response?.data?.message || "Failed to load interview summary");
      } finally {
        setLoading(false);
      }
    }

    loadSummary();
  }, [isOpen, interviewId]);

  if (!isOpen) return null;

  const overview = summaryData?.overview || {};
  const topics = summaryData?.topicsDiscussed || [];
  const skillsAssessed = summaryData?.technicalSkillsAssessed || [];
  const strengths = summaryData?.strengths || [];
  const areasOfImprovement = summaryData?.areasOfImprovement || [];
  const observations = summaryData?.keyResponsesAndObservations || [];
  const feedback = summaryData?.interviewerFeedbackSummary || {};
  const coding = summaryData?.codingAssessmentSummary || {};
  const overall = summaryData?.overallAssessment || "";
  const nextSteps = summaryData?.recommendedNextSteps || [];
  const sources = summaryData?.sourcesUsed || {};
  const notices = summaryData?.missingInformationNotices || [];

  const getSourceBadgeClass = (source) => {
    switch (source) {
      case "INTERVIEWER_FEEDBACK":
        return "bg-primary-subtle text-primary border-primary-subtle";
      case "CODING_EVALUATION":
        return "bg-info-subtle text-info-emphasis border-info-subtle";
      case "TRANSCRIPT":
        return "bg-success-subtle text-success border-success-subtle";
      case "LIVE_CHAT":
        return "bg-warning-subtle text-warning-emphasis border-warning-subtle";
      case "AI_SYNTHESIS":
      default:
        return "bg-secondary-subtle text-secondary border-secondary-subtle";
    }
  };

  const getSourceLabel = (source) => {
    switch (source) {
      case "INTERVIEWER_FEEDBACK":
        return "Interviewer Evaluation";
      case "CODING_EVALUATION":
        return "Coding Sandbox";
      case "TRANSCRIPT":
        return "Speech Transcript";
      case "LIVE_CHAT":
        return "Live Room Chat";
      case "AI_SYNTHESIS":
      default:
        return "AI Synthesis";
    }
  };

  const getProficiencyBadgeClass = (prof) => {
    switch (prof) {
      case "STRONG":
        return "bg-success text-white";
      case "PROFICIENT":
        return "bg-primary text-white";
      case "BASIC":
        return "bg-warning text-dark";
      case "NEEDS_DEVELOPMENT":
        return "bg-danger text-white";
      default:
        return "bg-secondary text-white";
    }
  };

  const getRecommendationBadgeClass = (rec) => {
    switch (rec) {
      case "SELECT":
        return "bg-success text-white border-success";
      case "FURTHER_ROUND":
        return "bg-primary text-white border-primary";
      case "REJECT":
        return "bg-danger text-white border-danger";
      default:
        return "bg-secondary text-white border-secondary";
    }
  };

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.75)", zIndex: 1250 }}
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
                <i className="bi bi-file-earmark-text-fill fs-5" style={{ color: "#d946ef" }} />
              </span>
              <div>
                <h2 className="modal-title h5 fw-bold mb-0 text-white d-flex align-items-center gap-2 flex-wrap">
                  <span>AI Interview Summary</span>
                  {summaryData?.version > 1 && (
                    <span className="badge bg-secondary bg-opacity-25 text-light small fw-normal">
                      v{summaryData.version}
                    </span>
                  )}
                  {summaryData?.aiModel && (
                    <span className="badge bg-info bg-opacity-10 text-info border border-info border-opacity-25 fw-normal small">
                      <i className="bi bi-stars me-1" />
                      {summaryData.aiModel}
                    </span>
                  )}
                </h2>
                <p className="text-secondary small mb-0">
                  Candidate: <strong className="text-white">{overview.candidateName || candidateName}</strong> • Target Role:{" "}
                  <strong className="text-light">{overview.jobTitle || jobTitle}</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn-close btn-close-white"
              aria-label="Close"
              onClick={onClose}
              disabled={generating}
            />
          </div>

          {/* Body */}
          <div className="modal-body p-4 custom-scroll" style={{ backgroundColor: "#0f172a" }}>
            {/* Loading / Generating */}
            {(loading || generating) && (
              <div className="text-center py-5">
                <div
                  className="spinner-border text-primary mb-3"
                  role="status"
                  style={{ width: "3rem", height: "3rem" }}
                />
                <h3 className="h6 text-white fw-semibold mb-1">
                  {generating ? "Synthesizing AI Interview Summary..." : "Loading Summary Record..."}
                </h3>
                <p className="text-secondary small mb-0">
                  Aggregating interviewer evaluation feedback, coding assessment results, and session records.
                </p>
              </div>
            )}

            {/* Error Banner */}
            {!loading && !generating && error && (
              <div className="alert alert-danger d-flex align-items-center justify-content-between p-3 mb-4 rounded-3 border-danger">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-exclamation-triangle-fill fs-5" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger ms-3"
                  onClick={() => handleGenerate(true)}
                >
                  <i className="bi bi-arrow-repeat me-1" />
                  Retry Generation
                </button>
              </div>
            )}

            {/* Empty State */}
            {!loading && !generating && !summaryData && !error && (
              <div className="text-center py-5 text-secondary">
                <i className="bi bi-file-earmark-x fs-1 mb-2 opacity-50" />
                <h4 className="text-white h6">No Summary Generated Yet</h4>
                <p className="small mb-3">
                  Generate an AI interview summary synthesizing interviewer evaluation and coding results.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                  onClick={() => handleGenerate(true)}
                >
                  <i className="bi bi-magic" />
                  <span>Generate Summary Now</span>
                </button>
              </div>
            )}

            {/* Summary Content */}
            {!loading && !generating && summaryData && (
              <div className="d-flex flex-column gap-4">
                {/* 1. SOURCES TRACKING & MISSING INFO BANNER */}
                <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25">
                  <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                    <span className="small text-secondary fw-semibold text-uppercase" style={{ letterSpacing: "0.5px" }}>
                      Data Sources Utilized
                    </span>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span
                        className={`badge small ${
                          sources.interviewerFeedbackUsed
                            ? "bg-success bg-opacity-25 text-success border border-success border-opacity-50"
                            : "bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-25"
                        }`}
                      >
                        <i className="bi bi-check-circle me-1" />
                        Interviewer Feedback: {sources.interviewerFeedbackUsed ? "Included" : "Pending"}
                      </span>
                      <span
                        className={`badge small ${
                          sources.codingEvaluationUsed
                            ? "bg-info bg-opacity-25 text-info border border-info border-opacity-50"
                            : "bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-25"
                        }`}
                      >
                        <i className="bi bi-code-slash me-1" />
                        Coding Assessment: {sources.codingEvaluationUsed ? "Included" : "N/A"}
                      </span>
                      <span
                        className={`badge small ${
                          sources.transcriptUsed
                            ? "bg-success bg-opacity-25 text-success border border-success border-opacity-50"
                            : "bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-25"
                        }`}
                      >
                        <i className="bi bi-mic me-1" />
                        Audio Transcript: {sources.transcriptUsed ? "Available" : "Not Provided"}
                      </span>
                      <span
                        className={`badge small ${
                          sources.chatMessagesUsed
                            ? "bg-primary bg-opacity-25 text-primary border border-primary border-opacity-50"
                            : "bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-25"
                        }`}
                      >
                        <i className="bi bi-chat-dots me-1" />
                        In-Room Chat: {sources.chatMessagesUsed ? "Included" : "Empty"}
                      </span>
                    </div>
                  </div>

                  {/* Missing Info Callouts */}
                  {notices.length > 0 && (
                    <div className="border-top border-secondary border-opacity-25 pt-2 mt-2">
                      <div className="text-secondary small d-flex flex-column gap-1" style={{ fontSize: "11px" }}>
                        {notices.map((n, idx) => (
                          <div key={idx} className="d-flex align-items-start gap-1.5">
                            <i className="bi bi-info-circle text-info mt-0.5" />
                            <span>{n}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. OVERVIEW SYNOPSIS */}
                <div className="card bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                  <div className="d-flex align-items-center justify-content-between mb-2 flex-wrap gap-2">
                    <h3 className="h6 fw-bold text-white mb-0 d-flex align-items-center gap-2">
                      <i className="bi bi-info-circle text-primary" />
                      <span>Interview Overview</span>
                    </h3>
                    <div className="d-flex align-items-center gap-3 small text-secondary">
                      <span>
                        <i className="bi bi-calendar3 me-1" />
                        {overview.conductedAt ? new Date(overview.conductedAt).toLocaleDateString() : "Scheduled"}
                      </span>
                      <span>
                        <i className="bi bi-clock me-1" />
                        {overview.durationMinutes} min
                      </span>
                      <span>
                        <i className="bi bi-tag me-1" />
                        {overview.interviewType}
                      </span>
                    </div>
                  </div>
                  <p className="text-light small mb-0" style={{ lineHeight: "1.6" }}>
                    {overview.summaryText}
                  </p>
                </div>

                {/* 3. INTERVIEWER FEEDBACK & CODING ASSESSMENT SIDE-BY-SIDE */}
                <div className="row g-3">
                  {/* Interviewer Feedback */}
                  <div className="col-12 col-md-6">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                      <div className="d-flex align-items-center justify-content-between mb-2.5">
                        <h4 className="h6 fw-bold text-white mb-0 d-flex align-items-center gap-2">
                          <i className="bi bi-clipboard-check text-warning" />
                          <span>Interviewer Evaluation</span>
                        </h4>
                        {feedback.isAvailable ? (
                          <span className={`badge rounded-pill px-2.5 py-1 border small ${getRecommendationBadgeClass(feedback.recommendation)}`}>
                            {feedback.recommendation}
                          </span>
                        ) : (
                          <span className="badge bg-secondary text-white small">Pending</span>
                        )}
                      </div>

                      {feedback.isAvailable ? (
                        <div>
                          <div className="d-flex align-items-baseline justify-content-between mb-2">
                            <span className="text-secondary small">Overall Rating:</span>
                            <span className="fs-6 fw-bold text-warning">
                              {feedback.overallRating} / 5.0
                            </span>
                          </div>
                          {feedback.detailedRatings && (
                            <div className="row g-2 mb-3 small" style={{ fontSize: "11px" }}>
                              <div className="col-6 text-secondary">
                                Technical: <strong className="text-light">{feedback.detailedRatings.technicalSkills || "N/A"}/5</strong>
                              </div>
                              <div className="col-6 text-secondary">
                                Problem Solving: <strong className="text-light">{feedback.detailedRatings.problemSolving || "N/A"}/5</strong>
                              </div>
                              <div className="col-6 text-secondary">
                                Communication: <strong className="text-light">{feedback.detailedRatings.communicationSkills || "N/A"}/5</strong>
                              </div>
                              <div className="col-6 text-secondary">
                                Role Specific: <strong className="text-light">{feedback.detailedRatings.roleSpecificSkills || "N/A"}/5</strong>
                              </div>
                            </div>
                          )}
                          {feedback.evaluatorNotes && (
                            <p className="text-light small mb-0 border-top border-secondary border-opacity-25 pt-2" style={{ fontSize: "12px", fontStyle: "italic" }}>
                              "{feedback.evaluatorNotes}"
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-secondary small mb-0">
                          The assigned interviewer has not submitted formal ratings for this round yet.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Coding Assessment (Module D) */}
                  <div className="col-12 col-md-6">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                      <div className="d-flex align-items-center justify-content-between mb-2.5">
                        <h4 className="h6 fw-bold text-white mb-0 d-flex align-items-center gap-2">
                          <i className="bi bi-code-slash text-info" />
                          <span>Coding Assessment</span>
                        </h4>
                        {coding.isAvailable && (
                          <span className="badge bg-info bg-opacity-25 text-info border border-info border-opacity-50 small">
                            {coding.scoreTier || "EVALUATED"}
                          </span>
                        )}
                      </div>

                      {coding.isAvailable ? (
                        <div>
                          <div className="d-flex align-items-baseline justify-content-between mb-2">
                            <span className="text-secondary small">Sandbox Score:</span>
                            <span className="fs-6 fw-bold text-info">
                              {coding.score} / 100
                            </span>
                          </div>
                          <div className="row g-2 mb-3 small" style={{ fontSize: "11px" }}>
                            <div className="col-6 text-secondary">
                              Test Cases: <strong className="text-light">{coding.testCasesPassed}</strong>
                            </div>
                            <div className="col-6 text-secondary">
                              Time Complexity: <strong className="font-monospace text-info">{coding.timeComplexity}</strong>
                            </div>
                            <div className="col-6 text-secondary">
                              Space Complexity: <strong className="font-monospace text-warning">{coding.spaceComplexity}</strong>
                            </div>
                          </div>
                          <p className="text-light small mb-0 border-top border-secondary border-opacity-25 pt-2" style={{ fontSize: "12px" }}>
                            {coding.keyTakeaway}
                          </p>
                        </div>
                      ) : (
                        <p className="text-secondary small mb-0">
                          No coding sandbox evaluation recorded for this session.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4. TOPICS DISCUSSED & TECHNICAL SKILLS ASSESSED */}
                <div className="row g-3">
                  {/* Topics Discussed */}
                  <div className="col-12 col-md-5">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                      <h4 className="h6 fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-collection text-primary" />
                        <span>Topics Discussed</span>
                      </h4>
                      <div className="d-flex flex-wrap gap-1.5">
                        {topics.map((top, idx) => (
                          <span
                            key={idx}
                            className="badge bg-secondary bg-opacity-25 text-light border border-secondary border-opacity-50 px-2.5 py-1.5 font-monospace small"
                            style={{ fontSize: "11px" }}
                          >
                            {top}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Technical Skills Assessed */}
                  <div className="col-12 col-md-7">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                      <h4 className="h6 fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-cpu text-info" />
                        <span>Technical Skills Assessed</span>
                      </h4>
                      <div className="d-flex flex-column gap-2">
                        {skillsAssessed.map((sk, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-2 bg-slate-900 border border-secondary border-opacity-25 d-flex align-items-center justify-content-between flex-wrap gap-2"
                          >
                            <div>
                              <span className="fw-semibold text-white small me-2">{sk.skill}</span>
                              <span className="text-secondary small" style={{ fontSize: "11px" }}>
                                {sk.notes}
                              </span>
                            </div>
                            <span className={`badge rounded-pill small ${getProficiencyBadgeClass(sk.assessment)}`} style={{ fontSize: "10px" }}>
                              {sk.assessment}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5. STRENGTHS & AREAS OF IMPROVEMENT */}
                <div className="row g-3">
                  {/* Strengths */}
                  <div className="col-12 col-md-6">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                      <h4 className="h6 fw-bold text-success mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-check2-circle" />
                        <span>Candidate Strengths</span>
                      </h4>
                      <div className="d-flex flex-column gap-2">
                        {strengths.map((str, idx) => (
                          <div key={idx} className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25">
                            <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
                              <span className="text-light small fw-medium">{str.point}</span>
                              <span className={`badge border small font-monospace ${getSourceBadgeClass(str.source)}`} style={{ fontSize: "9px" }}>
                                {getSourceLabel(str.source)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Areas of Improvement */}
                  <div className="col-12 col-md-6">
                    <div className="card h-100 bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                      <h4 className="h6 fw-bold text-warning mb-2.5 d-flex align-items-center gap-2">
                        <i className="bi bi-exclamation-triangle" />
                        <span>Areas of Improvement</span>
                      </h4>
                      <div className="d-flex flex-column gap-2">
                        {areasOfImprovement.map((ai, idx) => (
                          <div key={idx} className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25">
                            <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
                              <span className="text-light small fw-medium">{ai.point}</span>
                              <span className={`badge border small font-monospace ${getSourceBadgeClass(ai.source)}`} style={{ fontSize: "9px" }}>
                                {getSourceLabel(ai.source)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 6. KEY RESPONSES & OBSERVATIONS */}
                {observations.length > 0 && (
                  <div className="card bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                    <h4 className="h6 fw-bold text-white mb-2.5 d-flex align-items-center gap-2">
                      <i className="bi bi-chat-left-quote text-primary" />
                      <span>Key Responses & Observations</span>
                    </h4>
                    <div className="d-flex flex-column gap-2">
                      {observations.map((obs, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-2 bg-slate-900 border border-secondary border-opacity-25 d-flex align-items-start justify-content-between gap-2"
                        >
                          <div>
                            {obs.topic && (
                              <span className="fw-semibold text-info small d-block mb-0.5">{obs.topic}</span>
                            )}
                            <span className="text-light small">{obs.observation}</span>
                          </div>
                          <span className={`badge border small font-monospace text-nowrap ${getSourceBadgeClass(obs.source)}`} style={{ fontSize: "9px" }}>
                            {getSourceLabel(obs.source)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 7. OVERALL ASSESSMENT & RECOMMENDED NEXT STEPS */}
                <div className="card bg-dark border-secondary border-opacity-50 rounded-3 p-3.5">
                  <h4 className="h6 fw-bold text-white mb-2 d-flex align-items-center gap-2">
                    <i className="bi bi-award text-success" />
                    <span>Overall Assessment</span>
                  </h4>
                  <p className="text-light small mb-3" style={{ lineHeight: "1.6" }}>
                    {overall}
                  </p>

                  <h5 className="h6 fw-bold text-white mb-2 text-uppercase small" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Recommended Next Steps
                  </h5>
                  <div className="d-flex flex-column gap-1.5">
                    {nextSteps.map((step, idx) => (
                      <div key={idx} className="d-flex align-items-center gap-2 small text-light">
                        <i className="bi bi-arrow-right-circle-fill text-success" />
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer border-top border-secondary border-opacity-25 px-4 py-3 bg-dark d-flex justify-content-between">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1.5"
              onClick={() => handleGenerate(true)}
              disabled={generating || loading}
            >
              {generating ? (
                <>
                  <span className="spinner-border spinner-border-sm" />
                  <span>Regenerating...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-arrow-repeat" />
                  <span>Regenerate Summary</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary px-4 fw-medium"
              onClick={onClose}
              disabled={generating}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
