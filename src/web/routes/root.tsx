import { useMutation } from "@tanstack/react-query";
import { Layers, Upload } from "lucide-react";
import { useState } from "react";
import {
  Navigate,
  Outlet,
  useLoaderData,
  useNavigate,
  useRouteLoaderData,
} from "react-router";
import { AppHeader } from "../../components/app-header.tsx";
import { ImportDialog } from "../../components/import-dialog.tsx";
import { DropdownMenuItem } from "../../components/ui/dropdown-menu.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { useTheme } from "../../lib/theme.ts";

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

/** The web app's header, with its menu and the Import dialog it opens */
export function WebAppHeader({
  homeHref,
  decksHref,
  storage,
  authenticated,
  breadcrumb,
  status,
}: {
  homeHref: string;
  /** Where the menu's Decks item goes, which only the preview has so far */
  decksHref?: string;
  storage: CaptionStorage;
  authenticated: boolean;
  breadcrumb?: React.ReactNode;
  status?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const { theme, cycle, Icon } = useTheme();
  const [showImport, setShowImport] = useState(false);

  const logoutMutation = useMutation(
    orpc.auth.logout.mutationOptions({
      onSuccess: () => {
        window.location.href = "/login";
      },
    }),
  );

  return (
    <>
      <AppHeader
        homeHref={homeHref}
        breadcrumb={breadcrumb}
        status={status}
        menuItems={
          <>
            {decksHref && (
              <DropdownMenuItem
                onSelect={() => navigate(decksHref)}
                className="gap-2"
              >
                <Layers className="size-4" />
                Decks
              </DropdownMenuItem>
            )}
            {authenticated && (
              <DropdownMenuItem
                onSelect={() => setShowImport(true)}
                className="gap-2"
              >
                <Upload className="size-4" />
                Import
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              data-testid="theme-toggle"
              data-theme={theme}
              onSelect={(event) => {
                event.preventDefault();
                cycle();
              }}
              className="gap-2"
            >
              <Icon className="size-4" />
              <span className="capitalize">{theme}</span>
            </DropdownMenuItem>
            {authenticated && (
              <DropdownMenuItem onSelect={() => logoutMutation.mutate({})}>
                Log out
              </DropdownMenuItem>
            )}
          </>
        }
      />
      {authenticated && (
        <ImportDialog
          storage={storage}
          open={showImport}
          onOpenChange={setShowImport}
        />
      )}
    </>
  );
}
