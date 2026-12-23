import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import useDashboardSocket from "../../hooks/useDashboardSocket";
import {
  getInterviewerDashboardOverview,
  getInterviewerDashboardAnalytics,
  getInterviewerTodayInterviews,
  getInterviewerUpcomingInterviews,
  getInterviewerPendingEvaluations,
  getInterviewerRecentActivities,
} from "../../services/dashboardService";
import TodayInterviewsCard from "../../components/interviewer/TodayInterviewsCard";
import InterviewerUpcomingCard from "../../components/interviewer/InterviewerUpcomingCard";
import PendingEvaluationsCard from "../../components/interviewer/PendingEvaluationsCard";
import InterviewerAnalyticsCharts from "../../components/interviewer/InterviewerAnalyticsCharts";
import InterviewerDistributionCharts from "../../components/interviewer/InterviewerDistributionCharts";
import InterviewerEvaluationSummary from "../../components/interviewer/InterviewerEvaluationSummary";
import InterviewerWorkloadCards from "../../components/interviewer/InterviewerWorkloadCards";
import InterviewerRecentActivities from "../../components/interviewer/InterviewerRecentActivities";

export default function InterviewerDashboard({ viewMode: propViewMode }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const currentViewMode =
    propViewMode || (location.pathname.includes("/analytics") ? "analytics" : "overview");

  usePageTitle(currentViewMode === "analytics" ? "Interviewer Analytics" : "Interviewer Dashboard");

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

  // Today, Upcoming, and Pending States
  const [todayInterviews, setTodayInterviews] = useState([]);
  const [todayLoading, setTodayLoading] = useState(true);
  const [upcomingInterviews, setUpcomingInterviews] = useState([]);
  const [upcomingLoading, setUpcomingLoading] = useState(true);
  const [pendingEvaluations, setPendingEvaluations] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [recentActivities, setRecentActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);

  // 1. Fetch Overview Data
  const fetchOverview = useCallback(async () => {
    try {
      const res = await getInterviewerDashboardOverview();
      if (res && res.success) {
        setOverviewData(res.data);
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load interviewer overview",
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
        const res = await getInterviewerDashboardAnalytics(params);
        if (res && res.success) {
          setAnalyticsData(res.data);
        }
      } catch (err) {
        showToast(
          err.response?.data?.message || "Failed to load interview analytics",
          "error"
        );
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [dateRange, customStart, customEnd, showToast]
  );

  // 3. Fetch Today's Interviews
  const fetchToday = useCallback(async () => {
    setTodayLoading(true);
    try {
      const res = await getInterviewerTodayInterviews();
      if (res && res.success) {
        setTodayInterviews(res.data || []);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setTodayLoading(false);
    }
  }, []);

  // 4. Fetch Upcoming Interviews
  const fetchUpcoming = useCallback(async () => {
    setUpcomingLoading(true);
    try {
      const res = await getInterviewerUpcomingInterviews({ limit: 6 });
      if (res && res.success) {
        setUpcomingInterviews(res.data || []);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setUpcomingLoading(false);
    }
  }, []);

  // 5. Fetch Pending Evaluations
  const fetchPending = useCallback(async () => {
    setPendingLoading(true);
    try {
      const res = await getInterviewerPendingEvaluations({ limit: 6 });
      if (res && res.success) {
        setPendingEvaluations(res.data || []);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setPendingLoading(false);
    }
  }, []);

  // 6. Fetch Recent Activities
  const fetchActivities = useCallback(async () => {
    setActivitiesLoading(true);
    try {
      const res = await getInterviewerRecentActivities({ limit: 12 });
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
        fetchToday(),
        fetchUpcoming(),
        fetchPending(),
        fetchActivities(),
      ]);
      if (mounted) setLoading(false);
    };
    init();
    return () => {
      mounted = false;
    };
  }, [fetchOverview, fetchAnalytics, fetchToday, fetchUpcoming, fetchPending, fetchActivities, dateRange]);

  // Real-time socket subscription for assigned interviewer events
  const { isConnected: socketConnected } = useDashboardSocket({
    "interview:scheduled": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchActivities();
    },
    "dashboard:interview_scheduled": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchActivities();
    },
    "interview:rescheduled": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchActivities();
    },
    "dashboard:interview_updated": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchActivities();
    },
    "interview:cancelled": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchActivities();
    },
    "dashboard:interview_cancelled": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchActivities();
    },
    "evaluation:submitted": () => {
      fetchOverview();
      fetchPending();
      fetchActivities();
    },
    "dashboard:evaluation_submitted": () => {
      fetchOverview();
      fetchPending();
      fetchActivities();
    },
    "dashboard:refresh": () => {
      fetchOverview();
      fetchToday();
      fetchUpcoming();
      fetchPending();
      fetchActivities();
    },
  }, [fetchOverview, fetchToday, fetchUpcoming, fetchPending, fetchActivities]);

  // Manual Refresh Handler
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([
      fetchOverview(),
      fetchAnalytics(dateRange, customStart, customEnd),
      fetchToday(),
      fetchUpcoming(),
      fetchPending(),
      fetchActivities(),
    ]);
    setIsRefreshing(false);
    showToast("Interviewer data synchronized freshly from database", "success");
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

  const interviewsStats = overviewData?.interviews || {
    total: 0,
    today: 0,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
    rescheduled: 0,
  };
  const evaluationsStats = overviewData?.evaluations || { pending: 0, submitted: 0, completionRate: 0 };
  const metrics = overviewData?.metrics || { averageDurationMinutes: 0 };

  return (
    <div className="container-fluid py-4" style={{ paddingBottom: "110px" }}>
      {/* Top Header Card */}
      <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
        <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <div className="d-flex align-items-center gap-2 mb-1 iq-int-mobile-wrap">
              <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 px-2.5 py-1 rounded-pill small fw-semibold">
                <i className="bi bi-camera-video-fill me-1" />
                Interviewer Desk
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
                title={socketConnected ? "Real-time desk sync active" : "Connecting to real-time service"}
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
              Welcome back, {user?.firstName ? `${user.firstName} ${user.lastName || ""}` : "Interviewer"}
            </h1>
            <p className="text-muted small mb-0">
              Track your scheduled candidate rounds, live evaluations, and scoring metrics.
            </p>
          </div>

          {/* Action Toolbar */}
          <div className="d-flex flex-wrap align-items-center gap-2 iq-int-mobile-header-actions">
            {/* View Mode Switcher */}
            <div className="btn-group p-1 rounded-3 bg-light border iq-int-mobile-mode-group" role="group">
              <button
                type="button"
                className={`btn btn-sm px-3 rounded-2 fw-semibold border-0 ${
                  currentViewMode === "overview"
                    ? "bg-white shadow-sm text-primary"
                    : "text-muted"
                }`}
                onClick={() => navigate("/interviewer/dashboard")}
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
                onClick={() => navigate("/interviewer/analytics")}
              >
                <i className="bi bi-graph-up me-1" />
                Analytics
              </button>
            </div>

            {/* Date Range Selector */}
            <div className="btn-group btn-group-sm p-1 rounded-3 bg-light border iq-int-mobile-date-group" role="group">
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
              className="btn btn-sm btn-outline-secondary rounded-2 px-3 fw-medium d-flex align-items-center gap-1.5 iq-int-mobile-sync-btn"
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
        {/* 1. Total Assigned Interviews */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Assigned Rounds</span>
              <span
                className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-calendar-check-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : interviewsStats.total}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-int-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="text-primary fw-semibold">
                {interviewsStats.upcoming} Upcoming
              </span>
              <span>•</span>
              <span>{interviewsStats.rescheduled} Rescheduled</span>
            </div>
          </div>
        </div>

        {/* 2. Today's Interviews */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100 border-start border-primary border-3">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Today's Sessions</span>
              <span
                className="rounded-circle bg-info bg-opacity-10 text-info d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-clock-history" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : interviewsStats.today}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-int-mobile-wrap" style={{ fontSize: "11px" }}>
              {interviewsStats.today > 0 ? (
                <span className="text-info fw-semibold">
                  <i className="bi bi-camera-video me-1" />
                  Rounds Scheduled Today
                </span>
              ) : (
                <span className="text-muted">No rounds today</span>
              )}
            </div>
          </div>
        </div>

        {/* 3. Upcoming Interviews */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Upcoming Rounds</span>
              <span
                className="rounded-circle bg-purple bg-opacity-10 text-purple d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px", backgroundColor: "rgba(139, 92, 246, 0.1)", color: "#8b5cf6" }}
              >
                <i className="bi bi-calendar-event-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : interviewsStats.upcoming}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-int-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="text-dark fw-semibold">
                Next 30 Days
              </span>
              <span>in your pipeline</span>
            </div>
          </div>
        </div>

        {/* 4. Completed Interviews */}
        <div className="col-12 col-sm-6 col-xl">
          <div className="iq-card p-3 shadow-sm border-0 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Completed Rounds</span>
              <span
                className="rounded-circle bg-success bg-opacity-10 text-success d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-check-circle-fill" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? <span className="spinner-border spinner-border-sm text-secondary" /> : interviewsStats.completed}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-int-mobile-wrap" style={{ fontSize: "11px" }}>
              <span className="text-success fw-semibold">
                {metrics.averageDurationMinutes ? `${metrics.averageDurationMinutes}m avg` : "Standard duration"}
              </span>
              <span>•</span>
              <span>{interviewsStats.cancelled} cancelled</span>
            </div>
          </div>
        </div>

        {/* 5. Pending Evaluations */}
        <div className="col-12 col-sm-6 col-xl">
          <div
            className={`iq-card p-3 shadow-sm border-0 h-100 ${
              evaluationsStats.pending > 0 ? "border-start border-warning border-3" : ""
            }`}
          >
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-medium">Pending Feedback</span>
              <span
                className={`rounded-circle d-flex align-items-center justify-content-center ${
                  evaluationsStats.pending > 0
                    ? "bg-warning bg-opacity-10 text-warning"
                    : "bg-success bg-opacity-10 text-success"
                }`}
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-pencil-square" />
              </span>
            </div>
            <div className="fs-3 fw-bold text-dark mb-1">
              {loading ? (
                <span className="spinner-border spinner-border-sm text-secondary" />
              ) : (
                evaluationsStats.pending
              )}
            </div>
            <div className="d-flex align-items-center gap-2 small text-muted iq-int-mobile-wrap" style={{ fontSize: "11px" }}>
              {evaluationsStats.pending > 0 ? (
                <span className="text-warning fw-bold">
                  <i className="bi bi-exclamation-triangle-fill me-1" />
                  Action Required
                </span>
              ) : (
                <span className="text-success fw-semibold">
                  <i className="bi bi-check-all me-1" />
                  All evaluations submitted
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area based on currentViewMode */}
      {currentViewMode === "overview" ? (
        <>
          {/* Today's Schedule Card */}
          <TodayInterviewsCard
            interviews={todayInterviews.length > 0 ? todayInterviews : overviewData?.todayInterviews}
            loading={todayLoading}
          />

          {/* Grid: Pending Evaluations & Upcoming Interviews */}
          <div className="row g-4 mb-4">
            <div className="col-12 col-lg-6">
              <PendingEvaluationsCard
                pendingInterviews={pendingEvaluations}
                loading={pendingLoading}
              />
            </div>
            <div className="col-12 col-lg-6">
              <InterviewerUpcomingCard
                interviews={upcomingInterviews.length > 0 ? upcomingInterviews : overviewData?.upcomingInterviews}
                loading={upcomingLoading}
              />
            </div>
          </div>

          {/* Recent Interview Activities */}
          <InterviewerRecentActivities
            activities={recentActivities.length > 0 ? recentActivities : overviewData?.recentActivities}
            loading={activitiesLoading}
          />
        </>
      ) : (
        /* Analytics View Mode */
        <>
          {/* Workload KPI Indicators */}
          <InterviewerWorkloadCards
            workload={analyticsData?.workloadMetrics}
            loading={analyticsLoading}
          />

          {/* Time Series Charts */}
          <InterviewerAnalyticsCharts
            interviewTrends={analyticsData?.interviewTrends}
            evaluationTrends={analyticsData?.evaluationTrends}
            loading={analyticsLoading}
          />

          {/* Distribution Charts */}
          <InterviewerDistributionCharts
            typeDistribution={analyticsData?.typeDistribution}
            statusDistribution={analyticsData?.statusDistribution}
            loading={analyticsLoading}
          />

          {/* Evaluation Scoring & Breakdown */}
          <InterviewerEvaluationSummary
            evaluationBreakdown={analyticsData?.evaluationBreakdown}
            loading={analyticsLoading}
          />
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
              <div className="modal-footer border-top pt-3 iq-int-mobile-modal-footer">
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
