const applicationService = require("../services/applicationService");
const candidateProfileService = require("../services/candidateProfileService");
const applicationDashboardService = require("../services/applicationDashboardService");

/**
 * GET /api/candidate/jobs
 * List published jobs for candidate viewing
 */
const listPublishedJobsController = async (req, res, next) => {
  try {
    const result = await applicationService.getPublishedJobs({
      search: req.query.search,
      categoryId: req.query.categoryId,
      department: req.query.department,
      employmentType: req.query.employmentType,
      workplaceType: req.query.workplaceType,
      location: req.query.location,
      companyId: req.query.companyId,
      experienceMin: req.query.experienceMin,
      experienceMax: req.query.experienceMax,
      salaryMin: req.query.salaryMin,
      salaryMax: req.query.salaryMax,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
      page: req.query.page,
      limit: req.query.limit,
      candidateId: req.user?._id || null,
    });

    res.status(200).json({
      success: true,
      message: "Published jobs retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/jobs/:jobId
 * Retrieve published job details
 */
const getPublishedJobDetailsController = async (req, res, next) => {
  try {
    const job = await applicationService.getPublishedJobById({
      jobId: req.params.jobId,
      candidateId: req.user?._id || null,
    });

    res.status(200).json({
      success: true,
      message: "Job details retrieved successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/candidate/jobs/:jobId/apply
 * Submit a job application with resume and optional cover letter
 */
const applyToJobController = async (req, res, next) => {
  try {
    let resumeData = null;
    if (req.body.resume) {
      if (typeof req.body.resume === "string") {
        try {
          resumeData = JSON.parse(req.body.resume);
        } catch (_) {
          resumeData = { url: req.body.resume };
        }
      } else if (typeof req.body.resume === "object") {
        resumeData = req.body.resume;
      }
    }

    const application = await applicationService.applyForJob({
      jobId: req.params.jobId,
      candidateId: req.user._id, // Strictly derived from authenticated req.user
      resumeFile: req.file || null,
      resumeData,
      coverLetter: req.body.coverLetter,
    });

    res.status(201).json({
      success: true,
      message: "Job application submitted successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/applications
 * List all job applications for the authenticated candidate
 */
const getCandidateApplicationsController = async (req, res, next) => {
  try {
    const result = await applicationService.getCandidateApplications({
      candidateId: req.user._id,
      page: req.query.page,
      limit: req.query.limit,
      status: req.query.status,
    });

    res.status(200).json({
      success: true,
      message: "Candidate applications retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/applications/:applicationId
 * Retrieve details for a specific candidate application
 */
const getCandidateApplicationDetailsController = async (req, res, next) => {
  try {
    const application = await applicationService.getCandidateApplicationById({
      applicationId: req.params.applicationId,
      candidateId: req.user._id,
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
 * POST /api/candidate/applications/:applicationId/withdraw
 * Candidate withdraws their own application
 */
const withdrawCandidateApplicationController = async (req, res, next) => {
  try {
    const reason = req.body.reason || req.body.note || "";

    const application = await applicationService.withdrawCandidateApplication({
      applicationId: req.params.applicationId,
      candidateId: req.user._id,
      reason,
    });

    res.status(200).json({
      success: true,
      message: "Application withdrawn successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/profile
 * Get candidate's own profile details
 */
const getCandidateProfileController = async (req, res, next) => {
  try {
    const profile = await candidateProfileService.getCandidateProfile({
      candidateId: req.user._id,
    });

    res.status(200).json({
      success: true,
      message: "Candidate profile retrieved successfully",
      data: {
        profile,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/candidate/profile
 * Update candidate's own profile details
 */
const updateCandidateProfileController = async (req, res, next) => {
  try {
    const profile = await candidateProfileService.updateCandidateProfile({
      candidateId: req.user._id,
      updateData: req.body,
    });

    res.status(200).json({
      success: true,
      message: "Candidate profile updated successfully",
      data: {
        profile,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/resume
 * Get candidate's primary resume metadata
 */
const getCandidateResumeController = async (req, res, next) => {
  try {
    const data = await candidateProfileService.getCandidateResume({
      candidateId: req.user._id,
    });

    res.status(200).json({
      success: true,
      message: "Resume details retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/candidate/resume
 * Upload or replace candidate's primary resume
 */
const uploadCandidateResumeController = async (req, res, next) => {
  try {
    const resume = await candidateProfileService.uploadCandidateResume({
      candidateId: req.user._id,
      file: req.file,
    });

    res.status(200).json({
      success: true,
      message: "Resume uploaded successfully",
      data: {
        resume,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/resume/download
 * Securely stream/download candidate's own resume
 */
const downloadCandidateResumeController = async (req, res, next) => {
  try {
    const { filePath, originalName, mimeType } = await candidateProfileService.getCandidateResumeFile({
      candidateId: req.user._id,
    });

    res.setHeader("Content-Type", mimeType);
    res.download(filePath, originalName);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/candidate/applications/overview
 * Get candidate's applications metrics, status breakdown, and recent history
 */
const getCandidateApplicationsOverviewController = async (req, res, next) => {
  try {
    const data = await applicationDashboardService.getCandidateApplicationsOverview({
      candidateId: req.user._id,
    });

    res.status(200).json({
      success: true,
      message: "Candidate application overview retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listPublishedJobsController,
  getPublishedJobDetailsController,
  applyToJobController,
  getCandidateApplicationsController,
  getCandidateApplicationDetailsController,
  withdrawCandidateApplicationController,
  getCandidateProfileController,
  updateCandidateProfileController,
  getCandidateResumeController,
  uploadCandidateResumeController,
  downloadCandidateResumeController,
  getCandidateApplicationsOverviewController,
};
