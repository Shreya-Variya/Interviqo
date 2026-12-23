import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

import DashboardLayout from "../components/layout/DashboardLayout";
import RoleRoute from "./RoleRoute";
import ProtectedRoute from "./ProtectedRoute";

// Lazy-loaded routes for optimal code splitting & performance
const Login = lazy(() => import("../pages/guest/Login"));
const GuestHome = lazy(() => import("../pages/guest/GuestHome"));
const Unauthorized = lazy(() => import("../pages/guest/Unauthorized"));
const ForgotPassword = lazy(() => import("../pages/guest/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/guest/ResetPassword"));
const SetupAccount = lazy(() => import("../pages/guest/SetupAccount"));
const ChangePassword = lazy(() => import("../pages/auth/ChangePassword"));
const SuperAdminDashboard = lazy(() => import("../pages/superAdmin/SuperAdminDashboard"));
const CompanyAdminDashboard = lazy(() => import("../pages/companyAdmin/CompanyAdminDashboard"));
const RecruiterDashboard = lazy(() => import("../pages/recruiter/RecruiterDashboard"));
const InterviewerDashboard = lazy(() => import("../pages/interviewer/InterviewerDashboard"));
const CandidateDashboard = lazy(() => import("../pages/candidate/CandidateDashboard"));
const CompanyManagement = lazy(() => import("../pages/superAdmin/CompanyManagement"));
const CompanySubscription = lazy(() => import("../pages/companyAdmin/CompanySubscription"));
const RecruiterManagement = lazy(() => import("../pages/companyAdmin/RecruiterManagement"));
const InterviewerManagement = lazy(() => import("../pages/companyAdmin/InterviewerManagement"));
const CandidateManagement = lazy(() => import("../pages/companyAdmin/CandidateManagement"));
const JobManagement = lazy(() => import("../pages/jobs/JobManagement"));
const CandidateJobs = lazy(() => import("../pages/candidate/CandidateJobs"));
const CandidateApplications = lazy(() => import("../pages/candidate/CandidateApplications"));
const CandidateProfile = lazy(() => import("../pages/candidate/CandidateProfile"));
const CandidateInterviews = lazy(() => import("../pages/candidate/CandidateInterviews"));
const InterviewerSchedule = lazy(() => import("../pages/interviewer/InterviewerSchedule"));
const ApplicationManagement = lazy(() => import("../pages/applications/ApplicationManagement"));
const InterviewManagement = lazy(() => import("../pages/interviews/InterviewManagement"));
const InterviewRoom = lazy(() => import("../pages/interviews/InterviewRoom"));
const AIQuestionGenerator = lazy(() => import("../pages/interviews/AIQuestionGenerator"));
const NotificationCenter = lazy(() => import("../pages/notifications/NotificationCenter"));

function RouteLoadingFallback() {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center"
      style={{ minHeight: "60vh" }}
      role="status"
      aria-live="polite"
    >
      <div className="spinner-border text-primary mb-3" style={{ width: "2.5rem", height: "2.5rem" }} />
      <span className="text-muted small fw-medium">Loading page...</span>
    </div>
  );
}

