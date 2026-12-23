import axios from "axios";
import api from "./api";
import { authStorage } from "../utils/authStorage";

// Improvement 11: Separate axios instance for token refresh — avoids interceptor retry loop.
// withCredentials: true so the httpOnly refreshToken cookie is sent automatically.
// No body needed — the cookie carries the refresh token.
const refreshApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
  withCredentials: true,
});

export const registerUser = async (userData) => {
  const response = await api.post("/auth/register", userData);
  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await api.post("/auth/login", credentials);
  return response.data;
};

// Improvement 11: No refreshToken in body — it's sent via httpOnly cookie automatically
export const refreshAccessToken = async () => {
  const response = await refreshApi.post("/auth/refresh");

  const { accessToken } = response.data.data;

  authStorage.setAccessToken(accessToken);

  return { accessToken };
};

// Improvement 11: No refreshToken argument needed — cookie is sent automatically
export const logoutUser = async () => {
  const response = await api.post("/auth/logout");
  return response.data;
};

// Improvement 14: Fetch fresh user profile from server
export const getMe = async () => {
  const response = await api.get("/auth/me");
  return response.data;
};

// Password Management
export const forgotPassword = async (email) => {
  const response = await api.post("/auth/forgot-password", { email });
  return response.data;
};

export const verifyOtp = async (email, otp) => {
  const response = await api.post("/auth/verify-otp", { email, otp });
  return response.data;
};

export const resetPassword = async (email, resetToken, newPassword, confirmPassword) => {
  const response = await api.post("/auth/reset-password", {
    email,
    resetToken,
    newPassword,
    confirmPassword,
  });
  return response.data;
};

export const changePassword = async (currentPassword, newPassword, confirmPassword) => {
  const response = await api.post("/auth/change-password", {
    currentPassword,
    newPassword,
    confirmPassword,
  });
  return response.data;
};

// Account Setup (Module B: Company Admin invitation)
export const verifySetupToken = async (email, token) => {
  const response = await api.post("/auth/setup-account/verify", { email, token });
  return response.data;
};

export const setupAccountPassword = async (payload) => {
  const response = await api.post("/auth/setup-account", payload);
  return response.data;
};

// Profile Management
export const updateProfile = async (profileData) => {
  const response = await api.put("/auth/profile", profileData);
  return response.data;
};
