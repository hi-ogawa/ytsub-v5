import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet } from "react-router";
import { orpc } from "../../lib/rpc-client.ts";

/** Each page renders the app's header and its own `<main>` in this column */
export function RootLayout() {
  return (
    <div className="flex h-dvh flex-col">
      <Outlet />
    </div>
  );
}

export function AuthLayout() {
  const authQuery = useQuery(orpc.auth.check.queryOptions());
  if (authQuery.isPending) {
    return null;
  }
  if (!authQuery.data?.authenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export function GuestLayout() {
  const authQuery = useQuery(orpc.auth.check.queryOptions());
  if (authQuery.isPending) {
    return null;
  }
  if (authQuery.data?.authenticated) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
