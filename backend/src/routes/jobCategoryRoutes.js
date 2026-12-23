const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
  createJobCategorySchema,
  updateJobCategorySchema,
} = require("../validators/jobCategoryValidator");
const {
  createJobCategoryController,
  getJobCategoriesController,
  getJobCategoryByIdController,
  updateJobCategoryController,
  deleteJobCategoryController,
} = require("../controllers/jobCategoryController");

const router = express.Router();

/**
 * All category endpoints require an authenticated user.
 * Read: available to any authenticated user (SUPER_ADMIN, COMPANY_ADMIN, RECRUITER, etc.).
 * Write (create, update, delete): restricted to SUPER_ADMIN.
 */
router.use(protect);

// GET /api/job-categories — List and search active categories
router.get("/", getJobCategoriesController);

// GET /api/job-categories/:categoryId — Get category details
router.get("/:categoryId", getJobCategoryByIdController);

// POST /api/job-categories — Create a category (SUPER_ADMIN)
router.post(
  "/",
  authorize("SUPER_ADMIN"),
  validate(createJobCategorySchema),
  createJobCategoryController
);

// PATCH /api/job-categories/:categoryId — Update a category (SUPER_ADMIN)
router.patch(
  "/:categoryId",
  authorize("SUPER_ADMIN"),
  validate(updateJobCategorySchema),
  updateJobCategoryController
);

// DELETE /api/job-categories/:categoryId — Safely deactivate or delete a category (SUPER_ADMIN)
router.delete(
  "/:categoryId",
  authorize("SUPER_ADMIN"),
  deleteJobCategoryController
);

module.exports = router;
