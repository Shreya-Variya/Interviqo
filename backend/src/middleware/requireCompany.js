const Company = require("../models/Company");
const { syncCompanySubscriptionStatus } = require("../utils/tenantSecurity");

/**
 * requireCompany middleware — Tenant Isolation & Verification
 *
 * Must be used AFTER the protect middleware.
 * Usage: router.get("/route", protect, authorize("COMPANY_ADMIN"), requireCompany, controller)
 *
 * Verifies that:
 * 1. The authenticated user belongs to a company.
 * 2. The company exists in the database.
 * 3. The company is ACTIVE (not SUSPENDED or INACTIVE).
 *
 * SECURITY: Always derives companyId from req.user.companyId (DB-sourced via protect).
 * Attaches req.company and req.tenantId to downstream handlers.
 */
const requireCompany = async (req, res, next) => {
  try {
    if (!req.user) {
      const error = new Error("Authentication required");
      error.statusCode = 401;
      throw error;
    }

    // SUPER_ADMIN operates at platform level
    if (req.user.role === "SUPER_ADMIN") {
      return next();
    }

    if (!req.user.companyId) {
      const error = new Error(
        "You must belong to a company to access this resource",
      );
      error.statusCode = 403;
      throw error;
    }

    // Use cached req.company if already populated by protect, or fetch from DB
    let company = req.company;
    if (!company) {
      company = await Company.findById(req.user.companyId);
    }

    if (!company) {
      const error = new Error("Associated company account not found");
      error.statusCode = 404;
      throw error;
    }

    // Synchronize auto-expiration if subscription has reached end date
    company = await syncCompanySubscriptionStatus(company);

    // Enforce company status isolation
    if (company.status === "SUSPENDED") {
      const error = new Error("Company account is suspended. Access is restricted.");
      error.statusCode = 403;
      throw error;
    }

    if (company.status === "INACTIVE") {
      const error = new Error("Company account is inactive. Please contact platform support.");
      error.statusCode = 403;
      throw error;
    }

    // Attach verified company and tenantId
    req.company = company;
    req.tenantId = company._id;

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = requireCompany;
