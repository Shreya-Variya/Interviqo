const notificationService = require("../services/notificationService");

/**
 * GET /api/notifications
 * Get paginated in-app notifications for authenticated user
 */
const getUserNotificationsController = async (req, res, next) => {
  try {
    const { page, limit, unreadOnly, type, category, search } = req.query;

    const result = await notificationService.getUserNotifications({
      userId: req.user._id,
      userRole: req.user.role,
      page,
      limit,
      unreadOnly: unreadOnly === "true" || unreadOnly === true,
      type,
      category,
      search,
    });

    return res.status(200).json({
      success: true,
      message: "Notifications retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notifications/unread-count
 * Quick lookup of unread notifications count for header notification bell
 */
const getUnreadNotificationCountController = async (req, res, next) => {
  try {
    const result = await notificationService.getUnreadNotificationCount({
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: "Unread count retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/:notificationId/read
 * Mark a single notification as read
 */
const markNotificationAsReadController = async (req, res, next) => {
  try {
    const { notificationId } = req.params;

    const result = await notificationService.markNotificationAsRead({
      notificationId,
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications as read for authenticated user
 */
const markAllNotificationsAsReadController = async (req, res, next) => {
  try {
    const result = await notificationService.markAllNotificationsAsRead({
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/notifications/:notificationId
 * Delete a notification owned by the authenticated user
 */
const deleteNotificationController = async (req, res, next) => {
  try {
    const { notificationId } = req.params;

    const result = await notificationService.deleteNotification({
      notificationId,
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: "Notification deleted successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notifications/preferences
 * Get current user's in-app and email notification preferences
 */
const getUserPreferencesController = async (req, res, next) => {
  try {
    const preferences = await notificationService.getUserPreferences({
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: "Notification preferences retrieved successfully",
      data: {
        preferences,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/preferences
 * Update current user's notification preferences
 */
const updateUserPreferencesController = async (req, res, next) => {
  try {
    const preferences = await notificationService.updateUserPreferences({
      userId: req.user._id,
      updateData: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Notification preferences updated successfully",
      data: {
        preferences,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notifications/analytics
 * Get database-driven notification and email delivery analytics
 */
const getNotificationAnalyticsController = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;

    const analytics = await notificationService.getNotificationAnalytics({
      user: req.user,
      range,
      startDate,
      endDate,
    });

    return res.status(200).json({
      success: true,
      message: "Notification analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUserNotificationsController,
  getUnreadNotificationCountController,
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
  deleteNotificationController,
  getUserPreferencesController,
  updateUserPreferencesController,
  getNotificationAnalyticsController,
};
