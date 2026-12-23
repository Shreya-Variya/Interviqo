const jobCategoryService = require("../services/jobCategoryService");
const { listJobCategoryQuerySchema } = require("../validators/jobCategoryValidator");

/**
 * POST /api/job-categories
 * Create a new job category (SUPER_ADMIN only)
 */
const createJobCategoryController = async (req, res, next) => {
  try {
    const category = await jobCategoryService.createCategory({
      ...req.body,
      createdBy: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      message: "Job category created successfully",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/job-categories
 * List and search active categories
 */
const getJobCategoriesController = async (req, res, next) => {
  try {
    const parsed = listJobCategoryQuerySchema.safeParse(req.query);
    const query = parsed.success ? parsed.data : req.query;

    const categories = await jobCategoryService.getCategories(query);

    res.status(200).json({
      success: true,
      data: categories,
      categories,
      total: categories.length,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/job-categories/:categoryId
 * Retrieve single category details
 */
const getJobCategoryByIdController = async (req, res, next) => {
  try {
    const category = await jobCategoryService.getCategoryById(req.params.categoryId);

    res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/job-categories/:categoryId
 * Update a job category (SUPER_ADMIN only)
 */
const updateJobCategoryController = async (req, res, next) => {
  try {
    const category = await jobCategoryService.updateCategory(
      req.params.categoryId,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Job category updated successfully",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/job-categories/:categoryId
 * Safely deactivate or delete a category (SUPER_ADMIN only)
 */
const deleteJobCategoryController = async (req, res, next) => {
  try {
    const result = await jobCategoryService.deleteCategory(req.params.categoryId);

    res.status(200).json({
      success: true,
      action: result.action,
      isDeactivated: result.action === "deactivated",
      message: result.message,
      data: result.category || null,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createJobCategoryController,
  getJobCategoriesController,
  getJobCategoryByIdController,
  updateJobCategoryController,
  deleteJobCategoryController,
};
