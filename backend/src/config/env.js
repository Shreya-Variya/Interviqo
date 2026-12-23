const path = require("path");
const dotenv = require("dotenv");

// Load .env from the project root (improvements 1 & 4: single explicit load, no triple-load)
dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
});

const requiredEnvVariables = [
  "MONGO_URI",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
];

for (const variable of requiredEnvVariables) {
  if (!process.env[variable]) {
    throw new Error(`Missing required environment variable: ${variable}`);
  }
}

module.exports = {
  port: process.env.PORT || 5000,

  mongoUri: process.env.MONGO_URI,

  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",

  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",

  nodeEnv: process.env.NODE_ENV || "development",

  // Improvement 8: CORS origin from environment variable
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",

  // SMTP Email Configuration (Optional, falls back to test account)
  smtpHost: process.env.SMTP_HOST,
  smtpPort: process.env.SMTP_PORT,
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM || "noreply@interviqo.com",

  // WebRTC STUN/TURN Configuration
  stunServer: process.env.STUN_SERVER || "stun:stun.l.google.com:19302",
  turnServer: process.env.TURN_SERVER || "",
  turnUsername: process.env.TURN_USERNAME || "",
  turnCredential: process.env.TURN_CREDENTIAL || "",

  // AI Resume Analyzer Configuration
  aiProvider: process.env.AI_PROVIDER || "gemini",
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
};
