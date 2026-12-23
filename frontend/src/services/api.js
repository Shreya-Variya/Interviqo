import axios from "axios";
import { authStorage } from "../utils/authStorage";
import { refreshAccessToken } from "./authService";

// Improvement 11: withCredentials: true is required so the browser sends the
// httpOnly refreshToken cookie on every request (including the /auth/refresh call)
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
  withCredentials: true,
});

/*
 * Add access token to every authenticated request.
 */
api.interceptors.request.use(
  (config) => {
    const accessToken = authStorage.getAccessToken();

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error),
);

/*
 * Prevent multiple API requests from
 * refreshing the token at the same time.
 */
let refreshPromise = null;

const handleTokenRefresh = async () => {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
};

/*
 * Handle expired access tokens.
 */
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (!error.response) {
      return Promise.reject(error);
    }

    const isUnauthorized = error.response.status === 401;

    const isAuthRequest =
      originalRequest?.url?.includes("/auth/login") ||
      originalRequest?.url?.includes("/auth/register") ||
      originalRequest?.url?.includes("/auth/logout");

    if (!isUnauthorized || originalRequest?._retry || isAuthRequest) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const { accessToken } = await handleTokenRefresh();

      originalRequest.headers.Authorization = `Bearer ${accessToken}`;

      return api(originalRequest);
    } catch (refreshError) {
      authStorage.clear();

      window.dispatchEvent(new CustomEvent("interviqo:auth-expired"));

      return Promise.reject(refreshError);
    }
  },
);

export default api;
