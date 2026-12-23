const crypto = require("crypto");
const bcrypt = require("bcryptjs");

/**
 * Generate a 6-digit numeric OTP cryptographically.
 */
const generateOTP = () => {
  // Generates a random number between 100000 and 999999
  const otp = crypto.randomInt(100000, 1000000).toString();
  return otp;
};

/**
 * Hash the OTP using bcrypt to store securely.
 */
const hashOTP = async (otp) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(otp, salt);
};

/**
 * Verify the OTP against the hash.
 */
const verifyOTP = async (otp, hash) => {
  return bcrypt.compare(otp, hash);
};

/**
 * Generate a secure random token (e.g., for reset authorization)
 */
const generateResetToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

/**
 * Hash the reset token using SHA-256 for fast storage/retrieval comparison
 * without the heavy bcrypt overhead, since the token itself is 64 hex chars of high entropy.
 */
const hashResetToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

module.exports = {
  generateOTP,
  hashOTP,
  verifyOTP,
  generateResetToken,
  hashResetToken,
};
