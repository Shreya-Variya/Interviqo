const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const { sanitize } = require("express-mongo-sanitize"); // Express 5 safe NoSQL sanitizer
const morgan = require("morgan"); // FIX: Request logging
const connectDB = require("./config/db");
const config = require("./config/env");

const authRoutes = require("./routes/authRoutes");
const superAdminCompanyRoutes = require("./routes/superAdminCompanyRoutes");
const superAdminDashboardRoutes = require("./routes/superAdminDashboardRoutes");
const companyAdminRoutes = require("./routes/companyAdminRoutes");
const recruiterRoutes = require("./routes/recruiterRoutes");
const interviewerRoutes = require("./routes/interviewerRoutes");
const jobRoutes = require("./routes/jobRoutes");
const jobCategoryRoutes = require("./routes/jobCategoryRoutes");
const skillRoutes = require("./routes/skillRoutes");
const candidateDashboardRoutes = require("./routes/candidateDashboardRoutes");
const candidateJobRoutes = require("./routes/candidateJobRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const interviewerAvailabilityRoutes = require("./routes/interviewerAvailabilityRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const interviewRoomRoutes = require("./routes/interviewRoomRoutes");
const evaluationRoutes = require("./routes/evaluationRoutes");
const recordingRoutes = require("./routes/recordingRoutes");
const interviewQuestionRoutes = require("./routes/interviewQuestionRoutes");
const codingEvaluationRoutes = require("./routes/codingEvaluationRoutes");
const interviewSummaryRoutes = require("./routes/interviewSummaryRoutes");
const candidateScoreRoutes = require("./routes/candidateScoreRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
const { initInterviewSocket } = require("./socket/interviewSocket");
const errorHandler = require("./middleware/errorHandler");

const app = express();
app.set("trust proxy", 1);
const server = http.createServer(app);

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === "development" ? 200 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again after 15 minutes",
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === "development" ? 2000 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again later",
  },
});

// Rate limit for super-admin routes (increased for real dashboard usage & development)
const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === "development" ? 1000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many admin requests, please try again later",
  },
});

// Core Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true,
    exposedHeaders: [
      "Content-Range",
      "Accept-Ranges",
      "Content-Length",
      "Content-Disposition",
      "Content-Type",
    ],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Range",
      "X-Requested-With",
      "Accept",
    ],
  }),
);

// Security: Disallow unauthenticated direct access to uploaded resumes.
// Resumes contain sensitive candidate PII and must only be accessed through authorized API endpoints.
app.use("/uploads/resumes", (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Direct access to uploaded resumes is prohibited. Please use authorized download endpoints.",
  });
});

// Serve public static uploaded assets (if any)
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

// Express 5 compatible NoSQL sanitization.
// In Express 5, req.query is a getter on IncomingMessage and throws if reassigned (req.query = target).
// sanitize() mutates objects in-place, so in-place sanitization works safely without reassigning getters.
app.use((req, res, next) => {
  if (req.body) sanitize(req.body);
  if (req.params) sanitize(req.params);
  if (req.query) sanitize(req.query);
  next();
});

// FIX: HTTP request logging (dev only)
if (config.nodeEnv !== "production") {
  app.use(morgan("dev"));
}

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Interviqo backend is running",
  });
});

// Routes
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/super-admin/dashboard", adminLimiter, superAdminDashboardRoutes);
app.use("/api/super-admin/companies", adminLimiter, superAdminCompanyRoutes); // FIX: use adminLimiter
app.use("/api/company-admin", apiLimiter, companyAdminRoutes);
app.use("/api/recruiter", apiLimiter, recruiterRoutes);
app.use("/api/interviewer", apiLimiter, interviewerRoutes);
app.use("/api/jobs", apiLimiter, jobRoutes);
app.use("/api/job-categories", apiLimiter, jobCategoryRoutes);
app.use("/api/skills", apiLimiter, skillRoutes);
app.use("/api/candidate/dashboard", apiLimiter, candidateDashboardRoutes);
app.use("/api/candidate", apiLimiter, candidateJobRoutes);
app.use("/api/applications", apiLimiter, applicationRoutes);
app.use("/api/interviews", apiLimiter, interviewRoutes);
app.use("/api/interviewers", apiLimiter, interviewerAvailabilityRoutes);
app.use("/api/notifications", apiLimiter, notificationRoutes);
app.use("/api/interview-rooms", apiLimiter, interviewRoomRoutes);
app.use("/api/evaluations", apiLimiter, evaluationRoutes);
app.use("/api/recordings", apiLimiter, recordingRoutes);
app.use("/api/interview-questions", apiLimiter, interviewQuestionRoutes);
app.use("/api/coding-evaluations", apiLimiter, codingEvaluationRoutes);
app.use("/api/interview-summaries", apiLimiter, interviewSummaryRoutes);
app.use("/api/candidate-scores", apiLimiter, candidateScoreRoutes);
app.use("/api/chatbot", apiLimiter, chatbotRoutes);

// Dev-only test routes
if (config.nodeEnv !== "production") {
  const testRoutes = require("./routes/testRoutes");
  const testRoleRoutes = require("./routes/testRoleRoutes");

  app.use("/api/test", apiLimiter, testRoutes);
  app.use("/api/test-role", apiLimiter, testRoleRoutes);
}

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Global error handler
app.use(errorHandler);

const PORT = config.port;

const startServer = async () => {
  await connectDB();

  const {
    syncExpiredSubscriptions,
  } = require("./services/subscriptionService");
  const {
    startReminderScheduler,
  } = require("./services/reminderSchedulerService");
  // Run initial check for expired subscriptions on startup
  await syncExpiredSubscriptions();
  // Periodic automatic sync every 60 seconds
  setInterval(syncExpiredSubscriptions, 60 * 1000);

  // Start background interview reminder scheduler
  startReminderScheduler();

  // Attach Socket.IO signaling server
  initInterviewSocket(server);

  server.listen(PORT, () => {
    console.log(
      `Interviqo server & WebRTC signaling running on http://localhost:${PORT}`,
    );
  });
};

if (require.main === module) {
  startServer();
}

module.exports = { app, server, startServer };
