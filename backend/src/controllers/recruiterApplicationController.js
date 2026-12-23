const applicationService = require("../services/applicationService");
const candidateProfileService = require("../services/candidateProfileService");
const applicationDashboardService = require("../services/applicationDashboardService");

/**
 * GET /api/applications
 * List applications for company jobs (Recruiter / Company Admin)
 */
const listCompanyApplicationsController = async (req, res, next) => {
  try {
    const result = await applicationService.getCompanyApplications({
      companyId: req.user.companyId,
      user: req.user,
      query: req.query,
    });

    res.status(200).json({
      success: true,
      message: "Applications retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/:applicationId
 * View application details
 */
const getCompanyApplicationDetailsController = async (req, res, next) => {
  try {
    const application = await applicationService.getCompanyApplicationById({
      applicationId: req.params.applicationId,
      companyId: req.user.companyId,
    });

    res.status(200).json({
      success: true,
      message: "Application details retrieved successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/applications/:applicationId/status
 * Update application status with audit trail
 */
const updateApplicationStatusController = async (req, res, next) => {
  try {
    const status = req.body.status || req.body.applicationStatus;
    const note = req.body.note || "";

    const application = await applicationService.updateCompanyApplicationStatus({
      applicationId: req.params.applicationId,
      companyId: req.user.companyId,
      status,
      changedBy: req.user,
      note,
    });

    res.status(200).json({
      success: true,
      message: "Application status updated successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/applications/:applicationId/notes
 * Add or update internal notes on an application
 */
const updateApplicationNotesController = async (req, res, next) => {
  try {
    const notes =
      req.body.notes !== undefined
        ? req.body.notes
        : req.body.note !== undefined
        ? req.body.note
        : req.body.internalNotes;

    const application = await applicationService.updateCompanyApplicationNotes({
      applicationId: req.params.applicationId,
      companyId: req.user.companyId,
      notes,
      author: req.user,
    });

    res.status(200).json({
      success: true,
      message: "Application notes updated successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/applications/:applicationId/advance
 * Move application to next sequential stage
 */
const advanceApplicationStageController = async (req, res, next) => {
  try {
    const note = req.body.note || "";

    const application = await applicationService.advanceCompanyApplicationStage({
      applicationId: req.params.applicationId,
      companyId: req.user.companyId,
      changedBy: req.user,
      note,
    });

    res.status(200).json({
      success: true,
      message: `Application advanced to ${application.applicationStatus.replace("_", " ")}`,
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/applications/:applicationId/reject
 * Reject application
 */
const rejectApplicationController = async (req, res, next) => {
  try {
    const reason = req.body.reason || req.body.note || "";

    const application = await applicationService.rejectCompanyApplication({
      applicationId: req.params.applicationId,
      companyId: req.user.companyId,
      changedBy: req.user,
      reason,
    });

    res.status(200).json({
      success: true,
      message: "Application rejected successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/:applicationId/history
 * Get application status transition audit history
 */
const getApplicationStatusHistoryController = async (req, res, next) => {
  try {
    const history = await applicationService.getApplicationStatusHistory({
      applicationId: req.params.applicationId,
      companyId: req.user.companyId,
    });

    res.status(200).json({
      success: true,
      message: "Application status history retrieved successfully",
      data: history,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/pipeline
 * Get recruitment pipeline funnel metrics
 */
const getPipelineStatsController = async (req, res, next) => {
  try {
    const stats = await applicationService.getRecruitmentPipelineStats({
      companyId: req.user.companyId,
      jobId: req.query.jobId || null,
    });

    res.status(200).json({
      success: true,
      message: "Recruitment pipeline statistics retrieved successfully",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/:applicationId/resume
 * Securely download or view candidate's resume for an authorized application
 */
const downloadApplicationResumeController = async (req, res, next) => {
  try {
    const { filePath, originalName, mimeType } =
      await candidateProfileService.getApplicationResumeFile({
        applicationId: req.params.applicationId,
        companyId: req.user.companyId,
      });

    const isInline = req.query.inline === "true" || req.query.preview === "true";
    res.setHeader("Content-Type", mimeType || "application/pdf");
    if (isInline) {
      res.setHeader("Content-Disposition", `inline; filename="${originalName}"`);
      return res.sendFile(filePath);
    }

    res.download(filePath, originalName);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/applications/overview
 * Company Admin recruitment applications overview & metrics
 */
const getCompanyAdminApplicationsOverviewController = async (req, res, next) => {
  try {
    const data = await applicationDashboardService.getCompanyApplicationsOverview({
      companyId: req.user.companyId,
      user: req.user,
      query: req.query,
    });

    res.status(200).json({
      success: true,
      message: "Company application overview retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/recruiter/applications/overview
 * Recruiter recruitment applications overview & metrics
 */
const getRecruiterApplicationsOverviewController = async (req, res, next) => {
  try {
    const data = await applicationDashboardService.getCompanyApplicationsOverview({
      companyId: req.user.companyId,
      user: req.user,
      query: req.query,
    });

    res.status(200).json({
      success: true,
      message: "Recruiter application overview retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/applications/recent
 * Get most recent applications for company workspace
 */
const getRecentApplicationsController = async (req, res, next) => {
  try {
    const recent = await applicationDashboardService.getCompanyRecentApplications({
      companyId: req.user.companyId,
      limit: req.query.limit,
      jobId: req.query.jobId,
    });

    const safeLimit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 5));

    res.status(200).json({
      success: true,
      message: "Recent applications retrieved successfully",
      data: {
        recentApplications: recent,
        applications: recent,
        count: recent.length,
        limit: safeLimit,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listCompanyApplicationsController,
  getCompanyApplicationDetailsController,
  updateApplicationStatusController,
  updateApplicationNotesController,
  advanceApplicationStageController,
  rejectApplicationController,
  getApplicationStatusHistoryController,
  getPipelineStatsController,
  downloadApplicationResumeController,
  getCompanyAdminApplicationsOverviewController,
  getRecruiterApplicationsOverviewController,
  getRecentApplicationsController,
};
