import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { getJobs } from "../../services/jobService";
import { getApplications } from "../../services/applicationManagementService";
import {
  generateInterviewQuestions,
  getInterviewQuestionSets,
  getInterviewQuestionSetById,
  updateInterviewQuestionSet,
  deleteInterviewQuestionSet,
  regenerateInterviewQuestionSet,
} from "../../services/interviewQuestionService";
import { useToast } from "../../context/ToastContext";

const INTERVIEW_TYPES = [
  { value: "MIXED", label: "Mixed / Comprehensive Round" },
  { value: "TECHNICAL", label: "Technical & Architecture" },
  { value: "CODING", label: "Live Coding & Algorithms" },
  { value: "SYSTEM_DESIGN", label: "System Design & Scalability" },
  { value: "BEHAVIORAL", label: "Behavioral & Leadership" },
  { value: "SITUATIONAL", label: "Situational & Scenario" },
  { value: "ROLE_SPECIFIC", label: "Role-Specific Domain Knowledge" },
  { value: "HR", label: "HR & Culture Alignment" },
];

const DIFFICULTY_LEVELS = [
  { value: "ALL", label: "Mixed / Balanced (All Levels)" },
  { value: "EASY", label: "Easy (Entry / Foundational)" },
  { value: "MEDIUM", label: "Medium (Mid-Level / Standard)" },
  { value: "HARD", label: "Hard (Senior / Complex)" },
];

const CATEGORY_OPTIONS = [
  { value: "TECHNICAL", label: "Technical" },
  { value: "CODING", label: "Coding / Problem Solving" },
  { value: "BEHAVIORAL", label: "Behavioral" },
  { value: "SITUATIONAL", label: "Situational" },
  { value: "ROLE_SPECIFIC", label: "Role-Specific" },
];

