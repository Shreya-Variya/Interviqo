import api from "./api";

/**
 * Get Super Admin platform statistics and overview
 */
export const getSuperAdminDashboardOverview = async () => {
  const response = await api.get("/super-admin/dashboard/overview");
  return response.data;
};

/**
 * Get Super Admin time-series analytics and company usage
 * @param {Object} params - { range: '7d'|'30d'|'90d'|'custom', startDate, endDate }
 */
export const getSuperAdminDashboardAnalytics = async (params = {}) => {
  const response = await api.get("/super-admin/dashboard/analytics", { params });
  return response.data;
};

/**
 * Get Super Admin paginated recent company registrations
 * @param {Object} params - { page: number, limit: number }
 */
export const getSuperAdminDashboardRecentCompanies = async (params = {}) => {
  const response = await api.get("/super-admin/dashboard/recent-companies", { params });
  return response.data;
};

/**
 * Get Super Admin cross-platform activity timeline
 * @param {Object} params - { limit: number }
 */
export const getSuperAdminDashboardRecentActivities = async (params = {}) => {
  const response = await api.get("/super-admin/dashboard/recent-activities", { params });
  return response.data;
};

/**
 * Get Company Admin workspace statistics and overview
 */
export const getCompanyAdminDashboardOverview = async () => {
  const response = await api.get("/company-admin/dashboard/overview");
  return response.data;
};

/**
 * Get Company Admin time-series analytics, conversion funnel, and team activity
 * @param {Object} params - { range: '7d'|'30d'|'90d'|'custom', startDate, endDate }
 */
export const getCompanyAdminDashboardAnalytics = async (params = {}) => {
  const response = await api.get("/company-admin/dashboard/analytics", { params });
  return response.data;
};

/**
 * Get Company Admin upcoming scheduled interviews
 * @param {Object} params - { page: number, limit: number }
 */
export const getCompanyAdminUpcomingInterviews = async (params = {}) => {
  const response = await api.get("/company-admin/dashboard/upcoming-interviews", { params });
  return response.data;
};

/**
 * Get Company Admin chronological company activities stream
 * @param {Object} params - { limit: number }
 */
export const getCompanyAdminRecentActivities = async (params = {}) => {
  const response = await api.get("/company-admin/dashboard/recent-activities", { params });
  return response.data;
};

/**
 * Get authenticated Company Admin's company details
 */
export const getMyCompany = async () => {
  const response = await api.get("/company-admin/company");
  return response.data;
};

/**
 * Update authenticated Company Admin's company details (permitted fields)
 */
export const updateMyCompany = async (updateData) => {
  const response = await api.patch("/company-admin/company", updateData);
  return response.data;
};

/**
 * Get authenticated Company Admin's company admin team list
 */
export const getMyCompanyAdmins = async (params = {}) => {
  const response = await api.get("/company-admin/admins", { params });
  return response.data;
};

/**
 * Get company-scoped job overview metrics for Company Admin
 */
export const getCompanyAdminJobsOverview = async () => {
  const response = await api.get("/company-admin/jobs/overview");
  return response.data;
};

/**
 * Get Recruiter workspace directory statistics and overview
 */
export const getRecruiterDashboardOverview = async () => {
  const response = await api.get("/recruiter/dashboard/overview");
  return response.data;
};

/**
 * Get Recruiter time-series analytics, stage funnel, job performance, and productivity metrics
 * @param {Object} params - { range: '7d'|'30d'|'90d'|'custom', startDate, endDate }
 */
export const getRecruiterDashboardAnalytics = async (params = {}) => {
  const response = await api.get("/recruiter/dashboard/analytics", { params });
  return response.data;
};

/**
 * Get Recruiter-scoped upcoming scheduled interviews
 * @param {Object} params - { page: number, limit: number }
 */
export const getRecruiterUpcomingInterviews = async (params = {}) => {
  const response = await api.get("/recruiter/dashboard/upcoming-interviews", { params });
  return response.data;
};

