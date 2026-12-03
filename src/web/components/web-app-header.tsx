import { useMutation } from "@tanstack/react-query";
import { Layers, Upload } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { AppHeader } from "../../components/app-header.tsx";
import { ImportDialog } from "../../components/import-dialog.tsx";
import { DropdownMenuItem } from "../../components/ui/dropdown-menu.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { useTheme } from "../../lib/theme.ts";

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
