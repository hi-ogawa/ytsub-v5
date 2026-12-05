import { useMutation } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { useNavigate } from "react-router";
import {
  AppHeader,
  type HeaderBackLink,
} from "../../components/app-header.tsx";
import { DropdownMenuItem } from "../../components/ui/dropdown-menu.tsx";
import type { PreviewableOrpc } from "../../lib/rpc-client.ts";
import { useTheme } from "../../lib/theme.ts";

export function WebAppHeader({
  orpc,
  homeHref,
  decksHref,
  authenticated,
  badge,
  breadcrumb,
  backLink,
  status,
}: {
  orpc: PreviewableOrpc;
  /** Absent on a page whose header has a back link instead of Zamak */
  homeHref?: string;
  /** Where the menu's Decks item goes, absent when logged out */
  decksHref?: string;
  authenticated: boolean;
  badge?: string;
  breadcrumb?: React.ReactNode;
  backLink?: HeaderBackLink;
  status?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const { theme, cycle, Icon } = useTheme();

  const logoutMutation = useMutation(
    orpc.auth.logout.mutationOptions({
      onSuccess: () => {
        window.location.href = "/login";
      },
    }),
  );

  return (
    <AppHeader
      homeHref={homeHref}
      badge={badge}
      breadcrumb={breadcrumb}
      backLink={backLink}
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
  );
}
