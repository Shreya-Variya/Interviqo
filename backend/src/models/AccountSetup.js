const mongoose = require("mongoose");

const accountSetupSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    isConsumed: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: "0s" }, // Automatic TTL cleanup upon expiration
    },
  },
  {
    timestamps: true,
  },
);

accountSetupSchema.index({ email: 1, isConsumed: 1 });

module.exports = mongoose.model("AccountSetup", accountSetupSchema);
