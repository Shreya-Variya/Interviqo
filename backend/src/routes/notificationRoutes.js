const express = require("express");
const { protect } = require("../middleware/auth");
const {
  getUserNotificationsController,
  getUnreadNotificationCountController,
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
  deleteNotificationController,
  getUserPreferencesController,
  updateUserPreferencesController,
  getNotificationAnalyticsController,
} = require("../controllers/notificationController");

const router = express.Router();

// All notification endpoints require authenticated user session
router.use(protect);

// GET /api/notifications - List paginated notifications for current user
router.get("/", getUserNotificationsController);

// GET /api/notifications/unread-count - Fast lookup for header bell badge
router.get("/unread-count", getUnreadNotificationCountController);

// Preferences
// GET /api/notifications/preferences - Get notification preferences
router.get("/preferences", getUserPreferencesController);

// PATCH /api/notifications/preferences - Update notification preferences
router.patch("/preferences", updateUserPreferencesController);

// Analytics
// GET /api/notifications/analytics - Notification & email delivery analytics
router.get("/analytics", getNotificationAnalyticsController);

// Bulk actions
// PATCH /api/notifications/read-all - Mark all unread notifications as read
router.patch("/read-all", markAllNotificationsAsReadController);

// Item actions
// PATCH /api/notifications/:notificationId/read - Mark single notification as read
router.patch("/:notificationId/read", markNotificationAsReadController);

// DELETE /api/notifications/:notificationId - Delete notification
router.delete("/:notificationId", deleteNotificationController);

module.exports = router;
