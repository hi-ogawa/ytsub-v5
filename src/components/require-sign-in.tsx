import { Navigate, Outlet } from "react-router";

/** A layout route for server-owned data, which goes to `/login` when signed out */
export function RequireSignIn({ authenticated }: { authenticated: boolean }) {
  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
