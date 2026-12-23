const Interview = require("../models/Interview");
const { sendInterviewReminder } = require("./notificationService");

let schedulerTimer = null;

/**
 * Scan for upcoming scheduled interviews needing a 24-hour reminder
 * Criteria:
 * 1. Status is strictly "SCHEDULED" (never CANCELLED or COMPLETED)
 * 2. Scheduled within the next 24 hours: [now, now + 24h]
 * 3. reminderSentAt is null (prevents duplicate automated reminders)
 */
const checkAndSendInterviewReminders = async () => {
  const now = new Date();
  const next24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  try {
    const upcomingInterviews = await Interview.find({
      status: "SCHEDULED",
      scheduledAt: { $gte: now, $lte: next24Hours },
      reminderSentAt: null,
    }).select("_id companyId title scheduledAt");

    if (!upcomingInterviews || upcomingInterviews.length === 0) {
      return { processedCount: 0, successfulCount: 0 };
    }

    let successfulCount = 0;

    for (const interview of upcomingInterviews) {
      try {
        await sendInterviewReminder({
          interviewId: interview._id,
          companyId: interview.companyId,
          triggeredBy: null,
          triggeredByName: "Automated Scheduler",
          isAutomated: true,
        });
        successfulCount++;
      } catch (err) {
        console.error(
          `[Reminder Scheduler] Failed to process reminder for interview ${interview._id}:`,
          err.message
        );
      }
    }

    return {
      processedCount: upcomingInterviews.length,
      successfulCount,
    };
  } catch (err) {
    console.error("[Reminder Scheduler] Error querying upcoming interviews:", err.message);
    return { processedCount: 0, successfulCount: 0, error: err.message };
  }
};

/**
 * Start the background reminder scheduler
 * @param {number} intervalMs - Polling interval in ms (default: 10 minutes)
 */
const startReminderScheduler = (intervalMs = 10 * 60 * 1000) => {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
  }

  // Initial check on startup
  checkAndSendInterviewReminders().catch((err) =>
    console.error("[Reminder Scheduler] Startup run failed:", err.message)
  );

  schedulerTimer = setInterval(() => {
    checkAndSendInterviewReminders().catch((err) =>
      console.error("[Reminder Scheduler] Scheduled run failed:", err.message)
    );
  }, intervalMs);

  // Unref timer so it does not keep Node.js process alive during testing or shutdown
  if (schedulerTimer.unref) {
    schedulerTimer.unref();
  }

  console.log(`[Reminder Scheduler] Started with interval ${intervalMs / 1000}s`);
};

const stopReminderScheduler = () => {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
};

module.exports = {
  checkAndSendInterviewReminders,
  startReminderScheduler,
  stopReminderScheduler,
};
