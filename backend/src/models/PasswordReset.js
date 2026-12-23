const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const passwordResetSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    // The cryptographically hashed OTP. We do not store plaintext OTPs.
    otpHash: {
      type: String,
      required: true,
    },
    // Track attempts to prevent brute-force attacks on the 6-digit OTP.
    attempts: {
      type: Number,
      default: 0,
    },
    // The time when the OTP itself expires.
    otpExpiresAt: {
      type: Date,
      required: true,
    },
    // Whether the user has successfully verified the OTP.
    isVerified: {
      type: Boolean,
      default: false,
    },
    // A secure token generated ONLY after OTP is verified. This allows the user to reset the password.
    resetTokenHash: {
      type: String,
      default: null,
    },
    // Whether this reset authorization has been used.
    isConsumed: {
      type: Boolean,
      default: false,
    },
    // TTL index. The entire document will be deleted automatically after this time (e.g., 30 mins).
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: "0s" },
    },
  },
  {
    timestamps: true,
  }
);

// Index for quickly finding active requests by email
passwordResetSchema.index({ email: 1, isConsumed: 1 });

module.exports = mongoose.model("PasswordReset", passwordResetSchema);
