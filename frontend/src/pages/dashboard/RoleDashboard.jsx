import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getCompanies } from "../../services/companyService";
import { getRecruiterJobsOverview } from "../../services/jobService";
import { getCandidateApplicationsOverview } from "../../services/candidateJobService";
import { getRecruiterApplicationsOverview } from "../../services/applicationManagementService";
import { getRecruiterDashboardOverview } from "../../services/dashboardService";
import {
  getInterviewsOverview,
  getInterviewerInterviews,
  getCandidateInterviews,
} from "../../services/interviewService";
import InterviewerManagement from "../companyAdmin/InterviewerManagement";
import CandidateManagement from "../companyAdmin/CandidateManagement";
import usePageTitle from "../../hooks/usePageTitle";

function RoleDashboard() {
  const { user } = useAuth();
  usePageTitle(
    user?.role === "RECRUITER"
      ? "Recruiter Dashboard"
      : user?.role === "INTERVIEWER"
      ? "Interviewer Dashboard"
      : user?.role === "CANDIDATE"
      ? "Candidate Portal"
      : "Dashboard"
  );

  const [companyStats, setCompanyStats] = useState({ total: null, loading: false });
  const [recruiterJobStats, setRecruiterJobStats] = useState({
    total: 0,
    published: 0,
    draft: 0,
    closed: 0,
    archived: 0,
    recentJobs: [],
    loading: false,
  });

  const [recruiterAppStats, setRecruiterAppStats] = useState({
    totalApplications: 0,
    activeCount: 0,
    stages: {
      applied: 0,
      underReview: 0,
      shortlisted: 0,
      interview: 0,
      selected: 0,
      rejected: 0,
      withdrawn: 0,
    },
    conversionRates: {},
    jobWiseSummary: [],
    recentApplications: [],
    loading: false,
  });

  const [candidateOverview, setCandidateOverview] = useState({
    totalApplications: 0,
    activeCount: 0,
    stages: {
      applied: 0,
      underReview: 0,
      shortlisted: 0,
      interview: 0,
      selected: 0,
      rejected: 0,
      withdrawn: 0,
    },
    recentApplications: [],
    timeline: [],
    loading: false,
  });

  const [recruiterDirectoryStats, setRecruiterDirectoryStats] = useState({
    interviewersCount: 0,
    candidatesCount: 0,
  });
  const [recruiterTab, setRecruiterTab] = useState("interviewers");

  // Interview state for Recruiter
  const [recruiterInterviewStats, setRecruiterInterviewStats] = useState({
    stats: {
      total: 0,
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
      upcoming24h: 0,
    },
    upcomingInterviews: [],
    recentInterviews: [],
    loading: false,
  });

  // Interview state for Interviewer
  const [interviewerSchedule, setInterviewerSchedule] = useState({
    interviews: [],
    stats: {
      totalAssigned: 0,
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
    },
    loading: false,
    timeframe: "upcoming",
  });
  const [selectedInterviewerInterview, setSelectedInterviewerInterview] = useState(null);
  const [showInterviewerModal, setShowInterviewerModal] = useState(false);

  // Interview state for Candidate
  const [candidateInterviews, setCandidateInterviews] = useState({
    interviews: [],
    stats: {
      totalRounds: 0,
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
    },
    loading: false,
    timeframe: "upcoming",
  });

  const fetchRecruiterDirectory = () => {
    getRecruiterDashboardOverview()
      .then((res) => {
        if (res.success) {
          setRecruiterDirectoryStats({
            interviewersCount: res.data?.stats?.interviewersCount ?? 0,
            candidatesCount: res.data?.stats?.candidatesCount ?? 0,
          });
        }
      })
      .catch((err) => {
        console.error("Failed to load recruiter directory overview:", err);
      });
  };

  useEffect(() => {
    let isMounted = true;
    if (user?.role === "SUPER_ADMIN") {
      getCompanies({ limit: 1 })
        .then((res) => {
          if (isMounted && res.success) {
            setCompanyStats({ total: res.data.pagination.total, loading: false });
          }
        })
        .catch(() => {
          if (isMounted) setCompanyStats({ total: 0, loading: false });
        });
    } else if (user?.role === "RECRUITER") {
      setRecruiterJobStats((prev) => ({ ...prev, loading: true }));
      setRecruiterAppStats((prev) => ({ ...prev, loading: true }));

      // Fetch directory stats (interviewers & candidates count)
      fetchRecruiterDirectory();

      // Fetch jobs overview
      getRecruiterJobsOverview()
        .then((res) => {
          if (isMounted && res.success) {
            const data = res.data?.overview || res.data || {};
            setRecruiterJobStats({
              total: data.total ?? 0,
              published: data.published ?? 0,
              draft: data.draft ?? 0,
              closed: data.closed ?? 0,
              archived: data.archived ?? 0,
              recentJobs: data.recentJobs || [],
              loading: false,
            });
          }
        })
        .catch((err) => {
          console.error("Failed to load recruiter job overview:", err);
          if (isMounted) setRecruiterJobStats((prev) => ({ ...prev, loading: false }));
        });

      // Fetch applications overview & pipeline analytics
      getRecruiterApplicationsOverview()
        .then((res) => {
          if (isMounted && res.success) {
            const data = res.data || {};
            setRecruiterAppStats({
              totalApplications: data.totalApplications ?? 0,
              activeCount: data.activeCount ?? 0,
              stages: data.stages || {
                applied: 0,
                underReview: 0,
                shortlisted: 0,
                interview: 0,
                selected: 0,
                rejected: 0,
                withdrawn: 0,
              },
              conversionRates: data.conversionRates || {},
              jobWiseSummary: data.jobWiseSummary || [],
              recentApplications: data.recentApplications || [],
              loading: false,
            });
          }
        })
        .catch((err) => {
          console.error("Failed to load recruiter applications overview:", err);
          if (isMounted) setRecruiterAppStats((prev) => ({ ...prev, loading: false }));
        });

      // Fetch interviews overview for recruiter
      setRecruiterInterviewStats((prev) => ({ ...prev, loading: true }));
      getInterviewsOverview()
        .then((res) => {
          if (isMounted && res.success) {
            const data = res.data || {};
            setRecruiterInterviewStats({
              stats: data.stats || {
                total: 0,
                scheduled: 0,
                inProgress: 0,
                completed: 0,
                cancelled: 0,
                upcoming24h: 0,
              },
              upcomingInterviews: data.upcomingInterviews || [],
              recentInterviews: data.recentInterviews || [],
              loading: false,
            });
          }
        })
        .catch((err) => {
          console.error("Failed to load recruiter interviews overview:", err);
          if (isMounted) setRecruiterInterviewStats((prev) => ({ ...prev, loading: false }));
        });
    } else if (user?.role === "INTERVIEWER") {
      setInterviewerSchedule((prev) => ({ ...prev, loading: true }));
      getInterviewerInterviews({ timeframe: "upcoming" })
        .then((res) => {
          if (isMounted && res.success) {
            setInterviewerSchedule({
              interviews: res.data.interviews || [],
              stats: res.data.stats || {
                totalAssigned: 0,
                scheduled: 0,
                inProgress: 0,
                completed: 0,
                cancelled: 0,
              },
              loading: false,
              timeframe: "upcoming",
            });
          }
        })
        .catch((err) => {
          console.error("Failed to load interviewer schedule:", err);
          if (isMounted) setInterviewerSchedule((prev) => ({ ...prev, loading: false }));
        });
    } else if (user?.role === "CANDIDATE") {
      setCandidateOverview((prev) => ({ ...prev, loading: true }));
      getCandidateApplicationsOverview()
        .then((res) => {
          if (isMounted && res.success) {
            const data = res.data || {};
            setCandidateOverview({
              totalApplications: data.totalApplications ?? 0,
              activeCount: data.activeCount ?? 0,
              stages: data.stages || {
                applied: 0,
                underReview: 0,
                shortlisted: 0,
                interview: 0,
                selected: 0,
                rejected: 0,
                withdrawn: 0,
              },
              recentApplications: data.recentApplications || [],
              timeline: data.timeline || [],
              loading: false,
            });
          }
        })
        .catch((err) => {
          console.error("Failed to load candidate applications overview:", err);
          if (isMounted) setCandidateOverview((prev) => ({ ...prev, loading: false }));
        });

      // Fetch candidate interview rounds
      setCandidateInterviews((prev) => ({ ...prev, loading: true }));
      getCandidateInterviews({ timeframe: "upcoming", limit: 5 })
        .then((res) => {
          if (isMounted && res.success) {
            setCandidateInterviews({
              interviews: res.data.interviews || [],
              stats: res.data.stats || {
                totalRounds: 0,
                scheduled: 0,
                inProgress: 0,
                completed: 0,
                cancelled: 0,
              },
              loading: false,
              timeframe: "upcoming",
            });
          }
        })
        .catch((err) => {
          console.error("Failed to load candidate interviews:", err);
          if (isMounted) setCandidateInterviews((prev) => ({ ...prev, loading: false }));
        });
    }
    return () => {
      isMounted = false;
    };
  }, [user?.role]);

  const handleInterviewerTimeframeChange = (tf) => {
    setInterviewerSchedule((prev) => ({ ...prev, loading: true, timeframe: tf }));
    getInterviewerInterviews({ timeframe: tf })
      .then((res) => {
        if (res.success) {
          setInterviewerSchedule({
            interviews: res.data.interviews || [],
            stats: res.data.stats || {
              totalAssigned: 0,
              scheduled: 0,
              inProgress: 0,
              completed: 0,
              cancelled: 0,
            },
            loading: false,
            timeframe: tf,
          });
        }
      })
      .catch((err) => {
        console.error("Failed to update interviewer schedule timeframe:", err);
        setInterviewerSchedule((prev) => ({ ...prev, loading: false }));
      });
  };

  // ==========================================
  // RECRUITER ROLE VIEW
  // ==========================================
  if (user?.role === "RECRUITER") {
    return (
      <div className="iq-page-content">
        {/* Page Header */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <h1 className="h4 fw-bold mb-1 text-dark">Recruitment Pipeline</h1>
            <p className="text-muted small mb-0">
              Track candidate pipelines, interview workflows, and active requisitions.
            </p>
          </div>

          <div className="d-flex align-items-center gap-2">
            <Link to="/recruiter/interviews" className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-2 text-decoration-none">
              <i className="bi bi-calendar-event" />
              <span>Interviews</span>
            </Link>
            <Link to="/recruiter/interviewers" className="btn btn-sm btn-outline-info d-inline-flex align-items-center gap-2 text-decoration-none">
              <i className="bi bi-person-badge" />
              <span>Interviewers ({recruiterDirectoryStats.interviewersCount})</span>
            </Link>
            <Link to="/recruiter/candidates" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2 text-decoration-none">
              <i className="bi bi-person-lines-fill" />
              <span>Candidates ({recruiterDirectoryStats.candidatesCount})</span>
            </Link>
            <Link to="/recruiter/applications" className="btn btn-sm btn-outline-dark d-inline-flex align-items-center gap-2 text-decoration-none">
              <i className="bi bi-inbox" />
              <span>Applications</span>
            </Link>
            <Link to="/recruiter/jobs" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-2 text-decoration-none">
              <i className="bi bi-briefcase" />
              <span>Jobs ({recruiterJobStats.total})</span>
            </Link>
            <Link to="/recruiter/jobs?action=create" className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2 text-decoration-none">
              <i className="bi bi-plus-lg" />
              <span>Post Job</span>
            </Link>
          </div>
        </div>

        {/* 4 Minimal Metric Widgets */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Active Openings
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {recruiterJobStats.loading ? (
                      <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                    ) : (
                      recruiterJobStats.published
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-primary">
                  <i className="bi bi-briefcase" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-primary fw-medium">{recruiterJobStats.draft} Drafts</span>
                <span>{recruiterJobStats.total} Total</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Total Applications
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {recruiterAppStats.loading ? (
                      <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                    ) : (
                      recruiterAppStats.totalApplications
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-info">
                  <i className="bi bi-file-earmark-person" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-primary fw-medium">{recruiterAppStats.activeCount} active in pipeline</span>
                <span>{recruiterAppStats.stages?.applied || 0} New</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Interviews Scheduled
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {recruiterAppStats.loading ? (
                      <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                    ) : (
                      recruiterAppStats.stages?.interview || 0
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-success">
                  <i className="bi bi-calendar-event" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-success fw-medium">{recruiterAppStats.stages?.shortlisted || 0} Shortlisted</span>
                <span>Active Rounds</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Offer Conversion
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {recruiterAppStats.loading ? (
                      <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                    ) : (
                      `${recruiterAppStats.conversionRates?.overallSelectedRate || 0}%`
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-warning">
                  <i className="bi bi-graph-up-arrow" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-success fw-medium">{recruiterAppStats.stages?.selected || 0} Selected</span>
                <span>{recruiterAppStats.stages?.rejected || 0} Rejected</span>
              </div>
            </div>
          </div>
        </div>

        {/* Hiring Funnel & Pipeline Overview */}
        <div className="iq-card p-3 p-md-4 mb-4">
          <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
            <div>
              <h2 className="h6 fw-bold mb-0 text-dark">Recruitment Pipeline Funnel</h2>
              <p className="text-muted small mb-0">Live candidate progression across hiring stages</p>
            </div>
            <Link to="/recruiter/applications" className="badge bg-light text-primary border text-decoration-none small px-2 py-1">
              View All Applications &rarr;
            </Link>
          </div>

          <div className="row g-2 text-center pt-2">
            {[
              {
                label: "Applied",
                count: recruiterAppStats.stages?.applied || 0,
                pct: "Initial Review",
                color: "text-primary",
              },
              {
                label: "Under Review",
                count: recruiterAppStats.stages?.underReview || 0,
                pct: `${recruiterAppStats.conversionRates?.appliedToUnderReview || 0}% conversion`,
                color: "text-warning",
              },
              {
                label: "Shortlisted",
                count: recruiterAppStats.stages?.shortlisted || 0,
                pct: `${recruiterAppStats.conversionRates?.underReviewToShortlisted || 0}% conversion`,
                color: "text-info",
              },
              {
                label: "Interview",
                count: recruiterAppStats.stages?.interview || 0,
                pct: `${recruiterAppStats.conversionRates?.shortlistedToInterview || 0}% conversion`,
                color: "text-primary",
              },
              {
                label: "Selected",
                count: recruiterAppStats.stages?.selected || 0,
                pct: `${recruiterAppStats.conversionRates?.interviewToSelected || 0}% from interview`,
                color: "text-success",
              },
            ].map((stage, idx) => (
              <div key={idx} className="col-12 col-sm">
                <div className="p-3 bg-light rounded border h-100">
                  <div className="small text-muted fw-semibold mb-1" style={{ fontSize: "11px" }}>{stage.label}</div>
                  <div className={`h4 fw-bold mb-1 ${stage.color}`}>{stage.count}</div>
                  <div className="small text-muted" style={{ fontSize: "11px" }}>{stage.pct}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 pt-2 border-top small text-muted">
            <div className="d-flex align-items-center gap-3">
              <span>Rejected: <strong className="text-danger">{recruiterAppStats.stages?.rejected || 0}</strong></span>
              <span>Withdrawn: <strong className="text-secondary">{recruiterAppStats.stages?.withdrawn || 0}</strong></span>
            </div>
            <span>Overall Select Rate: <strong className="text-success">{recruiterAppStats.conversionRates?.overallSelectedRate || 0}%</strong></span>
          </div>
        </div>

        {/* Interview Operations & Calendar Highlights */}
        <div className="iq-card p-3 p-md-4 mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3 border-bottom pb-2">
            <div>
              <h2 className="h6 fw-bold mb-0 text-dark">Interview Operations & Live Calendar</h2>
              <p className="text-muted small mb-0">Candidate assessment rounds, panel scheduling, and upcoming sessions</p>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link to="/recruiter/interviews" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 text-decoration-none">
                <i className="bi bi-calendar3" />
                <span>Calendar & Hub</span>
              </Link>
              <Link to="/recruiter/interviews" className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-1 text-decoration-none">
                <i className="bi bi-plus-lg" />
                <span>Schedule Interview</span>
              </Link>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="row g-2 text-center mb-3">
            {[
              { label: "Total Scheduled", count: recruiterInterviewStats.stats.total, color: "text-dark" },
              { label: "Upcoming Confirmed", count: recruiterInterviewStats.stats.scheduled, color: "text-primary" },
              { label: "In Progress", count: recruiterInterviewStats.stats.inProgress, color: "text-warning" },
              { label: "Completed", count: recruiterInterviewStats.stats.completed, color: "text-success" },
              { label: "Cancelled", count: recruiterInterviewStats.stats.cancelled, color: "text-secondary" },
              { label: "Next 24 Hours", count: recruiterInterviewStats.stats.upcoming24h, color: "text-danger" },
            ].map((st, sIdx) => (
              <div key={sIdx} className="col-6 col-md-2">
                <div className="p-2 bg-light rounded border h-100">
                  <div className="small text-muted fw-semibold mb-1" style={{ fontSize: "11px" }}>{st.label}</div>
                  <div className={`h5 fw-bold mb-0 ${st.color}`}>{st.count}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Upcoming sessions list */}
          {recruiterInterviewStats.loading ? (
            <div className="text-center py-4 text-muted small">
              <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
              Loading interviews...
            </div>
          ) : recruiterInterviewStats.upcomingInterviews?.length === 0 ? (
            <div className="text-center py-4 bg-light rounded border">
              <i className="bi bi-calendar-check text-muted fs-3 d-block mb-2" />
              <p className="text-muted small mb-2">No upcoming interviews scheduled for this pipeline.</p>
              <Link to="/recruiter/interviews" className="btn btn-sm btn-outline-primary">
                Schedule First Interview
              </Link>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light small">
                  <tr>
                    <th>Scheduled Date</th>
                    <th>Interview Round</th>
                    <th>Candidate</th>
                    <th>Requisition</th>
                    <th>Format & Link</th>
                    <th>Panel</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {recruiterInterviewStats.upcomingInterviews.map((iv) => {
                    const scheduledDate = new Date(iv.scheduledAt);
                    const candName =
                      iv.candidateId?.fullName ||
                      (iv.candidateId?.firstName
                        ? `${iv.candidateId.firstName} ${iv.candidateId.lastName || ""}`.trim()
                        : iv.candidateId?.email || "Candidate");

                    return (
                      <tr key={iv._id}>
                        <td>
                          <div className="fw-semibold text-dark">
                            {scheduledDate.toLocaleDateString([], { month: "short", day: "numeric", weekday: "short" })}
                          </div>
                          <div className="text-muted small">
                            {scheduledDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ({iv.duration}m)
                          </div>
                        </td>
                        <td>
                          <div className="fw-bold text-dark">{iv.title}</div>
                          <span className="badge bg-primary-subtle text-primary border small">{iv.status}</span>
                        </td>
                        <td>
                          <div className="fw-semibold text-dark">{candName}</div>
                          <div className="text-muted small">{iv.candidateId?.email}</div>
                        </td>
                        <td>
                          <div className="text-dark">{iv.jobId?.title || "Requisition"}</div>
                          <div className="text-muted small">{iv.jobId?.department || "General"}</div>
                        </td>
                        <td>
                          <span className="badge bg-light text-dark border me-1">
                            {iv.interviewType}
                          </span>
                          {iv.interviewType === "ONLINE" && iv.meetingLink && !iv.meetingLink.startsWith("/interview-room") && (
                            <a
                              href={iv.meetingLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary text-decoration-none small d-inline-block text-truncate"
                              style={{ maxWidth: "120px" }}
                            >
                              Join Link
                            </a>
                          )}
                        </td>
                        <td>
                          {iv.interviewers?.length > 0 ? (
                            <span className="small text-muted">
                              {iv.interviewers.map((i) => i.firstName || i.email).join(", ")}
                            </span>
                          ) : (
                            <span className="badge bg-warning-subtle text-warning border small">Unassigned</span>
                          )}
                        </td>
                        <td className="text-end">
                          <Link to="/recruiter/interviews" className="btn btn-sm btn-outline-secondary" style={{ fontSize: "12px" }}>
                            Manage
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Job Requisitions */}
        <div className="iq-card p-3 p-md-4 mb-4">
          <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
            <div>
              <h2 className="h6 fw-bold mb-0 text-dark">Recent Job Requisitions</h2>
              <p className="text-muted small mb-0">Latest job openings managed for your organization</p>
            </div>
            <Link to="/recruiter/jobs" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 text-decoration-none">
              <span>View All Jobs</span>
              <i className="bi bi-arrow-right" />
            </Link>
          </div>

          {recruiterJobStats.loading ? (
            <div className="text-center py-4 text-muted small">
              <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
              Loading requisitions...
            </div>
          ) : recruiterJobStats.recentJobs?.length === 0 ? (
            <div className="text-center py-4">
              <i className="bi bi-briefcase text-muted fs-2 d-block mb-2" />
              <p className="text-muted small mb-2">No job requisitions created yet.</p>
              <Link to="/recruiter/jobs?action=create" className="btn btn-sm btn-primary">
                <i className="bi bi-plus-lg me-1" />
                Post Your First Job
              </Link>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light small">
                  <tr>
                    <th>Job Title</th>
                    <th>Department</th>
                    <th>Type & Workplace</th>
                    <th>Experience</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recruiterJobStats.recentJobs.map((job) => {
                    const statusClass =
                      job.status === "PUBLISHED"
                        ? "bg-success-subtle text-success border-success-subtle"
                        : job.status === "DRAFT"
                        ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                        : job.status === "CLOSED"
                        ? "bg-danger-subtle text-danger border-danger-subtle"
                        : "bg-secondary-subtle text-secondary border-secondary-subtle";

                    return (
                      <tr key={job._id}>
                        <td>
                          <div className="fw-semibold text-dark">{job.title}</div>
                          {job.location && (
                            <div className="text-muted small" style={{ fontSize: "11px" }}>
                              <i className="bi bi-geo-alt me-1" />
                              {job.location}
                            </div>
                          )}
                        </td>
                        <td className="small text-muted">{job.department || "General"}</td>
                        <td className="small text-muted">
                          <div>{job.employmentType?.replace("_", " ")}</div>
                          <div style={{ fontSize: "11px" }}>{job.workplaceType}</div>
                        </td>
                        <td className="small text-muted">
                          {job.experienceMin != null && job.experienceMax != null
                            ? `${job.experienceMin}-${job.experienceMax} yrs`
                            : job.experienceMin != null
                            ? `${job.experienceMin}+ yrs`
                            : "Not specified"}
                        </td>
                        <td>
                          <span className={`badge rounded-pill border px-2 py-1 ${statusClass}`}>
                            {job.status}
                          </span>
                        </td>
                        <td className="small text-muted">
                          {job.createdAt ? new Date(job.createdAt).toLocaleDateString() : "—"}
                        </td>
                        <td className="text-end">
                          <Link
                            to="/recruiter/jobs"
                            className="btn btn-sm btn-outline-secondary"
                            style={{ fontSize: "12px" }}
                          >
                            Manage
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Applications Queue */}
        <div className="iq-card p-3 p-md-4 mb-4">
          <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
            <div>
              <h2 className="h6 fw-bold mb-0 text-dark">Recent Candidate Applications</h2>
              <p className="text-muted small mb-0">Latest applications submitted for your managed requisitions</p>
            </div>
            <Link to="/recruiter/applications" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 text-decoration-none">
              <span>View All Applications</span>
              <i className="bi bi-arrow-right" />
            </Link>
          </div>

          {recruiterAppStats.loading ? (
            <div className="text-center py-4 text-muted small">
              <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
              Loading applications...
            </div>
          ) : recruiterAppStats.recentApplications?.length === 0 ? (
            <div className="text-center py-4">
              <i className="bi bi-inbox text-muted fs-2 d-block mb-2" />
              <p className="text-muted small mb-0">No candidate applications received yet.</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light small">
                  <tr>
                    <th>Candidate</th>
                    <th>Target Position</th>
                    <th>Status</th>
                    <th>Applied Date</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recruiterAppStats.recentApplications.map((app) => {
                    const candidateName =
                      app.candidateId?.fullName ||
                      (app.candidateId?.firstName
                        ? `${app.candidateId.firstName} ${app.candidateId.lastName || ""}`.trim()
                        : app.candidateId?.email || "Candidate");

                    const statusClass =
                      app.applicationStatus === "SELECTED"
                        ? "bg-success-subtle text-success border-success-subtle"
                        : app.applicationStatus === "REJECTED"
                        ? "bg-danger-subtle text-danger border-danger-subtle"
                        : app.applicationStatus === "WITHDRAWN"
                        ? "bg-secondary-subtle text-secondary border-secondary-subtle"
                        : app.applicationStatus === "INTERVIEW"
                        ? "bg-primary-subtle text-primary border-primary-subtle"
                        : app.applicationStatus === "SHORTLISTED"
                        ? "bg-info-subtle text-info-emphasis border-info-subtle"
                        : app.applicationStatus === "UNDER_REVIEW"
                        ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                        : "bg-light text-dark border";

                    return (
                      <tr key={app._id}>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <div
                              className="rounded-circle bg-light border text-dark d-flex align-items-center justify-content-center fw-semibold small"
                              style={{ width: "32px", height: "32px", fontSize: "12px" }}
                            >
                              {candidateName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="fw-semibold text-dark">{candidateName}</div>
                              {app.candidateId?.email && (
                                <div className="text-muted small" style={{ fontSize: "11px" }}>
                                  {app.candidateId.email}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="small text-muted">
                          <div className="fw-medium text-dark">{app.jobId?.title || "Requisition"}</div>
                          <div style={{ fontSize: "11px" }}>{app.jobId?.department || "General"}</div>
                        </td>
                        <td>
                          <span className={`badge rounded-pill border px-2 py-1 ${statusClass}`}>
                            {app.applicationStatus?.replace("_", " ")}
                          </span>
                        </td>
                        <td className="small text-muted">
                          {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : "—"}
                        </td>
                        <td className="text-end">
                          <Link
                            to="/recruiter/applications"
                            className="btn btn-sm btn-outline-secondary"
                            style={{ fontSize: "12px" }}
                          >
                            Review
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Job-Wise Application Summary */}
        {recruiterAppStats.jobWiseSummary?.length > 0 && (
          <div className="iq-card p-3 p-md-4">
            <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
              <div>
                <h2 className="h6 fw-bold mb-0 text-dark">Job-Wise Application Summary</h2>
                <p className="text-muted small mb-0">Requisition applicant distribution across active openings</p>
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light small">
                  <tr>
                    <th>Job Title</th>
                    <th>Department</th>
                    <th>Total Applicants</th>
                    <th>Under Review</th>
                    <th>Interviewing</th>
                    <th>Selected</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {recruiterAppStats.jobWiseSummary.map((item) => (
                    <tr key={item.jobId}>
                      <td className="fw-semibold text-dark">{item.title}</td>
                      <td className="text-muted">{item.department || "General"}</td>
                      <td>
                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                          {item.totalApplications} applicant{item.totalApplications !== 1 ? "s" : ""}
                        </span>
                      </td>
                      <td className="text-muted">{item.statusCounts?.underReview || 0}</td>
                      <td className="text-muted">{item.statusCounts?.interview || 0}</td>
                      <td>
                        <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1">
                          {item.statusCounts?.selected || 0}
                        </span>
                      </td>
                      <td className="text-end">
                        <Link
                          to={`/recruiter/applications?jobId=${item.jobId}`}
                          className="btn btn-sm btn-outline-secondary"
                          style={{ fontSize: "12px" }}
                        >
                          View Applicants
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Workspace Directory & Team Management */}
        <div className="iq-card p-3 p-md-4 mt-4" id="recruiter-directory">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3 border-bottom pb-3">
            <div>
              <div className="d-flex align-items-center gap-2">
                <h2 className="h5 fw-bold mb-0 text-dark">Workspace Directory & Talent Pool</h2>
              </div>
              <p className="text-muted small mb-0">
                Add and manage interview panel members and candidates for your organization.
              </p>
            </div>

            {/* Navigation Pill Tabs */}
            <ul className="nav nav-pills gap-2" role="tablist">
              <li className="nav-item">
                <button
                  type="button"
                  className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                    recruiterTab === "interviewers"
                      ? "btn-primary text-white shadow-sm"
                      : "btn-outline-secondary"
                  }`}
                  onClick={() => setRecruiterTab("interviewers")}
                  role="tab"
                  aria-selected={recruiterTab === "interviewers"}
                >
                  <i className="bi bi-person-badge" />
                  <span>Interviewers</span>
                  <span className={`badge rounded-pill ${recruiterTab === "interviewers" ? "bg-white text-primary" : "bg-info-subtle text-info"}`}>
                    {recruiterDirectoryStats.interviewersCount}
                  </span>
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`btn btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 fw-medium ${
                    recruiterTab === "candidates"
                      ? "btn-primary text-white shadow-sm"
                      : "btn-outline-secondary"
                  }`}
                  onClick={() => setRecruiterTab("candidates")}
                  role="tab"
                  aria-selected={recruiterTab === "candidates"}
                >
                  <i className="bi bi-person-lines-fill" />
                  <span>Candidates</span>
                  <span
                    className="badge rounded-pill"
                    style={{
                      backgroundColor: recruiterTab === "candidates" ? "#ffffff" : "rgba(124, 58, 237, 0.15)",
                      color: recruiterTab === "candidates" ? "#7c3aed" : "#7c3aed",
                    }}
                  >
                    {recruiterDirectoryStats.candidatesCount}
                  </span>
                </button>
              </li>
            </ul>
          </div>

          {/* Tab Content Panes */}
          <div className="tab-content">
            {recruiterTab === "interviewers" && (
              <InterviewerManagement embedded={true} onMutated={fetchRecruiterDirectory} />
            )}
            {recruiterTab === "candidates" && (
              <CandidateManagement embedded={true} onMutated={fetchRecruiterDirectory} />
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // INTERVIEWER ROLE VIEW
  // ==========================================
  if (user?.role === "INTERVIEWER") {
    return (
      <div className="iq-page-content">
        {/* Page Header */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <h1 className="h4 fw-bold mb-1 text-dark">Interviewer Desk</h1>
            <p className="text-muted small mb-0">
              Conduct technical interviews, score candidate capabilities, and review your assigned schedule.
            </p>
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2"
              onClick={() => handleInterviewerTimeframeChange(interviewerSchedule.timeframe)}
            >
              <i className="bi bi-arrow-clockwise" />
              <span>Refresh</span>
            </button>
            <Link
              to="/interviewer/schedule"
              className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2 text-decoration-none"
            >
              <i className="bi bi-calendar3" />
              <span>Full Schedule</span>
            </Link>
          </div>
        </div>

        {/* 4 Real Metric Widgets */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Upcoming Sessions
                  </span>
                  <div className="fs-3 fw-bold text-primary mt-1 mb-0">
                    {interviewerSchedule.loading ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      interviewerSchedule.stats.scheduled
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-primary">
                  <i className="bi bi-calendar-check" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-primary fw-medium">Confirmed</span>
                <span>Active Slots</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    In Progress
                  </span>
                  <div className="fs-3 fw-bold text-warning mt-1 mb-0">
                    {interviewerSchedule.loading ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      interviewerSchedule.stats.inProgress
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-warning">
                  <i className="bi bi-play-circle" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-warning fw-medium">Live Sessions</span>
                <span>In Room</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Completed Rounds
                  </span>
                  <div className="fs-3 fw-bold text-success mt-1 mb-0">
                    {interviewerSchedule.loading ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      interviewerSchedule.stats.completed
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-success">
                  <i className="bi bi-award" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-success fw-medium">Evaluated</span>
                <span>Finished</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Total Assigned
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {interviewerSchedule.loading ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      interviewerSchedule.stats.totalAssigned
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-info">
                  <i className="bi bi-calendar-event" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-info fw-medium">All Rounds</span>
                <span>Panel Duties</span>
              </div>
            </div>
          </div>
        </div>

        {/* Schedule & Evaluation Agenda */}
        <div className="row g-4">
          <div className="col-12 col-lg-8">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex flex-wrap align-items-center justify-content-between mb-3 border-bottom pb-2 gap-2">
                <div>
                  <h2 className="h6 fw-bold mb-0 text-dark">My Assigned Interviews</h2>
                  <p className="text-muted small mb-0">Candidate assessment sessions allocated to your panel</p>
                </div>

                <div className="btn-group btn-group-sm" role="group">
                  <button
                    type="button"
                    className={`btn ${interviewerSchedule.timeframe === "upcoming" ? "btn-primary text-white" : "btn-outline-secondary"}`}
                    onClick={() => handleInterviewerTimeframeChange("upcoming")}
                  >
                    Upcoming
                  </button>
                  <button
                    type="button"
                    className={`btn ${interviewerSchedule.timeframe === "past" ? "btn-primary text-white" : "btn-outline-secondary"}`}
                    onClick={() => handleInterviewerTimeframeChange("past")}
                  >
                    Past
                  </button>
                  <button
                    type="button"
                    className={`btn ${interviewerSchedule.timeframe === "all" ? "btn-primary text-white" : "btn-outline-secondary"}`}
                    onClick={() => handleInterviewerTimeframeChange("all")}
                  >
                    All
                  </button>
                </div>
              </div>

              {interviewerSchedule.loading ? (
                <div className="text-center py-5 text-muted small">
                  <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                  Loading interview schedule...
                </div>
              ) : interviewerSchedule.interviews.length === 0 ? (
                <div className="text-center py-5 bg-light rounded border text-muted small">
                  <i className="bi bi-calendar2-x fs-2 d-block mb-2 text-muted" />
                  No interview sessions found for the selected timeframe.
                </div>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {interviewerSchedule.interviews.map((s) => {
                    const scheduledDate = new Date(s.scheduledAt);
                    const formattedTime = scheduledDate.toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    const formattedDate = scheduledDate.toLocaleDateString([], {
                      month: "short",
                      day: "numeric",
                      weekday: "short",
                    });
                    const candName =
                      s.candidateId?.fullName ||
                      (s.candidateId?.firstName
                        ? `${s.candidateId.firstName} ${s.candidateId.lastName || ""}`.trim()
                        : s.candidateId?.email || "Candidate");

                    const statusBadgeClass =
                      s.status === "SCHEDULED"
                        ? "bg-primary-subtle text-primary border-primary-subtle"
                        : s.status === "IN_PROGRESS"
                        ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                        : s.status === "COMPLETED"
                        ? "bg-success-subtle text-success border-success-subtle"
                        : s.status === "CANCELLED"
                        ? "bg-danger-subtle text-danger border-danger-subtle"
                        : "bg-secondary-subtle text-secondary border-secondary-subtle";

                    return (
                      <div
                        key={s._id}
                        className="p-3 bg-white rounded-3 border shadow-xs d-flex flex-wrap align-items-center justify-content-between gap-3"
                        style={{ borderColor: "#e5e7eb" }}
                      >
                        <div className="d-flex align-items-start gap-3">
                          <div className="iq-icon-pill iq-icon-pill-primary">
                            <i
                              className={`bi ${
                                s.interviewType === "ONLINE"
                                  ? "bi-camera-video"
                                  : s.interviewType === "PHONE"
                                  ? "bi-telephone"
                                  : "bi-geo-alt"
                              }`}
                            />
                          </div>
                          <div>
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                              <span
                                className="badge bg-light text-dark border small px-2 py-1 fw-medium"
                                style={{ borderColor: "#e5e7eb" }}
                              >
                                {formattedDate} • {formattedTime} ({s.duration}m)
                              </span>
                              <span className="fw-semibold text-dark">{candName}</span>
                              <span className="text-muted small">• {s.jobId?.title || "Role"}</span>
                              <span className={`badge rounded-pill border px-2.5 py-1 small fw-semibold ${statusBadgeClass}`}>
                                {s.status ? s.status.replace("_", " ") : "SCHEDULED"}
                              </span>
                            </div>
                            <div className="text-dark small fw-medium">{s.title}</div>
                            {s.description && (
                              <div className="text-muted small text-truncate" style={{ maxWidth: "420px" }}>
                                {s.description}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          {s.interviewType === "ONLINE" && (
                            <Link
                              to={`/interview-room/${s._id}`}
                              className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                            >
                              <i className="bi bi-camera-video" />
                              <span>Join Room</span>
                            </Link>
                          )}
                          <Link
                            to={`/interviewer/question-generator?jobId=${s.jobId?._id || s.jobId}&applicationId=${s.applicationId?._id || s.applicationId}`}
                            className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1.5"
                            title="Generate tailored AI interview questions for this session"
                          >
                            <i className="bi bi-patch-question-fill" />
                            <span>AI Questions</span>
                          </Link>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => {
                              setSelectedInterviewerInterview(s);
                              setShowInterviewerModal(true);
                            }}
                          >
                            Brief & Notes
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <div className="iq-card p-3 p-md-4 h-100">
              <h2 className="h6 fw-bold mb-3 border-bottom pb-2 text-dark">Evaluation Toolkit</h2>
              <div className="d-flex flex-column gap-2 mb-3">
                <div className="p-3 bg-purple-subtle border border-purple-subtle rounded-3 shadow-xs">
                  <div className="d-flex align-items-center justify-content-between mb-1">
                    <span className="fw-semibold text-purple small">
                      <i className="bi bi-patch-question-fill me-1" />
                      AI Question Generator
                    </span>
                    <span className="badge bg-purple text-white" style={{ fontSize: "10px" }}>AI</span>
                  </div>
                  <p className="text-muted small mb-2" style={{ fontSize: "12px" }}>
                    Generate structured questions with expected skills and scoring rubrics for your upcoming rounds.
                  </p>
                  <Link to="/interviewer/question-generator" className="btn btn-sm btn-purple w-100 text-white">
                    Open Question Generator
                  </Link>
                </div>
                <div className="p-3 bg-white rounded-3 border shadow-xs">
                  <div className="fw-semibold text-dark small mb-1">Live Evaluation Room</div>
                  <p className="text-muted small mb-0" style={{ fontSize: "12px" }}>
                    Access candidate interview rooms with one-click direct links.
                  </p>
                </div>
                <div className="p-3 bg-white rounded-3 border shadow-xs">
                  <div className="fw-semibold text-dark small mb-1">Candidate Brief & Guidelines</div>
                  <p className="text-muted small mb-0" style={{ fontSize: "12px" }}>
                    Review technical interview agenda, candidate contact details, and hiring notes.
                  </p>
                </div>
                <div className="p-3 bg-white rounded-3 border shadow-xs">
                  <div className="fw-semibold text-dark small mb-1">Full Calendar View</div>
                  <p className="text-muted small mb-2" style={{ fontSize: "12px" }}>
                    Inspect past and upcoming assignments on your dedicated schedule page.
                  </p>
                  <Link to="/interviewer/schedule" className="btn btn-sm btn-outline-primary w-100">
                    Open Dedicated Schedule
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Interviewer Brief Modal */}
        {showInterviewerModal && selectedInterviewerInterview && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1050 }}
            tabIndex="-1"
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div className="modal-content shadow-lg border-0">
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                    <i className="bi bi-person-badge text-primary" />
                    <span>Candidate Brief: {selectedInterviewerInterview.title}</span>
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowInterviewerModal(false)}
                  />
                </div>

                <div className="modal-body p-4">
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-6">
                      <label className="text-muted small fw-semibold">Candidate</label>
                      <div className="fw-semibold text-dark">
                        {selectedInterviewerInterview.candidateId?.fullName ||
                          `${selectedInterviewerInterview.candidateId?.firstName || ""} ${selectedInterviewerInterview.candidateId?.lastName || ""}`.trim() ||
                          "Candidate"}
                      </div>
                      <div className="text-muted small">{selectedInterviewerInterview.candidateId?.email}</div>
                      {selectedInterviewerInterview.candidateId?.phone && (
                        <div className="text-muted small">{selectedInterviewerInterview.candidateId.phone}</div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="text-muted small fw-semibold">Target Requisition</label>
                      <div className="fw-semibold text-dark">{selectedInterviewerInterview.jobId?.title || "Role"}</div>
                      <div className="text-muted small">
                        {selectedInterviewerInterview.jobId?.department || "General"} • {selectedInterviewerInterview.jobId?.workplaceType || "Office"}
                      </div>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="text-muted small fw-semibold">Scheduled Time</label>
                      <div className="fw-semibold text-dark">
                        {new Date(selectedInterviewerInterview.scheduledAt).toLocaleDateString([], {
                          weekday: "short",
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </div>
                      <div className="text-muted small">
                        {new Date(selectedInterviewerInterview.scheduledAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        ({selectedInterviewerInterview.duration} mins) [{selectedInterviewerInterview.timezone}]
                      </div>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="text-muted small fw-semibold">Meeting Room</label>
                      {selectedInterviewerInterview.interviewType === "ONLINE" ? (
                        <div>
                          <Link
                            to={`/interview-room/${selectedInterviewerInterview._id}`}
                            className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                          >
                            <i className="bi bi-camera-video me-1" />
                            <span>Join Room</span>
                          </Link>
                        </div>
                      ) : (
                        <div className="text-dark small">
                          {selectedInterviewerInterview.location || "Room / Physical location"}
                        </div>
                      )}
                    </div>
                  </div>

                  {selectedInterviewerInterview.description && (
                    <div className="mb-3 p-3 bg-light rounded border">
                      <label className="text-muted small fw-semibold d-block mb-1">Session Scope</label>
                      <p className="text-dark small mb-0">{selectedInterviewerInterview.description}</p>
                    </div>
                  )}

                  {selectedInterviewerInterview.instructions && (
                    <div className="mb-3 p-3 bg-light rounded border">
                      <label className="text-muted small fw-semibold d-block mb-1">Interviewer Notes & Agenda</label>
                      <p className="text-dark small mb-0" style={{ whiteSpace: "pre-line" }}>
                        {selectedInterviewerInterview.instructions}
                      </p>
                    </div>
                  )}
                </div>

                <div className="modal-footer border-top d-flex justify-content-between">
                  <Link
                    to={`/interviewer/question-generator?jobId=${selectedInterviewerInterview.jobId?._id || selectedInterviewerInterview.jobId}&applicationId=${selectedInterviewerInterview.applicationId?._id || selectedInterviewerInterview.applicationId}`}
                    className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5"
                    onClick={() => setShowInterviewerModal(false)}
                  >
                    <i className="bi bi-patch-question-fill" />
                    <span>Generate AI Questions</span>
                  </Link>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => setShowInterviewerModal(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // ==========================================
  // CANDIDATE ROLE VIEW
  // ==========================================
  if (user?.role === "CANDIDATE") {
    const displayApplications = candidateOverview.recentApplications || [];
    const isLoadingApps = candidateOverview.loading;

    return (
      <div className="iq-page-content">
        {/* Page Header */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <h1 className="h4 fw-bold mb-1 text-dark">Candidate Career Hub</h1>
            <p className="text-muted small mb-0">
              Track application progression, monitor interview stages, and review decisions.
            </p>
          </div>

          <div className="d-flex align-items-center gap-2">
            <Link
              to="/candidate/jobs"
              className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2 text-decoration-none"
            >
              <i className="bi bi-search" />
              <span>Find Open Jobs</span>
            </Link>
            <Link
              to="/candidate/applications"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2 text-decoration-none"
            >
              <i className="bi bi-folder-check" />
              <span>My Applications</span>
            </Link>
          </div>
        </div>

        {/* 4 Metric Widgets */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Total Applications
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {isLoadingApps ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      candidateOverview.totalApplications || 0
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-primary">
                  <i className="bi bi-file-earmark-text" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-primary fw-medium">
                  {candidateOverview.stages?.applied || 0} Submitted
                </span>
                <span>Active</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    In Review / Pipeline
                  </span>
                  <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                    {isLoadingApps ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      candidateOverview.activeCount || 0
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-warning">
                  <i className="bi bi-hourglass-split" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-warning fw-medium">
                  {candidateOverview.stages?.underReview || 0} Review
                </span>
                <span>{candidateOverview.stages?.shortlisted || 0} Shortlisted</span>
              </div>
            </div>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <Link to="/candidate/interviews" className="text-decoration-none">
              <div className="iq-card p-3 p-md-4 h-100">
                <div className="d-flex align-items-start justify-content-between mb-2">
                  <div>
                    <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                      Interviews Scheduled
                    </span>
                    <div className="fs-3 fw-bold text-dark mt-1 mb-0">
                      {candidateInterviews.loading ? (
                        <span className="spinner-border spinner-border-sm" role="status" />
                      ) : (
                        candidateInterviews.stats.scheduled
                      )}
                    </div>
                  </div>
                  <div className="iq-icon-pill iq-icon-pill-info">
                    <i className="bi bi-camera-video" />
                  </div>
                </div>
                <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                  <span className="text-info fw-medium">
                    {candidateInterviews.stats.scheduled > 0 ? "Upcoming Sessions" : "None Scheduled"}
                  </span>
                  <span>View Schedule &rarr;</span>
                </div>
              </div>
            </Link>
          </div>

          <div className="col-12 col-sm-6 col-xl-3">
            <div className="iq-card p-3 p-md-4 h-100">
              <div className="d-flex align-items-start justify-content-between mb-2">
                <div>
                  <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Offers / Selected
                  </span>
                  <div className="fs-3 fw-bold text-success mt-1 mb-0">
                    {isLoadingApps ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      candidateOverview.stages?.selected || 0
                    )}
                  </div>
                </div>
                <div className="iq-icon-pill iq-icon-pill-success">
                  <i className="bi bi-award" />
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2 border-top small text-muted">
                <span className="text-success fw-medium">
                  {(candidateOverview.stages?.selected || 0) > 0 ? "Offer Extended" : "In Progress"}
                </span>
                <span>{candidateOverview.stages?.rejected || 0} Closed</span>
              </div>
            </div>
          </div>
        </div>

        {/* Scheduled Interview Rounds Preview */}
        <div className="iq-card p-3 p-md-4 mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3 border-bottom pb-2">
            <div>
              <h2 className="h6 fw-bold mb-0 text-dark">Upcoming Interview Rounds</h2>
              <p className="text-muted small mb-0">Scheduled live video assessments and technical panel sessions</p>
            </div>
            <Link to="/candidate/interviews" className="small text-primary text-decoration-none fw-medium">
              View All Scheduled Rounds &rarr;
            </Link>
          </div>

          {candidateInterviews.loading ? (
            <div className="text-center py-4 text-muted small">
              <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
              Loading interview rounds...
            </div>
          ) : candidateInterviews.interviews.length === 0 ? (
            <div className="text-center py-4 bg-light rounded border text-muted small">
              <i className="bi bi-calendar-check text-muted fs-3 d-block mb-2" />
              No upcoming interview rounds scheduled right now. Once your application is shortlisted, round details will appear here.
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {candidateInterviews.interviews.slice(0, 3).map((iv) => {
                const startTime = new Date(iv.scheduledAt).toLocaleDateString([], {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  weekday: "short",
                });
                return (
                  <div key={iv._id} className="p-3 bg-light rounded border d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <div className="d-flex align-items-center gap-3">
                      <div className="iq-icon-pill iq-icon-pill-primary">
                        <i className={`bi ${iv.interviewType === "ONLINE" ? "bi-camera-video" : "bi-geo-alt"}`} />
                      </div>
                      <div>
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <span className="fw-bold text-dark">{iv.title}</span>
                          <span className="badge bg-primary-subtle text-primary border small">{iv.status}</span>
                          <span className="badge bg-light text-muted border small">{iv.interviewType}</span>
                        </div>
                        <div className="text-muted small">
                          <strong>{iv.companyId?.name}</strong> • Role: {iv.jobId?.title || "Requisition"} • {startTime} ({iv.duration}m)
                        </div>
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-2">
                      {iv.interviewType === "ONLINE" ? (
                        <Link
                          to={`/interview-room/${iv._id}`}
                          className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                        >
                          <i className="bi bi-camera-video-fill" />
                          <span>Join Room</span>
                        </Link>
                      ) : iv.meetingLink ? (
                        <a href={iv.meetingLink} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary">
                          <i className="bi bi-box-arrow-up-right me-1" />
                          Join Meeting
                        </a>
                      ) : null}
                      <Link to="/candidate/interviews" className="btn btn-sm btn-outline-secondary">
                        Details
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Application Status Timeline / Tracker */}
        <div className="iq-card p-3 p-md-4 mb-4">
          <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
            <h2 className="h6 fw-bold mb-0 text-dark">Active Applications Tracker</h2>
            <Link to="/candidate/applications" className="small text-primary text-decoration-none fw-medium">
              View All Applications &rarr;
            </Link>
          </div>

          {isLoadingApps ? (
            <div className="text-center py-4">
              <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
              <div className="small text-muted">Loading your recent applications...</div>
            </div>
          ) : !displayApplications || displayApplications.length === 0 ? (
            <div className="text-center py-4">
              <div className="iq-icon-pill iq-icon-pill-primary mx-auto mb-2" style={{ width: 44, height: 44 }}>
                <i className="bi bi-inbox fs-4" />
              </div>
              <h3 className="h6 fw-bold text-dark mb-1">No Active Applications</h3>
              <p className="text-muted small mb-3">
                You have not submitted any applications yet. Explore published openings and apply directly.
              </p>
              <Link to="/candidate/jobs" className="btn btn-sm btn-primary text-decoration-none">
                Explore Open Roles
              </Link>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light small">
                  <tr>
                    <th>Target Company</th>
                    <th>Applied Role</th>
                    <th>Status</th>
                    <th>Applied Date</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {displayApplications.map((app) => (
                    <tr key={app._id}>
                      <td>
                        <div className="fw-semibold text-dark">{app.companyId?.name || "Company"}</div>
                        <span className="text-muted small">{app.jobId?.location || "Remote"}</span>
                      </td>
                      <td className="fw-medium text-dark">{app.jobId?.title || "Requisition"}</td>
                      <td>
                        <span
                          className={`badge rounded-pill px-2 py-1 ${
                            app.applicationStatus === "APPLIED"
                              ? "bg-primary-subtle text-primary border border-primary-subtle"
                              : app.applicationStatus === "UNDER_REVIEW"
                              ? "bg-warning-subtle text-warning-emphasis border border-warning-subtle"
                              : app.applicationStatus === "SHORTLISTED"
                              ? "bg-info-subtle text-info-emphasis border border-info-subtle"
                              : app.applicationStatus === "INTERVIEW"
                              ? "bg-primary-subtle text-primary border border-primary-subtle"
                              : app.applicationStatus === "SELECTED"
                              ? "bg-success-subtle text-success border border-success-subtle"
                              : app.applicationStatus === "REJECTED"
                              ? "bg-danger-subtle text-danger border border-danger-subtle"
                              : "bg-secondary-subtle text-secondary"
                          }`}
                        >
                          {app.applicationStatus?.replace("_", " ")}
                        </span>
                      </td>
                      <td className="text-muted">
                        {new Date(app.appliedAt).toLocaleDateString()}
                      </td>
                      <td className="text-end">
                        <Link
                          to="/candidate/applications"
                          className="btn btn-sm btn-outline-secondary"
                          style={{ fontSize: "12px" }}
                        >
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Live Status Transition Activity Timeline */}
        {candidateOverview.timeline?.length > 0 && (
          <div className="iq-card p-3 p-md-4">
            <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2">
              <div>
                <h2 className="h6 fw-bold mb-0 text-dark">Application Status Activity Timeline</h2>
                <p className="text-muted small mb-0">Chronological history of recruitment decisions & stage changes</p>
              </div>
            </div>

            <div className="d-flex flex-column gap-3">
              {candidateOverview.timeline.map((entry, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-light rounded border d-flex flex-wrap align-items-center justify-content-between gap-3"
                >
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-circle bg-white border text-primary d-flex align-items-center justify-content-center"
                      style={{ width: "36px", height: "36px" }}
                    >
                      <i className="bi bi-clock-history" />
                    </div>
                    <div>
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <span className="badge bg-secondary-subtle text-secondary border small">
                          {entry.fromStatus || "APPLIED"}
                        </span>
                        <i className="bi bi-arrow-right text-muted small" />
                        <span
                          className={`badge border small ${
                            entry.toStatus === "SELECTED"
                              ? "bg-success text-white"
                              : entry.toStatus === "REJECTED"
                              ? "bg-danger text-white"
                              : "bg-primary text-white"
                          }`}
                        >
                          {entry.toStatus}
                        </span>
                        <span className="fw-semibold text-dark ms-1">
                          {entry.jobTitle || "Requisition"}
                        </span>
                        {entry.companyName && (
                          <span className="text-muted small">at {entry.companyName}</span>
                        )}
                      </div>
                      {entry.note && (
                        <div className="text-muted small fst-italic">
                          &ldquo;{entry.note}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-muted small">
                    {entry.changedAt ? new Date(entry.changedAt).toLocaleString() : "—"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Fallback (for any other role)
  return (
    <div className="iq-page-content">
      <div className="iq-page-header mb-4">
        <h1 className="iq-page-title fs-3 fw-bold">Platform Workspace</h1>
        <p className="iq-page-subtitle text-muted">Welcome to your Interviqo workspace.</p>
      </div>
    </div>
  );
}

export default RoleDashboard;
