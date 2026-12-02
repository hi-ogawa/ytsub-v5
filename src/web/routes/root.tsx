import { useMutation } from "@tanstack/react-query";
import { EllipsisVertical, Layers, Upload } from "lucide-react";
import { useState } from "react";
import {
  Link,
  Navigate,
  Outlet,
  useNavigate,
  useRouteLoaderData,
} from "react-router";
import { ImportDialog } from "../../components/import-dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu.tsx";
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

export function AppLayout({ storage }: { storage: CaptionStorage }) {
  const { authenticated } = useRouteLoaderData("root") as Awaited<
    ReturnType<typeof authLoader>
  >;

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        homeHref="/"
        decksHref={authenticated ? "/decks" : undefined}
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

export function AppHeader({
  homeHref,
  decksHref,
  storage,
  authenticated,
  breadcrumb,
  children,
}: {
  homeHref: string;
  /** Where the menu's Decks item goes, absent when logged out */
  decksHref?: string;
  storage: CaptionStorage;
  authenticated: boolean;
  /** The page under Zamak, such as a link to the deck being reviewed */
  breadcrumb?: React.ReactNode;
  /** A page's own status, such as the review counts, shown before the menu */
  children?: React.ReactNode;
}) {
  return (
    <header className="flex h-8 flex-none items-center justify-between border-b px-3 lg:h-10">
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        <Link to={homeHref} className="font-semibold">
          Zamak
        </Link>
        {breadcrumb && (
          <>
            <span className="text-muted-foreground">/</span>
            {breadcrumb}
          </>
        )}
      </div>
      <div className="flex items-center gap-3 text-sm">
        {children}
        <HeaderMenu
          decksHref={decksHref}
          storage={storage}
          authenticated={authenticated}
        />
      </div>
    </header>
  );
}

function HeaderMenu({
  decksHref,
  storage,
  authenticated,
}: {
  decksHref?: string;
  storage: CaptionStorage;
  authenticated: boolean;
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
      <DropdownMenu>
        <DropdownMenuTrigger
          data-testid="header-menu"
          className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted"
        >
          <EllipsisVertical className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-36">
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
        </DropdownMenuContent>
      </DropdownMenu>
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
