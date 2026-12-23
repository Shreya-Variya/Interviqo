import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";

/**
 * ProtectedRoute — Improvement 19
 * Authentication-only guard (does NOT check role).
 * Redirects to /login if the user is not authenticated.
 *
 * Use this for routes accessible to any authenticated user regardless of role.
 * For role-specific access, use RoleRoute instead.
 *
 * Usage in AppRoutes:
 *   <Route element={<ProtectedRoute />}>
 *     <Route path="/shared-page" element={<SharedPage />} />
 *   </Route>
 */
function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  // Wait for AuthContext mount validation before making routing decisions
  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
