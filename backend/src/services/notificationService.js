const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const NotificationPreference = require("../models/NotificationPreference");
const Interview = require("../models/Interview");
const Company = require("../models/Company");
const User = require("../models/User");
const {
  emitNotificationToUser,
  emitToUser,
  emitToCompany,
  emitToSuperAdmins,
} = require("../socket/interviewSocket");
const {
  sendInterviewScheduledEmail,
  sendInterviewRescheduledEmail,
  sendInterviewCancelledEmail,
  sendInterviewReminderEmail,
  sendApplicationStatusUpdateEmail,
  sendApplicationConfirmationEmail,
  sendApplicationReceivedRecruiterEmail,
  sendEvaluationSubmittedEmail,
  sendEvaluationReminderEmail,
  sendCompanyRegistrationEmail,
} = require("./emailService");

const isValidObjectId = (id) => id && mongoose.Types.ObjectId.isValid(id);

/**
 * Format date for user-facing notification messages
 */
const formatDateTime = (date, timezone = "Asia/Kolkata") => {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: timezone,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(date));
  } catch {
    return new Date(date).toLocaleString();
  }
};

/**
 * Derive notification category from notification type
 */
const deriveCategoryFromType = (type) => {
  if (!type) return "GENERAL";
  if (type.startsWith("INTERVIEW")) return "INTERVIEWS";
  if (type.startsWith("APPLICATION")) return "APPLICATIONS";
  if (type.startsWith("EVALUATION")) return "EVALUATIONS";
  if (type.startsWith("SUBSCRIPTION") || type.startsWith("COMPANY")) return "SUBSCRIPTIONS";
  if (type === "SYSTEM") return "SYSTEM";
  return "GENERAL";
};

/**
 * Map notification category to user preference key
 */
const mapCategoryToPrefKey = (category) => {
  switch (category) {
    case "APPLICATIONS":
      return "applicationUpdates";
    case "INTERVIEWS":
      return "interviewSchedules";
    case "EVALUATIONS":
      return "evaluationReminders";
    case "SYSTEM":
    case "SUBSCRIPTIONS":
      return "systemAnnouncements";
    default:
      return "systemAnnouncements";
  }
};

/**
 * Get or initialize notification preferences for a user
 */
