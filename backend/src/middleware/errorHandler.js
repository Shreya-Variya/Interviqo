const errorHandler = (err, req, res, next) => {
  console.error(err);

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || "Internal server error";

  // MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;

    const field = Object.keys(err.keyPattern || {})[0];

    message = field ? `${field} already exists` : "Duplicate resource";
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    statusCode = 400;

    message = Object.values(err.errors)
      .map((error) => error.message)
      .join(", ");
  }

  // Invalid MongoDB ObjectId
  if (err.name === "CastError") {
    statusCode = 400;

    message = `Invalid ${err.path}`;
  }

  // JWT Token Error
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Invalid or expired access token";
  }

  // Sanitize internal server errors in production to prevent leaking sensitive system details
  const isProduction = (process.env.NODE_ENV || "").toLowerCase() === "production";
  if (statusCode >= 500 && isProduction) {
    message = "Internal server error";
  }

  const responsePayload = {
    success: false,
    message,
  };

  if (err.conflicts) {
    responsePayload.conflicts = err.conflicts;
  }

  if (err.errors) {
    responsePayload.errors = err.errors;
  }

  return res.status(statusCode).json(responsePayload);
};

module.exports = errorHandler;
