import { useQuery } from "@tanstack/react-query";
import { ExternalLink, LogIn, LogOut, Settings } from "lucide-react";
import { useState } from "react";
import { AppHeader } from "../../components/app-header.tsx";
import { BookmarksPage } from "../../components/bookmarks-page.tsx";
import { LoginDialog } from "../../components/login-dialog.tsx";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../../components/ui/dialog.tsx";
import { DropdownMenuItem } from "../../components/ui/dropdown-menu.tsx";
import { useVideoListSync } from "../../components/use-video-list-sync.ts";
import {
  type CaptionStorage,
  videoIndexStore,
} from "../../lib/caption-storage.ts";
import type { Orpc } from "../../lib/rpc-client.ts";
import { useTheme } from "../../lib/theme.ts";
import { chromeStorage } from "../lib/chrome-storage.ts";

export function ExtensionBookmarksPage({
  orpc,
  storage,
  serverUrl,
  isDevelopment,
}: {
  orpc: Orpc;
  storage: CaptionStorage;
  serverUrl: string;
  isDevelopment: boolean;
}) {
  const [entries] = videoIndexStore.useValue("entries");
  const usernameQuery = useQuery(
    chromeStorage.queryOptions<string>("username"),
  );
  const { theme, cycle, Icon } = useTheme();
  const sync = useVideoListSync({ orpc, storage });
  const [showLogin, setShowLogin] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const handleLogout = async () => {
    await orpc.auth.logout.call({});
    await chromeStorage.remove(["session-token", "username"]);
    usernameQuery.refetch();
    sync.refetch();
  };

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        badge="ext"
        status={
          sync.authenticated ? (
            usernameQuery.data && (
              <span
                data-testid="auth-username"
                className="text-xs text-muted-foreground"
              >
                {usernameQuery.data}
              </span>
            )
          ) : (
            <button
              type="button"
              data-testid="sign-in"
              onClick={() => setShowLogin(true)}
              className="flex items-center gap-1 rounded px-2 py-1 text-sm text-muted-foreground hover:bg-muted"
            >
              <LogIn className="size-3" />
              Sign in to sync
            </button>
          )
        }
        menuItems={
          <>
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
            {isDevelopment && (
              <DropdownMenuItem
                onSelect={() => setAdvancedOpen(true)}
                className="gap-2"
              >
                <Settings className="size-4" />
                Advanced
              </DropdownMenuItem>
            )}
            {sync.authenticated && (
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
            {sync.authenticated && (
              <>
                <div className="my-1 h-px bg-border" />
                <DropdownMenuItem
                  data-testid="sign-out"
                  onSelect={handleLogout}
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
      {isDevelopment && (
        <AdvancedDialog
          serverUrl={serverUrl}
          open={advancedOpen}
          onOpenChange={setAdvancedOpen}
        />
      )}
      <LoginDialog
        open={showLogin}
        onOpenChange={setShowLogin}
        onLogin={async (input) => {
          const { token } = await orpc.auth.login.call(input);
          await chromeStorage.set({
            "session-token": token,
            username: input.username,
          });
          usernameQuery.refetch();
          sync.refetch();
        }}
        signUpUrl={new URL("/register", serverUrl).href}
        description={
          <>
            Sync your bookmarks to access them on any device via the{" "}
            <a
              href={serverUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              web app
            </a>
            .
          </>
        }
      />
      <main className="flex-1 overflow-auto">
        <BookmarksPage
          entries={entries}
          videoHref={(id) => `https://www.youtube.com/watch?v=${id}`}
          sync={sync}
          emptyState={
            <p className="text-sm text-muted-foreground">
              No bookmarked videos yet. Open a YouTube video and create
              bookmarks to see them here.
            </p>
          }
        />
      </main>
    </div>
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