const getUserPreferences = async ({ userId }) => {
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  let prefs = await NotificationPreference.findOne({
    userId: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!prefs) {
    prefs = await NotificationPreference.create({
      userId: new mongoose.Types.ObjectId(userId),
      inAppEnabled: true,
      emailEnabled: true,
      categories: {
        applicationUpdates: { inApp: true, email: true },
        interviewSchedules: { inApp: true, email: true },
        interviewReminders: { inApp: true, email: true },
        evaluationReminders: { inApp: true, email: true },
        systemAnnouncements: { inApp: true, email: true },
      },
      reminderLeadHours: 24,
    });
  }

  return prefs;
};

/**
 * Update user notification preferences
 */
const updateUserPreferences = async ({ userId, updateData }) => {
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  const allowedFields = ["inAppEnabled", "emailEnabled", "categories", "reminderLeadHours"];
  const sanitizedUpdate = {};

  allowedFields.forEach((field) => {
    if (updateData[field] !== undefined) {
      sanitizedUpdate[field] = updateData[field];
    }
  });

  const updated = await NotificationPreference.findOneAndUpdate(
    { userId: new mongoose.Types.ObjectId(userId) },
    { $set: sanitizedUpdate },
    { returnDocument: "after", upsert: true, runValidators: true }
  ).lean();

  return updated;
};

/**
 * Helper to check whether user has enabled notifications for a specific channel and category
 */
const checkUserPreference = async (userId, channel = "inApp", category = "GENERAL") => {
  if (!isValidObjectId(userId)) return true;
  try {
    const prefs = await NotificationPreference.findOne({
      userId: new mongoose.Types.ObjectId(userId),
    }).lean();

    if (!prefs) return true; // default enabled
    if (channel === "inApp" && prefs.inAppEnabled === false) return false;
    if (channel === "email" && prefs.emailEnabled === false) return false;

    const prefKey = mapCategoryToPrefKey(category);
    if (prefs.categories?.[prefKey]?.[channel] === false) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
};

/**
 * Helper to safely create an in-app notification with preference enforcement and Socket.IO emission
 */
const createInAppNotification = async ({
  recipient,
  companyId = null,
  type = "GENERAL",
  category = null,
  title,
  message,
  interviewId = null,
  jobId = null,
  applicationId = null,
  actionUrl = null,
  metadata = {},
  emailDispatched = false,
  emailStatus = "NOT_APPLICABLE",
  emailRecipient = null,
  emailError = null,
}) => {
  if (!recipient || !isValidObjectId(recipient)) return null;

  const derivedCategory = category || deriveCategoryFromType(type);

  // Check in-app preference (skip if disabled, except for critical SYSTEM alerts)
  if (type !== "SYSTEM") {
    const allowed = await checkUserPreference(recipient, "inApp", derivedCategory);
    if (!allowed) {
      return null;
    }
  }

  try {
    const notification = await Notification.create({
      recipient: new mongoose.Types.ObjectId(recipient),
      companyId: companyId && isValidObjectId(companyId) ? new mongoose.Types.ObjectId(companyId) : null,
      type,
      category: derivedCategory,
      title,
      message,
      interviewId: interviewId && isValidObjectId(interviewId) ? new mongoose.Types.ObjectId(interviewId) : null,
      jobId: jobId && isValidObjectId(jobId) ? new mongoose.Types.ObjectId(jobId) : null,
      applicationId: applicationId && isValidObjectId(applicationId) ? new mongoose.Types.ObjectId(applicationId) : null,
      actionUrl,
      metadata,
      isRead: false,
      emailDispatched,
      emailStatus,
      emailSentAt: emailDispatched ? new Date() : null,
      emailRecipient,
      emailError,
    });

    // Real-time push via Socket.IO
    emitNotificationToUser(recipient, notification);

    return notification;
  } catch (err) {
    console.error("Non-fatal: Failed to create in-app notification:", err.message);
    return null;
  }
};

/**
 * Get paginated notifications for the logged-in user with filters
 */
const getUserNotifications = async ({
  userId,
  userRole = null,
  page = 1,
  limit = 20,
  unreadOnly = false,
  type = null,
  category = null,
  search = null,
}) => {
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  const query = {
    recipient: new mongoose.Types.ObjectId(userId),
  };

  if (unreadOnly === true || unreadOnly === "true") {
    query.isRead = false;
  }

  if (category && category !== "ALL") {
    query.category = category;
  }

  if (type && type !== "ALL") {
    query.type = type;
  }

  if (search && search.trim()) {
    query.$or = [
      { title: { $regex: search.trim(), $options: "i" } },
      { message: { $regex: search.trim(), $options: "i" } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .populate("interviewId", "title interviewType scheduledAt duration status meetingLink location")
      .populate("jobId", "title department")
      .populate("companyId", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({
      recipient: new mongoose.Types.ObjectId(userId),
      isRead: false,
    }),
  ]);

  const totalPages = Math.ceil(total / limitNum) || 1;

  // Role-aware actionUrl mapping in-memory (preserves database integrity)
  const formattedNotifications = notifications.map((notif) => {
    let actionUrl = notif.actionUrl;

    if (userRole === "COMPANY_ADMIN") {
      if (typeof actionUrl === "string" && actionUrl.startsWith("/recruiter/")) {
        actionUrl = actionUrl.replace(/^\/recruiter\//, "/company-admin/");
      } else if (actionUrl === "/recruiter") {
        actionUrl = "/company-admin/dashboard";
      } else if (actionUrl === "/candidate/applications") {
        actionUrl = "/company-admin/applications";
      } else if (
        actionUrl === "/candidate/interviews" ||
        actionUrl === "/interviewer/interviews" ||
        actionUrl === "/interviewer/dashboard"
      ) {
        actionUrl = "/company-admin/interviews";
      } else if (!actionUrl) {
        const cat = String(notif.category || "").toUpperCase();
        const typ = String(notif.type || "").toUpperCase();
        if (cat === "APPLICATIONS" || typ.includes("APPLICATION")) {
          actionUrl = "/company-admin/applications";
        } else if (
          cat === "INTERVIEWS" ||
          typ.includes("INTERVIEW") ||
          cat === "EVALUATIONS" ||
          typ.includes("EVALUATION")
        ) {
          actionUrl = "/company-admin/interviews";
        } else if (cat === "JOBS" || typ.includes("JOB")) {
          actionUrl = "/company-admin/jobs";
        } else if (cat === "SUBSCRIPTIONS" || typ.includes("SUBSCRIPTION")) {
          actionUrl = "/company-admin/subscription";
        }
      }
    } else if (userRole === "RECRUITER") {
      if (typeof actionUrl === "string" && actionUrl.startsWith("/company-admin/")) {
        const sub = actionUrl.replace(/^\/company-admin\//, "");
        const validRecruiterRoutes = [
          "dashboard",
          "analytics",
          "jobs",
          "applications",
          "interviews",
          "question-generator",
          "interviewers",
          "candidates",
        ];
        if (validRecruiterRoutes.includes(sub.split("/")[0])) {
          actionUrl = `/recruiter/${sub}`;
        }
      } else if (actionUrl === "/candidate/applications") {
        actionUrl = "/recruiter/applications";
      } else if (actionUrl === "/candidate/interviews" || actionUrl === "/interviewer/interviews") {
        actionUrl = "/recruiter/interviews";
      }
    }

    return {
      ...notif,
      actionUrl,
    };
  });

  return {
    notifications: formattedNotifications,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
    unreadCount,
  };
};

/**
 * Quick unread notification count lookup for header bell
 */
const getUnreadNotificationCount = async ({ userId }) => {
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  const unreadCount = await Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(userId),
    isRead: false,
  });

  return { unreadCount };
};

/**
 * Mark a single notification as read (strictly owned by logged-in user)
 */
const markNotificationAsRead = async ({ notificationId, userId }) => {
  if (!isValidObjectId(notificationId)) {
    const error = new Error("Invalid notification ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  const notification = await Notification.findOne({
    _id: notificationId,
    recipient: new mongoose.Types.ObjectId(userId),
  });

  if (!notification) {
    const error = new Error("Notification not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }

  const unreadCount = await Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(userId),
    isRead: false,
  });

  return {
    notification,
    unreadCount,
  };
};

/**
 * Mark all notifications as read for logged-in user
 */
const markAllNotificationsAsRead = async ({ userId }) => {
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  const result = await Notification.updateMany(
    {
      recipient: new mongoose.Types.ObjectId(userId),
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return {
    markedCount: result.modifiedCount,
    unreadCount: 0,
  };
};

/**
 * Delete a single notification (strictly owned by logged-in user)
 */
const deleteNotification = async ({ notificationId, userId }) => {
  if (!isValidObjectId(notificationId)) {
    const error = new Error("Invalid notification ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(userId)) {
    const error = new Error("Invalid user ID");
    error.statusCode = 400;
    throw error;
  }

  const deleted = await Notification.findOneAndDelete({
    _id: notificationId,
    recipient: new mongoose.Types.ObjectId(userId),
  });

  if (!deleted) {
    const error = new Error("Notification not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  const unreadCount = await Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(userId),
    isRead: false,
  });

  return {
    deletedId: notificationId,
    unreadCount,
  };
};

/**
 * Trigger: Send Interview Notification (creation / rescheduling / manual dispatch)
 */
const sendInterviewNotification = async ({
  interviewId,
  companyId,
  triggeredBy,
  triggeredByName = "Recruiter",
}) => {
  if (!isValidObjectId(interviewId)) {
    const error = new Error("Invalid interview ID");
    error.statusCode = 400;
    throw error;
  }
  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const interview = await Interview.findOne({
    _id: interviewId,
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone");

  if (!interview) {
    const error = new Error("Interview not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  const company = await Company.findById(companyId).select("name").lean();
  const companyName = company ? company.name : "Interviqo Partner";
  const jobTitle = interview.jobId?.title || "Position";
  const formattedDate = formatDateTime(interview.scheduledAt, interview.timezone);

  let recipientsCount = 0;

  // 1. In-app notification & email for Candidate
  if (interview.candidateId) {
    recipientsCount++;
    const candidateName =
      `${interview.candidateId.firstName || ""} ${interview.candidateId.lastName || ""}`.trim() ||
      "Candidate";

    const emailAllowed = await checkUserPreference(interview.candidateId._id, "email", "INTERVIEWS");

    let emailDispatched = false;
    let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";
    let emailError = null;

    if (interview.candidateId.email && emailAllowed) {
      try {
        await sendInterviewScheduledEmail({
          email: interview.candidateId.email,
          recipientName: candidateName,
          isCandidate: true,
          companyName,
          jobTitle,
          interviewTitle: interview.title,
          interviewType: interview.interviewType,
          scheduledAt: interview.scheduledAt,
          duration: interview.duration,
          timezone: interview.timezone,
          meetingLink: interview.meetingLink,
          location: interview.location,
          instructions: interview.instructions,
        });
        emailDispatched = true;
        emailStatus = "SENT";
      } catch (err) {
        emailStatus = "FAILED";
        emailError = err.message;
        console.error("Non-fatal email failure for candidate:", err.message);
      }
    }

    await createInAppNotification({
      recipient: interview.candidateId._id,
      companyId,
      type: "INTERVIEW_SCHEDULED",
      category: "INTERVIEWS",
      title: `Interview Session: ${interview.title}`,
      message: `Your interview for ${jobTitle} at ${companyName} is scheduled on ${formattedDate}.`,
      interviewId: interview._id,
      jobId: interview.jobId?._id,
      applicationId: interview.applicationId,
      actionUrl: "/candidate/interviews",
      metadata: {
        scheduledAt: interview.scheduledAt,
        interviewType: interview.interviewType,
        meetingLink: interview.meetingLink,
        location: interview.location,
      },
      emailDispatched,
      emailStatus,
      emailRecipient: interview.candidateId.email,
      emailError,
    });
  }

  // 2. In-app notifications & emails for assigned Interviewers
  for (const inv of interview.interviewers || []) {
    if (inv) {
      recipientsCount++;
      const interviewerName =
        `${inv.firstName || ""} ${inv.lastName || ""}`.trim() || "Interviewer";

      const emailAllowed = await checkUserPreference(inv._id, "email", "INTERVIEWS");

      let emailDispatched = false;
      let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";
      let emailError = null;

      if (inv.email && emailAllowed) {
        try {
          await sendInterviewScheduledEmail({
            email: inv.email,
            recipientName: interviewerName,
            isCandidate: false,
            companyName,
            jobTitle,
            interviewTitle: interview.title,
            interviewType: interview.interviewType,
            scheduledAt: interview.scheduledAt,
            duration: interview.duration,
            timezone: interview.timezone,
            meetingLink: interview.meetingLink,
            location: interview.location,
            instructions: interview.instructions,
          });
          emailDispatched = true;
          emailStatus = "SENT";
        } catch (err) {
          emailStatus = "FAILED";
          emailError = err.message;
          console.error(`Non-fatal email failure for interviewer ${inv.email}:`, err.message);
        }
      }

      await createInAppNotification({
        recipient: inv._id,
        companyId,
        type: "INTERVIEW_ASSIGNED",
        category: "INTERVIEWS",
        title: `Interview Assignment: ${interview.title}`,
        message: `You are assigned to interview candidate for ${jobTitle} on ${formattedDate}.`,
        interviewId: interview._id,
        jobId: interview.jobId?._id,
        applicationId: interview.applicationId,
        actionUrl: "/interviewer/interviews",
        metadata: {
          scheduledAt: interview.scheduledAt,
          interviewType: interview.interviewType,
          meetingLink: interview.meetingLink,
          location: interview.location,
        },
        emailDispatched,
        emailStatus,
        emailRecipient: inv.email,
        emailError,
      });
    }
  }

  // Update interview notification metadata and audit history
  interview.notificationSentAt = new Date();
  if (!Array.isArray(interview.history)) interview.history = [];
  interview.history.push({
    action: "UPDATED",
    changedBy: new mongoose.Types.ObjectId(triggeredBy),
    changedByName: triggeredByName,
    changedAt: new Date(),
    note: `Interview notification sent to ${recipientsCount} participant(s)`,
  });

  await interview.save();

  return {
    interviewId: interview._id,
    recipientsCount,
    notificationSentAt: interview.notificationSentAt,
  };
};

/**
 * Trigger: Send Interview Reminder
 */
const sendInterviewReminder = async ({
  interviewId,
  companyId,
  triggeredBy = null,
  triggeredByName = "System",
  isAutomated = false,
}) => {
  if (!isValidObjectId(interviewId)) {
    const error = new Error("Invalid interview ID");
    error.statusCode = 400;
    throw error;
  }

  const query = { _id: interviewId };
  if (companyId) {
    if (!isValidObjectId(companyId)) {
      const error = new Error("Invalid company ID");
      error.statusCode = 400;
      throw error;
    }
    query.companyId = new mongoose.Types.ObjectId(companyId);
  }

  const interview = await Interview.findOne(query)
    .populate("candidateId", "firstName lastName email phone")
    .populate("jobId", "title department workplaceType location")
    .populate("interviewers", "firstName lastName email phone");

  if (!interview) {
    const error = new Error("Interview not found or unauthorized");
    error.statusCode = 404;
    throw error;
  }

  // Never send reminders for cancelled or completed interviews
  if (interview.status === "CANCELLED" || interview.status === "COMPLETED") {
    const error = new Error(
      `Cannot send interview reminder for a ${interview.status.toLowerCase()} interview`
    );
    error.statusCode = 400;
    throw error;
  }

  const company = await Company.findById(interview.companyId).select("name").lean();
  const companyName = company ? company.name : "Interviqo Partner";
  const jobTitle = interview.jobId?.title || "Position";
  const formattedDate = formatDateTime(interview.scheduledAt, interview.timezone);

  let recipientsCount = 0;

  // 1. Candidate in-app reminder & email
  if (interview.candidateId) {
    recipientsCount++;
    const candidateName =
      `${interview.candidateId.firstName || ""} ${interview.candidateId.lastName || ""}`.trim() ||
      "Candidate";

    const emailAllowed = await checkUserPreference(interview.candidateId._id, "email", "INTERVIEWS");

    let emailDispatched = false;
    let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";
    let emailError = null;

    if (interview.candidateId.email && emailAllowed) {
      try {
        await sendInterviewReminderEmail({
          email: interview.candidateId.email,
          recipientName: candidateName,
          isCandidate: true,
          companyName,
          jobTitle,
          interviewTitle: interview.title,
          interviewType: interview.interviewType,
          scheduledAt: interview.scheduledAt,
          duration: interview.duration,
          timezone: interview.timezone,
          meetingLink: interview.meetingLink,
          location: interview.location,
          instructions: interview.instructions,
        });
        emailDispatched = true;
        emailStatus = "SENT";
      } catch (err) {
        emailStatus = "FAILED";
        emailError = err.message;
        console.error("Non-fatal reminder email failure for candidate:", err.message);
      }
    }

    await createInAppNotification({
      recipient: interview.candidateId._id,
      companyId: interview.companyId,
      type: "INTERVIEW_REMINDER",
      category: "INTERVIEWS",
      title: `Reminder: Upcoming Interview for ${jobTitle}`,
      message: `Your interview session "${interview.title}" is coming up on ${formattedDate}.`,
      interviewId: interview._id,
      jobId: interview.jobId?._id,
      applicationId: interview.applicationId,
      actionUrl: "/candidate/interviews",
      metadata: {
        scheduledAt: interview.scheduledAt,
        interviewType: interview.interviewType,
        meetingLink: interview.meetingLink,
        location: interview.location,
      },
      emailDispatched,
      emailStatus,
      emailRecipient: interview.candidateId.email,
      emailError,
    });
  }

  // 2. Assigned Interviewers in-app reminder & email
  for (const inv of interview.interviewers || []) {
    if (inv) {
      recipientsCount++;
      const interviewerName =
        `${inv.firstName || ""} ${inv.lastName || ""}`.trim() || "Interviewer";

      const emailAllowed = await checkUserPreference(inv._id, "email", "INTERVIEWS");

      let emailDispatched = false;
      let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";
      let emailError = null;

      if (inv.email && emailAllowed) {
        try {
          await sendInterviewReminderEmail({
            email: inv.email,
            recipientName: interviewerName,
            isCandidate: false,
            companyName,
            jobTitle,
            interviewTitle: interview.title,
            interviewType: interview.interviewType,
            scheduledAt: interview.scheduledAt,
            duration: interview.duration,
            timezone: interview.timezone,
            meetingLink: interview.meetingLink,
            location: interview.location,
            instructions: interview.instructions,
          });
          emailDispatched = true;
          emailStatus = "SENT";
        } catch (err) {
          emailStatus = "FAILED";
          emailError = err.message;
          console.error(`Non-fatal reminder email failure for interviewer ${inv.email}:`, err.message);
        }
      }

      await createInAppNotification({
        recipient: inv._id,
        companyId: interview.companyId,
        type: "INTERVIEW_REMINDER",
        category: "INTERVIEWS",
        title: `Reminder: Interview Session "${interview.title}"`,
        message: `Your evaluation session for ${jobTitle} is coming up on ${formattedDate}.`,
        interviewId: interview._id,
        jobId: interview.jobId?._id,
        applicationId: interview.applicationId,
        actionUrl: "/interviewer/interviews",
        metadata: {
          scheduledAt: interview.scheduledAt,
          interviewType: interview.interviewType,
          meetingLink: interview.meetingLink,
          location: interview.location,
        },
        emailDispatched,
        emailStatus,
        emailRecipient: inv.email,
        emailError,
      });
    }
  }

  const now = new Date();
  if (!interview.reminderSentAt) {
    interview.reminderSentAt = now;
  }
  interview.lastReminderSentAt = now;

  if (!Array.isArray(interview.history)) interview.history = [];
  interview.history.push({
    action: "UPDATED",
    changedBy: triggeredBy && isValidObjectId(triggeredBy) ? new mongoose.Types.ObjectId(triggeredBy) : null,
    changedByName: triggeredByName || "System",
    changedAt: now,
    note: isAutomated
      ? `Automated reminder sent to ${recipientsCount} participant(s)`
      : `Manual interview reminder sent to ${recipientsCount} participant(s)`,
  });

  await interview.save();

  return {
    interviewId: interview._id,
    recipientsCount,
    lastReminderSentAt: interview.lastReminderSentAt,
    isAutomated,
  };
};

/**
 * Format raw application status code to human-readable label
 */
const formatStatusLabel = (status) => {
  if (!status) return "";
  const map = {
    APPLIED: "Applied",
    UNDER_REVIEW: "Under Review",
    SHORTLISTED: "Shortlisted",
    INTERVIEW: "Interview",
    INTERVIEW_SCHEDULED: "Interview Scheduled",
    SELECTED: "Selected",
    OFFERED: "Offered",
    HIRED: "Hired",
    REJECTED: "Rejected",
    WITHDRAWN: "Withdrawn",
  };
  return map[status] || status.replace(/_/g, " ");
};

/**
 * Notify candidate via In-App Notification and Email upon application status change
 */
const notifyCandidateApplicationStatusUpdate = async ({
  application,
  fromStatus,
  toStatus,
  changedBy,
  note = "",
}) => {
  if (!application) return null;

  try {
    const candidate = application.candidateId;
    const job = application.jobId;
    const company = application.companyId;

    if (!candidate || !candidate.email) return null;

    const candidateName =
      `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim() ||
      candidate.email;
    const jobTitle = job?.title || "Position";
    const companyName = company?.name || "Company";
    const fromLabel = formatStatusLabel(fromStatus);
    const toLabel = formatStatusLabel(toStatus);
    const changedByName =
      `${changedBy?.firstName || ""} ${changedBy?.lastName || ""}`.trim() ||
      changedBy?.email ||
      "Hiring Team";

    const emailAllowed = await checkUserPreference(candidate._id || candidate, "email", "APPLICATIONS");

    // 1. Create in-app notification and emit via Socket.IO immediately
    const notification = await createInAppNotification({
      recipient: candidate._id || candidate,
      companyId: company?._id || company,
      type: "APPLICATION_STATUS_UPDATED",
      category: "APPLICATIONS",
      title: `Application Status: ${jobTitle}`,
      message: `Your application status for "${jobTitle}" at ${companyName} has been updated from ${fromLabel} to ${toLabel}.`,
      jobId: job?._id || job,
      applicationId: application._id || application,
      actionUrl: "/candidate/applications",
      metadata: {
        fromStatus,
        toStatus,
        fromLabel,
        toLabel,
        jobTitle,
        companyName,
        note: (note || "").trim(),
        changedByName,
        updatedAt: new Date(),
      },
      emailDispatched: false,
      emailStatus: emailAllowed ? "PENDING" : "NOT_APPLICABLE",
      emailRecipient: candidate.email,
      emailError: null,
    });

    // 2. Real-Time Dashboard Events (Company & Candidate rooms) immediately
    try {
      const statusPayload = {
        applicationId: application._id || application,
        jobId: job?._id || job,
        jobTitle,
        fromStatus,
        toStatus,
        fromLabel,
        toLabel,
        updatedAt: new Date(),
      };
      const compId = company?._id || company;
      if (compId) {
        emitToCompany(compId, "application:status_updated", statusPayload);
        emitToCompany(compId, "dashboard:application_updated", statusPayload);
        if (["SELECTED", "HIRED", "OFFERED"].includes(toStatus)) {
          emitToCompany(compId, "candidate:hired", statusPayload);
          emitToCompany(compId, "dashboard:candidate_hired", statusPayload);
        }
      }
      const candId = candidate._id || candidate;
      if (candId) {
        emitToUser(candId, "application:status_updated", statusPayload);
        emitToUser(candId, "dashboard:application_updated", statusPayload);
      }
    } catch (sockErr) {
      console.error("Non-fatal socket emission error in status update:", sockErr.message);
    }

    // 3. Dispatch Email asynchronously
    if (emailAllowed) {
      try {
        await sendApplicationStatusUpdateEmail({
          email: candidate.email,
          candidateName,
          jobTitle,
          companyName,
          fromStatus: fromLabel,
          toStatus: toLabel,
          rawToStatus: toStatus,
          note: (note || "").trim(),
          updatedAt: new Date(),
        });
        if (notification) {
          notification.emailDispatched = true;
          notification.emailStatus = "SENT";
          notification.emailSentAt = new Date();
          await notification.save().catch(() => {});
        }
      } catch (err) {
        if (notification) {
          notification.emailStatus = "FAILED";
          notification.emailError = err.message;
          await notification.save().catch(() => {});
        }
        console.error("Non-fatal status update email failure:", err.message);
      }
    }

    return notification;
  } catch (err) {
    console.error(
      "Non-fatal: Failed to dispatch candidate application status update notification:",
      err.message
    );
    return null;
  }
};

/**
 * Event: New candidate application received
 * Notifies Candidate (confirmation) and Company Recruiters/Admins (new applicant alert)
 */
const notifyApplicationReceived = async ({
  application,
  candidate,
  job,
  company,
}) => {
  if (!application || !candidate || !job) return null;

  try {
    const candidateName = `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim() || "Candidate";
    const jobTitle = job.title || "Job";
    const companyName = company?.name || "Company";

    // 1. Confirm to Candidate
    const emailAllowedCandidate = await checkUserPreference(candidate._id, "email", "APPLICATIONS");
    let candEmailDispatched = false;
    let candEmailStatus = emailAllowedCandidate ? "PENDING" : "NOT_APPLICABLE";

    if (candidate.email && emailAllowedCandidate) {
      try {
        await sendApplicationConfirmationEmail({
          email: candidate.email,
          candidateName,
          jobTitle,
          companyName,
          appliedAt: application.appliedAt || new Date(),
        });
        candEmailDispatched = true;
        candEmailStatus = "SENT";
      } catch (err) {
        candEmailStatus = "FAILED";
      }
    }

    await createInAppNotification({
      recipient: candidate._id,
      companyId: company?._id,
      type: "APPLICATION_SUBMITTED",
      category: "APPLICATIONS",
      title: `Application Submitted: ${jobTitle}`,
      message: `Your application for "${jobTitle}" at ${companyName} has been received successfully.`,
      jobId: job._id,
      applicationId: application._id,
      actionUrl: "/candidate/applications",
      emailDispatched: candEmailDispatched,
      emailStatus: candEmailStatus,
      emailRecipient: candidate.email,
    });

    // 2. Alert Recruiters and Company Admins
    if (company?._id) {
      const recruiters = await User.find({
        companyId: company._id,
        role: { $in: ["RECRUITER", "COMPANY_ADMIN"] },
        isActive: true,
      })
        .select("_id firstName lastName email role")
        .lean();

      for (const rec of recruiters) {
        const recEmailAllowed = await checkUserPreference(rec._id, "email", "APPLICATIONS");
        let recEmailDispatched = false;
        let recEmailStatus = recEmailAllowed ? "PENDING" : "NOT_APPLICABLE";

        if (rec.email && recEmailAllowed) {
          try {
            await sendApplicationReceivedRecruiterEmail({
              email: rec.email,
              recruiterName: `${rec.firstName || ""} ${rec.lastName || ""}`.trim() || "Recruiter",
              candidateName,
              jobTitle,
              companyName,
            });
            recEmailDispatched = true;
            recEmailStatus = "SENT";
          } catch (err) {
            recEmailStatus = "FAILED";
          }
        }

        const actionUrl =
          rec.role === "COMPANY_ADMIN"
            ? "/company-admin/applications"
            : "/recruiter/applications";

        await createInAppNotification({
          recipient: rec._id,
          companyId: company._id,
          type: "APPLICATION_RECEIVED",
          category: "APPLICATIONS",
          title: `New Candidate: ${candidateName}`,
          message: `${candidateName} submitted an application for ${jobTitle}.`,
          jobId: job._id,
          applicationId: application._id,
          actionUrl,
          emailDispatched: recEmailDispatched,
          emailStatus: recEmailStatus,
          emailRecipient: rec.email,
        });
      }
    }

    // Real-Time Dashboard Events (Company & Candidate rooms)
    try {
      if (company?._id) {
        const appPayload = {
          applicationId: application._id,
          jobId: job._id,
          jobTitle,
          candidateName,
          appliedAt: application.appliedAt || new Date(),
        };
        emitToCompany(company._id, "application:created", appPayload);
        emitToCompany(company._id, "dashboard:application_new", appPayload);
      }
      if (candidate?._id) {
        emitToUser(candidate._id, "application:created", {
          applicationId: application._id,
          jobId: job._id,
          jobTitle,
          status: application.status || "APPLIED",
        });
        emitToUser(candidate._id, "dashboard:application_new", {
          applicationId: application._id,
          jobTitle,
        });
      }
    } catch (sockErr) {
      console.error("Non-fatal socket emission error in application received:", sockErr.message);
    }
  } catch (err) {
    console.error("Non-fatal: Failed to dispatch application received notifications:", err.message);
  }
};

/**
 * Event: Interviewer submitted an evaluation
 * Notifies Recruiters and Company Admins
 */
const notifyEvaluationSubmitted = async ({
  interview,
  evaluation,
  candidate,
  interviewer,
  company,
}) => {
  if (!interview || !evaluation || !company) return null;

  try {
    const candidateName = candidate
      ? `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim()
      : "Candidate";
    const interviewerName = interviewer
      ? `${interviewer.firstName || ""} ${interviewer.lastName || ""}`.trim()
      : "Interviewer";
    const jobTitle = interview.jobId?.title || "Role";

    const recruiters = await User.find({
      companyId: company._id || company,
      role: { $in: ["RECRUITER", "COMPANY_ADMIN"] },
      isActive: true,
    })
      .select("_id firstName lastName email role")
      .lean();

    for (const rec of recruiters) {
      const emailAllowed = await checkUserPreference(rec._id, "email", "EVALUATIONS");
      let emailDispatched = false;
      let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";

      if (rec.email && emailAllowed) {
        try {
          await sendEvaluationSubmittedEmail({
            email: rec.email,
            recipientName: `${rec.firstName || ""} ${rec.lastName || ""}`.trim() || "Recruiter",
            interviewerName,
            candidateName,
            jobTitle,
            overallRating: evaluation.ratings?.overallRating || 0,
            recommendation: evaluation.recommendation || "FURTHER_ROUND",
          });
          emailDispatched = true;
          emailStatus = "SENT";
        } catch {
          emailStatus = "FAILED";
        }
      }

      const actionUrl =
        rec.role === "COMPANY_ADMIN"
          ? "/company-admin/interviews"
          : "/recruiter/interviews";

      await createInAppNotification({
        recipient: rec._id,
        companyId: company._id || company,
        type: "EVALUATION_SUBMITTED",
        category: "EVALUATIONS",
        title: `Evaluation Submitted: ${candidateName}`,
        message: `${interviewerName} completed evaluation for ${candidateName} (${jobTitle}).`,
        interviewId: interview._id,
        actionUrl,
        emailDispatched,
        emailStatus,
        emailRecipient: rec.email,
      });
    }

    // Real-Time Dashboard Events (Company & Interviewer rooms)
    try {
      const evalPayload = {
        interviewId: interview._id,
        evaluationId: evaluation._id,
        candidateName,
        interviewerName,
        recommendation: evaluation.recommendation,
        submittedAt: evaluation.submittedAt || new Date(),
      };
      const compId = company._id || company;
      emitToCompany(compId, "evaluation:submitted", evalPayload);
      emitToCompany(compId, "dashboard:evaluation_submitted", evalPayload);
      if (interviewer?._id) {
        emitToUser(interviewer._id, "evaluation:submitted", evalPayload);
        emitToUser(interviewer._id, "dashboard:evaluation_submitted", evalPayload);
      }
    } catch (sockErr) {
      console.error("Non-fatal socket emission error in evaluation submitted:", sockErr.message);
    }
  } catch (err) {
    console.error("Non-fatal: Failed to dispatch evaluation submitted notifications:", err.message);
  }
};

/**
 * Event: Remind Interviewer of pending evaluation
 */
const notifyEvaluationReminder = async ({
  interview,
  interviewer,
  candidate,
  company,
}) => {
  if (!interview || !interviewer) return null;

  try {
    const candidateName = candidate
      ? `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim()
      : "Candidate";
    const interviewerName =
      `${interviewer.firstName || ""} ${interviewer.lastName || ""}`.trim() || "Interviewer";
    const jobTitle = interview.jobId?.title || "Role";

    const emailAllowed = await checkUserPreference(interviewer._id, "email", "EVALUATIONS");
    let emailDispatched = false;
    let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";

    if (interviewer.email && emailAllowed) {
      try {
        await sendEvaluationReminderEmail({
          email: interviewer.email,
          interviewerName,
          candidateName,
          jobTitle,
          interviewTitle: interview.title,
        });
        emailDispatched = true;
        emailStatus = "SENT";
      } catch {
        emailStatus = "FAILED";
      }
    }

    await createInAppNotification({
      recipient: interviewer._id,
      companyId: company?._id || interview.companyId,
      type: "EVALUATION_REMINDER",
      category: "EVALUATIONS",
      title: `Pending Evaluation: ${candidateName}`,
      message: `Please complete your feedback for ${candidateName} (${interview.title}).`,
      interviewId: interview._id,
      actionUrl: "/interviewer/dashboard",
      emailDispatched,
      emailStatus,
      emailRecipient: interviewer.email,
    });
  } catch (err) {
    console.error("Non-fatal: Failed to send evaluation reminder notification:", err.message);
  }
};

/**
 * Event: New company registered (notifies Super Admins)
 */
const notifyCompanyRegistered = async ({ company, adminUser }) => {
  if (!company) return null;

  try {
    const superAdmins = await User.find({
      role: "SUPER_ADMIN",
      isActive: true,
    })
      .select("_id firstName lastName email")
      .lean();

    for (const sa of superAdmins) {
      const emailAllowed = await checkUserPreference(sa._id, "email", "SYSTEM");
      let emailDispatched = false;
      let emailStatus = emailAllowed ? "PENDING" : "NOT_APPLICABLE";

      if (sa.email && emailAllowed) {
        try {
          await sendCompanyRegistrationEmail({
            superAdminEmail: sa.email,
            companyName: company.name,
            adminName: adminUser ? `${adminUser.firstName || ""} ${adminUser.lastName || ""}`.trim() : "Admin",
            adminEmail: adminUser?.email || "N/A",
            planName: company.subscription?.plan || "STANDARD",
          });
          emailDispatched = true;
          emailStatus = "SENT";
        } catch {
          emailStatus = "FAILED";
        }
      }

      await createInAppNotification({
        recipient: sa._id,
        type: "COMPANY_REGISTERED",
        category: "SYSTEM",
        title: `New Company: ${company.name}`,
        message: `${company.name} has registered on Interviqo.`,
        actionUrl: "/super-admin/companies",
        emailDispatched,
        emailStatus,
        emailRecipient: sa.email,
      });
    }

    // Real-Time Dashboard Events for Super Admins
    try {
      const compPayload = {
        companyId: company._id,
        name: company.name,
        plan: company.subscription?.plan || "STANDARD",
        registeredAt: company.createdAt || new Date(),
      };
      emitToSuperAdmins("company:registered", compPayload);
      emitToSuperAdmins("dashboard:company_registered", compPayload);
    } catch (sockErr) {
      console.error("Non-fatal socket emission error in company registered:", sockErr.message);
    }
  } catch (err) {
    console.error("Non-fatal: Failed to notify super admins of new company:", err.message);
  }
};

/**
 * Event: Subscription status update (upgrade, renewal, expiration)
 */
const notifySubscriptionEvent = async ({ company, subscription, eventType }) => {
  if (!company) return null;

  try {
    const companyAdmins = await User.find({
      companyId: company._id,
      role: "COMPANY_ADMIN",
      isActive: true,
    })
      .select("_id firstName lastName email")
      .lean();

    const titleMap = {
      SUBSCRIPTION_UPDATED: "Subscription Plan Updated",
      SUBSCRIPTION_EXPIRED: "Subscription Plan Expired",
    };
    const title = titleMap[eventType] || "Subscription Update";
    const msg =
      eventType === "SUBSCRIPTION_EXPIRED"
        ? `Your Interviqo subscription has expired. Please renew to keep all features active.`
        : `Your Interviqo subscription plan has been updated to ${subscription?.plan || "STANDARD"}.`;

    for (const ca of companyAdmins) {
      await createInAppNotification({
        recipient: ca._id,
        companyId: company._id,
        type: eventType === "SUBSCRIPTION_EXPIRED" ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_UPDATED",
        category: "SUBSCRIPTIONS",
        title,
        message: msg,
        actionUrl: "/company-admin/subscription",
      });
    }

    // Real-Time Dashboard Events for Super Admins and Company Admins
    try {
      const subPayload = {
        companyId: company._id,
        companyName: company.name,
        eventType,
        plan: subscription?.plan,
        updatedAt: new Date(),
      };
      emitToSuperAdmins("subscription:updated", subPayload);
      emitToSuperAdmins("dashboard:subscription_updated", subPayload);
      emitToCompany(company._id, "subscription:updated", subPayload);
      emitToCompany(company._id, "dashboard:subscription_updated", subPayload);
    } catch (sockErr) {
      console.error("Non-fatal socket emission error in subscription event:", sockErr.message);
    }
  } catch (err) {
    console.error("Non-fatal: Failed to notify subscription event:", err.message);
  }
};

/**
 * Helper to build continuous zero-filled date map
 */
const buildContinuousDateMap = (startDate, endDate, template) => {
  const map = new Map();
  const current = new Date(startDate);
  const end = new Date(endDate);

  while (current <= end) {
    const key = current.toISOString().split("T")[0];
    map.set(key, { date: key, ...template });
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return map;
};

/**
 * GET NOTIFICATION & EMAIL ANALYTICS
 * Real-time statistics, delivery performance, and time-series trends from MongoDB
 */
const getNotificationAnalytics = async ({
  user,
  range = "30d",
  startDate,
  endDate,
}) => {
  const now = new Date();
  let filterStart;
  let filterEnd = new Date(now);
  filterEnd.setUTCHours(23, 59, 59, 999);

  if (range === "custom") {
    if (!startDate || !endDate) {
      const error = new Error("Both startDate and endDate are required for custom date range");
      error.statusCode = 400;
      throw error;
    }
    filterStart = new Date(startDate);
    filterStart.setUTCHours(0, 0, 0, 0);
    filterEnd = new Date(endDate);
    filterEnd.setUTCHours(23, 59, 59, 999);

    if (isNaN(filterStart.getTime()) || isNaN(filterEnd.getTime())) {
      const error = new Error("Invalid startDate or endDate format. Use YYYY-MM-DD");
      error.statusCode = 400;
      throw error;
    }
    if (filterStart > filterEnd) {
      const error = new Error("startDate cannot be greater than endDate");
      error.statusCode = 400;
      throw error;
    }
  } else if (range === "7d") {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - 6);
    d.setUTCHours(0, 0, 0, 0);
    filterStart = d;
  } else if (range === "90d") {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - 89);
    d.setUTCHours(0, 0, 0, 0);
    filterStart = d;
  } else {
    // 30d
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - 29);
    d.setUTCHours(0, 0, 0, 0);
    filterStart = d;
  }

  // Build match query based on user role
  const matchQuery = {
    createdAt: { $gte: filterStart, $lte: filterEnd },
  };

  if (user.role === "SUPER_ADMIN") {
    // Platform-wide
  } else if (user.role === "COMPANY_ADMIN" && user.companyId) {
    matchQuery.companyId = new mongoose.Types.ObjectId(user.companyId);
  } else {
    // Scoped strictly to current user
    matchQuery.recipient = new mongoose.Types.ObjectId(user._id);
  }

  // 1. Time-series daily aggregation (notifications and email statuses)
  const dailyAgg = await Notification.aggregate([
    { $match: matchQuery },
    {
      $project: {
        date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        isRead: 1,
        emailStatus: 1,
        category: 1,
      },
    },
    {
      $group: {
        _id: "$date",
        total: { $sum: 1 },
        read: { $sum: { $cond: ["$isRead", 1, 0] } },
        unread: { $sum: { $cond: ["$isRead", 0, 1] } },
        emailSent: {
          $sum: { $cond: [{ $in: ["$emailStatus", ["SENT", "DELIVERED"]] }, 1, 0] },
        },
        emailFailed: {
          $sum: { $cond: [{ $eq: ["$emailStatus", "FAILED"] }, 1, 0] },
        },
      },
    },
  ]);

  // 2. Category distribution aggregation
  const categoryAgg = await Notification.aggregate([
    { $match: matchQuery },
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);

  // 3. Email delivery breakdown
  const emailAgg = await Notification.aggregate([
    { $match: matchQuery },
    { $group: { _id: "$emailStatus", count: { $sum: 1 } } },
  ]);

  // 4. Recent delivery log
  const recentLogs = await Notification.find(matchQuery)
    .select("title type category isRead emailStatus emailRecipient emailSentAt emailError createdAt")
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  // Build continuous time-series calendar
  const dateMap = buildContinuousDateMap(filterStart, filterEnd, {
    total: 0,
    read: 0,
    unread: 0,
    emailSent: 0,
    emailFailed: 0,
  });

  dailyAgg.forEach((item) => {
    if (dateMap.has(item._id)) {
      dateMap.set(item._id, {
        date: item._id,
        total: item.total,
        read: item.read,
        unread: item.unread,
        emailSent: item.emailSent,
        emailFailed: item.emailFailed,
      });
    }
  });

  const timeSeries = Array.from(dateMap.values());

  // Aggregate totals in range
  const totalNotifications = timeSeries.reduce((acc, curr) => acc + curr.total, 0);
  const totalRead = timeSeries.reduce((acc, curr) => acc + curr.read, 0);
  const totalUnread = timeSeries.reduce((acc, curr) => acc + curr.unread, 0);
  const readRatePercent =
    totalNotifications > 0 ? Number(((totalRead / totalNotifications) * 100).toFixed(1)) : 0;

  // Format email counts
  const emailCounts = {
    SENT: 0,
    DELIVERED: 0,
    FAILED: 0,
    NOT_APPLICABLE: 0,
  };
  emailAgg.forEach((e) => {
    if (emailCounts[e._id] !== undefined) {
      emailCounts[e._id] = e.count;
    }
  });
  const totalEmailsTracked = emailCounts.SENT + emailCounts.DELIVERED + emailCounts.FAILED;
  const emailSuccessRate =
    totalEmailsTracked > 0
      ? Number((((emailCounts.SENT + emailCounts.DELIVERED) / totalEmailsTracked) * 100).toFixed(1))
      : 100;

  // Format category distribution
  const allCategories = [
    { key: "APPLICATIONS", label: "Applications" },
    { key: "INTERVIEWS", label: "Interviews" },
    { key: "EVALUATIONS", label: "Evaluations" },
    { key: "SUBSCRIPTIONS", label: "Subscriptions" },
    { key: "SYSTEM", label: "System & Admin" },
    { key: "GENERAL", label: "General" },
  ];

  const catCountMap = new Map();
  categoryAgg.forEach((c) => catCountMap.set(c._id, c.count));

  const categoryDistribution = allCategories.map((c) => {
    const count = catCountMap.get(c.key) || 0;
    const percentage = totalNotifications > 0 ? Number(((count / totalNotifications) * 100).toFixed(1)) : 0;
    return {
      category: c.key,
      label: c.label,
      count,
      percentage,
    };
  });

  return {
    dateRange: {
      range,
      startDate: filterStart.toISOString().split("T")[0],
      endDate: filterEnd.toISOString().split("T")[0],
      days: timeSeries.length,
    },
    overview: {
      totalNotifications,
      totalRead,
      totalUnread,
      readRatePercent,
      totalEmailsTracked,
      emailSent: emailCounts.SENT + emailCounts.DELIVERED,
      emailFailed: emailCounts.FAILED,
      emailSuccessRate,
    },
    timeSeries,
    categoryDistribution,
    recentLogs,
  };
};

module.exports = {
  createInAppNotification,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  getUserPreferences,
  updateUserPreferences,
  sendInterviewNotification,
  sendInterviewReminder,
  formatStatusLabel,
  notifyCandidateApplicationStatusUpdate,
  notifyApplicationReceived,
  notifyEvaluationSubmitted,
  notifyEvaluationReminder,
  notifyCompanyRegistered,
  notifySubscriptionEvent,
  getNotificationAnalytics,
};