/**
 * Get Recruiter-scoped chronological recruitment activities stream
 * @param {Object} params - { limit: number }
 */
export const getRecruiterRecentActivities = async (params = {}) => {
  const response = await api.get("/recruiter/dashboard/recent-activities", { params });
  return response.data;
};

/**
 * Get Recruiter recruitment pipeline stage breakdown and conversion rates
 * @param {Object} params - { jobId: string }
 */
export const getRecruiterPipeline = async (params = {}) => {
  const response = await api.get("/recruiter/dashboard/recruitment-pipeline", { params });
  return response.data;
};

/**
 * Get Interviewer desk statistics and overview
 */
export const getInterviewerDashboardOverview = async () => {
  const response = await api.get("/interviewer/dashboard/overview");
  return response.data;
};

/**
 * Get Interviewer time-series analytics, type/status distribution, and workload metrics
 * @param {Object} params - { range: '7d'|'30d'|'90d'|'custom', startDate, endDate }
 */
export const getInterviewerDashboardAnalytics = async (params = {}) => {
  const response = await api.get("/interviewer/dashboard/analytics", { params });
  return response.data;
};

/**
 * Get Interviewer today's scheduled interviews
 */
export const getInterviewerTodayInterviews = async () => {
  const response = await api.get("/interviewer/dashboard/today-interviews");
  return response.data;
};

/**
 * Get Interviewer-scoped upcoming scheduled interviews
 * @param {Object} params - { page: number, limit: number }
 */
export const getInterviewerUpcomingInterviews = async (params = {}) => {
  const response = await api.get("/interviewer/dashboard/upcoming-interviews", { params });
  return response.data;
};

/**
 * Get Interviewer pending evaluations for completed interviews
 * @param {Object} params - { page: number, limit: number }
 */
export const getInterviewerPendingEvaluations = async (params = {}) => {
  const response = await api.get("/interviewer/dashboard/pending-evaluations", { params });
  return response.data;
};

/**
 * Get Interviewer-scoped chronological interview activities stream
 * @param {Object} params - { limit: number }
 */
export const getInterviewerRecentActivities = async (params = {}) => {
  const response = await api.get("/interviewer/dashboard/recent-activities", { params });
  return response.data;
};

/**
 * Get Candidate portal overview statistics and active rounds
 */
export const getCandidateDashboardOverview = async () => {
  const response = await api.get("/candidate/dashboard/overview");
  return response.data;
};

/**
 * Get Candidate time-series analytics, stage funnel, and application trends
 * @param {Object} params - { range: '7d'|'30d'|'90d'|'custom', startDate, endDate }
 */
export const getCandidateDashboardAnalytics = async (params = {}) => {
  const response = await api.get("/candidate/dashboard/analytics", { params });
  return response.data;
};

/**
 * Get Candidate paginated application tracking list
 * @param {Object} params - { page: number, limit: number, status: string, search: string }
 */
export const getCandidateDashboardApplications = async (params = {}) => {
  const response = await api.get("/candidate/dashboard/applications", { params });
  return response.data;
};

/**
 * Get Candidate upcoming scheduled interviews with join readiness
 * @param {Object} params - { page: number, limit: number }
 */
export const getCandidateDashboardUpcomingInterviews = async (params = {}) => {
  const response = await api.get("/candidate/dashboard/upcoming-interviews", { params });
  return response.data;
};

/**
 * Get Candidate chronological activities stream
 * @param {Object} params - { limit: number, category: string }
 */
export const getCandidateDashboardRecentActivities = async (params = {}) => {
  const response = await api.get("/candidate/dashboard/recent-activities", { params });
  return response.data;
};

/**
 * Get Candidate profile completion percentage and missing fields breakdown
 */
export const getCandidateDashboardProfileCompletion = async () => {
  const response = await api.get("/candidate/dashboard/profile-completion");
  return response.data;
};

