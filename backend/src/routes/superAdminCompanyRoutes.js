const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

const {
  createCompanySchema,
  updateCompanySchema,
  updateCompanyStatusSchema,
} = require("../validators/companyValidator");

const {
  createCompanyController,
  getCompaniesController,
  getCompanyByIdController,
  updateCompanyController,
  updateCompanyStatusController,
} = require("../controllers/companyController");

const {
  createCompanyAdminSchema,
  updateCompanyAdminSchema,
  updateAdminStatusSchema,
} = require("../validators/companyAdminValidator");

const {
  createCompanyAdminController,
  getCompanyAdminsController,
  getCompanyAdminByIdController,
  updateCompanyAdminController,
  updateCompanyAdminStatusController,
  resendSetupInviteController,
} = require("../controllers/companyAdminController");

const {
  createOrUpdateSubscriptionSchema,
  updateSubscriptionStatusSchema,
  renewSubscriptionSchema,
} = require("../validators/subscriptionValidator");

const {
  getCompanySubscriptionController,
  createOrUpdateSubscriptionController,
  updateSubscriptionStatusController,
  renewSubscriptionController,
} = require("../controllers/subscriptionController");

const router = express.Router();

// All endpoints in this router require an authenticated SUPER_ADMIN
router.use(protect, authorize("SUPER_ADMIN"));

// ------------------------------------------------------------------
// Module A: Company Management
// ------------------------------------------------------------------

// POST /api/super-admin/companies - Create a company
router.post("/", validate(createCompanySchema), createCompanyController);

// GET /api/super-admin/companies - List companies with pagination, search, status filter, and sorting
router.get("/", getCompaniesController);

// GET /api/super-admin/companies/:companyId - View company details
router.get("/:companyId", getCompanyByIdController);

// PATCH /api/super-admin/companies/:companyId - Update company information
router.patch("/:companyId", validate(updateCompanySchema), updateCompanyController);

// PATCH /api/super-admin/companies/:companyId/status - Activate, suspend, or deactivate a company
router.patch(
  "/:companyId/status",
  validate(updateCompanyStatusSchema),
  updateCompanyStatusController,
);

// ------------------------------------------------------------------
// Module B: Company Admin Management
// ------------------------------------------------------------------

// POST /api/super-admin/companies/:companyId/admins - Create a Company Admin
router.post(
  "/:companyId/admins",
  validate(createCompanyAdminSchema),
  createCompanyAdminController,
);

// GET /api/super-admin/companies/:companyId/admins - List admins for the company
router.get("/:companyId/admins", getCompanyAdminsController);

// GET /api/super-admin/companies/:companyId/admins/:adminId - View admin details
router.get("/:companyId/admins/:adminId", getCompanyAdminByIdController);

// PATCH /api/super-admin/companies/:companyId/admins/:adminId - Update permitted admin fields
router.patch(
  "/:companyId/admins/:adminId",
  validate(updateCompanyAdminSchema),
  updateCompanyAdminController,
);

// PATCH /api/super-admin/companies/:companyId/admins/:adminId/status - Activate/Deactivate admin
router.patch(
  "/:companyId/admins/:adminId/status",
  validate(updateAdminStatusSchema),
  updateCompanyAdminStatusController,
);

// POST /api/super-admin/companies/:companyId/admins/:adminId/resend-invite - Resend setup invitation
router.post(
  "/:companyId/admins/:adminId/resend-invite",
  resendSetupInviteController,
);

// ------------------------------------------------------------------
// Module C: Subscription Management (Super Admin)
// ------------------------------------------------------------------

// GET /api/super-admin/companies/:companyId/subscription - Get subscription details
router.get("/:companyId/subscription", getCompanySubscriptionController);

// PUT /api/super-admin/companies/:companyId/subscription - Assign or update subscription
router.put(
  "/:companyId/subscription",
  validate(createOrUpdateSubscriptionSchema),
  createOrUpdateSubscriptionController,
);

// PATCH /api/super-admin/companies/:companyId/subscription/status - Change subscription status
router.patch(
  "/:companyId/subscription/status",
  validate(updateSubscriptionStatusSchema),
  updateSubscriptionStatusController,
);

// POST /api/super-admin/companies/:companyId/subscription/renew - Renew or extend subscription
router.post(
  "/:companyId/subscription/renew",
  validate(renewSubscriptionSchema),
  renewSubscriptionController,
);

module.exports = router;
