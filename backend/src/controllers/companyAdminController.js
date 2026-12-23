const companyAdminService = require("../services/companyAdminService");
const { listAdminsQuerySchema } = require("../validators/companyAdminValidator");

/**
 * POST /api/super-admin/companies/:companyId/admins
 * Create a new Company Admin
 */
const createCompanyAdminController = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const admin = await companyAdminService.createCompanyAdmin({
      companyId,
      adminData: req.body,
      superAdminId: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Company admin created successfully. Setup invitation has been sent.",
      data: {
        admin,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/super-admin/companies/:companyId/admins
 * List admins for a specific company with pagination, search, and filtering
 */
const getCompanyAdminsController = async (req, res, next) => {
  try {
    const { companyId } = req.params;

    // Validate query parameters with Zod
    const parsed = listAdminsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { page, limit, search, status, sortBy, sortOrder } = parsed.data;

    const result = await companyAdminService.getCompanyAdmins({
      companyId,
      page,
      limit,
      search,
      status,
      sortBy,
      sortOrder,
    });

    return res.status(200).json({
      success: true,
      message: "Company admins retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/super-admin/companies/:companyId/admins/:adminId
 * Get admin details
 */
const getCompanyAdminByIdController = async (req, res, next) => {
  try {
    const { companyId, adminId } = req.params;
    const admin = await companyAdminService.getCompanyAdminById({
      companyId,
      adminId,
    });

    return res.status(200).json({
      success: true,
      message: "Company admin retrieved successfully",
      data: {
        admin,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/super-admin/companies/:companyId/admins/:adminId
 * Update permitted details for a Company Admin
 */
const updateCompanyAdminController = async (req, res, next) => {
  try {
    const { companyId, adminId } = req.params;
    const admin = await companyAdminService.updateCompanyAdmin({
      companyId,
      adminId,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Company admin updated successfully",
      data: {
        admin,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/super-admin/companies/:companyId/admins/:adminId/status
 * Activate or deactivate a Company Admin
 */
const updateCompanyAdminStatusController = async (req, res, next) => {
  try {
    const { companyId, adminId } = req.params;
    const { isActive } = req.body;

    const admin = await companyAdminService.updateCompanyAdminStatus({
      companyId,
      adminId,
      isActive,
    });

    return res.status(200).json({
      success: true,
      message: `Company admin ${isActive ? "activated" : "deactivated"} successfully`,
      data: {
        admin,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/super-admin/companies/:companyId/admins/:adminId/resend-invite
 * Resend setup invitation email to an admin
 */
const resendSetupInviteController = async (req, res, next) => {
  try {
    const { companyId, adminId } = req.params;
    const result = await companyAdminService.resendSetupInvite({
      companyId,
      adminId,
    });

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/company
 * Retrieve the authenticated Company Admin's own company details
 */
const getOwnCompanyDetailsController = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      message: "Company profile retrieved successfully",
      data: {
        company: req.company,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/company-admin/admins
 * Retrieve the authenticated Company Admin's company admin list
 * Strictly scoped to req.user.companyId
 */
const getOwnCompanyAdminsController = async (req, res, next) => {
  try {
    const parsed = listAdminsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { page, limit, search, status, sortBy, sortOrder } = parsed.data;

    // SECURITY: Always enforce req.user.companyId
    const result = await companyAdminService.getCompanyAdmins({
      companyId: req.user.companyId,
      page,
      limit,
      search,
      status,
      sortBy,
      sortOrder,
    });

    return res.status(200).json({
      success: true,
      message: "Company admins retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCompanyAdminController,
  getCompanyAdminsController,
  getCompanyAdminByIdController,
  updateCompanyAdminController,
  updateCompanyAdminStatusController,
  resendSetupInviteController,
  getOwnCompanyDetailsController,
  getOwnCompanyAdminsController,
};
