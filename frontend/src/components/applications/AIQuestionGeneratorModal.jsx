import { useState, useEffect } from "react";
import { generateInterviewQuestions } from "../../services/interviewQuestionService";
import { useToast } from "../../context/ToastContext";

const INTERVIEW_TYPES = [
  { value: "MIXED", label: "Mixed / Comprehensive Round" },
  { value: "TECHNICAL", label: "Technical & Architecture" },
  { value: "CODING", label: "Live Coding & Algorithms" },
  { value: "SYSTEM_DESIGN", label: "System Design & Scalability" },
  { value: "BEHAVIORAL", label: "Behavioral & Leadership" },
  { value: "SITUATIONAL", label: "Situational & Scenario" },
  { value: "ROLE_SPECIFIC", label: "Role-Specific Domain Knowledge" },
];

const DIFFICULTY_LEVELS = [
  { value: "ALL", label: "Mixed / Balanced (All Levels)" },
  { value: "EASY", label: "Easy (Foundational)" },
  { value: "MEDIUM", label: "Medium (Standard)" },
  { value: "HARD", label: "Hard (Senior / Complex)" },
];

export default function AIQuestionGeneratorModal({
  isOpen,
  onClose,
  jobId,
  applicationId,
  candidateName = "Candidate",
  jobTitle = "Role",
}) {
  const { showToast } = useToast();

  const [interviewType, setInterviewType] = useState("MIXED");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [questionCount, setQuestionCount] = useState(5);
  const [customNotes, setCustomNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [questionSet, setQuestionSet] = useState(null);
  const [errorNotice, setErrorNotice] = useState("");

  useEffect(() => {
    if (isOpen) {
      setQuestionSet(null);
      setErrorNotice("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    if (!jobId) {
      showToast("Job reference is missing", "error");
      return;
    }

    try {
      setGenerating(true);
      setErrorNotice("");

      const payload = {
        jobId,
        applicationId: applicationId || null,
        title: `${jobTitle} - ${interviewType.replace(/_/g, " ")} for ${candidateName}`,
        interviewType,
        difficulty,
        categories: ["TECHNICAL", "BEHAVIORAL", "ROLE_SPECIFIC"],
        questionCount,
        customNotes: customNotes.trim(),
      };

      const res = await generateInterviewQuestions(payload);
      if (res.success && res.data) {
        setQuestionSet(res.data);
        showToast("Personalized interview questions generated!", "success");
      }
    } catch (err) {
      console.error("Failed to generate questions:", err);
      const msg =
        err.response?.data?.message ||
        "Failed to generate questions. Please verify your AI provider credentials in backend/.env.";
      setErrorNotice(msg);
      showToast(msg, "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyAll = () => {
    if (!questionSet?.questions?.length) return;
    const text = questionSet.questions
      .map(
        (q, idx) =>
          `Q${idx + 1} [${q.category} - ${q.difficulty}]: ${q.question}\n` +
          (q.expectedSkills?.length ? `Skills: ${q.expectedSkills.join(", ")}\n` : "") +
          (q.suggestedAnswerPoints?.length
            ? `Answer Key:\n - ${q.suggestedAnswerPoints.join("\n - ")}\n`
            : "") +
          (q.evaluationCriteria ? `Evaluation: ${q.evaluationCriteria}\n` : "")
      )
      .join("\n----------------------------------------\n\n");

    navigator.clipboard.writeText(`${questionSet.title}\n\n${text}`);
    showToast("Questions copied to clipboard!", "success");
  };

  const getDifficultyBadge = (diff) => {
    switch (diff?.toUpperCase()) {
      case "EASY":
        return { label: "Easy", color: "#4ade80", bg: "rgba(34, 197, 94, 0.15)", border: "rgba(34, 197, 94, 0.4)" };
      case "HARD":
        return { label: "Hard", color: "#f87171", bg: "rgba(239, 68, 68, 0.15)", border: "rgba(239, 68, 68, 0.4)" };
      default:
        return { label: "Medium", color: "#fbbf24", bg: "rgba(245, 158, 11, 0.15)", border: "rgba(245, 158, 11, 0.4)" };
    }
  };

  return (
    <div
      className="modal show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.75)", zIndex: 1270 }}
    >
      <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
        <div
          className="modal-content border-0 shadow-lg text-start"
          style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}
        >
          {/* Header */}
          <div className="modal-header border-secondary border-opacity-25 py-3">
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <i className="bi bi-patch-question-fill text-primary fs-5" />
                <h5 className="modal-title fw-bold text-white mb-0">AI Interview Question Generator</h5>
                <span className="badge bg-primary bg-opacity-25 text-primary border border-primary border-opacity-50 small">
                  Job & Resume Tailored
                </span>
              </div>
              <small className="text-secondary d-block mt-1">
                Candidate: <strong className="text-white">{candidateName}</strong> • Target Role:{" "}
                <strong className="text-light">{jobTitle}</strong>
              </small>
            </div>
            <div className="d-flex align-items-center gap-2">
              {questionSet && (
                <button
                  type="button"
                  className="btn btn-xs btn-outline-info d-flex align-items-center gap-1"
                  onClick={handleCopyAll}
                >
                  <i className="bi bi-clipboard" />
                  <span>Copy Questions</span>
                </button>
              )}
              <button type="button" className="btn-close btn-close-white" onClick={onClose} aria-label="Close" />
            </div>
          </div>

          {/* Body */}
          <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "75vh", overflowY: "auto" }}>
            {errorNotice && (
              <div className="alert alert-danger py-2.5 px-3 small mb-3 border-0 bg-danger bg-opacity-25 text-danger-emphasis">
                <i className="bi bi-exclamation-triangle-fill me-1 text-danger" />
                {errorNotice}
              </div>
            )}

            {!questionSet && !generating && (
              <div className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25 mb-4">
                <h6 className="fw-bold text-white mb-3 d-flex align-items-center gap-2">
                  <i className="bi bi-sliders text-primary" />
                  <span>Configure Generation Settings</span>
                </h6>
                <div className="row g-3">
                  <div className="col-12 col-md-4">
                    <label className="form-label small text-secondary">Interview Round Type</label>
                    <select
                      className="form-select form-select-sm bg-dark text-light border-secondary"
                      value={interviewType}
                      onChange={(e) => setInterviewType(e.target.value)}
                    >
                      {INTERVIEW_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label small text-secondary">Difficulty Level</label>
                    <select
                      className="form-select form-select-sm bg-dark text-light border-secondary"
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                    >
                      {DIFFICULTY_LEVELS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label small text-secondary">
                      Question Count: <strong className="text-white">{questionCount}</strong>
                    </label>
                    <input
                      type="range"
                      className="form-range"
                      min="3"
                      max="10"
                      value={questionCount}
                      onChange={(e) => setQuestionCount(parseInt(e.target.value, 10))}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small text-secondary">Custom Probing Focus (Optional)</label>
                    <input
                      type="text"
                      className="form-control form-control-sm bg-dark text-light border-secondary"
                      placeholder="e.g. Probe concurrency handling, AWS Lambda, and past production bug incidents"
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="text-end mt-3">
                  <button
                    type="button"
                    className="btn btn-primary px-4 py-2 fw-semibold d-inline-flex align-items-center gap-2"
                    onClick={handleGenerate}
                  >
                    <i className="bi bi-magic" />
                    <span>Generate Tailored Questions</span>
                  </button>
                </div>
              </div>
            )}

            {generating && (
              <div className="text-center py-5">
                <div className="spinner-border text-primary mb-3" style={{ width: "3rem", height: "3rem" }} />
                <h5 className="text-white fw-bold">Synthesizing Tailored Interview Questions</h5>
                <p className="text-secondary small max-w-md mx-auto">
                  Aligning with <strong className="text-light">{jobTitle}</strong> requirements and personalizing with candidate profile credentials...
                </p>
              </div>
            )}

            {questionSet && !generating && (
              <div className="d-flex flex-column gap-3">
                {/* Personalization Notice */}
                {questionSet.candidateSnapshot?.resumeAnalysisAvailable && (
                  <div
                    className="p-2.5 rounded border small d-flex align-items-center gap-2"
                    style={{ backgroundColor: "rgba(34, 197, 94, 0.12)", borderColor: "rgba(34, 197, 94, 0.35)", color: "#4ade80" }}
                  >
                    <i className="bi bi-stars fs-5" />
                    <div>
                      <strong>Resume-Personalized:</strong> Questions incorporate candidate&apos;s verified experience, past projects, and explore identified skill gaps.
                    </div>
                  </div>
                )}

                {/* Questions List */}
                <div className="d-flex flex-column gap-3">
                  {questionSet.questions?.map((q, idx) => {
                    const diffBadge = getDifficultyBadge(q.difficulty);

                    return (
                      <div key={idx} className="p-3.5 rounded-3 bg-dark border border-secondary border-opacity-25">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <div className="d-flex align-items-center gap-2">
                            <span className="badge bg-secondary rounded-pill px-2.5 py-1 fw-bold small">
                              #{idx + 1}
                            </span>
                            <span className="badge bg-primary bg-opacity-25 text-primary border border-primary border-opacity-50 small">
                              {q.category}
                            </span>
                            <span
                              className="badge small border"
                              style={{ backgroundColor: diffBadge.bg, color: diffBadge.color, borderColor: diffBadge.border }}
                            >
                              {diffBadge.label}
                            </span>
                          </div>
                          {q.context && (
                            <span className="text-secondary small fst-italic" style={{ fontSize: "11px" }}>
                              {q.context}
                            </span>
                          )}
                        </div>

                        <h6 className="fw-bold text-white mb-2" style={{ lineHeight: 1.5 }}>
                          {q.question}
                        </h6>

                        {q.expectedSkills?.length > 0 && (
                          <div className="d-flex flex-wrap gap-1 mb-2.5">
                            {q.expectedSkills.map((sk, sIdx) => (
                              <span key={sIdx} className="badge bg-dark bg-opacity-75 text-light border border-secondary border-opacity-25 small" style={{ fontSize: "11px" }}>
                                {sk}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="row g-2 small mt-1">
                          {q.suggestedAnswerPoints?.length > 0 && (
                            <div className="col-12 col-md-6">
                              <div className="p-2.5 rounded bg-dark bg-opacity-75 border border-secondary border-opacity-25 h-100">
                                <span className="fw-semibold text-info small d-block mb-1">
                                  <i className="bi bi-check2 text-success me-1" />
                                  Suggested Key Answer Points:
                                </span>
                                <ul className="mb-0 ps-3 text-light" style={{ fontSize: "11px" }}>
                                  {q.suggestedAnswerPoints.map((pt, pIdx) => (
                                    <li key={pIdx}>{pt}</li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          )}

                          {q.evaluationCriteria && (
                            <div className="col-12 col-md-6">
                              <div className="p-2.5 rounded bg-dark bg-opacity-75 border border-secondary border-opacity-25 h-100">
                                <span className="fw-semibold text-info small d-block mb-1">
                                  <i className="bi bi-flag text-warning me-1" />
                                  Evaluation Rubric:
                                </span>
                                <p className="mb-0 text-light" style={{ fontSize: "11px", lineHeight: 1.5 }}>
                                  {q.evaluationCriteria}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top border-secondary border-opacity-25">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setQuestionSet(null)}
                  >
                    <i className="bi bi-arrow-left me-1" />
                    Configure New Set
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={onClose}
                  >
                    Done / Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
