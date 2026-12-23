const companyService = require("../services/companyService");
const { getCompaniesQuerySchema } = require("../validators/companyValidator");

/**
 * Controller to create a new company
 * POST /api/super-admin/companies
 */
const createCompanyController = async (req, res, next) => {
  try {
    const company = await companyService.createCompany({
      companyData: req.body,
      userId: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Company created successfully",
      data: {
        company,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to list companies with pagination, search, status filtering, and sorting
 * GET /api/super-admin/companies
 */
const getCompaniesController = async (req, res, next) => {
  try {
    // FIX: Validate and sanitize query params with Zod before touching the DB
    const parsed = getCompaniesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { page, limit, search, status, sortBy, sortOrder } = parsed.data;

    const result = await companyService.getCompanies({
      page,
      limit,
      search,
      status,
      sortBy,
      sortOrder,
    });

    return res.status(200).json({
      success: true,
      message: "Companies retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};


/**
 * Controller to get company details by ID
 * GET /api/super-admin/companies/:companyId
 */
const getCompanyByIdController = async (req, res, next) => {
  try {
    const { companyId } = req.params;

    const company = await companyService.getCompanyById(companyId);

    return res.status(200).json({
      success: true,
      message: "Company details retrieved successfully",
      data: {
        company,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to update company general information
 * PATCH /api/super-admin/companies/:companyId
 */
const updateCompanyController = async (req, res, next) => {
  try {
    const { companyId } = req.params;

    const company = await companyService.updateCompany({
      companyId,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Company updated successfully",
      data: {
        company,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to update company status
 * PATCH /api/super-admin/companies/:companyId/status
 */
const updateCompanyStatusController = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const { status } = req.body;

    const company = await companyService.updateCompanyStatus({
      companyId,
      status,
    });

    return res.status(200).json({
      success: true,
      message: "Company status updated successfully",
      data: {
        company,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCompanyController,
  getCompaniesController,
  getCompanyByIdController,
  updateCompanyController,
  updateCompanyStatusController,
};
