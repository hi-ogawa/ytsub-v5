import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Layers, LogOut, Settings } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import {
  AppHeader,
  type HeaderBackLink,
} from "../../components/app-header.tsx";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../../components/ui/dialog.tsx";
import { DropdownMenuItem } from "../../components/ui/dropdown-menu.tsx";
import { orpc } from "../../lib/rpc-client.ts";
import { useTheme } from "../../lib/theme.ts";
import { chromeStorage } from "../lib/chrome-storage.ts";
import { useAuth } from "./use-auth.ts";

declare const __DEV_EXT__: boolean;

export function ExtensionAppHeader({
  serverUrl,
  breadcrumb,
  backLink,
  status,
}: {
  serverUrl: string;
  breadcrumb?: React.ReactNode;
  backLink?: HeaderBackLink;
  status?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const authQuery = useQuery(orpc.auth.check.queryOptions());
  const authenticated = authQuery.data?.authenticated === true;
  const auth = useAuth();
  const { theme, cycle, Icon } = useTheme();
  const [advancedOpen, setAdvancedOpen] = useState(false);

  return (
    <>
      <AppHeader
        homeHref="/"
        badge="ext"
        breadcrumb={breadcrumb}
        backLink={backLink}
        status={status}
        menuItems={
          <>
            {authenticated && (
              <DropdownMenuItem
                onSelect={() => navigate("/decks")}
                className="gap-2"
              >
                <Layers className="size-4" />
                Decks
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                cycle();
              }}
              className="gap-2"
            >
              <Icon className="size-4" />
              <span className="capitalize">{theme}</span>
            </DropdownMenuItem>
            {__DEV_EXT__ && (
              <DropdownMenuItem
                onSelect={() => setAdvancedOpen(true)}
                className="gap-2"
              >
                <Settings className="size-4" />
                Advanced
              </DropdownMenuItem>
            )}
            {authenticated && (
              <DropdownMenuItem
                onSelect={() =>
                  window.open(serverUrl, "_blank", "noopener,noreferrer")
                }
                className="gap-2"
              >
                <ExternalLink className="size-4" />
                Open web app
              </DropdownMenuItem>
            )}
            {authenticated && (
              <>
                <div className="my-1 h-px bg-border" />
                <DropdownMenuItem
                  data-testid="sign-out"
                  onSelect={auth.logout}
                  className="gap-2"
                >
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </>
            )}
          </>
        }
      />
      {__DEV_EXT__ && (
        <AdvancedDialog
          serverUrl={serverUrl}
          open={advancedOpen}
          onOpenChange={setAdvancedOpen}
        />
      )}
    </>
  );
}

const SERVER_PRESETS = [
  { label: "Production", url: "https://zamak.hiro18181.workers.dev" },
  { label: "Local", url: "http://localhost:5173" },
];

function AdvancedDialog({
  serverUrl,
  open,
  onOpenChange,
}: {
  serverUrl: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [url, setUrl] = useState(serverUrl);

  const save = async (value: string) => {
    if (!value) {
      await chromeStorage.remove(["serverUrl"]);
    } else {
      await chromeStorage.set({ serverUrl: value });
    }
    chrome.runtime.reload();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Advanced</DialogTitle>
        <div className="space-y-3">
          <label className="block text-sm font-medium">Server URL</label>
          <div className="flex gap-1.5">
            {SERVER_PRESETS.map((p) => (
              <button
                key={p.url}
                type="button"
                onClick={() => setUrl(p.url)}
                className={`rounded-md border px-2.5 py-1 text-xs ${
                  url === p.url
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={() => save(url)}
            className="w-full rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Save & reload
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
