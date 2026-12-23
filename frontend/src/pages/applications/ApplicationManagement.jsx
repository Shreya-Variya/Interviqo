import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import { useAuth } from "../../hooks/useAuth";
import {
  getApplications,
  getApplicationById,
  updateApplicationStatus,
  advanceApplicationStage,
  rejectApplication,
  getPipelineStats,
  updateApplicationNotes,
  downloadApplicationResume,
  getResumePreviewUrl,
} from "../../services/applicationManagementService";
import { getJobs } from "../../services/jobService";
import EvaluationSummaryModal from "../../components/evaluations/EvaluationSummaryModal";
import ResumeAnalysisModal from "../../components/applications/ResumeAnalysisModal";
import ResumeScoreModal from "../../components/applications/ResumeScoreModal";
import AIQuestionGeneratorModal from "../../components/applications/AIQuestionGeneratorModal";
import CandidateScoreModal from "../../components/applications/CandidateScoreModal";
import ResumePreviewModal from "../../components/applications/ResumePreviewModal";

const APPLICATION_STATUSES = [
  { value: "ALL", label: "All Statuses", badgeClass: "" },
  {
    value: "APPLIED",
    label: "Applied",
    badgeClass: "bg-primary-subtle text-primary border border-primary-subtle",
    icon: "bi-send",
  },
  {
    value: "UNDER_REVIEW",
    label: "Under Review",
    badgeClass: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    icon: "bi-search",
  },
  {
    value: "SHORTLISTED",
    label: "Shortlisted",
    badgeClass: "bg-info-subtle text-info-emphasis border border-info-subtle",
    icon: "bi-star",
  },
  {
    value: "INTERVIEW",
    label: "Interview",
    badgeClass: "bg-purple-subtle text-purple border border-purple-subtle",
    icon: "bi-calendar-check",
  },
  {
    value: "SELECTED",
    label: "Selected / Hired",
    badgeClass: "bg-success text-white border-0 fw-semibold",
    icon: "bi-check-all",
  },
  {
    value: "REJECTED",
    label: "Rejected",
    badgeClass: "bg-danger-subtle text-danger border border-danger-subtle",
    icon: "bi-x-circle",
  },
  {
    value: "WITHDRAWN",
    label: "Withdrawn",
    badgeClass: "bg-secondary-subtle text-secondary border border-secondary-subtle",
    icon: "bi-dash-circle",
  },
];

const PIPELINE_COLUMNS = [
  { key: "APPLIED", label: "Applied", icon: "bi-inbox", color: "primary" },
  { key: "UNDER_REVIEW", label: "Under Review", icon: "bi-search", color: "warning" },
  { key: "SHORTLISTED", label: "Shortlisted", icon: "bi-star", color: "info" },
  { key: "INTERVIEW", label: "Interview", icon: "bi-camera-video", color: "primary" },
  { key: "SELECTED", label: "Selected", icon: "bi-check-circle", color: "success" },
  { key: "REJECTED", label: "Rejected", icon: "bi-x-circle", color: "danger" },
  { key: "WITHDRAWN", label: "Withdrawn", icon: "bi-dash-circle", color: "secondary" },
];

