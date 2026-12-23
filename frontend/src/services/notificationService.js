import api from "./api";

/**
 * Fetch paginated in-app notifications for the logged-in user
 * @param {Object} params - { page, limit, unreadOnly, type, category, search }
 */
export const getNotifications = async (params = {}) => {
  const response = await api.get("/notifications", { params });
  return response.data;
};

/**
 * Quick lookup of unread notifications count for header bell badge
 */
export const getUnreadNotificationCount = async () => {
  const response = await api.get("/notifications/unread-count");
  return response.data;
};

/**
 * Mark a single notification as read
 * @param {string} notificationId
 */
export const markNotificationAsRead = async (notificationId) => {
  const response = await api.patch(`/notifications/${notificationId}/read`);
  return response.data;
};

/**
 * Mark all notifications as read for current user
 */
export const markAllNotificationsAsRead = async () => {
  const response = await api.patch("/notifications/read-all");
  return response.data;
};

/**
 * Delete a single notification owned by current user
 * @param {string} notificationId
 */
export const deleteNotification = async (notificationId) => {
  const response = await api.delete(`/notifications/${notificationId}`);
  return response.data;
};

/**
 * Get notification preferences for the logged-in user
 */
export const getNotificationPreferences = async () => {
  const response = await api.get("/notifications/preferences");
  return response.data;
};

/**
 * Update notification preferences for the logged-in user
 * @param {Object} updateData - { inAppEnabled, emailEnabled, categories, reminderLeadHours }
 */
export const updateNotificationPreferences = async (updateData) => {
  const response = await api.patch("/notifications/preferences", updateData);
  return response.data;
};

/**
 * Get notification & email delivery analytics
 * @param {Object} params - { range: '7d'|'30d'|'90d'|'custom', startDate, endDate }
 */
export const getNotificationAnalytics = async (params = {}) => {
  const response = await api.get("/notifications/analytics", { params });
  return response.data;
};
