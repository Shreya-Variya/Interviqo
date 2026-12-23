// FIX: useAuth lives here instead of AuthContext.jsx to resolve the
// react-refresh/only-export-components ESLint warning (mixing component
// exports and hook exports in the same file breaks fast-refresh).
import { useContext } from "react";
import { AuthContext } from "../context/AuthContext";

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
