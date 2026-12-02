import {
  Navigate,
  Outlet,
  useLoaderData,
  useRouteLoaderData,
} from "react-router";
import { WebAppHeader } from "../../components/web-app-header.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";

export async function authLoader() {
  const response = await fetch("/api/auth/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: {} }),
  });
  const data = (await response.json()) as { json: { authenticated: boolean } };
  return { authenticated: data.json.authenticated };
}

export function RootLayout({ storage }: { storage: CaptionStorage }) {
  const { authenticated } = useLoaderData<typeof authLoader>();

  return (
    <div className="flex h-dvh flex-col">
      <WebAppHeader
        homeHref="/"
        storage={storage}
        authenticated={authenticated}
      />
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}

export function GuestLayout() {
  const { authenticated } = useRouteLoaderData("root") as Awaited<
    ReturnType<typeof authLoader>
  >;
  if (authenticated) {
    return <Navigate to="/" replace />;
  }
  return (
    <div className="h-full">
      <Outlet />
    </div>
  );
}

export function AuthLayout() {
  const { authenticated } = useRouteLoaderData("root") as Awaited<
    ReturnType<typeof authLoader>
  >;
  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
