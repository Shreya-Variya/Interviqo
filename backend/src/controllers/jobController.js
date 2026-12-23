const jobService = require("../services/jobService");
const { jobQuerySchema } = require("../validators/jobValidator");

/**
 * POST /api/jobs
 * Create a new job requisition (default status: DRAFT)
 */
const createJobController = async (req, res, next) => {
  try {
    const job = await jobService.createJob({
      companyId: req.user.companyId,
      createdBy: req.user._id,
      jobData: req.body,
    });

    res.status(201).json({
      success: true,
      message: "Job created successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/jobs
 * List jobs belonging to the authenticated user's company with search, filters, sorting, and pagination
 */
const getJobsController = async (req, res, next) => {
  try {
    const parsed = jobQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const result = await jobService.getJobs({
      companyId: req.user.companyId,
      query: parsed.data,
    });

    res.status(200).json({
      success: true,
      data: result.jobs,
      jobs: result.jobs,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/jobs/:jobId
 * Retrieve single job details scoped to authenticated company
 */
const getJobByIdController = async (req, res, next) => {
  try {
    const job = await jobService.getJobById({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
    });

    res.status(200).json({
      success: true,
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/jobs/:jobId
 * Update permitted job fields
 */
const updateJobController = async (req, res, next) => {
  try {
    const job = await jobService.updateJob({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
      updateData: req.body,
    });

    res.status(200).json({
      success: true,
      message: "Job updated successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/jobs/:jobId
 * Delete a job only when permitted by business rules
 */
const deleteJobController = async (req, res, next) => {
  try {
    const result = await jobService.deleteJob({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
    });

    res.status(200).json({
      success: true,
      message: result.message || "Job deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/jobs/:jobId/status
 * Update job status with validated transitions
 */
const updateJobStatusController = async (req, res, next) => {
  try {
    const job = await jobService.updateJobStatus({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
      targetStatus: req.body.status,
    });

    res.status(200).json({
      success: true,
      message: `Job status updated to ${job.status} successfully`,
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/jobs/:jobId/publish
 * Publish a draft job (validates completeness and sets publishedAt)
 */
const publishJobController = async (req, res, next) => {
  try {
    const job = await jobService.publishJob({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
    });

    res.status(200).json({
      success: true,
      message: "Job published successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/jobs/:jobId/close
 * Close an active published job
 */
const closeJobController = async (req, res, next) => {
  try {
    const job = await jobService.closeJob({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
    });

    res.status(200).json({
      success: true,
      message: "Job closed successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/jobs/:jobId/reopen
 * Reopen a closed job (preserves original publishedAt)
 */
const reopenJobController = async (req, res, next) => {
  try {
    const job = await jobService.reopenJob({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
    });

    res.status(200).json({
      success: true,
      message: "Job reopened successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/jobs/:jobId/archive
 * Archive a draft or closed job
 */
const archiveJobController = async (req, res, next) => {
  try {
    const job = await jobService.archiveJob({
      companyId: req.user.companyId,
      jobId: req.params.jobId,
    });

    res.status(200).json({
      success: true,
      message: "Job archived successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/jobs/overview
 * GET /api/recruiter/jobs/overview
 * GET /api/jobs/overview
 * Retrieve company-scoped job statistics and metrics
 */
const getCompanyJobsOverviewController = async (req, res, next) => {
  try {
    const overview = await jobService.getCompanyJobsOverview({
      companyId: req.user.companyId,
    });

    res.status(200).json({
      success: true,
      message: "Job overview statistics retrieved successfully",
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createJobController,
  getJobsController,
  getJobByIdController,
  updateJobController,
  deleteJobController,
  updateJobStatusController,
  publishJobController,
  closeJobController,
  reopenJobController,
  archiveJobController,
  getCompanyJobsOverviewController,
};
