const User = require("../models/User");
const Company = require("../models/Company");
const { verifyAccessToken } = require("../utils/token");
const { syncCompanySubscriptionStatus } = require("../utils/tenantSecurity");

const protect = async (req, res, next) => {
  try {
    // 1. Get Authorization header (fallback to query param or cookie for media streams)
    let authHeader = req.headers.authorization;
    if (!authHeader && req.query && req.query.token) {
      authHeader = `Bearer ${req.query.token}`;
    } else if (!authHeader && req.cookies && req.cookies.accessToken) {
      authHeader = `Bearer ${req.cookies.accessToken}`;
    }

    if (!authHeader) {
      const error = new Error("Authentication required");
      error.statusCode = 401;
      throw error;
    }

    // 2. Validate Bearer format
    const parts = authHeader.trim().split(/\s+/);

    if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
      const error = new Error("Invalid authorization format");
      error.statusCode = 401;
      throw error;
    }

    const token = parts[1];

    // 3. Verify access token
    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (tokenErr) {
      const error = new Error("Invalid or expired access token");
      error.statusCode = 401;
      throw error;
    }

    if (!decoded || !decoded.userId) {
      const error = new Error("Invalid access token");
      error.statusCode = 401;
      throw error;
    }

    // 4. Find user from database
    const user = await User.findById(decoded.userId);

    if (!user) {
      const error = new Error("User account not found");
      error.statusCode = 401;
      throw error;
    }

    // 5. Check account status
    if (!user.isActive) {
      const error = new Error("Your account is inactive");
      error.statusCode = 403;
      throw error;
    }

    // 6. Check company status if user belongs to a company and is not SUPER_ADMIN
    if (user.companyId && user.role !== "SUPER_ADMIN") {
      let company = await Company.findById(user.companyId);
      if (!company) {
        const error = new Error("Associated company account not found");
        error.statusCode = 404;
        throw error;
      }
      company = await syncCompanySubscriptionStatus(company);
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
      req.company = company;
      req.tenantId = company._id;
    }

    // 7. Attach fresh database user to request
    req.user = user;

    // 8. Continue
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Optional authentication middleware:
 * Attaches req.user if a valid token is provided, otherwise continues as unauthenticated.
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return next();

    const parts = authHeader.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) return next();

    const decoded = verifyAccessToken(parts[1]);
    if (decoded && decoded.userId) {
      const user = await User.findById(decoded.userId);
      if (user && user.isActive) {
        req.user = user;
      }
    }
    next();
  } catch (_) {
    next();
  }
};

module.exports = {
  protect,
  optionalAuth,
};
