import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useNavigate, useLocation, useSearchParams, Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import useDashboardSocket from "../../hooks/useDashboardSocket";
import {
  getCompanyAdminDashboardOverview,
  getCompanyAdminDashboardAnalytics,
  getCompanyAdminUpcomingInterviews,
  getCompanyAdminRecentActivities,
  updateMyCompany,
} from "../../services/dashboardService";
import { PLAN_DETAILS } from "../../services/subscriptionService";
import CompanyAnalyticsCharts from "../../components/companyAdmin/CompanyAnalyticsCharts";
import RecruitmentPipelineFunnel from "../../components/companyAdmin/RecruitmentPipelineFunnel";
import UpcomingInterviewsCard from "../../components/companyAdmin/UpcomingInterviewsCard";
import CompanyRecentActivities from "../../components/companyAdmin/CompanyRecentActivities";
import TeamProductivityCard from "../../components/companyAdmin/TeamProductivityCard";
import RecruiterManagement from "./RecruiterManagement";
import InterviewerManagement from "./InterviewerManagement";
import CandidateManagement from "./CandidateManagement";
import JobManagement from "../jobs/JobManagement";
import InterviewManagement from "../interviews/InterviewManagement";

const COMPANY_SIZES = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
];

function CompanyAdminDashboard({ viewMode: propViewMode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const currentViewMode =
    propViewMode || (location.pathname.includes("/analytics") ? "analytics" : "overview");

  usePageTitle(currentViewMode === "analytics" ? "Hiring Analytics" : "Company Dashboard");

  const activeTab = searchParams.get("tab") || "recruiters";

  const handleTabChange = (tabKey) => {
    setSearchParams({ tab: tabKey });
  };

  const handleScrollToTab = (tabKey) => {
    handleTabChange(tabKey);
    const el = document.getElementById("user-management-hub");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  // State
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [overviewData, setOverviewData] = useState(null);

  // Analytics State
  const [dateRange, setDateRange] = useState("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // Operations State
  const [upcomingInterviews, setUpcomingInterviews] = useState([]);
  const [upcomingLoading, setUpcomingLoading] = useState(true);
  const [recentActivities, setRecentActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);

  // Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const logoInputRef = useRef(null);

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    website: "",
    industry: "",
    companySize: "",
    description: "",
    address: "",
    logo: "",
  });
  const [formErrors, setFormErrors] = useState({});

  // 1. Fetch Overview Data
  const fetchOverview = useCallback(async () => {
    try {
      const res = await getCompanyAdminDashboardOverview();
      if (res && res.success) {
        setOverviewData(res.data);
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load company overview",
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
        const res = await getCompanyAdminDashboardAnalytics(params);
        if (res && res.success) {
          setAnalyticsData(res.data);
        }
      } catch (err) {
        showToast(
          err.response?.data?.message || "Failed to load analytics trends",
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
      const res = await getCompanyAdminUpcomingInterviews({ limit: 6 });
      if (res && res.success) {
        setUpcomingInterviews(res.data || []);
      }
    } catch {
      // Non-fatal, fallback to empty
    } finally {
      setUpcomingLoading(false);
    }
  }, []);

  // 4. Fetch Recent Activities
  const fetchActivities = useCallback(async () => {
    setActivitiesLoading(true);
    try {
      const res = await getCompanyAdminRecentActivities({ limit: 12 });
      if (res && res.success) {
        setRecentActivities(res.data || []);
      }
    } catch {
      // Non-fatal, fallback to empty
    } finally {
      setActivitiesLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    let isMounted = true;
    const loadAll = async () => {
      setLoading(true);
      await Promise.allSettled([
        fetchOverview(),
        fetchAnalytics(dateRange),
        fetchUpcoming(),
        fetchActivities(),
      ]);
      if (isMounted) setLoading(false);
    };
    loadAll();
    return () => {
      isMounted = false;
    };
  }, [fetchOverview, fetchUpcoming, fetchActivities]); // run on mount

  // Real-time socket subscription for tenant events
  const { isConnected: socketConnected } = useDashboardSocket({
    "application:created": () => {
      fetchOverview();
      fetchActivities();
      fetchAnalytics();
    },
    "dashboard:application_new": () => {
      fetchOverview();
      fetchActivities();
      fetchAnalytics();
    },
    "application:status_updated": () => {
      fetchOverview();
      fetchActivities();
      fetchAnalytics();
    },
    "dashboard:application_updated": () => {
      fetchOverview();
      fetchActivities();
      fetchAnalytics();
    },
    "candidate:hired": () => {
      fetchOverview();
      fetchActivities();
      fetchAnalytics();
    },
    "dashboard:candidate_hired": () => {
      fetchOverview();
      fetchActivities();
      fetchAnalytics();
    },
    "interview:scheduled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
      fetchAnalytics();
    },
    "dashboard:interview_scheduled": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
      fetchAnalytics();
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
    "subscription:updated": () => {
      fetchOverview();
    },
    "dashboard:subscription_updated": () => {
      fetchOverview();
    },
    "dashboard:refresh": () => {
      fetchOverview();
      fetchUpcoming();
      fetchActivities();
    },
  }, [fetchOverview, fetchUpcoming, fetchActivities]);

  // Handle manual refresh
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([
      fetchOverview(),
      fetchAnalytics(dateRange, customStart, customEnd),
      fetchUpcoming(),
      fetchActivities(),
    ]);
    setIsRefreshing(false);
    showToast("Dashboard synchronized successfully", "success");
  };

  // Handle quick date range change
  const handleRangeSelect = (rangeKey) => {
    setDateRange(rangeKey);
    if (rangeKey !== "custom") {
      fetchAnalytics(rangeKey);
    }
  };

  // Handle applying custom date range
  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    if (!customStart || !customEnd) {
      showToast("Please provide both start and end dates", "warning");
      return;
    }
    const sDate = new Date(customStart);
    const eDate = new Date(customEnd);
    if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) {
      showToast("Invalid date format", "error");
      return;
    }
    if (sDate > eDate) {
      showToast("Start date cannot be after end date", "error");
      return;
    }
    const diffDays = Math.ceil((eDate - sDate) / (1000 * 60 * 60 * 24));
    if (diffDays > 366) {
      showToast("Custom range cannot exceed 366 days", "warning");
      return;
    }
    fetchAnalytics("custom", customStart, customEnd);
  };

  // Profile Edit modal handlers
  const handleOpenEdit = () => {
    if (!overviewData?.company) return;
    const c = overviewData.company;
    setFormData({
      name: c.name || "",
      phone: c.phone || "",
      website: c.website || "",
      industry: c.industry || "",
      companySize: c.companySize || "",
      description: c.description || "",
      address: c.address || "",
      logo: c.logo || "",
    });
    setFormErrors({});
    if (logoInputRef.current) {
      logoInputRef.current.value = "";
    }
    setShowEditModal(true);
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file (PNG, JPG, WEBP, SVG)", "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("Logo image size must be less than 5MB", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({ ...prev, logo: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setFormData((prev) => ({ ...prev, logo: "" }));
    if (logoInputRef.current) {
      logoInputRef.current.value = "";
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.name?.trim()) {
      errors.name = "Company name is required";
    } else if (formData.name.trim().length < 2) {
      errors.name = "Company name must be at least 2 characters";
    }

    if (
      formData.website?.trim() &&
      !/^https?:\/\//i.test(formData.website.trim())
    ) {
      errors.website = "Website URL must start with http:// or https://";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        phone: formData.phone?.trim() || null,
        website: formData.website?.trim() || null,
        industry: formData.industry?.trim() || null,
        companySize: formData.companySize || null,
        description: formData.description?.trim() || null,
        address: formData.address?.trim() || null,
        logo: formData.logo?.trim() || null,
      };

      const res = await updateMyCompany(payload);
      if (res.success) {
        showToast("Company profile updated successfully", "success");
        setShowEditModal(false);
        fetchOverview();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update company profile",
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (status) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-3 py-1">
            ● Active
          </span>
        );
      case "SUSPENDED":
        return (
          <span className="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-3 py-1">
            ● Suspended
          </span>
        );
      case "EXPIRED":
        return (
          <span className="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-3 py-1">
            ● Expired
          </span>
        );
      case "CANCELLED":
        return (
          <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-3 py-1">
            ● Cancelled
          </span>
        );
      case "INACTIVE":
        return (
          <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-3 py-1">
            ● Inactive
          </span>
        );
      case "PENDING":
      default:
        return (
          <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1">
            ● Pending
          </span>
        );
    }
  };

  const renderPlanBadge = (plan) => {
    const config = PLAN_DETAILS[plan] || {
      name: plan || "No Plan",
      badgeClass: "bg-light text-dark border",
    };
    return (
      <span className={`badge rounded-pill px-3 py-1 ${config.badgeClass}`}>
        {config.name}
      </span>
    );
  };

  const company = overviewData?.company;
  const subscription = overviewData?.subscription;
  const users = overviewData?.users;
  const jobs = overviewData?.jobs;
  const applications = overviewData?.applications;
  const interviews = overviewData?.interviews;
  const admins = overviewData?.admins || [];

  if (loading) {
    return (
      <div className="iq-page-content text-center py-5" style={{ minHeight: "60vh" }}>
        <div className="spinner-border text-primary mb-3" role="status">
          <span className="visually-hidden">Loading company workspace...</span>
        </div>
        <div className="fw-semibold text-dark">Initializing Workspace Data</div>
        <div className="text-muted small mt-1">Aggregating real-time recruitment metrics & telemetry...</div>
      </div>
    );
  }

  return (
    <div className="iq-page-content" style={{ paddingBottom: "110px" }}>
      {/* ===================== HERO HEADER BANNER ===================== */}
      <div className="iq-banner-card mb-4 shadow-sm border-0">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            {company?.logo ? (
              <img
                src={company.logo}
                alt={company.name}
                className="rounded-3 border shadow-sm"
                style={{ width: "56px", height: "56px", objectFit: "cover" }}
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
            ) : (
              <div
                className="rounded-3 bg-primary text-white d-flex align-items-center justify-content-center fw-bold fs-3 shadow-sm"
                style={{ width: "56px", height: "56px" }}
              >
                {company?.name ? company.name.charAt(0).toUpperCase() : "C"}
              </div>
            )}
            <div>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <h1 className="h4 fw-bold mb-0 text-dark">
                  {company?.name || "Company Workspace"}
                </h1>
                {company?.status && renderStatusBadge(company.status)}
                {subscription?.plan && (
                  <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                    {subscription.plan} Tier
                  </span>
                )}
                <span
                  className={`badge rounded-pill ${
                    socketConnected
                      ? "bg-success-subtle text-success border border-success-subtle"
                      : "bg-secondary-subtle text-secondary border border-secondary-subtle"
                  } d-inline-flex align-items-center gap-1 px-2 py-1`}
                  style={{ fontSize: "11px" }}
                  title={socketConnected ? "Real-time workspace sync active" : "Connecting to real-time service"}
                >
                  <span
                    className={socketConnected ? "spinner-grow spinner-grow-sm text-success" : ""}
                    style={{ width: "6px", height: "6px" }}
                    role="status"
                  />
                  {socketConnected ? "Live Sync" : "Connecting..."}
                </span>
              </div>
              <p className="text-muted small mb-0">
                {company?.industry || "Enterprise"} • {company?.companySize || "1-10"} employees
                {company?.website && (
                  <>
                    {" "}•{" "}
                    <a
                      href={company.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary text-decoration-none fw-medium"
                    >
                      {company.website.replace(/^https?:\/\//i, "")} ↗
                    </a>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2 iq-ca-mobile-header-actions">
            {/* View Mode Toggle Switch */}
            <div className="btn-group btn-group-sm" role="group">
              <button
                type="button"
                className={`btn ${
                  currentViewMode === "overview"
                    ? "btn-primary shadow-sm"
                    : "btn-outline-secondary"
                }`}
                onClick={() => navigate("/company-admin/dashboard")}
              >
                <i className="bi bi-grid-fill me-1" />
                Overview
              </button>
              <button
                type="button"
                className={`btn ${
                  currentViewMode === "analytics"
                    ? "btn-primary shadow-sm"
                    : "btn-outline-secondary"
                }`}
                onClick={() => navigate("/company-admin/analytics")}
              >
                <i className="bi bi-graph-up me-1" />
                Analytics
              </button>
            </div>

            <button
              type="button"
              className="iq-btn iq-btn-outline btn-sm d-inline-flex align-items-center gap-2"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              title="Refresh real-time dashboard data"
            >
              <i className={`bi bi-arrow-clockwise ${isRefreshing ? "spin" : ""}`} />
              <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
            </button>

            <button
              type="button"
              className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
              onClick={handleOpenEdit}
            >
              <i className="bi bi-pencil-square" />
              <span>Edit Profile</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================== DATE RANGE FILTER TOOLBAR ===================== */}
      <div className="iq-card p-3 mb-4 shadow-sm border-0">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 iq-ca-mobile-toolbar">
          <div className="d-flex align-items-center gap-2 iq-ca-mobile-wrap">
            <span className="small text-muted fw-semibold text-uppercase d-flex align-items-center gap-1">
              <i className="bi bi-funnel text-primary" />
              <span>Analytics Window:</span>
            </span>
            <div className="btn-group btn-group-sm iq-ca-mobile-pills" role="group">
              {[
                { key: "7d", label: "7 Days" },
                { key: "30d", label: "30 Days" },
                { key: "90d", label: "90 Days" },
                { key: "custom", label: "Custom Range" },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  className={`btn ${
                    dateRange === pill.key
                      ? "btn-primary shadow-sm fw-medium"
                      : "btn-outline-secondary"
                  }`}
                  onClick={() => handleRangeSelect(pill.key)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Date Form */}
          {dateRange === "custom" && (
            <form
              onSubmit={handleApplyCustomDates}
              className="d-flex flex-wrap align-items-center gap-2 iq-ca-mobile-custom-form"
            >
              <div className="d-flex align-items-center gap-1">
                <span className="text-muted small">From:</span>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  required
                />
              </div>
              <div className="d-flex align-items-center gap-1">
                <span className="text-muted small">To:</span>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                disabled={analyticsLoading}
              >
                <i className="bi bi-check2" />
                <span>Apply</span>
              </button>
            </form>
          )}

          {analyticsData?.summary && (
            <div className="text-muted small d-none d-md-block">
              Showing:{" "}
              <strong>
                {new Date(analyticsData.summary.startDate).toLocaleDateString()}
              </strong>{" "}
              to{" "}
              <strong>
                {new Date(analyticsData.summary.endDate).toLocaleDateString()}
              </strong>{" "}
              ({analyticsData.summary.daysCount} days)
            </div>
          )}
        </div>
      </div>

      {/* ===================== VIEW MODE: ANALYTICS VIEW ===================== */}
      {currentViewMode === "analytics" && (
        <>
          {/* Analytics KPI Row */}
          <div className="row g-3 mb-4">
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Applications Received
                </span>
                <div className="fs-3 fw-bold text-primary mt-1 mb-1">
                  {analyticsLoading ? (
                    <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                  ) : (
                    analyticsData?.summary?.totalApplications ?? 0
                  )}
                </div>
                <div className="small text-muted">Submitted in selected window</div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Jobs Published
                </span>
                <div className="fs-3 fw-bold text-success mt-1 mb-1">
                  {analyticsLoading ? (
                    <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                  ) : (
                    analyticsData?.summary?.jobsPublished ?? 0
                  )}
                </div>
                <div className="small text-muted">
                  {analyticsData?.summary?.jobsCreated ?? 0} total created
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Interviews Scheduled
                </span>
                <div className="fs-3 fw-bold text-warning-emphasis mt-1 mb-1">
                  {analyticsLoading ? (
                    <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                  ) : (
                    analyticsData?.summary?.interviewsScheduled ?? 0
                  )}
                </div>
                <div className="small text-muted">
                  {analyticsData?.summary?.interviewsCompleted ?? 0} completed rounds
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  New Candidates Added
                </span>
                <div className="fs-3 fw-bold text-info mt-1 mb-1">
                  {analyticsLoading ? (
                    <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                  ) : (
                    analyticsData?.summary?.newCandidates ?? 0
                  )}
                </div>
                <div className="small text-muted">Organization talent pool growth</div>
              </div>
            </div>
          </div>

          {/* Time Series Charts */}
          <CompanyAnalyticsCharts
            timeSeries={analyticsData?.timeSeries || []}
            loading={analyticsLoading}
          />

          {/* Funnel & Team Productivity Row */}
          <div className="row g-4 mb-4">
            <div className="col-12 col-lg-6">
              <RecruitmentPipelineFunnel
                funnel={analyticsData?.funnel || {}}
                loading={analyticsLoading}
              />
            </div>
            <div className="col-12 col-lg-6">
              <TeamProductivityCard
                recruiterActivity={analyticsData?.recruiterActivity || []}
                interviewerActivity={analyticsData?.interviewerActivity || []}
                loading={analyticsLoading}
              />
            </div>
          </div>

          {/* Recent Company Activities */}
          <CompanyRecentActivities
            activities={recentActivities}
            loading={activitiesLoading}
          />
        </>
      )}

      {/* ===================== VIEW MODE: OVERVIEW VIEW ===================== */}
      {currentViewMode === "overview" && (
        <>
          {/* 4 Hero KPI Cards */}
          <div className="row g-3 mb-4">
            {/* KPI 1: Workspace Team */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                      Hiring Team & Talent
                    </span>
                    <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                      {users?.total ?? 0}
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-primary">
                    <i className="bi bi-people" />
                  </div>
                </div>
                <div className="pt-2 border-top small text-muted d-flex flex-wrap gap-2">
                  <span
                    className="badge bg-primary-subtle text-primary border"
                    style={{ cursor: "pointer" }}
                    onClick={() => handleScrollToTab("recruiters")}
                  >
                    {users?.recruiters?.total ?? 0} Recruiters
                  </span>
                  <span
                    className="badge bg-info-subtle text-info border"
                    style={{ cursor: "pointer" }}
                    onClick={() => handleScrollToTab("interviewers")}
                  >
                    {users?.interviewers?.total ?? 0} Interviewers
                  </span>
                  <span
                    className="badge bg-light text-dark border"
                    style={{ cursor: "pointer" }}
                    onClick={() => handleScrollToTab("candidates")}
                  >
                    {users?.candidates?.total ?? 0} Candidates
                  </span>
                  <span
                    className="badge bg-secondary-subtle text-secondary border"
                    style={{ cursor: "pointer" }}
                    onClick={() => handleScrollToTab("admins")}
                  >
                    {admins?.length || users?.admins?.total || 1} Admins
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 2: Job Requisitions */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                      Job Requisitions
                    </span>
                    <div className="fs-3 fw-bold text-success mt-1 mb-0">
                      {jobs?.published ?? 0}
                      <span className="text-muted fs-6 fw-normal ms-1">/ {jobs?.total ?? 0}</span>
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-success">
                    <i className="bi bi-briefcase" />
                  </div>
                </div>
                <div className="pt-2 border-top small text-muted d-flex flex-wrap gap-2">
                  <span className="badge bg-success-subtle text-success border">
                    {jobs?.published ?? 0} Published
                  </span>
                  <span className="badge bg-warning-subtle text-warning border">
                    {jobs?.draft ?? 0} Draft
                  </span>
                  <span className="badge bg-secondary-subtle text-secondary border">
                    {jobs?.closed ?? 0} Closed
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 3: Applicant Pipeline */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                      Active Pipeline
                    </span>
                    <div className="fs-3 fw-bold text-info mt-1 mb-0">
                      {applications?.total ?? 0}
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-info">
                    <i className="bi bi-file-earmark-person" />
                  </div>
                </div>
                <div className="pt-2 border-top small text-muted d-flex flex-wrap gap-2">
                  <span className="badge bg-warning-subtle text-warning-emphasis border">
                    {applications?.stages?.underReview ?? 0} Review
                  </span>
                  <span className="badge bg-primary-subtle text-primary border">
                    {applications?.stages?.interview ?? 0} Interview
                  </span>
                  <span className="badge bg-success-subtle text-success border">
                    {(applications?.stages?.selected || 0) + (applications?.stages?.hired || 0) + (applications?.stages?.offered || 0)} Hired
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 4: Interview Rounds */}
            <div className="col-12 col-sm-6 col-xl-3">
              <div className="iq-card p-3 p-md-4 h-100">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                      Interview Operations
                    </span>
                    <div className="fs-3 fw-bold text-warning-emphasis mt-1 mb-0">
                      {interviews?.scheduled ?? 0}
                      <span className="text-muted fs-6 fw-normal ms-1">Upcoming</span>
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-warning">
                    <i className="bi bi-camera-video" />
                  </div>
                </div>
                <div className="pt-2 border-top small text-muted d-flex flex-wrap gap-2">
                  <span className="badge bg-primary-subtle text-primary border">
                    {interviews?.inProgress ?? 0} In Progress
                  </span>
                  <span className="badge bg-success-subtle text-success border">
                    {interviews?.completed ?? 0} Completed
                  </span>
                  <span className="badge bg-secondary-subtle text-secondary border">
                    {interviews?.cancelled ?? 0} Cancelled
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Subscription Overview Card */}
          <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 iq-ca-mobile-sub-card">
              <div className="d-flex align-items-center gap-3">
                <div className="iq-icon-pill iq-icon-pill-primary">
                  <i className="bi bi-shield-shaded" />
                </div>
                <div>
                  <div className="d-flex align-items-center gap-2 mb-1 iq-ca-mobile-wrap">
                    <h2 className="h6 fw-bold mb-0 text-dark">Subscription & Entitlements</h2>
                    {renderPlanBadge(subscription?.plan)}
                    {renderStatusBadge(subscription?.status)}
                  </div>
                  <p className="text-muted small mb-0">
                    Plan rate: ₹{subscription?.price?.toLocaleString("en-IN") || 0} / {subscription?.billingCycle?.toLowerCase()} •{" "}
                    {subscription?.endDate ? (
                      <>Valid through {new Date(subscription.endDate).toLocaleDateString()}</>
                    ) : (
                      "Active subscription"
                    )}
                  </p>
                </div>
              </div>

              <div className="d-flex align-items-center gap-2 iq-ca-mobile-sub-actions">
                <span className="badge bg-light text-dark border px-3 py-2 fw-medium">
                  {subscription?.daysRemaining !== null
                    ? subscription?.daysRemaining > 0
                      ? `${subscription.daysRemaining} Days Left`
                      : subscription?.daysRemaining === 0
                      ? "Expires Today"
                      : "Expired"
                    : "Continuous Service"}
                </span>
                <Link
                  to="/company-admin/subscription"
                  className="btn btn-sm btn-outline-primary"
                >
                  View Details
                </Link>
              </div>
            </div>
          </div>

          {/* Analytics Chart & Pipeline Funnel Grid */}
          <div className="row g-4 mb-4">
            <div className="col-12 col-xl-8">
              <CompanyAnalyticsCharts
                timeSeries={analyticsData?.timeSeries || []}
                loading={analyticsLoading}
              />
            </div>
            <div className="col-12 col-xl-4">
              <RecruitmentPipelineFunnel
                funnel={analyticsData?.funnel && analyticsData.funnel.applied?.count > 0 ? analyticsData.funnel : (applications?.funnel || {})}
                loading={analyticsLoading}
              />
            </div>
          </div>

          {/* Operational Grid: Upcoming Interviews & Recent Activities */}
          <div className="row g-4 mb-4">
            <div className="col-12 col-lg-6">
              <UpcomingInterviewsCard
                interviews={upcomingInterviews}
                loading={upcomingLoading}
              />
            </div>
            <div className="col-12 col-lg-6">
              <CompanyRecentActivities
                activities={recentActivities}
                loading={activitiesLoading}
              />
            </div>
          </div>

          {/* ===================== USER & TEAM MANAGEMENT HUB ===================== */}
          <div id="user-management-hub" className="iq-card p-4 shadow-sm mb-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 border-bottom pb-3 mb-4">
              <div>
                <div className="d-flex align-items-center gap-2 mb-1">
                  <h2 className="h5 fw-bold mb-0 text-dark">User & Team Management</h2>
                  <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1" style={{ fontSize: "11px" }}>
                    Active Directory
                  </span>
                </div>
                <p className="text-muted small mb-0">
                  Provision, monitor, and manage recruiters, interviewers, candidates, and administrators for <strong>{company?.name || "your workspace"}</strong>.
                </p>
              </div>

              {/* Navigation Pill Tabs */}
              <ul className="nav nav-pills gap-2 iq-ca-mobile-tabs" role="tablist">
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                      activeTab === "recruiters"
                        ? "btn-primary text-white shadow-sm"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => handleTabChange("recruiters")}
                    role="tab"
                    aria-selected={activeTab === "recruiters"}
                  >
                    <i className="bi bi-people-fill" />
                    <span>Recruiters</span>
                    <span className={`badge rounded-pill ${activeTab === "recruiters" ? "bg-white text-primary" : "bg-primary-subtle text-primary"}`}>
                      {users?.recruiters?.total ?? 0}
                    </span>
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                      activeTab === "interviewers"
                        ? "btn-primary text-white shadow-sm"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => handleTabChange("interviewers")}
                    role="tab"
                    aria-selected={activeTab === "interviewers"}
                  >
                    <i className="bi bi-person-badge" />
                    <span>Interviewers</span>
                    <span className={`badge rounded-pill ${activeTab === "interviewers" ? "bg-white text-primary" : "bg-info-subtle text-info"}`}>
                      {users?.interviewers?.total ?? 0}
                    </span>
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                      activeTab === "candidates"
                        ? "btn-primary text-white shadow-sm"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => handleTabChange("candidates")}
                    role="tab"
                    aria-selected={activeTab === "candidates"}
                  >
                    <i className="bi bi-person-lines-fill" />
                    <span>Candidates</span>
                    <span
                      className="badge rounded-pill"
                      style={{
                        backgroundColor: activeTab === "candidates" ? "#ffffff" : "rgba(124, 58, 237, 0.15)",
                        color: activeTab === "candidates" ? "#7c3aed" : "#7c3aed",
                      }}
                    >
                      {users?.candidates?.total ?? 0}
                    </span>
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                      activeTab === "jobs"
                        ? "btn-primary text-white shadow-sm"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => handleTabChange("jobs")}
                    role="tab"
                    aria-selected={activeTab === "jobs"}
                  >
                    <i className="bi bi-briefcase" />
                    <span>Jobs</span>
                    <span className={`badge rounded-pill ${activeTab === "jobs" ? "bg-white text-primary" : "bg-primary-subtle text-primary"}`}>
                      {jobs?.total ?? 0}
                    </span>
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                      activeTab === "interviews"
                        ? "btn-primary text-white shadow-sm"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => handleTabChange("interviews")}
                    role="tab"
                    aria-selected={activeTab === "interviews"}
                  >
                    <i className="bi bi-calendar-event" />
                    <span>Interviews</span>
                    <span className={`badge rounded-pill ${activeTab === "interviews" ? "bg-white text-primary" : "bg-primary-subtle text-primary"}`}>
                      {interviews?.total ?? 0}
                    </span>
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    type="button"
                    className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                      activeTab === "admins"
                        ? "btn-primary text-white shadow-sm"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => handleTabChange("admins")}
                    role="tab"
                    aria-selected={activeTab === "admins"}
                  >
                    <i className="bi bi-shield-check" />
                    <span>Admins</span>
                    <span className={`badge rounded-pill ${activeTab === "admins" ? "bg-white text-primary" : "bg-secondary-subtle text-secondary"}`}>
                      {admins.length}
                    </span>
                  </button>
                </li>
              </ul>
            </div>

            {/* Tab Content Panes */}
            <div className="tab-content">
              {activeTab === "recruiters" && (
                <RecruiterManagement embedded={true} onMutated={fetchOverview} />
              )}

              {activeTab === "interviewers" && (
                <InterviewerManagement embedded={true} onMutated={fetchOverview} />
              )}

              {activeTab === "candidates" && (
                <CandidateManagement embedded={true} onMutated={fetchOverview} />
              )}

              {activeTab === "jobs" && (
                <JobManagement embedded={true} onMutated={fetchOverview} />
              )}

              {activeTab === "interviews" && (
                <InterviewManagement embedded={true} />
              )}

              {activeTab === "admins" && (
                <div>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <div>
                      <h3 className="h6 fw-bold mb-1 text-dark">Company Administrators Directory</h3>
                      <p className="text-muted small mb-0">
                        Authorized company administrators with full administrative authority over hiring panels.
                      </p>
                    </div>
                    <span className="badge bg-secondary-subtle text-secondary border px-2 py-1">
                      Platform Provisioned
                    </span>
                  </div>

                  {admins.length === 0 ? (
                    <div className="text-center py-5 text-muted small bg-light rounded border">
                      No administrators found for this company.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light small">
                          <tr>
                            <th>Administrator</th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Status</th>
                            <th>Email Verified</th>
                            <th>Assigned Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {admins.map((adm) => (
                            <tr key={adm._id}>
                              <td>
                                <div className="d-flex align-items-center gap-2">
                                  <div
                                    className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                                    style={{ width: "32px", height: "32px", fontSize: "12px" }}
                                  >
                                    {adm.firstName?.charAt(0) || "A"}
                                  </div>
                                  <span className="fw-semibold text-dark">
                                    {adm.firstName} {adm.lastName}
                                  </span>
                                </div>
                              </td>
                              <td className="text-muted small">{adm.email}</td>
                              <td className="text-muted small">{adm.phone || "—"}</td>
                              <td>
                                {adm.isActive ? (
                                  <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
                                    ● Active
                                  </span>
                                ) : (
                                  <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                                    ● Pending Setup
                                  </span>
                                )}
                              </td>
                              <td>
                                {adm.isEmailVerified ? (
                                  <span className="text-success small fw-medium">✓ Verified</span>
                                ) : (
                                  <span className="text-secondary small">Unverified</span>
                                )}
                              </td>
                              <td className="text-muted small">
                                {adm.createdAt
                                  ? new Date(adm.createdAt).toLocaleDateString()
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ===================== EDIT COMPANY PROFILE MODAL ===================== */}
      {showEditModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold">Edit Company Profile</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                ></button>
              </div>

              <form onSubmit={handleEditSubmit} noValidate>
                <div className="modal-body p-4">
                  <div className="alert alert-info border-0 small mb-4">
                    🔒 <strong>Platform Security:</strong> Company Email and Workspace Status are platform-governed fields and can only be altered by a Super Administrator.
                  </div>

                  <div className="row g-3">
                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">
                        Company Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="name"
                        className={`form-control ${formErrors.name ? "is-invalid" : ""}`}
                        value={formData.name}
                        onChange={handleInputChange}
                      />
                      {formErrors.name && (
                        <div className="invalid-feedback">{formErrors.name}</div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">
                        Official Email <span className="text-muted">(Locked)</span>
                      </label>
                      <input
                        type="email"
                        className="form-control bg-light text-muted"
                        value={company?.email || ""}
                        disabled
                        readOnly
                      />
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Phone Number</label>
                      <input
                        type="text"
                        name="phone"
                        className="form-control"
                        placeholder="+91 (555) 000-0000"
                        value={formData.phone}
                        onChange={handleInputChange}
                      />
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Website</label>
                      <input
                        type="url"
                        name="website"
                        className={`form-control ${formErrors.website ? "is-invalid" : ""}`}
                        placeholder="https://example.com"
                        value={formData.website}
                        onChange={handleInputChange}
                      />
                      {formErrors.website && (
                        <div className="invalid-feedback">{formErrors.website}</div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Industry</label>
                      <input
                        type="text"
                        name="industry"
                        className="form-control"
                        placeholder="e.g. Software, Finance, Healthcare"
                        value={formData.industry}
                        onChange={handleInputChange}
                      />
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Organization Size</label>
                      <select
                        name="companySize"
                        className="form-select"
                        value={formData.companySize}
                        onChange={handleInputChange}
                      >
                        <option value="">Select size</option>
                        {COMPANY_SIZES.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz} employees
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label mb-2">Company Logo</label>
                      <div className="d-flex align-items-center gap-3 p-3 rounded bg-light border">
                        <div className="position-relative">
                          {formData.logo ? (
                            <img
                              src={formData.logo}
                              alt="Company Logo"
                              className="rounded-3 border border-2 border-primary object-fit-cover shadow-sm"
                              style={{ width: "68px", height: "68px" }}
                              onError={() => setFormData((prev) => ({ ...prev, logo: "" }))}
                            />
                          ) : (
                            <div
                              className="rounded-3 d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                              style={{
                                width: "68px",
                                height: "68px",
                                background: "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                                fontSize: "24px",
                              }}
                            >
                              {(formData.name?.charAt(0) || company?.name?.charAt(0) || "C").toUpperCase()}
                            </div>
                          )}
                        </div>

                        <div className="flex-grow-1">
                          <div className="fw-semibold text-dark mb-1">Company Brand Logo</div>
                          <div className="d-flex flex-wrap align-items-center gap-2">
                            <input
                              type="file"
                              ref={logoInputRef}
                              onChange={handleLogoUpload}
                              accept="image/*"
                              style={{ display: "none" }}
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => logoInputRef.current?.click()}
                            >
                              📷 {formData.logo ? "Change Logo" : "Upload Logo"}
                            </button>
                            {formData.logo && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={handleRemoveLogo}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="text-muted small mt-1" style={{ fontSize: "11px" }}>
                            PNG, JPG, WEBP, or SVG (Max 5MB)
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label">Office Address</label>
                      <textarea
                        name="address"
                        className="form-control"
                        rows="2"
                        placeholder="Street, City, State, Country"
                        value={formData.address}
                        onChange={handleInputChange}
                      ></textarea>
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label">Company Description</label>
                      <textarea
                        name="description"
                        className="form-control"
                        rows="3"
                        placeholder="Brief overview of the organization and mission"
                        value={formData.description}
                        onChange={handleInputChange}
                      ></textarea>
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowEditModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving Changes..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CompanyAdminDashboard;