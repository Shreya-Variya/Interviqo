import { useState, useEffect, useCallback, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import useDashboardSocket from "../../hooks/useDashboardSocket";
import {
  getSuperAdminDashboardOverview,
  getSuperAdminDashboardAnalytics,
} from "../../services/dashboardService";
import AnalyticsCharts from "../../components/analytics/AnalyticsCharts";
import CompanyUsageTable from "../../components/analytics/CompanyUsageTable";
import RecentActivitiesFeed from "../../components/analytics/RecentActivitiesFeed";
import RecentCompaniesTable from "../../components/analytics/RecentCompaniesTable";

function SuperAdminDashboard({ viewMode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Determine active view from URL route (fallback to viewMode prop)
  const activeView = useMemo(() => {
    if (location.pathname === "/super-admin/analytics") return "analytics";
    if (location.pathname === "/super-admin/activities") return "activities";
    return viewMode || "overview";
  }, [location.pathname, viewMode]);

  // Dynamic page title
  const pageTitle =
    activeView === "analytics"
      ? "Super Admin - Platform Analytics"
      : activeView === "activities"
      ? "Super Admin - Live Activity"
      : "Super Admin - Platform Overview";
  usePageTitle(pageTitle);

  // Overview states
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Analytics states
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [dateRange, setDateRange] = useState("30d"); // '7d' | '30d' | '90d' | 'custom'
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const [refreshCounter, setRefreshCounter] = useState(0);

  // Fetch real-time platform overview
  const fetchOverview = useCallback(async () => {
    try {
      setLoadingOverview(true);
      const res = await getSuperAdminDashboardOverview();
      if (res.success) {
        setOverview(res.data);
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load dashboard statistics",
        "error"
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [showToast]);

  // Fetch time-series analytics based on selected range
  const fetchAnalytics = useCallback(async () => {
    try {
      setLoadingAnalytics(true);
      const params = { range: dateRange };
      if (dateRange === "custom") {
        if (!customStart || !customEnd) {
          showToast("Please select both start and end dates for custom range", "warning");
          setLoadingAnalytics(false);
          return;
        }
        params.startDate = customStart;
        params.endDate = customEnd;
      }

      const res = await getSuperAdminDashboardAnalytics(params);
      if (res.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load analytics trends",
        "error"
      );
    } finally {
      setLoadingAnalytics(false);
    }
  }, [dateRange, customStart, customEnd, showToast]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshCounter]);

  useEffect(() => {
    if (dateRange !== "custom") {
      fetchAnalytics();
    }
  }, [fetchAnalytics, dateRange, refreshCounter]);

  // Real-time socket subscription for platform events
  const { isConnected: socketConnected } = useDashboardSocket({
    "company:registered": () => {
      setRefreshCounter((prev) => prev + 1);
    },
    "dashboard:company_registered": () => {
      setRefreshCounter((prev) => prev + 1);
    },
    "subscription:updated": () => {
      setRefreshCounter((prev) => prev + 1);
    },
    "dashboard:subscription_updated": () => {
      setRefreshCounter((prev) => prev + 1);
    },
    "application:created": () => {
      setRefreshCounter((prev) => prev + 1);
    },
    "interview:scheduled": () => {
      setRefreshCounter((prev) => prev + 1);
    },
    "dashboard:refresh": () => {
      setRefreshCounter((prev) => prev + 1);
    },
  }, []);

  const handleApplyCustomDate = (e) => {
    e.preventDefault();
    if (!customStart || !customEnd) {
      showToast("Please provide both start and end dates", "warning");
      return;
    }
    if (new Date(customStart) > new Date(customEnd)) {
      showToast("Start date must be before or equal to end date", "warning");
      return;
    }
    fetchAnalytics();
  };

  const handleManualRefresh = () => {
    setRefreshCounter((prev) => prev + 1);
  };

  // Plan distribution percentages
  const plans = overview?.subscriptions?.plans || {
    FREE: 0,
    STARTER: 0,
    PROFESSIONAL: 0,
    ENTERPRISE: 0,
  };
  const totalActiveSubs =
    plans.FREE + plans.STARTER + plans.PROFESSIONAL + plans.ENTERPRISE || 1;
  const freePct = Math.round((plans.FREE / totalActiveSubs) * 100);
  const starterPct = Math.round((plans.STARTER / totalActiveSubs) * 100);
  const proPct = Math.round((plans.PROFESSIONAL / totalActiveSubs) * 100);
  const entPct = Math.round((plans.ENTERPRISE / totalActiveSubs) * 100);

  return (
    <div className="iq-page-content" style={{ paddingBottom: "110px" }}>
      {/* Page Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 pb-2 border-bottom">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle fw-semibold px-2 py-1" style={{ fontSize: "11px" }}>
              SUPER ADMIN
            </span>
            <span
              className={`badge rounded-pill ${
                socketConnected
                  ? "bg-success-subtle text-success border border-success-subtle"
                  : "bg-secondary-subtle text-secondary border border-secondary-subtle"
              } d-inline-flex align-items-center gap-1 px-2 py-1`}
              style={{ fontSize: "11px" }}
              title={socketConnected ? "Real-time updates active" : "Connecting to real-time service"}
            >
              <span
                className={socketConnected ? "spinner-grow spinner-grow-sm text-success" : ""}
                style={{ width: "6px", height: "6px" }}
                role="status"
              />
              {socketConnected ? "Live Sync" : "Connecting..."}
            </span>
            <h1 className="h4 fw-bold text-dark mb-0">
              {activeView === "analytics"
                ? "Platform Analytics & Trends"
                : activeView === "activities"
                ? "Live Platform Activity & Audits"
                : "Platform Overview"}
            </h1>
          </div>
          <p className="text-muted small mb-0">
            {activeView === "analytics"
              ? "Time-series trend analysis for registrations, jobs, applications, interviews, and subscriptions."
              : activeView === "activities"
              ? "Real-time cross-platform events recorded across companies, users, jobs, and interviews."
              : "Real-time multi-tenant telemetry, subscription growth, system activity, and organizational governance."}
          </p>
        </div>

        {/* Header Action Controls */}
        <div className="d-flex flex-wrap align-items-center gap-2 iq-sa-mobile-header-actions">
          {activeView === "analytics" && (
            <div className="btn-group btn-group-sm bg-white p-1 rounded-pill border shadow-sm iq-sa-mobile-pills" role="group">
              <button
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-1 ${
                  dateRange === "7d" ? "btn-primary shadow-sm" : "btn-light text-muted"
                }`}
                style={{ fontSize: "12px" }}
                onClick={() => {
                  setDateRange("7d");
                  setShowCustomPicker(false);
                }}
              >
                7 Days
              </button>
              <button
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-1 ${
                  dateRange === "30d" ? "btn-primary shadow-sm" : "btn-light text-muted"
                }`}
                style={{ fontSize: "12px" }}
                onClick={() => {
                  setDateRange("30d");
                  setShowCustomPicker(false);
                }}
              >
                30 Days
              </button>
              <button
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-1 ${
                  dateRange === "90d" ? "btn-primary shadow-sm" : "btn-light text-muted"
                }`}
                style={{ fontSize: "12px" }}
                onClick={() => {
                  setDateRange("90d");
                  setShowCustomPicker(false);
                }}
              >
                90 Days
              </button>
              <button
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-1 ${
                  dateRange === "custom" ? "btn-primary shadow-sm" : "btn-light text-muted"
                }`}
                style={{ fontSize: "12px" }}
                onClick={() => {
                  setDateRange("custom");
                  setShowCustomPicker(true);
                }}
              >
                Custom
              </button>
            </div>
          )}

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2 shadow-sm"
            onClick={handleManualRefresh}
            disabled={loadingOverview || loadingAnalytics}
          >
            <i
              className={`bi bi-arrow-clockwise ${
                loadingOverview || loadingAnalytics ? "spin" : ""
              }`}
            />
            <span>
              {loadingOverview || loadingAnalytics ? "Syncing..." : "Sync Data"}
            </span>
          </button>
        </div>
      </div>

      {/* Custom Date Range Collapsible Picker (for Analytics view) */}
      {showCustomPicker && activeView === "analytics" && (
        <form
          onSubmit={handleApplyCustomDate}
          className="iq-card p-3 mb-4 d-flex flex-wrap align-items-center gap-3 bg-light border shadow-sm"
        >
          <div className="d-flex align-items-center gap-2">
            <label className="small fw-semibold text-muted mb-0">From:</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              required
            />
          </div>
          <div className="d-flex align-items-center gap-2">
            <label className="small fw-semibold text-muted mb-0">To:</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-sm btn-primary shadow-sm">
            Apply Date Filter
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => {
              setShowCustomPicker(false);
              setDateRange("30d");
            }}
          >
            Cancel
          </button>
        </form>
      )}

      {/* Top Workspace Navigation Tabs */}
      <ul className="nav nav-pills mb-4 gap-2 border-bottom pb-3 iq-sa-mobile-tabs">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link d-inline-flex align-items-center gap-2 ${
              activeView === "overview" ? "active" : ""
            }`}
            onClick={() => navigate("/super-admin/dashboard")}
          >
            <i className="bi bi-speedometer2" />
            Platform Overview
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link d-inline-flex align-items-center gap-2 ${
              activeView === "analytics" ? "active" : ""
            }`}
            onClick={() => navigate("/super-admin/analytics")}
          >
            <i className="bi bi-graph-up" />
            Analytics & Trends
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link d-inline-flex align-items-center gap-2 ${
              activeView === "activities" ? "active" : ""
            }`}
            onClick={() => navigate("/super-admin/activities")}
          >
            <i className="bi bi-clock-history" />
            Live Activity
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className="nav-link d-inline-flex align-items-center gap-2"
            onClick={() => navigate("/super-admin/companies")}
          >
            <i className="bi bi-buildings" />
            Company Management
          </button>
        </li>
      </ul>

      {/* VIEW 1: PLATFORM OVERVIEW (Clean, balanced executive overview) */}
      {activeView === "overview" && (
        <>
          {/* 4 Multi-Collection Summary KPI Cards */}
          <div className="row g-3 mb-4">
            {/* Widget 1: Registered Tenants */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100 shadow-sm border-0">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                      Registered Tenants
                    </span>
                    <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                      {overview?.companies?.total ?? (loadingOverview ? "..." : "0")}
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-primary">
                    <i className="bi bi-buildings" />
                  </div>
                </div>

                <div className="d-flex align-items-center gap-2 pt-2 border-top small text-muted flex-wrap" style={{ fontSize: "11px" }}>
                  <span className="badge bg-success-subtle text-success">
                    {overview?.companies?.active ?? 0} Active
                  </span>
                  <span className="badge bg-warning-subtle text-warning-emphasis">
                    {overview?.companies?.pending ?? 0} Pending
                  </span>
                  <span className="badge bg-danger-subtle text-danger">
                    {overview?.companies?.suspended ?? 0} Suspended
                  </span>
                </div>
              </div>
            </div>

            {/* Widget 2: Platform Users */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100 shadow-sm border-0">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                      Total Registered Users
                    </span>
                    <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                      {overview?.users?.total ?? (loadingOverview ? "..." : "0")}
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-info">
                    <i className="bi bi-people" />
                  </div>
                </div>

                <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted" style={{ fontSize: "11px" }}>
                  <span>Candidates: <strong>{overview?.users?.byRole?.CANDIDATE ?? 0}</strong></span>
                  <span>Recruiters: <strong>{overview?.users?.byRole?.RECRUITER ?? 0}</strong></span>
                  <span>Admins: <strong>{overview?.users?.byRole?.COMPANY_ADMIN ?? 0}</strong></span>
                </div>
              </div>
            </div>

            {/* Widget 3: Monthly Recurring Revenue (MRR) */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100 shadow-sm border-0">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                      Monthly Run Rate (MRR)
                    </span>
                    <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                      ₹{(overview?.subscriptions?.mrr ?? 0).toLocaleString("en-IN")}
                      <span className="fs-6 text-muted fw-normal"> /mo</span>
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-success">
                    <i className="bi bi-currency-rupee" />
                  </div>
                </div>

                <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted" style={{ fontSize: "11px" }}>
                  <span className="text-success fw-semibold">
                    ● {overview?.subscriptions?.active ?? 0} active subscriptions
                  </span>
                  <span className="text-muted">{overview?.subscriptions?.expired ?? 0} expired</span>
                </div>
              </div>
            </div>

            {/* Widget 4: Recruitment & Operations */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100 shadow-sm border-0">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                      Hiring Pipeline
                    </span>
                    <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                      {overview?.jobs?.published ?? 0}
                      <span className="fs-6 text-muted fw-normal"> Active Jobs</span>
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-warning">
                    <i className="bi bi-briefcase" />
                  </div>
                </div>

                <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted" style={{ fontSize: "11px" }}>
                  <span>{overview?.applications?.total ?? 0} Applications</span>
                  <span>{overview?.interviews?.total ?? 0} Interviews</span>
                </div>
              </div>
            </div>
          </div>

          {/* Platform Health, Tier Distribution & Metrics Bar */}
          <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
            <div className="row g-3 align-items-center">
              <div className="col-12 col-lg-8">
                <div className="d-flex align-items-center justify-content-between mb-1">
                  <div className="fw-semibold text-dark">Subscription Plan Distribution</div>
                  <span className="small text-muted" style={{ fontSize: "11px" }}>
                    Total Active: {totalActiveSubs}
                  </span>
                </div>
                <p className="text-muted small mb-2" style={{ fontSize: "12px" }}>
                  Active client companies distributed across Free, Starter, Professional, and Enterprise plans
                </p>

                <div className="progress rounded-pill overflow-hidden" style={{ height: "8px", background: "rgba(120, 130, 150, 0.12)" }}>
                  <div className="progress-bar bg-secondary" style={{ width: `${freePct}%` }} title={`Free: ${plans.FREE}`} />
                  <div className="progress-bar bg-info" style={{ width: `${starterPct}%` }} title={`Starter: ${plans.STARTER}`} />
                  <div className="progress-bar bg-primary" style={{ width: `${proPct}%` }} title={`Professional: ${plans.PROFESSIONAL}`} />
                  <div className="progress-bar bg-success" style={{ width: `${entPct}%` }} title={`Enterprise: ${plans.ENTERPRISE}`} />
                </div>

                <div className="d-flex flex-wrap gap-3 mt-2 small text-muted" style={{ fontSize: "11px" }}>
                  <span className="d-flex align-items-center gap-1">
                    <span className="rounded-circle d-inline-block" style={{ width: "7px", height: "7px", background: "#6c757d" }} />
                    Free: <strong>{plans.FREE}</strong> ({freePct}%)
                  </span>
                  <span className="d-flex align-items-center gap-1">
                    <span className="rounded-circle d-inline-block" style={{ width: "7px", height: "7px", background: "#0ea5e9" }} />
                    Starter: <strong>{plans.STARTER}</strong> ({starterPct}%)
                  </span>
                  <span className="d-flex align-items-center gap-1">
                    <span className="rounded-circle d-inline-block" style={{ width: "7px", height: "7px", background: "#635bff" }} />
                    Professional: <strong>{plans.PROFESSIONAL}</strong> ({proPct}%)
                  </span>
                  <span className="d-flex align-items-center gap-1">
                    <span className="rounded-circle d-inline-block" style={{ width: "7px", height: "7px", background: "#16a34a" }} />
                    Enterprise: <strong>{plans.ENTERPRISE}</strong> ({entPct}%)
                  </span>
                </div>
              </div>

              <div className="col-12 col-lg-4 border-start-lg pt-3 pt-lg-0 iq-sa-mobile-border-top">
                <div className="d-flex justify-content-around text-center">
                  <div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>Uptime</div>
                    <div className="fw-bold text-success mt-1">99.98%</div>
                  </div>
                  <div className="vr opacity-25" />
                  <div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>Security</div>
                    <div className="fw-bold text-primary mt-1">RBAC / Isolated</div>
                  </div>
                  <div className="vr opacity-25" />
                  <div>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>Billing</div>
                    <div className="fw-bold text-dark mt-1">INR (₹)</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Clean 2-Column Section: Trends Chart Preview on Left, Live Activities on Right */}
          <div className="row g-4">
            <div className="col-12 col-xl-7">
              {/* Interactive Trend Chart */}
              <AnalyticsCharts
                timeSeries={analytics?.timeSeries || []}
                loading={loadingAnalytics}
              />

              {/* Quick Navigation to Full Analytics */}
              <div className="d-flex align-items-center justify-content-between p-3 bg-light rounded-3 border mb-4 iq-sa-mobile-quicknav">
                <div>
                  <div className="fw-semibold small text-dark">Need deep tenant usage analysis?</div>
                  <div className="text-muted small" style={{ fontSize: "12px" }}>
                    View complete organization score rankings and custom date range telemetry.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => navigate("/super-admin/analytics")}
                >
                  View Full Analytics <i className="bi bi-arrow-right ms-1" />
                </button>
              </div>
            </div>

            <div className="col-12 col-xl-5">
              {/* Live Activities Stream */}
              <RecentActivitiesFeed
                activities={overview?.recentActivities || []}
                loading={loadingOverview}
              />
            </div>
          </div>
        </>
      )}

      {/* VIEW 2: DEDICATED ANALYTICS & TRENDS */}
      {activeView === "analytics" && (
        <>
          <AnalyticsCharts
            timeSeries={analytics?.timeSeries || []}
            loading={loadingAnalytics}
          />

          <CompanyUsageTable
            companies={analytics?.companyUsage || []}
            loading={loadingAnalytics}
          />
        </>
      )}

      {/* VIEW 3: DEDICATED LIVE ACTIVITY & RECENT REGISTRATIONS */}
      {activeView === "activities" && (
        <div className="row g-4">
          <div className="col-12 col-xl-7">
            <RecentActivitiesFeed
              activities={overview?.recentActivities || []}
              loading={loadingOverview}
            />
          </div>
          <div className="col-12 col-xl-5">
            <RecentCompaniesTable
              initialCompanies={overview?.recentCompanies || []}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default SuperAdminDashboard;
