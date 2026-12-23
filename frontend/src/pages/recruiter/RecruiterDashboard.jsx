import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import useDashboardSocket from "../../hooks/useDashboardSocket";
import {
  getRecruiterDashboardOverview,
  getRecruiterDashboardAnalytics,
  getRecruiterUpcomingInterviews,
  getRecruiterRecentActivities,
} from "../../services/dashboardService";
import RecruiterAnalyticsCharts from "../../components/recruiter/RecruiterAnalyticsCharts";
import RecruiterPipelineFunnel from "../../components/recruiter/RecruiterPipelineFunnel";
import RecruiterJobPerformance from "../../components/recruiter/RecruiterJobPerformance";
import RecruiterUpcomingInterviews from "../../components/recruiter/RecruiterUpcomingInterviews";
import RecruiterRecentActivities from "../../components/recruiter/RecruiterRecentActivities";
import RecruiterProductivityCards from "../../components/recruiter/RecruiterProductivityCards";

export default function RecruiterDashboard({ viewMode: propViewMode }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const currentViewMode =
    propViewMode || (location.pathname.includes("/analytics") ? "analytics" : "overview");

  usePageTitle(currentViewMode === "analytics" ? "Recruitment Analytics" : "Recruiter Dashboard");

  // Overview State
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [overviewData, setOverviewData] = useState(null);

  // Analytics State
  const [dateRange, setDateRange] = useState("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // Operations State
  const [upcomingInterviews, setUpcomingInterviews] = useState([]);
  const [upcomingLoading, setUpcomingLoading] = useState(true);
  const [recentActivities, setRecentActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);

  // 1. Fetch Overview Data
  const fetchOverview = useCallback(async () => {
    try {
      const res = await getRecruiterDashboardOverview();
      if (res && res.success) {
        setOverviewData(res.data);
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load recruiter overview",
        "error"
      );
    }
  }, [showToast]);

  // 2. Fetch Analytics Data
  const fetchAnalytics = useCallback(
    async (range = dateRange, start = customStart, end = customEnd) => {
      setAnalyticsLoading(true);
      try {
        const params = { range };
        if (range === "custom") {
          if (!start || !end) {
            setAnalyticsLoading(false);
            return;
          }
          params.startDate = start;
          params.endDate = end;
        }
        const res = await getRecruiterDashboardAnalytics(params);
        if (res && res.success) {
          setAnalyticsData(res.data);
        }
      } catch (err) {
        showToast(
          err.response?.data?.message || "Failed to load recruitment analytics",
          "error"
        );
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [dateRange, customStart, customEnd, showToast]
  );

  // 3. Fetch Upcoming Interviews
  const fetchUpcoming = useCallback(async () => {
    setUpcomingLoading(true);
    try {
      const res = await getRecruiterUpcomingInterviews({ limit: 6 });
      if (res && res.success) {
        setUpcomingInterviews(res.data || []);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setUpcomingLoading(false);
    }
  }, []);

  // 4. Fetch Recent Activities
  const fetchActivities = useCallback(async () => {
    setActivitiesLoading(true);
    try {
      const res = await getRecruiterRecentActivities({ limit: 12 });
      if (res && res.success) {
        setRecentActivities(res.data || []);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setActivitiesLoading(false);
    }
  }, []);

  // Initial Load
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      setLoading(true);
      await Promise.all([
        fetchOverview(),
        fetchAnalytics(dateRange),
        fetchUpcoming(),
        fetchActivities(),
      ]);
      if (mounted) setLoading(false);
    };
    init();
    return () => {
      mounted = false;
    };
  }, [fetchOverview, fetchAnalytics, fetchUpcoming, fetchActivities, dateRange]);

  // Real-time socket subscription for recruiter pipeline events
  const { isConnected: socketConnected } = useDashboardSocket({
    "application:created": () => {
      fetchOverview();
      fetchActivities();
    },
    "dashboard:application_new": () => {
      fetchOverview();
      fetchActivities();
    },
    "application:status_updated": () => {
      fetchOverview();
      fetchActivities();
    },
    "dashboard:application_updated": () => {
      fetchOverview();
      fetchActivities();
    },
    "interview:scheduled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
    "dashboard:interview_scheduled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
    "interview:rescheduled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
    "dashboard:interview_updated": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
    "interview:cancelled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
    "dashboard:interview_cancelled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
    "evaluation:submitted": () => {
      fetchOverview();
      fetchActivities();
    },
    "dashboard:evaluation_submitted": () => {
      fetchOverview();
      fetchActivities();
    },
    "job:updated": () => {
      fetchOverview();
      fetchActivities();
    },
    "dashboard:job_updated": () => {
      fetchOverview();
      fetchActivities();
    },
    "dashboard:refresh": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
  }, [fetchOverview, fetchUpcoming, fetchActivities]);

  // Manual Refresh Handler
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([
      fetchOverview(),
      fetchAnalytics(dateRange, customStart, customEnd),
      fetchUpcoming(),
      fetchActivities(),
    ]);
    setIsRefreshing(false);
    showToast("Recruiter data synchronized freshly from database", "success");
  };

  // Range Change Handler
  const handleRangeChange = (newRange) => {
    if (newRange === "custom") {
      setShowCustomModal(true);
    } else {
      setDateRange(newRange);
      fetchAnalytics(newRange);
    }
  };

  // Custom Range Apply
  const applyCustomRange = () => {
    if (!customStart || !customEnd) {
      showToast("Please select both start and end dates", "warning");
      return;
    }
    if (new Date(customStart) > new Date(customEnd)) {
      showToast("Start date cannot be after end date", "warning");
      return;
    }
    setDateRange("custom");
    setShowCustomModal(false);
    fetchAnalytics("custom", customStart, customEnd);
  };

  const jobsStats = overviewData?.jobs || { total: 0, published: 0, draft: 0, closed: 0 };
  const appsStats = overviewData?.applications || { total: 0, applied: 0, underReview: 0, shortlisted: 0, hired: 0 };
  const interviewStats = overviewData?.interviews || { total: 0, scheduled: 0, completed: 0, pendingEvaluations: 0 };
  const conversionRates = overviewData?.conversionRates || {};

  return (
    <div className="container-fluid py-4" style={{ paddingBottom: "110px" }}>
      {/* Top Header Card */}
      <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
        <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <div className="d-flex align-items-center gap-2 mb-1 iq-rec-mobile-wrap">
              <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 px-2.5 py-1 rounded-pill small fw-semibold">
                <i className="bi bi-person-workspace me-1" />
                Recruiter Portal
              </span>
              <span className="badge bg-light text-muted border px-2 py-0.5 small">
                {user?.companyName || "Organization Workspace"}
              </span>
              <span
                className={`badge rounded-pill ${
                  socketConnected
                    ? "bg-success-subtle text-success border border-success-subtle"
                    : "bg-secondary-subtle text-secondary border border-secondary-subtle"
                } d-inline-flex align-items-center gap-1 px-2 py-0.5 small`}
                title={socketConnected ? "Real-time pipeline sync active" : "Connecting to real-time service"}
              >
                <span
                  className={socketConnected ? "spinner-grow spinner-grow-sm text-success" : ""}
                  style={{ width: "6px", height: "6px" }}
                  role="status"
                />
                {socketConnected ? "Live Sync" : "Connecting..."}
              </span>
            </div>
            <h1 className="h4 fw-bold text-dark mb-1">
              Welcome back, {user?.firstName ? `${user.firstName} ${user.lastName || ""}` : "Recruiter"}
            </h1>
            <p className="text-muted small mb-0">
              Manage your assigned jobs, candidate screening pipeline, and interview evaluations.
            </p>
          </div>

          {/* Action Toolbar */}
          <div className="d-flex flex-wrap align-items-center gap-2 iq-rec-mobile-header-actions">
            {/* View Mode Switcher */}
            <div className="btn-group p-1 rounded-3 bg-light border iq-rec-mobile-mode-group" role="group">
              <button
                type="button"
                className={`btn btn-sm px-3 rounded-2 fw-semibold border-0 ${
                  currentViewMode === "overview"
                    ? "bg-white shadow-sm text-primary"
                    : "text-muted"
                }`}
                onClick={() => navigate("/recruiter/dashboard")}
              >
                <i className="bi bi-grid-fill me-1" />
                Overview
              </button>
              <button
                type="button"
                className={`btn btn-sm px-3 rounded-2 fw-semibold border-0 ${
                  currentViewMode === "analytics"
                    ? "bg-white shadow-sm text-primary"
                    : "text-muted"
                }`}
                onClick={() => navigate("/recruiter/analytics")}
              >
                <i className="bi bi-graph-up me-1" />
                Analytics
              </button>
            </div>

            {/* Date Range Selector */}
            <div className="btn-group btn-group-sm p-1 rounded-3 bg-light border iq-rec-mobile-date-group" role="group">
              {["7d", "30d", "90d"].map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`btn px-2.5 py-1 rounded-2 fw-semibold border-0 ${
                    dateRange === r ? "bg-white shadow-sm text-primary" : "text-muted"
                  }`}
                  style={{ fontSize: "11px" }}
                  onClick={() => handleRangeChange(r)}
                >
                  {r.toUpperCase()}
                </button>
              ))}
              <button
                type="button"
                className={`btn px-2.5 py-1 rounded-2 fw-semibold border-0 ${
                  dateRange === "custom" ? "bg-white shadow-sm text-primary" : "text-muted"
                }`}
                style={{ fontSize: "11px" }}
                onClick={() => handleRangeChange("custom")}
              >
                <i className="bi bi-calendar3 me-1" />
                Custom
              </button>
            </div>

            {/* Refresh / Sync Button */}
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-2 px-3 fw-medium d-flex align-items-center gap-1.5 iq-rec-mobile-sync-btn"
              onClick={handleRefresh}
              disabled={isRefreshing}
              title="Sync latest records from database"
            >
              <i className={`bi bi-arrow-repeat ${isRefreshing ? "spin-animation" : ""}`} />
              <span className="d-none d-sm-inline">Sync</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5 KPI Metric Cards */}
      <div className="row g-3 mb-4">
        {/* 1. Assigned Jobs */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Assigned Jobs</span>
              <span
                className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-briefcase-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : jobsStats.total}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-rec-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="text-success fw-semibold">
                <i className="bi bi-check-circle-fill me-1" />
                {jobsStats.published} Active
              </span>
              <span>•</span>
              <span>{jobsStats.draft} Drafts</span>
            </div>
          </div>
        </div>

        {/* 2. Applications Received */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Applications</span>
              <span
                className="rounded-circle bg-info bg-opacity-10 text-info d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-people-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : appsStats.total}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-rec-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="text-info fw-semibold">
                <i className="bi bi-bell-fill me-1" />
                {appsStats.applied} New
              </span>
              <span>•</span>
              <span>{appsStats.underReview} In Review</span>
            </div>
          </div>
        </div>

        {/* 3. Shortlisted */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Shortlisted</span>
              <span
                className="rounded-circle bg-purple bg-opacity-10 text-purple d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px", backgroundColor: "rgba(139, 92, 246, 0.1)", color: "#8b5cf6" }}
              >
                <i className="bi bi-bookmark-star-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : appsStats.shortlisted}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-rec-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="fw-semibold text-dark">
                {conversionRates.reviewToShortlist || 0}%
              </span>
              <span>conversion rate</span>
            </div>
          </div>
        </div>

        {/* 4. Upcoming Interviews */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Upcoming Interviews</span>
              <span
                className="rounded-circle bg-warning bg-opacity-10 text-warning d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-camera-video-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : interviewStats.scheduled}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-rec-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="text-success fw-semibold">
                <i className="bi bi-check2-circle me-1" />
                {interviewStats.completed} Completed
              </span>
            </div>
          </div>
        </div>

        {/* 5. Pending Evaluations */}
        <div className="col-12 col-sm-6 col-xl">
          <div
            className={`iq-card p-3 shadow-sm border-0 h-100 ${
              interviewStats.pendingEvaluations > 0 ? "border-start border-warning border-3" : ""
            }`}
          >
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Pending Evaluations</span>
              <span
                className={`rounded-circle d-flex align-items-center justify-content-center ${
                  interviewStats.pendingEvaluations > 0
                    ? "bg-danger bg-opacity-10 text-danger"
                    : "bg-success bg-opacity-10 text-success"
                }`}
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-clipboard-check-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? (
                <span className="spinner-border spinner-border-sm text-secondary" />
              ) : (
                interviewStats.pendingEvaluations
              )}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-rec-mobile-wrap" style={{ fontSize: "11px" }}>
              {interviewStats.pendingEvaluations > 0 ? (
                <span className="text-danger fw-semibold">
                  <i className="bi bi-exclamation-circle me-1" />
                  Action Required
                </span>
              ) : (
                <span className="text-success fw-semibold">
                  <i className="bi bi-check-all me-1" />
                  All caught up
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area based on currentViewMode */}
      {currentViewMode === "overview" ? (
        <>
          {/* Overview Top Grid: Funnel & Job Matrix */}
          <div className="row g-4 mb-4">
            <div className="col-12 col-xl-5">
              <RecruiterPipelineFunnel
                funnel={overviewData?.funnel || analyticsData?.funnel}
                conversionRates={overviewData?.conversionRates || conversionRates}
                loading={loading}
              />
            </div>
            <div className="col-12 col-xl-7">
              <RecruiterJobPerformance
                jobs={overviewData?.jobPerformance || analyticsData?.jobPerformance}
                loading={loading}
              />
            </div>
          </div>

          {/* Overview Bottom Grid: Upcoming Interviews & Recent Activities */}
          <div className="row g-4">
            <div className="col-12 col-lg-6">
              <RecruiterUpcomingInterviews
                interviews={upcomingInterviews}
                loading={upcomingLoading}
              />
            </div>
            <div className="col-12 col-lg-6">
              <RecruiterRecentActivities
                activities={recentActivities}
                loading={activitiesLoading}
              />
            </div>
          </div>
        </>
      ) : (
        /* Analytics View Mode */
        <>
          {/* Recruiter Productivity Cards */}
          <RecruiterProductivityCards
            productivity={analyticsData?.productivityMetrics}
            loading={analyticsLoading}
          />

          {/* Time Series Charts */}
          <RecruiterAnalyticsCharts
            applicationTrends={analyticsData?.applicationTrends}
            interviewTrends={analyticsData?.interviewTrends}
            loading={analyticsLoading}
          />

          {/* Analytics Bottom Grid: Pipeline Funnel & Job Breakdown */}
          <div className="row g-4">
            <div className="col-12 col-xl-5">
              <RecruiterPipelineFunnel
                funnel={analyticsData?.funnel}
                conversionRates={analyticsData?.conversionRates || conversionRates}
                loading={analyticsLoading}
              />
            </div>
            <div className="col-12 col-xl-7">
              <RecruiterJobPerformance
                jobs={analyticsData?.jobPerformance}
                loading={analyticsLoading}
              />
            </div>
          </div>
        </>
      )}

      {/* Custom Date Range Modal */}
      {showCustomModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg rounded-3">
              <div className="modal-header border-bottom pb-3">
                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-calendar-range text-primary" />
                  Select Custom Analytics Range
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowCustomModal(false)}
                />
              </div>
              <div className="modal-body py-4">
                <div className="row g-3">
                  <div className="col-12 col-sm-6">
                    <label className="form-label small fw-semibold text-muted">
                      Start Date
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                    />
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className="form-label small fw-semibold text-muted">
                      End Date
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer border-top pt-3 iq-rec-mobile-modal-footer">
                <button
                  type="button"
                  className="btn btn-sm btn-light border px-3"
                  onClick={() => setShowCustomModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary px-4 fw-semibold"
                  onClick={applyCustomRange}
                >
                  Apply Filter
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
