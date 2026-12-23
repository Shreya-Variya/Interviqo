// Improvement 11: Refresh token is now in an httpOnly cookie managed by the browser.
// It is NOT stored in localStorage. getRefreshToken/setRefreshToken methods removed.
// Improvement 21: Theme storage centralized here (moved from direct localStorage in GuestHome).

const ACCESS_TOKEN_KEY = "interviqo_access_token";
const USER_KEY = "interviqo_user";
const THEME_KEY = "interviqo_theme";

export const authStorage = {
  getAccessToken() {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },

  setAccessToken(token) {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
  },

  getUser() {
    const user = localStorage.getItem(USER_KEY);

    if (!user) {
      return null;
    }

    try {
      return JSON.parse(user);
    } catch {
      localStorage.removeItem(USER_KEY);
      return null;
    }
  },

  setUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },

  // Improvement 21: Centralized theme preference storage
  getTheme() {
    return localStorage.getItem(THEME_KEY);
  },

  setTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
  },

  clear() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    // Note: theme preference is intentionally NOT cleared on logout — it should persist
  },
};
