import { useEffect } from "react";
import { Navigate, Outlet, useRouteLoaderData } from "react-router";
import {
  RequireSignIn,
  useReturnPath,
} from "../../components/require-sign-in.tsx";
import { loadYoutubeIframeApi } from "../../components/youtube-player.tsx";

export async function authLoader() {
  const response = await fetch("/api/auth/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: {} }),
  });
  const data = (await response.json()) as { json: { authenticated: boolean } };
  return { authenticated: data.json.authenticated };
}

/** Each page renders the app's header and its own `<main>` in this column */
export function RootLayout() {
  return (
    <div className="flex h-dvh flex-col">
      <Outlet />
    </div>
  );
}

export function GuestLayout() {
  const { authenticated } = useRouteLoaderData<typeof authLoader>("root")!;
  const returnPath = useReturnPath();
  if (authenticated) {
    return <Navigate to={returnPath} replace />;
  }
  return <Outlet />;
}

export function AuthLayout() {
  const { authenticated } = useRouteLoaderData<typeof authLoader>("root")!;

  // A phone takes seconds to load the YouTube API, so it starts before a page
  // shows a player
  useEffect(() => {
    if (authenticated) {
      loadYoutubeIframeApi();
    }
  }, [authenticated]);

  return <RequireSignIn authenticated={authenticated} />;
}
