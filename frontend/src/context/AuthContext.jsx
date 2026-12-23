import { createContext, useEffect, useState } from "react";

// Keep AuthContext exported so hooks/useAuth.js can import it directly
export const AuthContext = createContext(null);

import { authStorage } from "../utils/authStorage";
import { logoutUser, getMe } from "../services/authService";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);

  // Improvement 22: isLoading starts true — wait for server validation before routing
  const [isLoading, setIsLoading] = useState(true);

  // Improvement 22: On mount, validate stored session against the server
  useEffect(() => {
    const initAuth = async () => {
      const storedToken = authStorage.getAccessToken();
      const storedUser = authStorage.getUser();

      // No stored session — user is not logged in
      if (!storedToken || !storedUser) {
        setIsLoading(false);
        return;
      }

      // Optimistically restore state from localStorage so routes render immediately
      setAccessToken(storedToken);
      setUser(storedUser);

      try {
        // Validate with server and get fresh user data
        // If the access token is expired, the interceptor will auto-refresh using the cookie
        const data = await getMe();
        const freshUser = data.data.user;
        authStorage.setUser(freshUser);
        setUser(freshUser);
      } catch {
        // getMe failed — the interceptor already attempted a refresh.
        // If refresh also failed, auth-expired event was dispatched, which clears state.
        // Nothing else to do here.
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  // Listen for auth-expired events dispatched by the Axios response interceptor
  useEffect(() => {
    const handleAuthExpired = () => {
      authStorage.clear();

      setUser(null);
      setAccessToken(null);
    };

    window.addEventListener("interviqo:auth-expired", handleAuthExpired);

    return () => {
      window.removeEventListener("interviqo:auth-expired", handleAuthExpired);
    };
  }, []);

  // Improvement 11: login no longer receives refreshToken —
  // the httpOnly cookie is set by the backend and managed by the browser automatically
  const login = ({ user, accessToken }) => {
    authStorage.setUser(user);
    authStorage.setAccessToken(accessToken);

    setUser(user);
    setAccessToken(accessToken);
  };

  const logout = async () => {
    try {
      // Improvement 11: Cookie is sent automatically — no need to read/pass refreshToken
      await logoutUser();
    } catch (error) {
      console.error("LOGOUT ERROR:", error);
    } finally {
      authStorage.clear();

      setUser(null);
      setAccessToken(null);
    }
  };

  const updateUser = (updatedUser) => {
    const merged = { ...user, ...updatedUser };
    authStorage.setUser(merged);
    setUser(merged);
  };

  const value = {
    user,
    accessToken,
    isLoading,
    isAuthenticated: Boolean(user && accessToken),

    login,
    logout,
    updateUser,

    setUser,
    setAccessToken,
    setIsLoading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