export default function ApplicationManagement() {
  usePageTitle("Candidate Applications & Recruitment Pipeline");
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Active View Tab: "pipeline" or "table"
  const [viewMode, setViewMode] = useState(searchParams.get("view") || "pipeline");

  // Search & Filter State
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [jobId, setJobId] = useState(searchParams.get("jobId") || "ALL");
  const [status, setStatus] = useState(searchParams.get("status") || "ALL");
  const [startDate, setStartDate] = useState(searchParams.get("startDate") || "");
  const [endDate, setEndDate] = useState(searchParams.get("endDate") || "");
  const [sortBy, setSortBy] = useState(searchParams.get("sortBy") || "appliedAt");
  const [sortOrder, setSortOrder] = useState(searchParams.get("sortOrder") || "desc");
  const [page, setPage] = useState(parseInt(searchParams.get("page"), 10) || 1);

  // Data State
  const [applications, setApplications] = useState([]);
  const [companyJobs, setCompanyJobs] = useState([]);
  const [pipelineStats, setPipelineStats] = useState({
    total: 0,
    activeCount: 0,
    stages: {},
    conversionRates: {},
    recentTransitions: [],
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: viewMode === "pipeline" ? 100 : 10,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [loading, setLoading] = useState(true);

  // Details Modal State
  const [selectedApp, setSelectedApp] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showEvaluationSummaryModal, setShowEvaluationSummaryModal] = useState(false);
  const [showResumeAnalysisModal, setShowResumeAnalysisModal] = useState(false);
  const [resumeAnalysisTargetAppId, setResumeAnalysisTargetAppId] = useState(null);
  const [showResumeScoreModal, setShowResumeScoreModal] = useState(false);
  const [resumeScoreTargetAppId, setResumeScoreTargetAppId] = useState(null);
  const [showCandidateScoreModal, setShowCandidateScoreModal] = useState(false);
  const [candidateScoreTargetAppId, setCandidateScoreTargetAppId] = useState(null);
  const [showQuestionGenModal, setShowQuestionGenModal] = useState(false);
  const [showResumePreviewModal, setShowResumePreviewModal] = useState(false);
  const [resumePreviewTargetApp, setResumePreviewTargetApp] = useState(null);

  // Action Modals State
  const [actionTargetApp, setActionTargetApp] = useState(null);
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceNote, setAdvanceNote] = useState("");
  const [advanceSubmitting, setAdvanceSubmitting] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  // Status Change State (Inside Modal)
  const [newStatus, setNewStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Notes State (Inside Modal)
  const [notesInput, setNotesInput] = useState("");
  const [updatingNotes, setUpdatingNotes] = useState(false);

  // Fetch company jobs for filter dropdown
  useEffect(() => {
    let isMounted = true;
    getJobs({ limit: 100 })
      .then((res) => {
        if (isMounted && res.success) {
          setCompanyJobs(res.data?.jobs || []);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch jobs for filter:", err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch pipeline statistics
  const fetchPipelineStats = useCallback(async () => {
    try {
      const params = {};
      if (jobId && jobId !== "ALL") params.jobId = jobId;
      const res = await getPipelineStats(params);
      if (res.success) {
        setPipelineStats(res.data || {});
      }
    } catch (err) {
      console.error("Failed to load pipeline stats:", err);
    }
  }, [jobId]);

  // Fetch applications list
  const fetchApplicationsList = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: viewMode === "pipeline" ? 100 : 10,
        sortBy,
        sortOrder,
      };

      if (search.trim()) params.search = search.trim();
      if (jobId && jobId !== "ALL") params.jobId = jobId;
      if (status && status !== "ALL") params.status = status;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await getApplications(params);
      if (res.success) {
        const rawApps = res.data.applications || [];
        const validApps = rawApps.filter((app) => app && app.candidateId);
        setApplications(validApps);
        setPagination(
          res.data.pagination || {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          }
        );
      }
    } catch (err) {
      console.error("Failed to load applications:", err);
      showToast(err.response?.data?.message || "Failed to load applications", "error");
    } finally {
      setLoading(false);
    }
  }, [search, jobId, status, startDate, endDate, sortBy, sortOrder, page, viewMode, showToast]);

  useEffect(() => {
    fetchApplicationsList();
    fetchPipelineStats();
  }, [fetchApplicationsList, fetchPipelineStats]);

  // Sync state to search params
  useEffect(() => {
    const params = new URLSearchParams();
    if (viewMode !== "pipeline") params.set("view", viewMode);
    if (search) params.set("search", search);
    if (jobId !== "ALL") params.set("jobId", jobId);
    if (status !== "ALL") params.set("status", status);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (sortBy !== "appliedAt") params.set("sortBy", sortBy);
    if (sortOrder !== "desc") params.set("sortOrder", sortOrder);
    if (page > 1) params.set("page", page.toString());

    setSearchParams(params, { replace: true });
  }, [viewMode, search, jobId, status, startDate, endDate, sortBy, sortOrder, page, setSearchParams]);

  // Open Details Modal
  const handleOpenDetails = async (applicationId) => {
    setDetailsLoading(true);
    setShowModal(true);
    setStatusNote("");
    try {
      const res = await getApplicationById(applicationId);
      if (res.success) {
        setSelectedApp(res.data);
        setNewStatus(res.data.applicationStatus);
        setNotesInput(res.data.internalNotes || "");
      }
    } catch (err) {
      console.error("Failed to load application details:", err);
      showToast(err.response?.data?.message || "Failed to fetch details", "error");
      setShowModal(false);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Status Change Submit (Modal)
  const handleUpdateStatusSubmit = async (e) => {
    e.preventDefault();
    if (!selectedApp || !newStatus) return;
    if (newStatus === selectedApp.applicationStatus && !statusNote.trim()) {
      showToast("Please choose a new status or provide a transition note", "info");
      return;
    }

    setUpdatingStatus(true);
    try {
      const res = await updateApplicationStatus(selectedApp._id, {
        status: newStatus,
        note: statusNote.trim(),
      });

      if (res.success) {
        setSelectedApp(res.data);
        setStatusNote("");

        setApplications((prev) =>
          prev.map((app) =>
            app._id === selectedApp._id ? { ...app, applicationStatus: newStatus } : app
          )
        );

        fetchPipelineStats();
        showToast(`Application status updated to ${newStatus.replace("_", " ")}`, "success");
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      showToast(err.response?.data?.message || "Failed to update status", "error");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Advance Action Flow
  const handleInitiateAdvance = (app, e) => {
    if (e) e.stopPropagation();
    setActionTargetApp(app);
    setAdvanceNote("");
    setAdvanceModalOpen(true);
  };

  const handleConfirmAdvance = async (e) => {
    e.preventDefault();
    if (!actionTargetApp) return;

    setAdvanceSubmitting(true);
    try {
      const res = await advanceApplicationStage(actionTargetApp._id, {
        note: advanceNote.trim(),
      });

      if (res.success) {
        setApplications((prev) =>
          prev.map((app) =>
            app._id === actionTargetApp._id ? { ...app, applicationStatus: res.data.applicationStatus } : app
          )
        );

        if (selectedApp && selectedApp._id === actionTargetApp._id) {
          setSelectedApp(res.data);
        }

        setAdvanceModalOpen(false);
        fetchPipelineStats();
        showToast(`Candidate advanced to ${res.data.applicationStatus.replace("_", " ")}!`, "success");
      }
    } catch (err) {
      console.error("Failed to advance stage:", err);
      showToast(err.response?.data?.message || "Failed to advance candidate stage", "error");
    } finally {
      setAdvanceSubmitting(false);
    }
  };

  // Reject Action Flow
  const handleInitiateReject = (app, e) => {
    if (e) e.stopPropagation();
    setActionTargetApp(app);
    setRejectReason("");
    setRejectModalOpen(true);
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!actionTargetApp) return;

    setRejectSubmitting(true);
    try {
      const res = await rejectApplication(actionTargetApp._id, {
        reason: rejectReason.trim(),
      });

      if (res.success) {
        setApplications((prev) =>
          prev.map((app) =>
            app._id === actionTargetApp._id ? { ...app, applicationStatus: "REJECTED" } : app
          )
        );

        if (selectedApp && selectedApp._id === actionTargetApp._id) {
          setSelectedApp(res.data);
        }

        setRejectModalOpen(false);
        fetchPipelineStats();
        showToast("Application marked as Rejected", "info");
      }
    } catch (err) {
      console.error("Failed to reject application:", err);
      showToast(err.response?.data?.message || "Failed to reject application", "error");
    } finally {
      setRejectSubmitting(false);
    }
  };

  // Submit Internal Notes Update
  const handleUpdateNotesSubmit = async (e) => {
    e.preventDefault();
    if (!selectedApp) return;

    setUpdatingNotes(true);
    try {
      const res = await updateApplicationNotes(selectedApp._id, {
        notes: notesInput,
      });

      if (res.success) {
        setSelectedApp(res.data);
        showToast("Internal notes updated successfully", "success");
      }
    } catch (err) {
      console.error("Failed to update notes:", err);
      showToast(err.response?.data?.message || "Failed to update internal notes", "error");
    } finally {
      setUpdatingNotes(false);
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setJobId("ALL");
    setStatus("ALL");
    setStartDate("");
    setEndDate("");
    setSortBy("appliedAt");
    setSortOrder("desc");
    setPage(1);
  };

  const [downloadingAppResumeId, setDownloadingAppResumeId] = useState(null);

  const handleOpenResumePreview = (app, e) => {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    setResumePreviewTargetApp(app);
    setShowResumePreviewModal(true);
  };

  const getResumeDownloadUrl = (url) => {
    if (!url) return "#";
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    const backendOrigin = import.meta.env.VITE_API_URL?.replace("/api", "") || "http://localhost:5000";
    return `${backendOrigin}${url}`;
  };

  const handleDownloadAppResume = async (appId, originalName) => {
    setDownloadingAppResumeId(appId);
    try {
      const res = await downloadApplicationResume(appId);
      const blob = new Blob([res.data], { type: "application/pdf" });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = originalName || "candidate_resume.pdf";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error("Failed to download resume:", err);
      showToast(err.response?.data?.message || "Failed to download resume", "error");
    } finally {
      setDownloadingAppResumeId(null);
    }
  };

  // Map Applications into Pipeline Columns
  const pipelineGroups = useMemo(() => {
    const groups = {
      APPLIED: [],
      UNDER_REVIEW: [],
      SHORTLISTED: [],
      INTERVIEW: [],
      SELECTED: [],
      REJECTED: [],
      WITHDRAWN: [],
    };

    applications.forEach((app) => {
      const st = app.applicationStatus;
      if (st === "APPLIED") groups.APPLIED.push(app);
      else if (st === "UNDER_REVIEW") groups.UNDER_REVIEW.push(app);
      else if (st === "SHORTLISTED") groups.SHORTLISTED.push(app);
      else if (st === "INTERVIEW" || st === "INTERVIEW_SCHEDULED") groups.INTERVIEW.push(app);
      else if (st === "SELECTED" || st === "OFFERED" || st === "HIRED") groups.SELECTED.push(app);
      else if (st === "REJECTED") groups.REJECTED.push(app);
      else if (st === "WITHDRAWN") groups.WITHDRAWN.push(app);
    });

    return groups;
  }, [applications]);

  return (
    <div className="iq-page-content">
      {/* Page Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">Application Pipeline & Workflow</h1>
          <p className="text-muted small mb-0">
            Progress candidates across stages (Applied &rarr; Review &rarr; Shortlist &rarr; Interview &rarr; Selected).
          </p>
        </div>

        {/* View Mode Toggle */}
        <div className="d-flex align-items-center gap-2">
          <div className="btn-group btn-group-sm" role="group">
            <button
              type="button"
              className={`btn ${viewMode === "pipeline" ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => setViewMode("pipeline")}
            >
              <i className="bi bi-kanban me-1" />
              Pipeline Board
            </button>
            <button
              type="button"
              className={`btn ${viewMode === "table" ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => setViewMode("table")}
            >
              <i className="bi bi-table me-1" />
              Table View
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
            onClick={() => {
              fetchApplicationsList();
              fetchPipelineStats();
            }}
            disabled={loading}
          >
            <i className={`bi bi-arrow-repeat ${loading ? "spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Recruitment Funnel Metrics Banner */}
      <div className="iq-card p-3 p-md-4 mb-4">
        <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
          <div>
            <h2 className="h6 fw-bold mb-0 text-dark">Hiring Funnel & Conversion Rates</h2>
            <span className="text-muted small" style={{ fontSize: "11px" }}>
              Active Candidates: <strong>{pipelineStats.activeCount || 0}</strong> • Total Submissions:{" "}
              <strong>{pipelineStats.total || 0}</strong>
            </span>
          </div>

          {jobId !== "ALL" && (
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle small">
              Scoped by Requisition
            </span>
          )}
        </div>

        {/* Conversion Progression Stepper */}
        <div className="row g-2 text-center small">
          <div className="col-12 col-md-2">
            <div className="p-2 rounded bg-light border">
              <span className="text-muted d-block" style={{ fontSize: "11px" }}>1. Applied</span>
              <strong className="fs-5 text-dark">{pipelineStats.stages?.APPLIED || 0}</strong>
              <div className="text-muted" style={{ fontSize: "10px" }}>Top of Funnel</div>
            </div>
          </div>

          <div className="col-12 col-md-2">
            <div className="p-2 rounded bg-light border">
              <span className="text-muted d-block" style={{ fontSize: "11px" }}>2. In Review</span>
              <strong className="fs-5 text-warning-emphasis">{pipelineStats.stages?.UNDER_REVIEW || 0}</strong>
              <div className="text-success fw-medium" style={{ fontSize: "10px" }}>
                {pipelineStats.conversionRates?.appliedToReview || 0}% progression
              </div>
            </div>
          </div>

          <div className="col-12 col-md-2">
            <div className="p-2 rounded bg-light border">
              <span className="text-muted d-block" style={{ fontSize: "11px" }}>3. Shortlisted</span>
              <strong className="fs-5 text-info">{pipelineStats.stages?.SHORTLISTED || 0}</strong>
              <div className="text-success fw-medium" style={{ fontSize: "10px" }}>
                {pipelineStats.conversionRates?.reviewToShortlist || 0}% progression
              </div>
            </div>
          </div>

          <div className="col-12 col-md-2">
            <div className="p-2 rounded bg-light border">
              <span className="text-muted d-block" style={{ fontSize: "11px" }}>4. Interview</span>
              <strong className="fs-5 text-primary">{pipelineStats.stages?.INTERVIEW || 0}</strong>
              <div className="text-success fw-medium" style={{ fontSize: "10px" }}>
                {pipelineStats.conversionRates?.shortlistToInterview || 0}% progression
              </div>
            </div>
          </div>

          <div className="col-12 col-md-2">
            <div className="p-2 rounded bg-success-subtle border border-success-subtle">
              <span className="text-success d-block" style={{ fontSize: "11px" }}>5. Selected / Hired</span>
              <strong className="fs-5 text-success">{pipelineStats.stages?.SELECTED || 0}</strong>
              <div className="text-success fw-bold" style={{ fontSize: "10px" }}>
                {pipelineStats.conversionRates?.overallSelectedRate || 0}% overall hire
              </div>
            </div>
          </div>

          <div className="col-12 col-md-2">
            <div className="p-2 rounded bg-light border">
              <span className="text-muted d-block" style={{ fontSize: "11px" }}>Archived / Rejected</span>
              <strong className="fs-5 text-danger d-block">{pipelineStats.stages?.REJECTED || 0}</strong>
              <div className="text-muted" style={{ fontSize: "10px" }}>
                {pipelineStats.stages?.WITHDRAWN || 0} Withdrawn
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Card */}
      <div className="iq-card p-3 p-md-4 mb-4">
        <div className="row g-2 mb-3">
          <div className="col-12 col-md-5">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white border-end-0 text-muted">
                <i className="bi bi-search" />
              </span>
              <input
                type="text"
                className="form-control border-start-0 ps-0"
                placeholder="Search candidate name, email, or role..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              {search && (
                <button
                  type="button"
                  className="btn btn-outline-secondary border-start-0"
                  onClick={() => setSearch("")}
                >
                  <i className="bi bi-x" />
                </button>
              )}
            </div>
          </div>

          <div className="col-12 col-md-4">
            <select
              className="form-select form-select-sm"
              value={jobId}
              onChange={(e) => {
                setJobId(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Company Requisitions</option>
              {companyJobs.map((j) => (
                <option key={j._id} value={j._id}>
                  {j.title} ({j.department})
                </option>
              ))}
            </select>
          </div>

          <div className="col-12 col-md-3">
            <select
              className="form-select form-select-sm"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {APPLICATION_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="row g-2 align-items-center">
          <div className="col-6 col-md-3">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-light text-muted small" style={{ fontSize: "11px" }}>
                From
              </span>
              <input
                type="date"
                className="form-control"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="col-6 col-md-3">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-light text-muted small" style={{ fontSize: "11px" }}>
                To
              </span>
              <input
                type="date"
                className="form-control"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="col-6 col-md-3">
            <select
              className="form-select form-select-sm"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="appliedAt">Applied Date (Newest)</option>
              <option value="applicationStatus">Stage / Status</option>
              <option value="createdAt">Created Date</option>
            </select>
          </div>

          <div className="col-6 col-md-3 text-md-end">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary w-100"
              onClick={handleResetFilters}
            >
              <i className="bi bi-arrow-counterclockwise me-1" />
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* VIEW 1: PIPELINE KANBAN BOARD */}
      {/* ========================================================= */}
      {viewMode === "pipeline" && (
        <div className="overflow-auto pb-4 custom-scroll">
          <div className="d-flex gap-3" style={{ minWidth: "1280px" }}>
            {PIPELINE_COLUMNS.map((col) => {
              const colApps = pipelineGroups[col.key] || [];
              const canAdvanceCol = col.key !== "SELECTED" && col.key !== "REJECTED" && col.key !== "WITHDRAWN";

              return (
                <div
                  key={col.key}
                  className="flex-fill rounded bg-light border p-2 d-flex flex-column"
                  style={{ width: "280px", minWidth: "260px" }}
                >
                  {/* Column Header */}
                  <div className="d-flex align-items-center justify-content-between p-2 mb-2 bg-white rounded border shadow-sm">
                    <div className="d-flex align-items-center gap-2">
                      <i className={`bi ${col.icon} text-${col.color}`} />
                      <strong className="text-dark small">{col.label}</strong>
                    </div>
                    <span className={`badge rounded-pill bg-${col.color}-subtle text-${col.color} border`}>
                      {colApps.length}
                    </span>
                  </div>

                  {/* Column Cards Container */}
                  <div className="d-flex flex-column gap-2 overflow-auto custom-scroll" style={{ maxHeight: "650px" }}>
                    {colApps.length === 0 ? (
                      <div className="text-center py-4 text-muted small fst-italic">
                        No candidates in this stage
                      </div>
                    ) : (
                      colApps.map((app) => {
                        const candName = app.candidateId
                          ? `${app.candidateId.firstName || ""} ${app.candidateId.lastName || ""}`.trim() || app.candidateId.email
                          : "Candidate";

                        return (
                          <div
                            key={app._id}
                            className="iq-card p-3 shadow-sm hover-shadow transition cursor-pointer border bg-white"
                            onClick={() => handleOpenDetails(app._id)}
                            style={{ cursor: "pointer" }}
                          >
                            <div className="d-flex align-items-start justify-content-between gap-1 mb-2">
                              <div className="d-flex align-items-center gap-2">
                                <div
                                  className="rounded-circle bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center"
                                  style={{ width: 32, height: 32, fontSize: "12px" }}
                                >
                                  {candName[0]?.toUpperCase() || "C"}
                                </div>
                                <div className="text-truncate" style={{ maxWidth: 140 }}>
                                  <div className="fw-semibold text-dark text-truncate small">{candName}</div>
                                  <span className="text-muted d-block text-truncate" style={{ fontSize: "10px" }}>
                                    {app.candidateId?.email || "-"}
                                  </span>
                                </div>
                              </div>

                              {app.resume?.url && (
                                <a
                                  href={getResumePreviewUrl(app._id)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    handleOpenResumePreview(app, e);
                                  }}
                                  className="btn btn-sm btn-link text-danger p-0"
                                  title="Preview Resume"
                                >
                                  <i className="bi bi-file-earmark-pdf fs-6" />
                                </a>
                              )}
                            </div>

                            {/* Job info */}
                            <div className="small text-muted mb-2 text-truncate" style={{ fontSize: "11px" }}>
                              <i className="bi bi-briefcase me-1" />
                              <strong className="text-dark">{app.jobId?.title || "Requisition"}</strong>
                            </div>

                            {/* Applied Date */}
                            <div className="d-flex align-items-center justify-content-between text-muted mb-2" style={{ fontSize: "10px" }}>
                              <span>Applied: {new Date(app.appliedAt).toLocaleDateString()}</span>
                              {app.internalNotes && (
                                <span className="badge bg-light text-dark border" title="Has internal notes">
                                  <i className="bi bi-chat-left-text me-1" />
                                  Note
                                </span>
                              )}
                            </div>

                            {/* Card Action Buttons */}
                            <div className="pt-2 border-top d-flex gap-1">
                              {canAdvanceCol && (
                                <button
                                  type="button"
                                  className="btn btn-xs btn-outline-primary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1 py-1"
                                  style={{ fontSize: "11px" }}
                                  onClick={(e) => handleInitiateAdvance(app, e)}
                                  title="Advance to next recruitment stage"
                                >
                                  <span>Advance</span>
                                  <i className="bi bi-arrow-right" />
                                </button>
                              )}

                              {col.key !== "REJECTED" && col.key !== "WITHDRAWN" && (
                                <button
                                  type="button"
                                  className="btn btn-xs btn-outline-danger d-inline-flex align-items-center justify-content-center px-2 py-1"
                                  style={{ fontSize: "11px" }}
                                  onClick={(e) => handleInitiateReject(app, e)}
                                  title="Reject candidate"
                                >
                                  <i className="bi bi-x-lg" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: APPLICATIONS TABLE VIEW */}
      {/* ========================================================= */}
      {viewMode === "table" && (
        <>
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-3" role="status" />
              <p className="text-muted small">Loading applications pipeline...</p>
            </div>
          ) : applications.length === 0 ? (
            <div className="iq-card p-5 text-center">
              <div className="iq-icon-pill iq-icon-pill-primary mx-auto mb-3" style={{ width: 56, height: 56 }}>
                <i className="bi bi-inbox fs-3" />
              </div>
              <h2 className="h5 fw-bold text-dark mb-1">No Applications Match Criteria</h2>
              <p className="text-muted small mb-3">
                Try adjusting your search terms, removing status filters, or selecting a different job requisition.
              </p>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleResetFilters}>
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="iq-card overflow-hidden mb-4">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light small">
                    <tr>
                      <th scope="col" className="ps-3">Candidate</th>
                      <th scope="col">Requisition & Department</th>
                      <th scope="col">Applied Date</th>
                      <th scope="col">Status</th>
                      <th scope="col">Resume</th>
                      <th scope="col" className="text-end pe-3">Pipeline Actions</th>
                    </tr>
                  </thead>
                  <tbody className="small">
                    {applications.map((app) => {
                      const statusObj =
                        APPLICATION_STATUSES.find((s) => s.value === app.applicationStatus) || APPLICATION_STATUSES[1];
                      const candName = app.candidateId
                        ? `${app.candidateId.firstName || ""} ${app.candidateId.lastName || ""}`.trim() || app.candidateId.email
                        : "Candidate";
                      const canAdvance =
                        app.applicationStatus !== "SELECTED" &&
                        app.applicationStatus !== "REJECTED" &&
                        app.applicationStatus !== "WITHDRAWN";

                      return (
                        <tr key={app._id}>
                          <td className="ps-3 py-3">
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="rounded-circle bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center"
                                style={{ width: 36, height: 36, fontSize: "14px" }}
                              >
                                {candName[0]?.toUpperCase() || "C"}
                              </div>
                              <div>
                                <div className="fw-semibold text-dark">{candName}</div>
                                <span className="text-muted small d-block" style={{ fontSize: "11px" }}>
                                  {app.candidateId?.email || "-"}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td>
                            <div className="fw-medium text-dark">{app.jobId?.title || "Requisition"}</div>
                            <span className="text-muted small" style={{ fontSize: "11px" }}>
                              {app.jobId?.department || "General"} • {app.jobId?.workplaceType || "Remote"}
                            </span>
                          </td>

                          <td className="text-muted">
                            {new Date(app.appliedAt).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </td>

                          <td>
                            <span className={`badge rounded-pill px-2 py-1 ${statusObj.badgeClass}`}>
                              <i className={`bi ${statusObj.icon} me-1`} />
                              {statusObj.label}
                            </span>
                          </td>

                          <td>
                            {app.resume?.url ? (
                              <a
                                href={getResumePreviewUrl(app._id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                  e.preventDefault();
                                  handleOpenResumePreview(app, e);
                                }}
                                className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1 py-1 px-2"
                                title="Preview candidate resume"
                              >
                                <i className="bi bi-file-earmark-pdf text-danger" />
                                <span className="small">Resume</span>
                              </a>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>

                          <td className="text-end pe-3">
                            <div className="d-inline-flex align-items-center gap-1">
                              {canAdvance && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                                  onClick={(e) => handleInitiateAdvance(app, e)}
                                  title="Advance to next recruitment stage"
                                >
                                  <span>Advance</span>
                                  <i className="bi bi-arrow-right" />
                                </button>
                              )}

                              {app.applicationStatus !== "REJECTED" && app.applicationStatus !== "WITHDRAWN" && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={(e) => handleInitiateReject(app, e)}
                                  title="Reject application"
                                >
                                  <i className="bi bi-x" />
                                </button>
                              )}

                              <button
                                type="button"
                                className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                                onClick={() => handleOpenDetails(app._id)}
                              >
                                <span>Details</span>
                                <i className="bi bi-chevron-right" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="d-flex align-items-center justify-content-between p-3 iq-card">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                disabled={!pagination.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <i className="bi bi-chevron-left me-1" />
                Previous
              </button>

              <span className="small text-muted">
                Page <strong className="text-dark">{pagination.page}</strong> of{" "}
                <strong className="text-dark">{pagination.totalPages}</strong>
              </span>

              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <i className="bi bi-chevron-right ms-1" />
              </button>
            </div>
          )}
        </>
      )}

      {/* ========================================================= */}
      {/* ADVANCE STAGE CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {advanceModalOpen && actionTargetApp && (
        <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h2 className="modal-title h5 fw-bold text-dark mb-0">Advance Candidate Stage</h2>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setAdvanceModalOpen(false)}
                  disabled={advanceSubmitting}
                />
              </div>

              <form onSubmit={handleConfirmAdvance}>
                <div className="modal-body p-4">
                  <p className="small text-muted mb-3">
                    You are advancing <strong>{actionTargetApp.candidateId?.firstName || "Candidate"}</strong> from stage{" "}
                    <span className="badge bg-light text-dark border">{actionTargetApp.applicationStatus}</span> to the next
                    recruitment stage.
                  </p>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark mb-1">
                      Transition Note <span className="text-muted fw-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., Passed technical round with score 9/10"
                      value={advanceNote}
                      onChange={(e) => setAdvanceNote(e.target.value)}
                      disabled={advanceSubmitting}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setAdvanceModalOpen(false)}
                    disabled={advanceSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                    disabled={advanceSubmitting}
                  >
                    {advanceSubmitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" />
                        <span>Advancing...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-arrow-right-circle" />
                        <span>Confirm Advance</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* REJECT CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {rejectModalOpen && actionTargetApp && (
        <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h2 className="modal-title h5 fw-bold text-danger mb-0">Reject Application</h2>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setRejectModalOpen(false)}
                  disabled={rejectSubmitting}
                />
              </div>

              <form onSubmit={handleConfirmReject}>
                <div className="modal-body p-4">
                  <p className="small text-muted mb-3">
                    Are you sure you want to reject the application for{" "}
                    <strong>{actionTargetApp.candidateId?.firstName || "Candidate"}</strong>? This status transition will be
                    recorded in the audit history.
                  </p>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark mb-1">
                      Rejection Reason / Note <span className="text-muted fw-normal">(Optional)</span>
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="3"
                      placeholder="e.g., Skills did not align with senior requisition requirements..."
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      disabled={rejectSubmitting}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setRejectModalOpen(false)}
                    disabled={rejectSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-danger d-inline-flex align-items-center gap-1"
                    disabled={rejectSubmitting}
                  >
                    {rejectSubmitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" />
                        <span>Rejecting...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-x-circle" />
                        <span>Confirm Rejection</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* APPLICATION DETAILS & AUDIT REVIEW MODAL */}
      {/* ========================================================= */}
      {showModal && (
        <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
            <div className="modal-content border-0 shadow">
              {/* Modal Header */}
              <div className="modal-header border-bottom">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center"
                    style={{ width: 44, height: 44, fontSize: "18px" }}
                  >
                    {selectedApp?.candidateId?.firstName?.[0]?.toUpperCase() || "C"}
                  </div>
                  <div>
                    <h2 className="modal-title h5 fw-bold text-dark mb-0">
                      {selectedApp?.candidateId
                        ? `${selectedApp.candidateId.firstName || ""} ${selectedApp.candidateId.lastName || ""}`.trim() ||
                          selectedApp.candidateId.email
                        : "Candidate Profile"}
                    </h2>
                    <span className="text-muted small">
                      Applied for <strong>{selectedApp?.jobId?.title}</strong> • {selectedApp?.jobId?.department}
                    </span>
                  </div>
                </div>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)} />
              </div>

              {/* Modal Body */}
              <div className="modal-body p-4">
                {detailsLoading || !selectedApp ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status" />
                    <p className="text-muted small mt-2">Loading application details...</p>
                  </div>
                ) : (
                  <div className="row g-4">
                    {/* Left Column: Candidate & Application Information */}
                    <div className="col-12 col-lg-7">
                      {/* Candidate Contact & Profile Information */}
                      <div className="p-3 bg-light rounded border mb-3">
                        <h3 className="h6 fw-bold text-dark mb-2">Candidate Details</h3>
                        <div className="row g-2 small">
                          <div className="col-6">
                            <span className="text-muted d-block">Email</span>
                            <span className="fw-medium text-dark">{selectedApp.candidateId?.email || "-"}</span>
                          </div>
                          <div className="col-6">
                            <span className="text-muted d-block">Phone</span>
                            <span className="fw-medium text-dark">{selectedApp.candidateId?.phone || "Not provided"}</span>
                          </div>
                          <div className="col-6">
                            <span className="text-muted d-block">Location</span>
                            <span className="fw-medium text-dark">{selectedApp.candidateId?.location || "Not specified"}</span>
                          </div>
                          <div className="col-6">
                            <span className="text-muted d-block">Applied At</span>
                            <span className="fw-medium text-dark">
                              {new Date(selectedApp.appliedAt).toLocaleString()}
                            </span>
                          </div>
                        </div>

                        {selectedApp.candidateId?.headline && (
                          <div className="mt-2 pt-2 border-top small">
                            <span className="text-muted d-block">Headline:</span>
                            <div className="text-dark fw-medium">{selectedApp.candidateId.headline}</div>
                          </div>
                        )}
                      </div>

                      {/* Attached Resume Card */}
                      <div className="p-3 bg-white rounded border mb-3">
                        <div className="d-flex align-items-center justify-content-between">
                          <div className="d-flex align-items-center gap-3">
                            <div
                              className="rounded bg-danger-subtle text-danger d-flex align-items-center justify-content-center"
                              style={{ width: 44, height: 44 }}
                            >
                              <i className="bi bi-file-earmark-pdf fs-3" />
                            </div>
                            <div>
                              <div className="fw-semibold text-dark">
                                {selectedApp.resume?.originalName || "Candidate_Resume.pdf"}
                              </div>
                              <span className="text-muted small">
                                {selectedApp.resume?.size
                                  ? `${(selectedApp.resume.size / 1024 / 1024).toFixed(2)} MB • `
                                  : ""}
                                Verified Document
                              </span>
                            </div>
                          </div>

                          {selectedApp.resume?.url && (
                            <div className="d-flex align-items-center gap-2">
                              <a
                                href={getResumePreviewUrl(selectedApp._id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                  e.preventDefault();
                                  handleOpenResumePreview(selectedApp, e);
                                }}
                                className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                                title="Preview candidate resume"
                              >
                                <i className="bi bi-file-earmark-pdf" />
                                <span>Preview</span>
                              </a>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                                onClick={() =>
                                  handleDownloadAppResume(
                                    selectedApp._id,
                                    selectedApp.resume?.originalName
                                  )
                                }
                                disabled={downloadingAppResumeId === selectedApp._id}
                              >
                                {downloadingAppResumeId === selectedApp._id ? (
                                  <span className="spinner-border spinner-border-sm" role="status" />
                                ) : (
                                  <i className="bi bi-download" />
                                )}
                                <span>Download</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Cover Letter */}
                      <div className="p-3 bg-white rounded border mb-3">
                        <h3 className="h6 fw-bold text-dark mb-2">Submitted Cover Letter</h3>
                        {selectedApp.coverLetter ? (
                          <div
                            className="text-muted small p-2 bg-light rounded"
                            style={{ whiteSpace: "pre-line", maxHeight: 180, overflowY: "auto", lineHeight: 1.6 }}
                          >
                            {selectedApp.coverLetter}
                          </div>
                        ) : (
                          <div className="text-muted small fst-italic">
                            No cover letter was submitted with this application.
                          </div>
                        )}
                      </div>

                      {/* Status History Audit Trail Timeline */}
                      <div className="p-3 bg-light rounded border">
                        <h3 className="h6 fw-bold text-dark mb-2">
                          <i className="bi bi-clock-history me-1 text-primary" />
                          Application Status History
                        </h3>
                        {selectedApp.statusHistory && selectedApp.statusHistory.length > 0 ? (
                          <div className="d-flex flex-column gap-2" style={{ maxHeight: 200, overflowY: "auto" }}>
                            {selectedApp.statusHistory.map((hist, i) => (
                              <div key={i} className="small p-2 bg-white rounded border">
                                <div className="d-flex align-items-center justify-content-between mb-1">
                                  <span className="badge bg-primary-subtle text-primary border">{hist.toStatus}</span>
                                  <span className="text-muted" style={{ fontSize: "11px" }}>
                                    {new Date(hist.changedAt).toLocaleString()}
                                  </span>
                                </div>
                                <div className="text-muted" style={{ fontSize: "11px" }}>
                                  Changed by <strong>{hist.changedByName || "Recruiter"}</strong>
                                  {hist.fromStatus && ` (from ${hist.fromStatus})`}
                                </div>
                                {hist.note && (
                                  <div className="text-dark fst-italic mt-1" style={{ fontSize: "11px" }}>
                                    "{hist.note}"
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-muted small fst-italic">No status changes recorded yet.</div>
                        )}
                      </div>
                    </div>

                    {/* Right Column: Pipeline Stage & Recruiter Notes */}
                    <div className="col-12 col-lg-5">
                      {/* Pipeline Stage Management Card */}
                      <div className="iq-card p-3 p-md-4 mb-3 border">
                        <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
                          <h3 className="h6 fw-bold text-dark mb-0">Pipeline Stage</h3>
                          <span
                            className={`badge rounded-pill px-2 py-1 ${
                              (APPLICATION_STATUSES.find((s) => s.value === selectedApp.applicationStatus) || {}).badgeClass || "bg-primary"
                            }`}
                          >
                            {selectedApp.applicationStatus?.replace("_", " ")}
                          </span>
                        </div>

                        {selectedApp.applicationStatus === "WITHDRAWN" ? (
                          <div className="alert alert-secondary py-2 small mb-0">
                            <i className="bi bi-lock me-1" />
                            This application has been withdrawn by the candidate and cannot be modified.
                          </div>
                        ) : (
                          <form onSubmit={handleUpdateStatusSubmit}>
                            <div className="mb-2">
                              <label className="form-label small fw-semibold text-dark mb-1">
                                Transition to Stage
                              </label>
                              <select
                                className="form-select form-select-sm"
                                value={newStatus}
                                onChange={(e) => setNewStatus(e.target.value)}
                                disabled={updatingStatus}
                              >
                                {APPLICATION_STATUSES.filter((s) => s.value !== "ALL" && s.value !== "WITHDRAWN").map((st) => (
                                  <option key={st.value} value={st.value}>
                                    {st.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="mb-3">
                              <label className="form-label small fw-semibold text-dark mb-1">
                                Transition Note <span className="text-muted fw-normal">(Optional)</span>
                              </label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="e.g., Shortlisted for Round 1 technical interview"
                                value={statusNote}
                                onChange={(e) => setStatusNote(e.target.value)}
                                disabled={updatingStatus}
                              />
                            </div>

                            <button
                              type="submit"
                              className="btn btn-sm btn-primary w-100 d-inline-flex align-items-center justify-content-center gap-2 mb-2"
                              disabled={updatingStatus}
                            >
                              {updatingStatus ? (
                                <>
                                  <span className="spinner-border spinner-border-sm" role="status" />
                                  <span>Updating Stage...</span>
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-check2-circle" />
                                  <span>Update Pipeline Stage</span>
                                </>
                              )}
                            </button>

                            {/* Direct Advance or Reject actions */}
                            {["SHORTLISTED", "INTERVIEW", "INTERVIEW_SCHEDULED"].includes(selectedApp.applicationStatus) && (
                              <Link
                                to={`${user?.role === "COMPANY_ADMIN" ? "/company-admin/interviews" : "/recruiter/interviews"}?action=schedule&applicationId=${selectedApp._id}`}
                                className="btn btn-sm btn-primary w-100 mb-2"
                              >
                                <i className="bi bi-calendar-plus me-1" />
                                Schedule Interview Round
                              </Link>
                            )}

                            {/* Day 8 - Module A: AI Resume Analyzer Action */}
                            {selectedApp.resume?.url && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-info w-100 mb-2 d-flex align-items-center justify-content-center gap-1.5"
                                onClick={() => {
                                  setResumeAnalysisTargetAppId(selectedApp._id);
                                  setShowResumeAnalysisModal(true);
                                }}
                                title="Analyze resume with AI against job requirements"
                              >
                                <i className="bi bi-cpu-fill" />
                                <span>AI Resume Analysis</span>
                              </button>
                            )}

                            {/* Day 8 - Module B: AI Resume Score Action */}
                            {selectedApp.resume?.url && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success w-100 mb-2 d-flex align-items-center justify-content-center gap-1.5"
                                style={{
                                  color: "var(--iq-success, #169b63)",
                                  borderColor: "var(--iq-success, #169b63)",
                                  transition: "all 0.15s ease-in-out",
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.color = "#ffffff";
                                  e.currentTarget.style.backgroundColor = "var(--iq-success, #169b63)";
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.color = "var(--iq-success, #169b63)";
                                  e.currentTarget.style.backgroundColor = "transparent";
                                }}
                                onClick={() => {
                                  setResumeScoreTargetAppId(selectedApp._id);
                                  setShowResumeScoreModal(true);
                                }}
                                title="Calculate 0–100 weighted AI Resume Score against job requirements"
                              >
                                <i className="bi bi-speedometer2" />
                                <span>AI Resume Score</span>
                              </button>
                            )}

                            {/* Day 8 - Module F: AI Candidate Scoring Action */}
                            <button
                              type="button"
                              className="btn btn-sm w-100 mb-2 d-flex align-items-center justify-content-center gap-1.5"
                              style={{
                                color: "#a855f7",
                                backgroundColor: "transparent",
                                border: "1px solid #a855f7",
                                transition: "all 0.15s ease-in-out",
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.color = "#ffffff";
                                e.currentTarget.style.backgroundColor = "#a855f7";
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.color = "#a855f7";
                                e.currentTarget.style.backgroundColor = "transparent";
                              }}
                              onClick={() => {
                                setCandidateScoreTargetAppId(selectedApp._id);
                                setShowCandidateScoreModal(true);
                              }}
                              title="Synthesize 0–100 holistic candidate score across all recruitment stages"
                            >
                              <i className="bi bi-award-fill" />
                              <span>AI Candidate Score</span>
                            </button>

                            {/* Day 8 - Module C: AI Interview Question Generator Action */}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary w-100 mb-2 d-flex align-items-center justify-content-center gap-1.5"
                              onClick={() => {
                                setShowQuestionGenModal(true);
                              }}
                              title="Generate tailored interview questions with AI"
                            >
                              <i className="bi bi-patch-question-fill" />
                              <span>Generate AI Questions</span>
                            </button>

                            {/* Module D: Candidate Interview Evaluation Summary */}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-warning w-100 mb-2 d-flex align-items-center justify-content-center gap-1.5"
                              onClick={() => setShowEvaluationSummaryModal(true)}
                              title="View aggregated evaluations and panel recommendations"
                            >
                              <i className="bi bi-bar-chart-fill" />
                              <span>Interview Evaluation Summary</span>
                            </button>

                            <div className="d-flex gap-2">
                              {selectedApp.applicationStatus !== "SELECTED" && selectedApp.applicationStatus !== "REJECTED" && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-success flex-grow-1"
                                  onClick={() => handleInitiateAdvance(selectedApp)}
                                >
                                  <i className="bi bi-arrow-right me-1" />
                                  Advance
                                </button>
                              )}
                              {selectedApp.applicationStatus !== "REJECTED" && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger flex-grow-1"
                                  onClick={() => handleInitiateReject(selectedApp)}
                                >
                                  <i className="bi bi-x-circle me-1" />
                                  Reject
                                </button>
                              )}
                            </div>
                          </form>
                        )}
                      </div>

                      {/* Recruiter Internal Notes Card */}
                      <div className="iq-card p-3 p-md-4 mb-3 border">
                        <h3 className="h6 fw-bold text-dark mb-2">Recruiter Internal Notes</h3>
                        <p className="text-muted small mb-2" style={{ fontSize: "11px" }}>
                          Notes are confidential and visible only to authorized recruiters and administrators.
                        </p>

                        <form onSubmit={handleUpdateNotesSubmit}>
                          <div className="mb-2">
                            <textarea
                              className="form-control form-control-sm"
                              rows="4"
                              maxLength={10000}
                              placeholder="Record candidate feedback, phone screen results, salary expectations, or evaluation highlights..."
                              value={notesInput}
                              onChange={(e) => setNotesInput(e.target.value)}
                              disabled={updatingNotes}
                            />
                            <div className="text-end text-muted small mt-1" style={{ fontSize: "11px" }}>
                              {notesInput.length} / 10000 characters
                            </div>
                          </div>

                          <button
                            type="submit"
                            className="btn btn-sm btn-dark w-100 d-inline-flex align-items-center justify-content-center gap-2"
                            disabled={updatingNotes}
                          >
                            {updatingNotes ? (
                              <>
                                <span className="spinner-border spinner-border-sm" role="status" />
                                <span>Saving Notes...</span>
                              </>
                            ) : (
                              <>
                                <i className="bi bi-pencil-square" />
                                <span>Save Internal Notes</span>
                              </>
                            )}
                          </button>
                        </form>

                        {/* Recent Notes History Entries */}
                        {selectedApp.notes && selectedApp.notes.length > 0 && (
                          <div className="mt-3 pt-3 border-top">
                            <span className="small fw-semibold text-dark d-block mb-2">
                              Note History ({selectedApp.notes.length})
                            </span>
                            <div className="d-flex flex-column gap-2" style={{ maxHeight: 150, overflowY: "auto" }}>
                              {selectedApp.notes
                                .slice(-3)
                                .reverse()
                                .map((nt, idx) => (
                                  <div key={idx} className="p-2 bg-light rounded small border">
                                    <div className="d-flex justify-content-between text-muted" style={{ fontSize: "10px" }}>
                                      <span>
                                        <strong>{nt.authorName || "Recruiter"}</strong> ({nt.authorRole || "RECRUITER"})
                                      </span>
                                      <span>{new Date(nt.createdAt).toLocaleDateString()}</span>
                                    </div>
                                    <div className="text-dark mt-1" style={{ fontSize: "12px", whiteSpace: "pre-line" }}>
                                      {nt.content}
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowModal(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Candidate Evaluation Summary Modal (Module D) */}
      <EvaluationSummaryModal
        applicationId={selectedApp?._id}
        isOpen={showEvaluationSummaryModal}
        onClose={() => setShowEvaluationSummaryModal(false)}
      />

      {/* AI Resume Analyzer Modal (Day 8 - Module A) */}
      <ResumeAnalysisModal
        applicationId={resumeAnalysisTargetAppId || selectedApp?._id}
        isOpen={showResumeAnalysisModal}
        onClose={() => {
          setShowResumeAnalysisModal(false);
          setResumeAnalysisTargetAppId(null);
        }}
        onOpenScore={(appId) => {
          setResumeScoreTargetAppId(appId);
          setShowResumeScoreModal(true);
        }}
      />

      {/* AI Resume Score Modal (Day 8 - Module B) */}
      <ResumeScoreModal
        applicationId={resumeScoreTargetAppId || selectedApp?._id}
        isOpen={showResumeScoreModal}
        onClose={() => {
          setShowResumeScoreModal(false);
          setResumeScoreTargetAppId(null);
        }}
        onOpenAnalysis={(appId) => {
          setResumeAnalysisTargetAppId(appId);
          setShowResumeAnalysisModal(true);
        }}
      />

      {/* AI Candidate Score Modal (Day 8 - Module F) */}
      <CandidateScoreModal
        applicationId={candidateScoreTargetAppId || selectedApp?._id}
        isOpen={showCandidateScoreModal}
        onClose={() => {
          setShowCandidateScoreModal(false);
          setCandidateScoreTargetAppId(null);
        }}
        onOpenResumeScore={(appId) => {
          setResumeScoreTargetAppId(appId);
          setShowResumeScoreModal(true);
        }}
      />

      {/* Day 8 - Module C: AI Interview Question Generator Modal */}
      <AIQuestionGeneratorModal
        isOpen={showQuestionGenModal}
        onClose={() => setShowQuestionGenModal(false)}
        jobId={selectedApp?.jobId?._id || selectedApp?.jobId}
        applicationId={selectedApp?._id}
        candidateName={`${selectedApp?.candidateId?.firstName || ""} ${selectedApp?.candidateId?.lastName || ""}`.trim() || "Candidate"}
        jobTitle={selectedApp?.jobId?.title || "Role"}
      />

      {/* Candidate Resume Preview Modal */}
      <ResumePreviewModal
        isOpen={showResumePreviewModal}
        onClose={() => {
          setShowResumePreviewModal(false);
          setResumePreviewTargetApp(null);
        }}
        application={resumePreviewTargetApp || selectedApp}
        onDownload={handleDownloadAppResume}
      />
    </div>
  );
}
