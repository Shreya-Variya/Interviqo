import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import usePageTitle from "../../hooks/usePageTitle";
import useDashboardSocket from "../../hooks/useDashboardSocket";
import {
  getCandidateDashboardOverview,
  getCandidateDashboardAnalytics,
  getCandidateDashboardApplications,
  getCandidateDashboardUpcomingInterviews,
  getCandidateDashboardRecentActivities,
  getCandidateDashboardProfileCompletion,
} from "../../services/dashboardService";

import ProfileCompletionCard from "../../components/candidate/ProfileCompletionCard";
import ResumeStatusCard from "../../components/candidate/ResumeStatusCard";
import ApplicationTrackingCard from "../../components/candidate/ApplicationTrackingCard";
import UpcomingInterviewsCard from "../../components/candidate/UpcomingInterviewsCard";
import CandidateAnalyticsCharts from "../../components/candidate/CandidateAnalyticsCharts";
import CandidateStageFunnel from "../../components/candidate/CandidateStageFunnel";
import CandidateRecentActivities from "../../components/candidate/CandidateRecentActivities";

function CandidateDashboard({ viewMode: propViewMode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const activeTab =
    propViewMode || (location.pathname.includes("/analytics") ? "analytics" : "overview");

  usePageTitle(activeTab === "analytics" ? "Candidate Analytics" : "Candidate Dashboard");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Dashboard Overview state
  const [overview, setOverview] = useState(null);

  // Profile completion state
  const [completion, setCompletion] = useState(null);

  // Applications tracking state
  const [applications, setApplications] = useState([]);
  const [appPagination, setAppPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [appStatusFilter, setAppStatusFilter] = useState("ALL");
  const [appSearchTerm, setAppSearchTerm] = useState("");

  // Upcoming interviews state
  const [upcomingInterviews, setUpcomingInterviews] = useState([]);

  // Recent activities state
  const [activities, setActivities] = useState([]);
  const [activityCategory, setActivityCategory] = useState("ALL");

  // Analytics state
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [selectedRange, setSelectedRange] = useState("30d");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  // Load all overview and candidate desk data
  const loadDashboardData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage("");

      const [overviewRes, completionRes, upcomingRes, activitiesRes] = await Promise.all([
        getCandidateDashboardOverview(),
        getCandidateDashboardProfileCompletion(),
        getCandidateDashboardUpcomingInterviews({ page: 1, limit: 5 }),
        getCandidateDashboardRecentActivities({ limit: 10, category: activityCategory }),
      ]);

      if (overviewRes?.success) setOverview(overviewRes.data);
      if (completionRes?.success) setCompletion(completionRes.data);
      if (upcomingRes?.success) setUpcomingInterviews(upcomingRes.data?.interviews || []);
      if (activitiesRes?.success) setActivities(activitiesRes.data?.activities || []);
    } catch (err) {
      setErrorMessage(
        err.response?.data?.message || "Failed to load candidate dashboard. Please refresh."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activityCategory]);

  // Load applications list
  const loadApplications = useCallback(async (page = 1) => {
    try {
      const res = await getCandidateDashboardApplications({
        page,
        limit: 10,
        status: appStatusFilter,
        search: appSearchTerm,
      });
      if (res?.success) {
        setApplications(res.data?.applications || []);
        if (res.data?.pagination) {
          setAppPagination(res.data.pagination);
        }
      }
    } catch (err) {
      console.error("Failed to load applications tracking:", err);
    }
  }, [appStatusFilter, appSearchTerm]);

  // Load analytics
  const loadAnalytics = useCallback(async () => {
    try {
      setAnalyticsLoading(true);
      const params = { range: selectedRange };
      if (selectedRange === "custom" && customStartDate && customEndDate) {
        params.startDate = customStartDate;
        params.endDate = customEndDate;
      }

      const res = await getCandidateDashboardAnalytics(params);
      if (res?.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      console.error("Failed to load candidate analytics:", err);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [selectedRange, customStartDate, customEndDate]);

  // Initial load
  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Load applications on filter change
  useEffect(() => {
    loadApplications(1);
  }, [loadApplications]);

  // Load analytics when analytics tab is active or range changes
  useEffect(() => {
    if (activeTab === "analytics") {
      loadAnalytics();
    }
  }, [activeTab, loadAnalytics]);

  // Real-time socket subscription for candidate updates
  const { isConnected: socketConnected } = useDashboardSocket({
    "application:created": () => {
      loadDashboardData(true);
      loadApplications(1);
    },
    "dashboard:application_new": () => {
      loadDashboardData(true);
      loadApplications(1);
    },
    "application:status_updated": () => {
      loadDashboardData(true);
      loadApplications(appPagination.page);
    },
    "dashboard:application_updated": () => {
      loadDashboardData(true);
      loadApplications(appPagination.page);
    },
    "interview:scheduled": () => {
      loadDashboardData(true);
    },
    "dashboard:interview_scheduled": () => {
      loadDashboardData(true);
    },
    "interview:rescheduled": () => {
      loadDashboardData(true);
    },
    "dashboard:interview_updated": () => {
      loadDashboardData(true);
    },
    "interview:cancelled": () => {
      loadDashboardData(true);
    },
    "dashboard:interview_cancelled": () => {
      loadDashboardData(true);
    },
    "dashboard:refresh": () => {
      loadDashboardData(true);
      loadApplications(appPagination.page);
    },
  }, [loadDashboardData, loadApplications, appPagination.page]);

  const handleCustomDateSubmit = (start, end) => {
    setSelectedRange("custom");
    setCustomStartDate(start);
    setCustomEndDate(end);
  };

  const handleTabSwitch = (tab) => {
    if (tab === "overview") navigate("/candidate/dashboard");
    else if (tab === "analytics") navigate("/candidate/analytics");
  };

  return (
    <div className="container-fluid py-4" style={{ paddingBottom: "110px" }}>
      {/* Top Welcome & Profile Header */}
      <div className="iq-card p-4 mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            {user?.profileImage ? (
              <img
                src={user.profileImage}
                alt=""
                className="rounded-circle border"
                style={{ width: "54px", height: "54px", objectFit: "cover" }}
              />
            ) : (
              <div
                className="rounded-circle bg-primary text-white fw-bold d-flex align-items-center justify-content-center"
                style={{ width: "54px", height: "54px", fontSize: "20px" }}
              >
                {user?.firstName?.[0] || "C"}
              </div>
            )}
            <div>
              <h1 className="h5 fw-bold text-dark mb-1">
                Welcome back, {user?.firstName} {user?.lastName}!
              </h1>
              <div className="d-flex flex-wrap align-items-center gap-2 text-secondary small">
                {overview?.candidate?.headline ? (
                  <span>{overview.candidate.headline}</span>
                ) : (
                  <span>Job Seeker Candidate</span>
                )}
                {overview?.candidate?.location && (
                  <>
                    <span>•</span>
                    <i className="bi bi-geo-alt" />
                    <span>{overview.candidate.location}</span>
                  </>
                )}
                <span>•</span>
                <span
                  className={`badge rounded-pill ${
                    socketConnected
                      ? "bg-success-subtle text-success border border-success-subtle"
                      : "bg-secondary-subtle text-secondary border border-secondary-subtle"
                  } d-inline-flex align-items-center gap-1 px-2 py-0.5`}
                  style={{ fontSize: "11px" }}
                  title={socketConnected ? "Real-time portal sync active" : "Connecting to real-time service"}
                >
                  <span
                    className={socketConnected ? "spinner-grow spinner-grow-sm text-success" : ""}
                    style={{ width: "6px", height: "6px" }}
                    role="status"
                  />
                  {socketConnected ? "Live Sync" : "Connecting..."}
                </span>
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2 iq-cand-mobile-header-actions">
            <Link to="/candidate/jobs" className="btn btn-sm btn-primary d-flex align-items-center gap-1">
              <i className="bi bi-search" />
              <span>Browse Open Jobs</span>
            </Link>
            <Link to="/candidate/profile" className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1">
              <i className="bi bi-person-gear" />
              <span>Edit Profile</span>
            </Link>
            <button
              type="button"
              className="btn btn-sm btn-light border d-flex align-items-center gap-1"
              onClick={() => loadDashboardData(true)}
              disabled={refreshing}
              title="Refresh Dashboard"
            >
              <i className={`bi bi-arrow-clockwise ${refreshing ? "spin" : ""}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="d-flex align-items-center gap-2 mt-4 pt-3 border-top iq-cand-mobile-tabs">
          <button
            type="button"
            className={`btn btn-sm ${
              activeTab === "overview" ? "btn-dark text-white fw-semibold" : "btn-light border"
            }`}
            onClick={() => handleTabSwitch("overview")}
          >
            <i className="bi bi-speedometer2 me-1" />
            Overview Desk
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              activeTab === "analytics" ? "btn-dark text-white fw-semibold" : "btn-light border"
            }`}
            onClick={() => handleTabSwitch("analytics")}
          >
            <i className="bi bi-bar-chart-line me-1" />
            Application Analytics
          </button>
        </div>
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="alert alert-danger py-2 px-3 small mb-4 d-flex align-items-center gap-2">
          <i className="bi bi-exclamation-octagon-fill" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* 4 Core KPI Summary Cards */}
      <div className="row g-3 mb-4">
        {/* Total Applications */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-medium">Total Applications</span>
              <div
                className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-send-check fs-6" />
              </div>
            </div>
            <div className="fs-3 fw-bold text-dark">{overview?.totalApplications ?? 0}</div>
            <div className="text-secondary small" style={{ fontSize: "11px" }}>
              {overview?.activeApplications ?? 0} Active pipeline submissions
            </div>
          </div>
        </div>

        {/* Under Review */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-medium">Under Review</span>
              <div
                className="rounded-circle bg-info bg-opacity-10 text-info d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-file-earmark-person fs-6" />
              </div>
            </div>
            <div className="fs-3 fw-bold text-dark">
              {overview?.underReviewApplications ?? 0}
            </div>
            <div className="text-secondary small" style={{ fontSize: "11px" }}>
              {overview?.pendingApplications ?? 0} Pending recruiter screening
            </div>
          </div>
        </div>

        {/* Shortlisted / Rounds */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-medium">Shortlisted & Active</span>
              <div
                className="rounded-circle bg-success bg-opacity-10 text-success d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-award fs-6" />
              </div>
            </div>
            <div className="fs-3 fw-bold text-success">
              {(overview?.shortlistedApplications || 0) + (overview?.interviewStageApplications || 0)}
            </div>
            <div className="text-secondary small" style={{ fontSize: "11px" }}>
              {overview?.interviewStageApplications ?? 0} in active interview stage
            </div>
          </div>
        </div>

        {/* Upcoming Interviews */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-medium">Upcoming Interviews</span>
              <div
                className="rounded-circle bg-warning bg-opacity-10 text-warning d-flex align-items-center justify-content-center"
                style={{ width: "36px", height: "36px" }}
              >
                <i className="bi bi-camera-video fs-6" />
              </div>
            </div>
            <div className="fs-3 fw-bold text-warning-emphasis">
              {overview?.upcomingInterviews ?? 0}
            </div>
            <div className="text-secondary small" style={{ fontSize: "11px" }}>
              {overview?.completedInterviews ?? 0} Completed sessions
            </div>
          </div>
        </div>
      </div>

      {/* Pending Actions High Priority Banner */}
      {overview?.pendingActions?.length > 0 && (
        <div className="iq-card p-3 p-md-4 mb-4 border-start border-4 border-warning">
          <div className="d-flex align-items-center gap-2 mb-2">
            <i className="bi bi-bell text-warning fs-5" />
            <h4 className="h6 fw-bold mb-0 text-dark">Action Items Recommended</h4>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {overview.pendingActions.map((act, idx) => (
              <div
                key={idx}
                className="p-2 px-3 bg-light rounded border d-flex align-items-center gap-2"
              >
                <i className="bi bi-arrow-right-circle text-primary" />
                <span className="small text-dark fw-medium">{act.description}</span>
                <Link to={act.actionUrl} className="btn btn-sm btn-link p-0 text-decoration-none small">
                  {act.actionLabel}
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Tab Views */}
      {activeTab === "overview" ? (
        <div className="row g-4">
          {/* Left Column: Applications & Upcoming Interviews (8 cols) */}
          <div className="col-12 col-lg-8">
            {/* Scheduled Interviews Card */}
            <UpcomingInterviewsCard
              interviews={upcomingInterviews}
              loading={loading}
            />

            {/* Application Tracking Table */}
            <ApplicationTrackingCard
              applications={applications}
              pagination={appPagination}
              loading={loading}
              statusFilter={appStatusFilter}
              onStatusChange={setAppStatusFilter}
              searchTerm={appSearchTerm}
              onSearchChange={setAppSearchTerm}
              onPageChange={(page) => loadApplications(page)}
            />
          </div>

          {/* Right Column: Profile, Resume, and Recent Activity (4 cols) */}
          <div className="col-12 col-lg-4">
            {/* Profile Completion Card */}
            <ProfileCompletionCard
              completion={completion}
              loading={loading}
              onRefresh={() => loadDashboardData(true)}
            />

            {/* Active Resume Card */}
            <ResumeStatusCard
              resume={overview?.resume}
              hasResume={overview?.hasResume}
              onResumeUpdated={() => loadDashboardData(true)}
            />

            {/* Recent Activities Feed */}
            <CandidateRecentActivities
              activities={activities}
              loading={loading}
              selectedCategory={activityCategory}
              onCategoryChange={setActivityCategory}
            />
          </div>
        </div>
      ) : (
        /* Analytics Tab View */
        <div>
          {/* Time Series Charts */}
          <CandidateAnalyticsCharts
            analytics={analytics}
            loading={analyticsLoading}
            selectedRange={selectedRange}
            onRangeChange={setSelectedRange}
            customStartDate={customStartDate}
            customEndDate={customEndDate}
            onCustomDateSubmit={handleCustomDateSubmit}
          />

          {/* Recruitment Funnel & Status Distribution */}
          <CandidateStageFunnel
            funnel={analytics?.funnel || []}
            statusDistribution={analytics?.statusDistribution || []}
          />
        </div>
      )}
    </div>
  );
}

export default CandidateDashboard;
