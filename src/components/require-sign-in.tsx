import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";

/**
 * A layout route for server-owned data. Signed out, it goes to `/login`, which
 * comes back to the current route after signing in.
 */
export function RequireSignIn({ authenticated }: { authenticated: boolean }) {
  const location = useLocation();
  if (!authenticated) {
    const returnPath = location.pathname + location.search;
    const search =
      returnPath === "/"
        ? ""
        : `?${new URLSearchParams({ returnTo: returnPath })}`;
    return <Navigate to={`/login${search}`} replace />;
  }
  return <Outlet />;
}

/** Where `/login` and `/register` go after signing in */
export function useReturnPath() {
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  // Only a path in the app, so a crafted link can't send a fresh sign-in to
  // another site. Browsers read `//` and `/\` as the start of another host.
  return returnTo && /^\/(?![/\\])/.test(returnTo) ? returnTo : "/";
}
