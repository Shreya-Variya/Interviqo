import { useState, useEffect } from "react";
import {
  saveDraftEvaluation,
  submitEvaluation,
  getInterviewEvaluations,
} from "../../services/evaluationService";
import CodingEvaluationModal from "../coding/CodingEvaluationModal";

const RATING_CRITERIA = [
  { key: "technicalSkills", label: "Technical Skills", icon: "bi-cpu" },
  { key: "communicationSkills", label: "Communication & Articulation", icon: "bi-chat-dots" },
  { key: "problemSolving", label: "Problem Solving & Analytical", icon: "bi-lightbulb" },
  { key: "roleSpecificSkills", label: "Role-Specific Competencies", icon: "bi-briefcase" },
];

const RATING_LABELS = {
  1: "1 - Poor / Unsatisfactory",
  2: "2 - Basic / Needs Improvement",
  3: "3 - Good / Meets Expectations",
  4: "4 - Strong / Exceeds Expectations",
  5: "5 - Exceptional / Mastery",
};

export default function EvaluationModal({ interviewId, isOpen, onClose, onSubmitted }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [evaluationId, setEvaluationId] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedAt, setSubmittedAt] = useState(null);
  const [candidateName, setCandidateName] = useState("");
  const [interviewTitle, setInterviewTitle] = useState("");

  const [ratings, setRatings] = useState({
    technicalSkills: 3,
    communicationSkills: 3,
    problemSolving: 3,
    roleSpecificSkills: 3,
    overallRating: 3,
  });

  const [strengths, setStrengths] = useState("");
  const [weaknesses, setWeaknesses] = useState("");
  const [feedback, setFeedback] = useState("");
  const [recommendation, setRecommendation] = useState("");
  const [codingSummary, setCodingSummary] = useState(null);
  const [showCodingEvalModal, setShowCodingEvalModal] = useState(false);

  useEffect(() => {
    if (!isOpen || !interviewId) return;

    async function loadEvaluation() {
      try {
        setLoading(true);
        setError("");
        const res = await getInterviewEvaluations(interviewId);
        if (res.success && res.data) {
          const { interview, evaluations, codingSessionSummary } = res.data;
          setCandidateName(
            interview.candidateId?.name ||
              `${interview.candidateId?.firstName || ""} ${interview.candidateId?.lastName || ""}`.trim() ||
              "Candidate"
          );
          setInterviewTitle(interview.title || "Interview Session");
          setCodingSummary(codingSessionSummary);

          // Find existing evaluation for current interviewer
          if (evaluations && evaluations.length > 0) {
            const ev = evaluations[0];
            setEvaluationId(ev._id);
            setIsSubmitted(ev.status === "SUBMITTED");
            setSubmittedAt(ev.submittedAt);
            if (ev.ratings) {
              setRatings({
                technicalSkills: ev.ratings.technicalSkills || 3,
                communicationSkills: ev.ratings.communicationSkills || 3,
                problemSolving: ev.ratings.problemSolving || 3,
                roleSpecificSkills: ev.ratings.roleSpecificSkills || 3,
                overallRating: ev.ratings.overallRating || 3,
              });
            }
            setStrengths(ev.strengths || "");
            setWeaknesses(ev.weaknesses || "");
            setFeedback(ev.feedback || "");
            setRecommendation(ev.recommendation || "");
          }
        }
      } catch (err) {
        console.error("Failed to load evaluation:", err);
        setError(err.response?.data?.message || "Failed to load evaluation details.");
      } finally {
        setLoading(false);
      }
    }

    loadEvaluation();
  }, [isOpen, interviewId]);

  const handleRatingChange = (criterion, value) => {
    if (isSubmitted) return;
    const updated = { ...ratings, [criterion]: value };
    const avg =
      Math.round(
        ((updated.technicalSkills +
          updated.communicationSkills +
          updated.problemSolving +
          updated.roleSpecificSkills) /
          4) *
          10
      ) / 10;
    updated.overallRating = avg;
    setRatings(updated);
  };

  const handleSaveDraft = async () => {
    try {
      setSaving(true);
      setError("");
      setSuccessMsg("");
      const res = await saveDraftEvaluation(interviewId, {
        ratings,
        strengths,
        weaknesses,
        feedback,
        recommendation: recommendation || null,
      });

      if (res.success) {
        setEvaluationId(res.data?.evaluation?._id);
        setSuccessMsg("Draft evaluation saved successfully!");
        setTimeout(() => setSuccessMsg(""), 3000);
      }
    } catch (err) {
      console.error("Failed to save draft:", err);
      setError(err.response?.data?.message || "Failed to save draft evaluation.");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitFinal = async (e) => {
    e.preventDefault();
    if (!recommendation) {
      setError("Please select a final recommendation (Select, Reject, or Further Round).");
      return;
    }
    if (!feedback || feedback.trim().length < 5) {
      setError("Please provide detailed feedback (at least 5 characters).");
      return;
    }

    if (!window.confirm("Are you sure you want to finalize and submit this evaluation? Submitted evaluations cannot be edited.")) {
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccessMsg("");
      const res = await submitEvaluation(
        interviewId,
        {
          ratings,
          strengths,
          weaknesses,
          feedback,
          recommendation,
        },
        evaluationId
      );

      if (res.success) {
        setIsSubmitted(true);
        setSubmittedAt(new Date());
        setSuccessMsg("Evaluation finalized and submitted successfully!");
        if (onSubmitted) onSubmitted(res.data?.evaluation);
        setTimeout(() => {
          onClose();
        }, 1500);
      }
    } catch (err) {
      console.error("Failed to submit evaluation:", err);
      setError(err.response?.data?.message || "Failed to submit evaluation.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.75)", zIndex: 1200 }}
    >
      <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
        <div
          className="modal-content border-0 shadow-lg text-start"
          style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}
        >
          {/* Header */}
          <div className="modal-header border-secondary border-opacity-25 py-3">
            <div>
              <div className="d-flex align-items-center gap-2">
                <i className="bi bi-clipboard-check-fill text-primary fs-5" />
                <h5 className="modal-title fw-bold text-white mb-0">Candidate Evaluation & Feedback</h5>
                {isSubmitted ? (
                  <span className="badge bg-success bg-opacity-25 text-success border border-success border-opacity-50 small">
                    <i className="bi bi-lock-fill me-1" /> Finalized & Submitted
                  </span>
                ) : (
                  <span className="badge bg-warning bg-opacity-25 text-warning border border-warning border-opacity-50 small">
                    Draft In Progress
                  </span>
                )}
              </div>
              <small className="text-secondary d-block mt-1">
                Candidate: <strong className="text-white">{candidateName}</strong> • {interviewTitle}
              </small>
            </div>
            <button
              type="button"
              className="btn-close btn-close-white"
              onClick={onClose}
              disabled={saving || submitting}
            />
          </div>

          {/* Body */}
          <div className="modal-body p-4 custom-scroll">
            {error && (
              <div className="alert alert-danger py-2 px-3 small mb-3 d-flex align-items-center gap-2">
                <i className="bi bi-exclamation-triangle-fill fs-6" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="alert alert-success py-2 px-3 small mb-3 d-flex align-items-center gap-2">
                <i className="bi bi-check-circle-fill fs-6" />
                <span>{successMsg}</span>
              </div>
            )}

            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary mb-2" role="status" />
                <p className="text-secondary small">Loading evaluation record...</p>
              </div>
            ) : (
              <form onSubmit={handleSubmitFinal}>
                {/* Module C Coding Performance Banner */}
                {codingSummary && (
                  <div className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 mb-4 d-flex align-items-center justify-content-between flex-wrap gap-2">
                    <div className="d-flex align-items-center gap-2.5">
                      <i className="bi bi-code-slash text-info fs-4" />
                      <div>
                        <div className="fw-semibold text-white small">
                          Online Coding Session Performance
                        </div>
                        <div className="text-secondary small" style={{ fontSize: "11px" }}>
                          Language: <strong className="text-light">{codingSummary.language || "JavaScript"}</strong> •{" "}
                          Test Cases:{" "}
                          <span
                            className={
                              codingSummary.passedCount > 0 ? "text-success fw-bold" : "text-secondary"
                            }
                          >
                            {codingSummary.passedCount} / {codingSummary.totalCount} Passed
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-xs d-inline-flex align-items-center gap-1.5 fw-semibold shadow-sm"
                        style={{
                          background: "linear-gradient(135deg, rgba(168, 85, 247, 0.2) 0%, rgba(99, 102, 241, 0.2) 100%)",
                          border: "1px solid rgba(168, 85, 247, 0.6)",
                          color: "#e9d5ff",
                        }}
                        onClick={() => setShowCodingEvalModal(true)}
                        title="Open AI Coding Evaluation for this session"
                      >
                        <i className="bi bi-cpu-fill" style={{ color: "#d946ef" }} />
                        <span>AI Coding Evaluation</span>
                      </button>
                      <span
                        className={`badge rounded-pill ${
                          codingSummary.status === "PASSED" ? "bg-success" : "bg-secondary"
                        }`}
                        style={{ fontSize: "11px" }}
                      >
                        {codingSummary.status || "COMPLETED"}
                      </span>
                    </div>
                  </div>
                )}

                {/* Rating Criteria (1-5 Stars/Pills) */}
                <div className="mb-4">
                  <h6 className="fw-bold text-white mb-3 text-uppercase small" style={{ letterSpacing: "0.5px" }}>
                    1. Competency & Skill Ratings (1 to 5)
                  </h6>
                  <div className="d-flex flex-column gap-3">
                    {RATING_CRITERIA.map((criterion) => {
                      const currentVal = ratings[criterion.key] || 3;
                      return (
                        <div
                          key={criterion.key}
                          className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 d-flex align-items-center justify-content-between flex-wrap gap-2"
                        >
                          <div className="d-flex align-items-center gap-2">
                            <i className={`bi ${criterion.icon} text-primary`} />
                            <div>
                              <div className="fw-semibold text-white small">{criterion.label}</div>
                              <div className="text-muted" style={{ fontSize: "11px" }}>
                                {RATING_LABELS[currentVal]}
                              </div>
                            </div>
                          </div>
                          <div className="d-flex align-items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                className={`btn btn-sm rounded-circle p-1 d-flex align-items-center justify-content-center ${
                                  star <= currentVal
                                    ? "btn-warning text-dark fw-bold"
                                    : "btn-outline-secondary text-secondary"
                                }`}
                                style={{ width: "32px", height: "32px", fontSize: "12px" }}
                                onClick={() => handleRatingChange(criterion.key, star)}
                                disabled={isSubmitted}
                              >
                                {star}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}

                    {/* Calculated Overall Rating */}
                    <div className="p-3 rounded-3 bg-primary bg-opacity-10 border border-primary border-opacity-50 d-flex align-items-center justify-content-between">
                      <div className="fw-bold text-white small">Overall Calculated Rating</div>
                      <div className="d-flex align-items-center gap-2">
                        <span className="fs-5 fw-bold text-warning">{ratings.overallRating}</span>
                        <span className="text-secondary small">/ 5.0</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Qualitative Feedback: Strengths & Weaknesses */}
                <div className="row g-3 mb-4">
                  <div className="col-12 col-md-6">
                    <label className="form-label text-secondary small fw-semibold">
                      Key Strengths & Highlights
                    </label>
                    <textarea
                      className="form-control form-control-sm bg-dark text-light border-secondary border-opacity-50"
                      rows={3}
                      placeholder="e.g. Strong understanding of distributed systems, clean code structure..."
                      value={strengths}
                      onChange={(e) => setStrengths(e.target.value)}
                      disabled={isSubmitted}
                    />
                  </div>
                  <div className="col-12 col-md-6">
                    <label className="form-label text-secondary small fw-semibold">
                      Areas for Improvement / Weaknesses
                    </label>
                    <textarea
                      className="form-control form-control-sm bg-dark text-light border-secondary border-opacity-50"
                      rows={3}
                      placeholder="e.g. Could optimize algorithm time complexity, hesitated on edge cases..."
                      value={weaknesses}
                      onChange={(e) => setWeaknesses(e.target.value)}
                      disabled={isSubmitted}
                    />
                  </div>
                </div>

                {/* Detailed Feedback & Interviewer Notes */}
                <div className="mb-4">
                  <label className="form-label text-secondary small fw-semibold">
                    Detailed Interviewer Feedback & Evaluation Notes *
                  </label>
                  <textarea
                    className="form-control form-control-sm bg-dark text-light border-secondary border-opacity-50"
                    rows={4}
                    placeholder="Provide a thorough, comprehensive assessment of candidate performance, problem-solving journey, and hire justification..."
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    required
                    disabled={isSubmitted}
                  />
                  <small className="text-muted d-block mt-1" style={{ fontSize: "11px" }}>
                    Internal feedback is strictly confidential and presented only to Recruiters & Company Admins.
                  </small>
                </div>

                {/* Final Recommendation */}
                <div className="mb-4">
                  <label className="form-label text-secondary small fw-semibold d-block">
                    Final Recommendation *
                  </label>
                  <div className="d-flex align-items-center gap-3 flex-wrap">
                    <label
                      className={`btn btn-sm d-flex align-items-center gap-2 px-3 py-2 rounded-3 border cursor-pointer ${
                        recommendation === "SELECT"
                          ? "btn-success text-white border-success"
                          : "btn-outline-secondary text-light"
                      }`}
                    >
                      <input
                        type="radio"
                        name="recommendation"
                        value="SELECT"
                        checked={recommendation === "SELECT"}
                        onChange={(e) => setRecommendation(e.target.value)}
                        className="d-none"
                        disabled={isSubmitted}
                      />
                      <i className="bi bi-check-circle-fill" />
                      <span>SELECT (Hire)</span>
                    </label>

                    <label
                      className={`btn btn-sm d-flex align-items-center gap-2 px-3 py-2 rounded-3 border cursor-pointer ${
                        recommendation === "FURTHER_ROUND"
                          ? "btn-primary text-white border-primary"
                          : "btn-outline-secondary text-light"
                      }`}
                    >
                      <input
                        type="radio"
                        name="recommendation"
                        value="FURTHER_ROUND"
                        checked={recommendation === "FURTHER_ROUND"}
                        onChange={(e) => setRecommendation(e.target.value)}
                        className="d-none"
                        disabled={isSubmitted}
                      />
                      <i className="bi bi-arrow-repeat" />
                      <span>FURTHER ROUND (Follow-up)</span>
                    </label>

                    <label
                      className={`btn btn-sm d-flex align-items-center gap-2 px-3 py-2 rounded-3 border cursor-pointer ${
                        recommendation === "REJECT"
                          ? "btn-danger text-white border-danger"
                          : "btn-outline-secondary text-light"
                      }`}
                    >
                      <input
                        type="radio"
                        name="recommendation"
                        value="REJECT"
                        checked={recommendation === "REJECT"}
                        onChange={(e) => setRecommendation(e.target.value)}
                        className="d-none"
                        disabled={isSubmitted}
                      />
                      <i className="bi bi-x-circle-fill" />
                      <span>REJECT (Do Not Hire)</span>
                    </label>
                  </div>
                </div>

                {/* Action Buttons */}
                {!isSubmitted && (
                  <div className="d-flex align-items-center justify-content-between pt-3 border-top border-secondary border-opacity-25">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary text-light px-3"
                      onClick={handleSaveDraft}
                      disabled={saving || submitting}
                    >
                      {saving ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-1" />
                          <span>Saving Draft...</span>
                        </>
                      ) : (
                        <>
                          <i className="bi bi-save me-1" />
                          <span>Save as Draft</span>
                        </>
                      )}
                    </button>

                    <button
                      type="submit"
                      className="btn btn-sm btn-primary px-4 fw-semibold shadow-sm"
                      disabled={saving || submitting}
                    >
                      {submitting ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-1" />
                          <span>Finalizing...</span>
                        </>
                      ) : (
                        <>
                          <i className="bi bi-send-check-fill me-1.5" />
                          <span>Submit Final Evaluation</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </div>

      {/* AI Coding Evaluation Modal */}
      <CodingEvaluationModal
        isOpen={showCodingEvalModal}
        onClose={() => setShowCodingEvalModal(false)}
        interviewId={interviewId}
      />
    </div>
  );
}
