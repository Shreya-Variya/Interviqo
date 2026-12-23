const express = require("express");

const {
  register,
  login,
  refreshTokenController,
  logoutController,
  getMe,
  forgotPasswordController,
  verifyOtpController,
  resetPasswordController,
  changePasswordController,
  verifySetupTokenController,
  setupAccountController,
  updateProfileController,
} = require("../controllers/authController");

const validate = require("../middleware/validate");
const { protect } = require("../middleware/auth");
const rateLimit = require("express-rate-limit");
const config = require("../config/env");

// Dedicated rate limiters for high-risk authentication & credential operations
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === "development" ? 150 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts, please try again after 15 minutes",
  },
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === "development" ? 60 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many verification requests, please try again after 15 minutes",
  },
});

const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  changePasswordSchema,
  verifySetupTokenSchema,
  setupAccountSchema,
  updateProfileSchema,
} = require("../validators/authValidator");

const router = express.Router();

// User Register Route
router.post("/register", validate(registerSchema), register);

// User Login Route
router.post("/login", loginLimiter, validate(loginSchema), login);

// Refresh Access Token Route
router.post("/refresh", refreshTokenController);

// Logout Route
router.post("/logout", logoutController);

// Get current authenticated user
router.get("/me", protect, getMe);

// Update current authenticated user profile
router.put("/profile", protect, validate(updateProfileSchema), updateProfileController);

// Password Management
router.post("/forgot-password", otpLimiter, validate(forgotPasswordSchema), forgotPasswordController);
router.post("/verify-otp", otpLimiter, validate(verifyOtpSchema), verifyOtpController);
router.post("/reset-password", otpLimiter, validate(resetPasswordSchema), resetPasswordController);

// Protected Password Change
router.post("/change-password", protect, validate(changePasswordSchema), changePasswordController);

// Account Setup Routes (Time-limited invitation for new company admins)
router.post("/setup-account/verify", validate(verifySetupTokenSchema), verifySetupTokenController);
router.post("/setup-account", validate(setupAccountSchema), setupAccountController);

module.exports = router;