function RoleRedirect() {
  const { user } = useAuth();
  const roleRoutes = {
    SUPER_ADMIN: "/super-admin/dashboard",
    COMPANY_ADMIN: "/company-admin/dashboard",
    RECRUITER: "/recruiter/dashboard",
    INTERVIEWER: "/interviewer/dashboard",
    CANDIDATE: "/candidate/dashboard",
  };
  return <Navigate to={roleRoutes[user?.role] || "/"} replace />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
      {/* Guest */}
      <Route path="/" element={<GuestHome />} />

      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/setup-account" element={<SetupAccount />} />

      <Route path="/unauthorized" element={<Unauthorized />} />

      {/* Super Admin */}
      <Route element={<RoleRoute allowedRoles={["SUPER_ADMIN"]} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/super-admin/dashboard" element={<SuperAdminDashboard viewMode="overview" />} />
          <Route path="/super-admin/analytics" element={<SuperAdminDashboard viewMode="analytics" />} />
          <Route path="/super-admin/activities" element={<SuperAdminDashboard viewMode="activities" />} />
          <Route path="/super-admin/companies" element={<CompanyManagement />} />
        </Route>
      </Route>

      {/* Company Admin */}
      <Route element={<RoleRoute allowedRoles={["COMPANY_ADMIN"]} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/company-admin/dashboard" element={<CompanyAdminDashboard viewMode="overview" />} />
          <Route path="/company-admin/analytics" element={<CompanyAdminDashboard viewMode="analytics" />} />
          <Route path="/company-admin/recruiters" element={<RecruiterManagement />} />
          <Route path="/company-admin/interviewers" element={<InterviewerManagement />} />
          <Route path="/company-admin/candidates" element={<CandidateManagement />} />
          <Route path="/company-admin/jobs" element={<JobManagement />} />
          <Route path="/company-admin/applications" element={<ApplicationManagement />} />
          <Route path="/company-admin/interviews" element={<InterviewManagement />} />
          <Route path="/company-admin/question-generator" element={<AIQuestionGenerator />} />
          <Route path="/company-admin/subscription" element={<CompanySubscription />} />
        </Route>
      </Route>

      {/* Recruiter */}
      <Route element={<RoleRoute allowedRoles={["RECRUITER"]} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/recruiter/dashboard" element={<RecruiterDashboard viewMode="overview" />} />
          <Route path="/recruiter/analytics" element={<RecruiterDashboard viewMode="analytics" />} />
          <Route path="/recruiter/jobs" element={<JobManagement />} />
          <Route path="/recruiter/applications" element={<ApplicationManagement />} />
          <Route path="/recruiter/interviews" element={<InterviewManagement />} />
          <Route path="/recruiter/question-generator" element={<AIQuestionGenerator />} />
          <Route path="/recruiter/interviewers" element={<InterviewerManagement />} />
          <Route path="/recruiter/candidates" element={<CandidateManagement />} />
        </Route>
      </Route>

      {/* Interviewer */}
      <Route element={<RoleRoute allowedRoles={["INTERVIEWER"]} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/interviewer/dashboard" element={<InterviewerDashboard viewMode="overview" />} />
          <Route path="/interviewer/analytics" element={<InterviewerDashboard viewMode="analytics" />} />
          <Route path="/interviewer/schedule" element={<InterviewerSchedule />} />
          <Route path="/interviewer/interviews" element={<InterviewerSchedule />} />
          <Route path="/interviewer/upcoming" element={<InterviewerSchedule />} />
          <Route path="/interviewer/question-generator" element={<AIQuestionGenerator />} />
        </Route>
      </Route>

      {/* Candidate */}
      <Route element={<RoleRoute allowedRoles={["CANDIDATE"]} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/candidate/dashboard" element={<CandidateDashboard viewMode="overview" />} />
          <Route path="/candidate/analytics" element={<CandidateDashboard viewMode="analytics" />} />
          <Route path="/candidate/jobs" element={<CandidateJobs />} />
          <Route path="/candidate/applications" element={<CandidateApplications />} />
          <Route path="/candidate/interviews" element={<CandidateInterviews />} />
          <Route path="/candidate/profile" element={<CandidateProfile />} />
        </Route>
      </Route>

      {/* Public / Open Job Board */}
      <Route element={<DashboardLayout />}>
        <Route path="/jobs" element={<CandidateJobs />} />
      </Route>

      {/* Authenticated Global Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<RoleRedirect />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route path="/notifications" element={<NotificationCenter />} />
        </Route>
        <Route path="/interview-room/:id" element={<InterviewRoom />} />
        <Route path="/interviews/:id/room" element={<InterviewRoom />} />
      </Route>

      {/* 404 */}
      <Route
        path="*"
        element={
          <div className="iq-centered-page">
            <div className="iq-empty-box">
              <div className="iq-empty-code">404</div>

              <h1 className="h3 mb-2">Page not found</h1>

              <p className="text-secondary small">
                The page you're looking for doesn't exist.
              </p>
            </div>
          </div>
        }
      />
    </Routes>
    </Suspense>
  );
}

export default AppRoutes;