export default function AIQuestionGenerator() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Navigation tab: "generator" | "history"
  const [activeTab, setActiveTab] = useState("generator");

  // Jobs & Applications options
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [applications, setApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(false);

  // Form State
  const [selectedJobId, setSelectedJobId] = useState("");
  const [selectedAppId, setSelectedAppId] = useState("");
  const [title, setTitle] = useState("");
  const [interviewType, setInterviewType] = useState("MIXED");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [selectedCategories, setSelectedCategories] = useState([
    "TECHNICAL",
    "BEHAVIORAL",
    "ROLE_SPECIFIC",
  ]);
  const [questionCount, setQuestionCount] = useState(5);
  const [customNotes, setCustomNotes] = useState("");

  // Generation & Display State
  const [generating, setGenerating] = useState(false);
  const [activeQuestionSet, setActiveQuestionSet] = useState(null);
  const [errorNotice, setErrorNotice] = useState("");

  // History / Saved Sets State
  const [savedSets, setSavedSets] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyJobFilter, setHistoryJobFilter] = useState("ALL");
  const [historyTypeFilter, setHistoryTypeFilter] = useState("ALL");
  const [historyPagination, setHistoryPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  // Edit Question Modal State
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [editIndex, setEditIndex] = useState(-1);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [newQuestionData, setNewQuestionData] = useState({
    question: "",
    category: "TECHNICAL",
    difficulty: "MEDIUM",
    expectedSkills: "",
    suggestedAnswerPoints: "",
    evaluationCriteria: "",
    context: "",
  });

  // Load Company Jobs
  useEffect(() => {
    const fetchJobs = async () => {
      try {
        setLoadingJobs(true);
        const res = await getJobs({ limit: 100 });
        const jobsList = Array.isArray(res?.jobs)
          ? res.jobs
          : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.jobs)
          ? res.data.jobs
          : [];

        if (res?.success || jobsList.length > 0) {
          setJobs(jobsList);
          // Auto-select job from URL query params if present
          const urlJobId = searchParams.get("jobId");
          if (urlJobId && jobsList.some((j) => j._id === urlJobId)) {
            setSelectedJobId(urlJobId);
          }
        }
      } catch (err) {
        console.error("Failed to load jobs:", err);
      } finally {
        setLoadingJobs(false);
      }
    };
    fetchJobs();
  }, [searchParams]);

  // Load Applications when Job is selected
  useEffect(() => {
    if (!selectedJobId) {
      setApplications([]);
      setSelectedAppId("");
      return;
    }

    const fetchApplications = async () => {
      try {
        setLoadingApps(true);
        const res = await getApplications({ jobId: selectedJobId, limit: 100 });
        const appsList = Array.isArray(res?.data?.applications)
          ? res.data.applications
          : Array.isArray(res?.applications)
          ? res.applications
          : Array.isArray(res?.data)
          ? res.data
          : [];

        if (res?.success || appsList.length > 0) {
          setApplications(appsList);
          const urlAppId = searchParams.get("applicationId");
          if (urlAppId && appsList.some((a) => a._id === urlAppId)) {
            setSelectedAppId(urlAppId);
          }
        }
      } catch (err) {
        console.error("Failed to load applications for job:", err);
      } finally {
        setLoadingApps(false);
      }
    };

    fetchApplications();

    // Auto set default title if empty
    const selectedJob = jobs.find((j) => j._id === selectedJobId);
    if (selectedJob && !title) {
      setTitle(`${selectedJob.title} - ${interviewType.replace(/_/g, " ")} Round`);
    }
  }, [selectedJobId, jobs, interviewType, searchParams, title]);

  // Fetch Saved Question Sets History
  const fetchSavedQuestionSets = useCallback(async (page = 1) => {
    try {
      setLoadingSaved(true);
      const params = {
        page,
        limit: 10,
        search: historySearch,
      };
      if (historyJobFilter !== "ALL") params.jobId = historyJobFilter;
      if (historyTypeFilter !== "ALL") params.interviewType = historyTypeFilter;

      const res = await getInterviewQuestionSets(params);
      if (res.success && res.data) {
        setSavedSets(res.data.questionSets || []);
        setHistoryPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
      }
    } catch (err) {
      console.error("Failed to fetch saved question sets:", err);
    } finally {
      setLoadingSaved(false);
    }
  }, [historySearch, historyJobFilter, historyTypeFilter]);

  useEffect(() => {
    if (activeTab === "history") {
      fetchSavedQuestionSets(1);
    }
  }, [activeTab, fetchSavedQuestionSets]);

  // Handle Category Checkbox Toggle
  const handleToggleCategory = (catValue) => {
    setSelectedCategories((prev) =>
      prev.includes(catValue)
        ? prev.length > 1
          ? prev.filter((c) => c !== catValue)
          : prev
        : [...prev, catValue]
    );
  };

  // Handle Question Generation
  const handleGenerateQuestions = async () => {
    if (!selectedJobId) {
      showToast("Please select a target job posting", "warning");
      return;
    }

    try {
      setGenerating(true);
      setErrorNotice("");

      const payload = {
        jobId: selectedJobId,
        applicationId: selectedAppId || null,
        title: title.trim(),
        interviewType,
        difficulty,
        categories: selectedCategories,
        questionCount,
        customNotes: customNotes.trim(),
      };

      const res = await generateInterviewQuestions(payload);
      if (res.success && res.data) {
        setActiveQuestionSet(res.data);
        showToast("Interview questions generated successfully!", "success");
      }
    } catch (err) {
      console.error("Question generation failed:", err);
      const msg =
        err.response?.data?.message ||
        "Failed to generate interview questions. Please verify your AI provider credentials.";
      setErrorNotice(msg);
      showToast(msg, "error");
    } finally {
      setGenerating(false);
    }
  };

  // Handle Regenerate Question Set
  const handleRegenerateSet = async () => {
    if (!activeQuestionSet?._id) return;
    try {
      setGenerating(true);
      setErrorNotice("");
      const res = await regenerateInterviewQuestionSet(activeQuestionSet._id, {
        interviewType,
        difficulty,
        categories: selectedCategories,
        questionCount,
        customNotes: customNotes.trim(),
      });
      if (res.success && res.data) {
        setActiveQuestionSet(res.data);
        showToast("Questions regenerated with fresh variations!", "success");
      }
    } catch (err) {
      console.error("Regeneration failed:", err);
      showToast(err.response?.data?.message || "Failed to regenerate questions", "error");
    } finally {
      setGenerating(false);
    }
  };

  // Handle Delete Question Set
  const handleDeleteSet = async (idToDelete) => {
    const id = idToDelete || activeQuestionSet?._id;
    if (!id) return;

    if (!window.confirm("Are you sure you want to delete this question set?")) {
      return;
    }

    try {
      const res = await deleteInterviewQuestionSet(id);
      if (res.success) {
        showToast("Question set deleted successfully", "success");
        if (activeQuestionSet?._id === id) {
          setActiveQuestionSet(null);
        }
        if (activeTab === "history") {
          fetchSavedQuestionSets(historyPagination.page);
        }
      }
    } catch (err) {
      console.error("Delete failed:", err);
      showToast(err.response?.data?.message || "Failed to delete question set", "error");
    }
  };

  // Copy All Questions to Clipboard
  const handleCopyAllQuestions = () => {
    if (!activeQuestionSet?.questions?.length) return;

    const formatted = activeQuestionSet.questions
      .map(
        (q, idx) =>
          `Q${idx + 1} [${q.category} - ${q.difficulty}]: ${q.question}\n` +
          (q.expectedSkills?.length ? `Skills Assessed: ${q.expectedSkills.join(", ")}\n` : "") +
          (q.suggestedAnswerPoints?.length
            ? `Suggested Answer Points:\n - ${q.suggestedAnswerPoints.join("\n - ")}\n`
            : "") +
          (q.evaluationCriteria ? `Evaluation Rubric: ${q.evaluationCriteria}\n` : "")
      )
      .join("\n----------------------------------------\n\n");

    navigator.clipboard.writeText(
      `${activeQuestionSet.title}\nJob: ${activeQuestionSet.jobSnapshot?.title || ""}\n\n${formatted}`
    );
    showToast("All questions and rubrics copied to clipboard!", "success");
  };

  // Save Inline Edit for Question
  const handleSaveQuestionEdit = async () => {
    if (!activeQuestionSet || editIndex < 0 || !editingQuestion) return;

    const updatedQuestions = [...activeQuestionSet.questions];
    updatedQuestions[editIndex] = {
      ...updatedQuestions[editIndex],
      question: editingQuestion.question,
      category: editingQuestion.category,
      difficulty: editingQuestion.difficulty,
      evaluationCriteria: editingQuestion.evaluationCriteria,
      expectedSkills: Array.isArray(editingQuestion.expectedSkills)
        ? editingQuestion.expectedSkills
        : String(editingQuestion.expectedSkills || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
      suggestedAnswerPoints: Array.isArray(editingQuestion.suggestedAnswerPoints)
        ? editingQuestion.suggestedAnswerPoints
        : String(editingQuestion.suggestedAnswerPoints || "")
            .split("\n")
            .map((p) => p.trim())
            .filter(Boolean),
    };

    try {
      const res = await updateInterviewQuestionSet(activeQuestionSet._id, {
        questions: updatedQuestions,
      });
      if (res.success && res.data) {
        setActiveQuestionSet(res.data);
        showToast("Question updated successfully", "success");
        setShowEditModal(false);
      }
    } catch (err) {
      console.error("Failed to update question:", err);
      showToast("Failed to update question", "error");
    }
  };

  // Delete Individual Question from Set
  const handleDeleteQuestionFromSet = async (qIndex) => {
    if (!activeQuestionSet || activeQuestionSet.questions.length <= 1) {
      showToast("Question set must contain at least one question", "warning");
      return;
    }

    const updatedQuestions = activeQuestionSet.questions.filter((_, idx) => idx !== qIndex);

    try {
      const res = await updateInterviewQuestionSet(activeQuestionSet._id, {
        questions: updatedQuestions,
      });
      if (res.success && res.data) {
        setActiveQuestionSet(res.data);
        showToast("Question removed from set", "success");
      }
    } catch (err) {
      console.error("Failed to remove question:", err);
      showToast("Failed to remove question", "error");
    }
  };

  // Add Custom Question to Set
  const handleAddCustomQuestion = async () => {
    if (!activeQuestionSet || !newQuestionData.question.trim()) {
      showToast("Please enter question text", "warning");
      return;
    }

    const newQ = {
      questionId: `custom-${Date.now()}`,
      question: newQuestionData.question.trim(),
      category: newQuestionData.category,
      difficulty: newQuestionData.difficulty,
      expectedSkills: String(newQuestionData.expectedSkills || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      suggestedAnswerPoints: String(newQuestionData.suggestedAnswerPoints || "")
        .split("\n")
        .map((p) => p.trim())
        .filter(Boolean),
      evaluationCriteria: newQuestionData.evaluationCriteria.trim(),
      context: newQuestionData.context.trim() || "Custom Recruiter Question",
      order: activeQuestionSet.questions.length + 1,
    };

    const updatedQuestions = [...activeQuestionSet.questions, newQ];

    try {
      const res = await updateInterviewQuestionSet(activeQuestionSet._id, {
        questions: updatedQuestions,
      });
      if (res.success && res.data) {
        setActiveQuestionSet(res.data);
        showToast("Custom question added to set", "success");
        setShowAddQuestionModal(false);
        setNewQuestionData({
          question: "",
          category: "TECHNICAL",
          difficulty: "MEDIUM",
          expectedSkills: "",
          suggestedAnswerPoints: "",
          evaluationCriteria: "",
          context: "",
        });
      }
    } catch (err) {
      console.error("Failed to add question:", err);
      showToast("Failed to add custom question", "error");
    }
  };

  // Helper Badge Color
  const getCategoryBadgeClass = (category) => {
    switch (category) {
      case "TECHNICAL":
        return "bg-primary-subtle text-primary border border-primary-subtle";
      case "CODING":
        return "bg-info-subtle text-info border border-info-subtle";
      case "BEHAVIORAL":
        return "bg-warning-subtle text-warning border border-warning-subtle";
      case "SITUATIONAL":
        return "bg-secondary-subtle text-light border border-secondary-subtle";
      case "ROLE_SPECIFIC":
        return "bg-success-subtle text-success border border-success-subtle";
      default:
        return "bg-dark text-light border border-secondary";
    }
  };

  const getDifficultyBadge = (diff) => {
    switch (diff?.toUpperCase()) {
      case "EASY":
        return { label: "Easy", color: "#4ade80", bg: "rgba(34, 197, 94, 0.15)", border: "rgba(34, 197, 94, 0.4)" };
      case "HARD":
        return { label: "Hard", color: "#f87171", bg: "rgba(239, 68, 68, 0.15)", border: "rgba(239, 68, 68, 0.4)" };
      case "MEDIUM":
      default:
        return { label: "Medium", color: "#fbbf24", bg: "rgba(245, 158, 11, 0.15)", border: "rgba(245, 158, 11, 0.4)" };
    }
  };

  return (
    <div className="container-fluid px-3 px-md-4 py-3">
      {/* Page Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 pb-3 border-bottom">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <div
              className="rounded-3 d-flex align-items-center justify-content-center text-white"
              style={{ width: 38, height: 38, background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}
            >
              <i className="bi bi-patch-question-fill fs-5" />
            </div>
            <h4 className="fw-bold mb-0 text-dark">AI Interview Question Generator</h4>
            <span
              className="badge border small ms-1"
              style={{
                backgroundColor: "rgba(99, 102, 241, 0.12)",
                color: "#4f46e5",
                borderColor: "rgba(99, 102, 241, 0.3)",
              }}
            >
              <i className="bi bi-stars me-1" />
              AI Powered
            </span>
          </div>
          <p className="text-muted small mb-0">
            Generate role-tailored, skill-aligned, and candidate-personalized interview questions with suggested answers and scoring rubrics.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className={`btn btn-sm ${
              activeTab === "generator" ? "btn-primary" : "btn-outline-secondary"
            } d-flex align-items-center gap-1.5`}
            onClick={() => setActiveTab("generator")}
          >
            <i className="bi bi-cpu" />
            <span>Generator Workspace</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              activeTab === "history" ? "btn-primary" : "btn-outline-secondary"
            } d-flex align-items-center gap-1.5`}
            onClick={() => setActiveTab("history")}
          >
            <i className="bi bi-collection" />
            <span>Saved Question Sets</span>
          </button>
        </div>
      </div>

      {/* Global Error Notice Banner */}
      {errorNotice && (
        <div className="alert alert-danger py-2.5 px-3 small mb-4 d-flex align-items-start gap-2 border-0 bg-danger bg-opacity-10 text-danger">
          <i className="bi bi-exclamation-triangle-fill fs-5 mt-0.5" />
          <div className="flex-grow-1">
            <strong>Question Generation Notice:</strong> {errorNotice}
          </div>
          <button
            type="button"
            className="btn-close btn-sm"
            onClick={() => setErrorNotice("")}
            aria-label="Close"
          />
        </div>
      )}

      {/* TAB 1: GENERATOR WORKSPACE */}
      {activeTab === "generator" && (
        <div className="row g-4">
          {/* Left Column: Generator Form Controls */}
          <div className="col-12 col-lg-5 col-xl-4">
            <div className="card border shadow-sm rounded-3">
              <div className="card-header bg-white border-bottom py-3">
                <h6 className="fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-sliders text-primary" />
                  <span>Question Configuration</span>
                </h6>
              </div>
              <div className="card-body p-3 p-md-3.5">
                {/* 1. Select Job */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary d-flex justify-content-between">
                    <span>Target Job Posting *</span>
                    {loadingJobs && <span className="spinner-border spinner-border-sm text-primary" />}
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={selectedJobId}
                    onChange={(e) => {
                      setSelectedJobId(e.target.value);
                      setSelectedAppId("");
                    }}
                    disabled={generating || loadingJobs}
                  >
                    <option value="">
                      {loadingJobs
                        ? "Loading job postings..."
                        : jobs.length === 0
                        ? "-- No Job Postings Available --"
                        : "-- Select Target Job Posting --"}
                    </option>
                    {jobs.map((job) => (
                      <option key={job._id} value={job._id}>
                        {job.title} {job.department ? `(${job.department})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Candidate / Application (Optional Personalization) */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary d-flex justify-content-between">
                    <span>Personalize for Candidate (Optional)</span>
                    {loadingApps && <span className="spinner-border spinner-border-sm text-primary" />}
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={selectedAppId}
                    onChange={(e) => setSelectedAppId(e.target.value)}
                    disabled={!selectedJobId || generating}
                  >
                    <option value="">General Job Questions (No Candidate Linked)</option>
                    {applications.map((app) => {
                      const candidate = app.candidateId;
                      const name = `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() || "Candidate";
                      return (
                        <option key={app._id} value={app._id}>
                          {name} ({app.applicationStatus}) {app.resume?.url ? "• Resume on File" : ""}
                        </option>
                      );
                    })}
                  </select>
                  <span className="form-text text-muted" style={{ fontSize: "11px" }}>
                    Select a candidate to tailor questions around their actual resume skills and past projects.
                  </span>
                </div>

                {/* 3. Question Set Title */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary">Question Set Title</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. Senior Full Stack - Architecture Round"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={generating}
                  />
                </div>

                {/* 4. Interview Type */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary">Interview Round Type</label>
                  <select
                    className="form-select form-select-sm"
                    value={interviewType}
                    onChange={(e) => setInterviewType(e.target.value)}
                    disabled={generating}
                  >
                    {INTERVIEW_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 5. Target Difficulty */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary">Difficulty Level</label>
                  <select
                    className="form-select form-select-sm"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    disabled={generating}
                  >
                    {DIFFICULTY_LEVELS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 6. Question Categories */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary d-block mb-1.5">
                    Include Question Categories
                  </label>
                  <div className="d-flex flex-wrap gap-1.5">
                    {CATEGORY_OPTIONS.map((cat) => {
                      const isSelected = selectedCategories.includes(cat.value);
                      return (
                        <button
                          key={cat.value}
                          type="button"
                          className={`btn btn-xs rounded-pill px-2.5 py-1 ${
                            isSelected ? "btn-primary text-white" : "btn-outline-secondary"
                          }`}
                          onClick={() => handleToggleCategory(cat.value)}
                          disabled={generating}
                          style={{ fontSize: "11px" }}
                        >
                          {isSelected && <i className="bi bi-check me-1" />}
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 7. Question Count */}
                <div className="mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label className="form-label small fw-semibold text-secondary mb-0">Question Count</label>
                    <span className="badge bg-primary rounded-pill px-2">{questionCount} Questions</span>
                  </div>
                  <input
                    type="range"
                    className="form-range"
                    min="3"
                    max="15"
                    step="1"
                    value={questionCount}
                    onChange={(e) => setQuestionCount(parseInt(e.target.value, 10))}
                    disabled={generating}
                  />
                  <div className="d-flex justify-content-between text-muted" style={{ fontSize: "10px" }}>
                    <span>3 Min</span>
                    <span>5 Default</span>
                    <span>10 Deep</span>
                    <span>15 Max</span>
                  </div>
                </div>

                {/* 8. Custom Focus Notes */}
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary">
                    Custom Focus / Probing Notes (Optional)
                  </label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="2"
                    placeholder="e.g. Focus on microservices scaling, database sharding, and conflict resolution."
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    disabled={generating}
                  />
                </div>

                {/* Submit Action */}
                <button
                  type="button"
                  className="btn btn-primary w-100 py-2 fw-semibold d-flex align-items-center justify-content-center gap-2 shadow-sm"
                  onClick={handleGenerateQuestions}
                  disabled={generating || !selectedJobId}
                >
                  {generating ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" />
                      <span>Generating with AI...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-magic" />
                      <span>Generate Interview Questions</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Generated Question Set View */}
          <div className="col-12 col-lg-7 col-xl-8">
            {generating ? (
              /* Loading State */
              <div className="card border shadow-sm p-5 text-center bg-white rounded-3">
                <div className="spinner-border text-primary mx-auto mb-3" style={{ width: "3rem", height: "3rem" }} />
                <h5 className="fw-bold text-dark">Synthesizing Role-Aligned Interview Questions</h5>
                <p className="text-muted small max-w-md mx-auto mb-3" style={{ maxWidth: 450 }}>
                  Analyzing job responsibilities, skills matrix, and candidate profile to construct targeted questions, expected answer points, and evaluation rubrics...
                </p>
                <div className="d-flex justify-content-center gap-3 text-secondary small">
                  <span>
                    <i className="bi bi-check2 text-success me-1" />
                    Requirement Mapping
                  </span>
                  <span>
                    <i className="bi bi-check2 text-success me-1" />
                    Profile Personalization
                  </span>
                  <span>
                    <i className="bi bi-arrow-repeat spin text-primary me-1" />
                    Rubric Generation
                  </span>
                </div>
              </div>
            ) : activeQuestionSet ? (
              /* Active Question Set Display */
              <div className="d-flex flex-column gap-3">
                {/* Header Summary Card */}
                <div className="card border shadow-sm rounded-3">
                  <div className="card-body p-3.5">
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle fw-semibold">
                          {activeQuestionSet.interviewType}
                        </span>
                        {(() => {
                          const diff = getDifficultyBadge(activeQuestionSet.difficulty);
                          return (
                            <span
                              className="badge small border"
                              style={{ backgroundColor: diff.bg, color: diff.color, borderColor: diff.border }}
                            >
                              {diff.label} Difficulty
                            </span>
                          );
                        })()}
                        <span className="badge bg-light text-secondary border small">
                          {activeQuestionSet.questions?.length || 0} Questions
                        </span>
                        {activeQuestionSet.generationVersion > 1 && (
                          <span className="badge bg-secondary-subtle text-secondary small">
                            v{activeQuestionSet.generationVersion}
                          </span>
                        )}
                      </div>

                      {/* Header Actions */}
                      <div className="d-flex align-items-center gap-1.5">
                        <button
                          type="button"
                          className="btn btn-xs btn-outline-secondary d-flex align-items-center gap-1"
                          onClick={handleCopyAllQuestions}
                          title="Copy all questions and rubrics to clipboard"
                        >
                          <i className="bi bi-clipboard" />
                          <span>Copy All</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-outline-primary d-flex align-items-center gap-1"
                          onClick={() => setShowAddQuestionModal(true)}
                          title="Add a custom question to this set"
                        >
                          <i className="bi bi-plus-lg" />
                          <span>Add Question</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-outline-info d-flex align-items-center gap-1"
                          onClick={handleRegenerateSet}
                          disabled={generating}
                          title="Regenerate question variations with AI"
                        >
                          <i className="bi bi-arrow-clockwise" />
                          <span>Regenerate</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-outline-danger d-flex align-items-center gap-1"
                          onClick={() => handleDeleteSet(activeQuestionSet._id)}
                          title="Delete this question set"
                        >
                          <i className="bi bi-trash" />
                        </button>
                      </div>
                    </div>

                    <h5 className="fw-bold text-dark mb-1">{activeQuestionSet.title}</h5>

                    <div className="d-flex flex-wrap gap-2 text-secondary small mb-2">
                      <span>
                        <i className="bi bi-briefcase me-1 text-muted" />
                        Target Job: <strong>{activeQuestionSet.jobSnapshot?.title || "Role"}</strong>
                      </span>
                      {activeQuestionSet.candidateSnapshot?.name && (
                        <span>
                          • <i className="bi bi-person me-1 text-muted" />
                          Candidate: <strong>{activeQuestionSet.candidateSnapshot.name}</strong>
                        </span>
                      )}
                      <span>
                        • <i className="bi bi-clock me-1 text-muted" />
                        Generated: {new Date(activeQuestionSet.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    {/* Candidate Personalization Banner */}
                    {activeQuestionSet.candidateSnapshot?.resumeAnalysisAvailable && (
                      <div
                        className="p-2.5 rounded border small d-flex align-items-center gap-2 mb-1"
                        style={{ backgroundColor: "rgba(34, 197, 94, 0.08)", borderColor: "rgba(34, 197, 94, 0.3)", color: "#166534" }}
                      >
                        <i className="bi bi-stars text-success fs-5" />
                        <div>
                          <strong>Personalized Candidate Assessment:</strong> Questions grounded in{" "}
                          <strong>{activeQuestionSet.candidateSnapshot.name}</strong>&apos;s verified resume experience, demonstrated stack, and identified skill gaps.
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Questions List */}
                <div className="d-flex flex-column gap-3">
                  {activeQuestionSet.questions?.map((q, idx) => {
                    const diffBadge = getDifficultyBadge(q.difficulty);

                    return (
                      <div key={q.questionId || idx} className="card border shadow-sm rounded-3">
                        <div className="card-body p-3.5">
                          {/* Card Top Meta */}
                          <div className="d-flex align-items-center justify-content-between mb-2 flex-wrap gap-2">
                            <div className="d-flex align-items-center gap-2">
                              <span className="badge bg-dark text-white rounded-pill px-2.5 py-1 fw-bold small">
                                #{idx + 1}
                              </span>
                              <span className={`badge small ${getCategoryBadgeClass(q.category)}`}>
                                {q.category}
                              </span>
                              <span
                                className="badge small border"
                                style={{ backgroundColor: diffBadge.bg, color: diffBadge.color, borderColor: diffBadge.border }}
                              >
                                {diffBadge.label}
                              </span>
                            </div>

                            <div className="d-flex align-items-center gap-1">
                              <button
                                type="button"
                                className="btn btn-xs btn-outline-secondary"
                                onClick={() => {
                                  navigator.clipboard.writeText(q.question);
                                  showToast("Question text copied!", "success");
                                }}
                                title="Copy Question"
                              >
                                <i className="bi bi-clipboard" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-xs btn-outline-primary"
                                onClick={() => {
                                  setEditingQuestion({ ...q });
                                  setEditIndex(idx);
                                  setShowEditModal(true);
                                }}
                                title="Edit Question"
                              >
                                <i className="bi bi-pencil" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-xs btn-outline-danger"
                                onClick={() => handleDeleteQuestionFromSet(idx)}
                                title="Delete Question"
                              >
                                <i className="bi bi-trash" />
                              </button>
                            </div>
                          </div>

                          {/* Question Text */}
                          <h6 className="fw-bold text-dark mb-2" style={{ lineHeight: 1.5, fontSize: "15px" }}>
                            {q.question}
                          </h6>

                          {/* Context / Alignment Note */}
                          {q.context && (
                            <p className="text-muted small mb-2.5 fst-italic" style={{ fontSize: "12px" }}>
                              <i className="bi bi-info-circle me-1" />
                              Context: {q.context}
                            </p>
                          )}

                          {/* Expected Skills */}
                          {q.expectedSkills?.length > 0 && (
                            <div className="d-flex flex-wrap align-items-center gap-1.5 mb-2.5">
                              <span className="text-secondary small fw-semibold" style={{ fontSize: "11px" }}>
                                Assesses:
                              </span>
                              {q.expectedSkills.map((sk, sIdx) => (
                                <span key={sIdx} className="badge bg-light text-dark border small">
                                  {sk}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Accordion / Content: Suggested Answer Points & Evaluation Rubric */}
                          <div className="row g-2 mt-1">
                            {/* Suggested Answer Points */}
                            {q.suggestedAnswerPoints?.length > 0 && (
                              <div className="col-12 col-md-6">
                                <div className="p-2.5 rounded bg-light border h-100">
                                  <span className="fw-semibold text-secondary small d-flex align-items-center gap-1 mb-1.5">
                                    <i className="bi bi-check2-circle text-success" />
                                    <span>Key Concepts Strong Candidate Should State:</span>
                                  </span>
                                  <ul className="mb-0 ps-3 small text-secondary" style={{ fontSize: "12px" }}>
                                    {q.suggestedAnswerPoints.map((pt, pIdx) => (
                                      <li key={pIdx} className="mb-1">
                                        {pt}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            )}

                            {/* Evaluation Criteria */}
                            {q.evaluationCriteria && (
                              <div className="col-12 col-md-6">
                                <div className="p-2.5 rounded bg-light border h-100">
                                  <span className="fw-semibold text-secondary small d-flex align-items-center gap-1 mb-1.5">
                                    <i className="bi bi-flag text-primary" />
                                    <span>Interviewer Evaluation Rubric:</span>
                                  </span>
                                  <p className="mb-0 small text-secondary" style={{ fontSize: "12px", lineHeight: 1.5 }}>
                                    {q.evaluationCriteria}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Empty Initial State */
              <div className="card border shadow-sm p-5 text-center bg-white rounded-3">
                <div
                  className="rounded-circle bg-primary bg-opacity-10 text-primary d-inline-flex align-items-center justify-content-center mx-auto mb-3"
                  style={{ width: 64, height: 64 }}
                >
                  <i className="bi bi-patch-question fs-2" />
                </div>
                <h5 className="fw-bold text-dark">AI Interview Question Generation Ready</h5>
                <p className="text-muted small max-w-md mx-auto mb-4" style={{ maxWidth: 480 }}>
                  Select a job posting and interview round type on the left to synthesize targeted technical, coding, behavioral, and situational questions.
                </p>

                <div className="row g-3 max-w-md mx-auto text-start" style={{ maxWidth: 520 }}>
                  <div className="col-12 col-sm-6">
                    <div className="p-2.5 rounded border bg-light small">
                      <strong className="d-block text-dark mb-1">
                        <i className="bi bi-bullseye text-primary me-1" />
                        Job-Aligned Rubrics
                      </strong>
                      <span className="text-muted">Questions mapped directly to job responsibilities and required skills.</span>
                    </div>
                  </div>
                  <div className="col-12 col-sm-6">
                    <div className="p-2.5 rounded border bg-light small">
                      <strong className="d-block text-dark mb-1">
                        <i className="bi bi-person-check text-success me-1" />
                        Candidate Personalized
                      </strong>
                      <span className="text-muted">Probes actual projects and explores gaps identified during resume analysis.</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SAVED QUESTION SETS HISTORY */}
      {activeTab === "history" && (
        <div className="card border shadow-sm rounded-3">
          <div className="card-header bg-white border-bottom p-3">
            <div className="row g-2 align-items-center">
              <div className="col-12 col-md-4">
                <div className="input-group input-group-sm">
                  <span className="input-group-text bg-light border-end-0">
                    <i className="bi bi-search text-muted" />
                  </span>
                  <input
                    type="text"
                    className="form-control border-start-0"
                    placeholder="Search by title, role, or question..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="col-6 col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={historyJobFilter}
                  onChange={(e) => setHistoryJobFilter(e.target.value)}
                >
                  <option value="ALL">All Jobs</option>
                  {jobs.map((j) => (
                    <option key={j._id} value={j._id}>
                      {j.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={historyTypeFilter}
                  onChange={(e) => setHistoryTypeFilter(e.target.value)}
                >
                  <option value="ALL">All Round Types</option>
                  {INTERVIEW_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-12 col-md-2 text-md-end">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary w-100"
                  onClick={() => fetchSavedQuestionSets(1)}
                  disabled={loadingSaved}
                >
                  <i className="bi bi-arrow-repeat me-1" />
                  Refresh
                </button>
              </div>
            </div>
          </div>

          <div className="card-body p-0">
            {loadingSaved ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary mb-2" role="status" />
                <p className="text-muted small">Loading saved question sets...</p>
              </div>
            ) : savedSets.length === 0 ? (
              <div className="text-center py-5">
                <i className="bi bi-inbox text-muted fs-1 d-block mb-2" />
                <h6 className="text-dark fw-bold">No Question Sets Found</h6>
                <p className="text-muted small">
                  Generate your first interview question set using the Generator Workspace.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setActiveTab("generator")}
                >
                  Go to Generator Workspace
                </button>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light small text-secondary">
                    <tr>
                      <th className="ps-3">Title & Target Role</th>
                      <th>Round Type</th>
                      <th>Difficulty</th>
                      <th>Candidate</th>
                      <th>Questions</th>
                      <th>Created</th>
                      <th className="text-end pe-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="small">
                    {savedSets.map((set) => {
                      const diffBadge = getDifficultyBadge(set.difficulty);
                      return (
                        <tr key={set._id}>
                          <td className="ps-3">
                            <strong className="d-block text-dark">{set.title}</strong>
                            <span className="text-muted" style={{ fontSize: "11px" }}>
                              {set.jobSnapshot?.title || "Role"} • {set.jobSnapshot?.department || "General"}
                            </span>
                          </td>
                          <td>
                            <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                              {set.interviewType}
                            </span>
                          </td>
                          <td>
                            <span
                              className="badge small border"
                              style={{
                                backgroundColor: diffBadge.bg,
                                color: diffBadge.color,
                                borderColor: diffBadge.border,
                              }}
                            >
                              {diffBadge.label}
                            </span>
                          </td>
                          <td>
                            {set.candidateSnapshot?.name ? (
                              <span className="d-inline-flex align-items-center gap-1 text-dark">
                                <i className="bi bi-person-fill text-muted" />
                                {set.candidateSnapshot.name}
                              </span>
                            ) : (
                              <span className="text-muted">General</span>
                            )}
                          </td>
                          <td>
                            <span className="badge bg-light text-dark border">
                              {set.questions?.length || 0} Qs
                            </span>
                          </td>
                          <td className="text-muted" style={{ fontSize: "11px" }}>
                            {new Date(set.createdAt).toLocaleDateString()}
                          </td>
                          <td className="text-end pe-3">
                            <div className="d-inline-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-xs btn-outline-primary"
                                onClick={() => {
                                  setActiveQuestionSet(set);
                                  setSelectedJobId(set.jobId?._id || set.jobId);
                                  setSelectedAppId(set.applicationId?._id || set.applicationId || "");
                                  setTitle(set.title);
                                  setInterviewType(set.interviewType);
                                  setDifficulty(set.difficulty);
                                  setActiveTab("generator");
                                }}
                                title="Open in Generator"
                              >
                                <i className="bi bi-eye" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-xs btn-outline-danger"
                                onClick={() => handleDeleteSet(set._id)}
                                title="Delete Set"
                              >
                                <i className="bi bi-trash" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination Footer */}
          {historyPagination.totalPages > 1 && (
            <div className="card-footer bg-white border-top d-flex justify-content-between align-items-center py-2 px-3">
              <span className="text-muted small" style={{ fontSize: "11px" }}>
                Showing page {historyPagination.page} of {historyPagination.totalPages} ({historyPagination.total} total)
              </span>
              <div className="btn-group btn-group-sm">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  disabled={!historyPagination.hasPrevPage}
                  onClick={() => fetchSavedQuestionSets(historyPagination.page - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  disabled={!historyPagination.hasNextPage}
                  onClick={() => fetchSavedQuestionSets(historyPagination.page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* EDIT QUESTION MODAL */}
      {showEditModal && editingQuestion && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1300 }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content">
              <div className="modal-header py-2.5">
                <h6 className="modal-title fw-bold">Edit Question #{editIndex + 1}</h6>
                <button type="button" className="btn-close" onClick={() => setShowEditModal(false)} />
              </div>
              <div className="modal-body p-3">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Question Text</label>
                  <textarea
                    className="form-control"
                    rows="3"
                    value={editingQuestion.question}
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, question: e.target.value })}
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Category</label>
                    <select
                      className="form-select form-select-sm"
                      value={editingQuestion.category}
                      onChange={(e) => setEditingQuestion({ ...editingQuestion, category: e.target.value })}
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Difficulty</label>
                    <select
                      className="form-select form-select-sm"
                      value={editingQuestion.difficulty}
                      onChange={(e) => setEditingQuestion({ ...editingQuestion, difficulty: e.target.value })}
                    >
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Target Skills (comma-separated)</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={
                      Array.isArray(editingQuestion.expectedSkills)
                        ? editingQuestion.expectedSkills.join(", ")
                        : editingQuestion.expectedSkills
                    }
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, expectedSkills: e.target.value })}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Suggested Answer Points (one per line)</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="3"
                    value={
                      Array.isArray(editingQuestion.suggestedAnswerPoints)
                        ? editingQuestion.suggestedAnswerPoints.join("\n")
                        : editingQuestion.suggestedAnswerPoints
                    }
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, suggestedAnswerPoints: e.target.value })}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Evaluation Rubric</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="2"
                    value={editingQuestion.evaluationCriteria}
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, evaluationCriteria: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer py-2">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowEditModal(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveQuestionEdit}>
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD CUSTOM QUESTION MODAL */}
      {showAddQuestionModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1300 }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content">
              <div className="modal-header py-2.5">
                <h6 className="modal-title fw-bold">Add Custom Question to Set</h6>
                <button type="button" className="btn-close" onClick={() => setShowAddQuestionModal(false)} />
              </div>
              <div className="modal-body p-3">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Question Text *</label>
                  <textarea
                    className="form-control"
                    rows="3"
                    placeholder="Enter interview question..."
                    value={newQuestionData.question}
                    onChange={(e) => setNewQuestionData({ ...newQuestionData, question: e.target.value })}
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Category</label>
                    <select
                      className="form-select form-select-sm"
                      value={newQuestionData.category}
                      onChange={(e) => setNewQuestionData({ ...newQuestionData, category: e.target.value })}
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Difficulty</label>
                    <select
                      className="form-select form-select-sm"
                      value={newQuestionData.difficulty}
                      onChange={(e) => setNewQuestionData({ ...newQuestionData, difficulty: e.target.value })}
                    >
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Target Skills (comma-separated)</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. React, Redux, Performance"
                    value={newQuestionData.expectedSkills}
                    onChange={(e) => setNewQuestionData({ ...newQuestionData, expectedSkills: e.target.value })}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Suggested Answer Points (one per line)</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="3"
                    placeholder="Key concepts a good answer should include..."
                    value={newQuestionData.suggestedAnswerPoints}
                    onChange={(e) => setNewQuestionData({ ...newQuestionData, suggestedAnswerPoints: e.target.value })}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Evaluation Rubric</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="2"
                    placeholder="Guidance on what to evaluate..."
                    value={newQuestionData.evaluationCriteria}
                    onChange={(e) => setNewQuestionData({ ...newQuestionData, evaluationCriteria: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer py-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowAddQuestionModal(false)}
                >
                  Cancel
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={handleAddCustomQuestion}>
                  Add Question
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
