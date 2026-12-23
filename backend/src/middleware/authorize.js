const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      // Authentication must happen before authorization
      if (!req.user) {
        const error = new Error("Authentication required");
        error.statusCode = 401;
        throw error;
      }

      // Authorization middleware must have at least one role
      if (allowedRoles.length === 0) {
        const error = new Error("No authorization roles configured");
        error.statusCode = 500;
        throw error;
      }

      // Check user's current database role
      if (!allowedRoles.includes(req.user.role)) {
        const error = new Error(
          "You do not have permission to access this resource",
        );
        error.statusCode = 403;
        throw error;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = authorize;
