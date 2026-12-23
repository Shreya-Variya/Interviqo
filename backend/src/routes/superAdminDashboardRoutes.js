const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const {
  getSuperAdminDashboardOverviewController,
  getSuperAdminDashboardAnalyticsController,
  getSuperAdminDashboardRecentCompaniesController,
  getSuperAdminDashboardRecentActivitiesController,
} = require("../controllers/dashboardController");

const router = express.Router();

// All routes require SUPER_ADMIN role
router.use(protect, authorize("SUPER_ADMIN"));

// GET /api/super-admin/dashboard/overview
router.get("/overview", getSuperAdminDashboardOverviewController);

// GET /api/super-admin/dashboard/analytics
router.get("/analytics", getSuperAdminDashboardAnalyticsController);

// GET /api/super-admin/dashboard/recent-companies
router.get("/recent-companies", getSuperAdminDashboardRecentCompaniesController);

// GET /api/super-admin/dashboard/recent-activities
router.get("/recent-activities", getSuperAdminDashboardRecentActivitiesController);

module.exports = router;
