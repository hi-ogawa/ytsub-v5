import { useMutation } from "@tanstack/react-query";
import {
  Check,
  ClipboardPaste,
  Download,
  EllipsisVertical,
  ExternalLink,
  Minus,
  Plus,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import { type ReactNode, useRef } from "react";
import { Link } from "react-router";
import { TEXT_SIZE } from "../lib/caption-panel-preferences.ts";
import type {
  CaptionPanelRuntime,
  CaptionSession,
} from "../lib/caption-panel-runtime.ts";
import { applyVideoData } from "../lib/video-data-import.ts";
import type { YouTubeCaptionTrack } from "../lib/youtube.ts";
import { downloadText } from "../utils/download-text.ts";
import { AiPromptCopy } from "./ai-prompt-menu.tsx";
import type { BookmarksPageTarget } from "./caption-panel.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";

export function SettingsDropdown({
  runtime,
  session,
  tracks,
  autoScroll,
  onSetAutoScroll,
  textSize,
  onSetTextSize,
  bookmarksPageTarget,
}: {
  runtime: CaptionPanelRuntime;
  session: CaptionSession;
  tracks: YouTubeCaptionTrack[];
  autoScroll: boolean;
  onSetAutoScroll: (value: boolean | ((prev: boolean) => boolean)) => void;
  textSize: number;
  onSetTextSize: (value: number) => void;
  bookmarksPageTarget: BookmarksPageTarget;
}) {
  const hasBookmarks = session.bookmarks.length > 0;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Feedback goes through alert, since the extension's query client has no
  // toaster.
  const importMutation = useMutation({
    mutationFn: async (raw: string) => {
      const { update, summary } = applyVideoData({ raw, session });
      await runtime.updateSession(update);
      return summary;
    },
    onSuccess: (summary) => alert(summary),
    onError: (error) => alert(error.message),
    meta: { toastOnError: false },
  });

  return (
    <DropdownMenu>
      {/* Outside the menu content, which unmounts when the menu closes */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          // Cleared so choosing the same file again still fires a change
          event.currentTarget.value = "";
          if (file) {
            importMutation.mutate(await file.text());
          }
        }}
      />
      <DropdownMenuTrigger
        className="mr-1 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
        title="Settings"
      >
        <EllipsisVertical className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <TextSizeStepper textSize={textSize} onSetTextSize={onSetTextSize} />
        <DropdownMenuItem
          data-checked={autoScroll}
          onSelect={(event) => {
            event.preventDefault();
            onSetAutoScroll((v) => !v);
          }}
        >
          <Check
            className={`mr-2 size-4 ${autoScroll ? "opacity-100" : "opacity-0"}`}
          />
          Auto-scroll
        </DropdownMenuItem>
        <div className="my-1 h-px bg-border" />
        <AiPromptCopy runtime={runtime} tracks={tracks} />
        <div className="flex items-center">
          <DropdownMenuItem
            className="flex-1"
            onSelect={() => {
              const raw = window.prompt("Paste video data");
              if (raw) {
                importMutation.mutate(raw);
              }
            }}
          >
            <ClipboardPaste className="mr-2 size-4" />
            Import video data
          </DropdownMenuItem>
          <div className="flex shrink-0">
            <DropdownMenuItem
              className="px-1.5"
              title="Import from file"
              aria-label="Import from file"
              onSelect={() => fileInputRef.current?.click()}
            >
              <Upload className="size-4" />
            </DropdownMenuItem>
          </div>
        </div>
        <DropdownMenuItem
          onClick={() => {
            downloadText({
              filename: `zamak-video-${runtime.youtubeId}.json`,
              text: JSON.stringify(runtime.toImportVideoInput(), null, 2),
              type: "application/json",
            });
          }}
        >
          <Download className="mr-2 size-4" />
          Export video data
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            if (confirm("Clear all bookmarks for this video?")) {
              runtime.clearBookmarks();
            }
          }}
          disabled={!hasBookmarks}
        >
          <Trash2 className="mr-2 size-4" />
          Clear bookmarks
        </DropdownMenuItem>
        <div className="my-1 h-px bg-border" />
        <BookmarksPageItem bookmarksPageTarget={bookmarksPageTarget}>
          <ExternalLink className="mr-2 size-4" />
          Open bookmarks page
        </BookmarksPageItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A link when the host has a URL for the bookmarks page, so middle-click,
 * modifier-click, and the hover URL work.
 */
function BookmarksPageItem({
  bookmarksPageTarget,
  children,
}: {
  bookmarksPageTarget: BookmarksPageTarget;
  children: ReactNode;
}) {
  switch (bookmarksPageTarget.type) {
    case "link": {
      return (
        <DropdownMenuItem asChild>
          <Link to={bookmarksPageTarget.href}>{children}</Link>
        </DropdownMenuItem>
      );
    }
    case "handler": {
      return (
        <DropdownMenuItem onSelect={bookmarksPageTarget.onOpen}>
          {children}
        </DropdownMenuItem>
      );
    }
  }
}

/**
 * Each button keeps the menu open, so the captions behind it resize live
 * while stepping.
 */
function TextSizeStepper({
  textSize,
  onSetTextSize,
}: {
  textSize: number;
  onSetTextSize: (value: number) => void;
}) {
  return (
    <div className="flex items-center">
      <div className="flex min-w-0 flex-1 items-center px-2 py-1.5 text-sm">
        <Type className="mr-2 size-4" />
        Text size
      </div>
      <div className="flex shrink-0 items-center">
        <DropdownMenuItem
          className="px-1.5"
          title="Smaller text"
          aria-label="Smaller text"
          disabled={textSize <= TEXT_SIZE.min}
          onSelect={(event) => {
            event.preventDefault();
            onSetTextSize(textSize - 1);
          }}
        >
          <Minus className="size-4" />
        </DropdownMenuItem>
        <DropdownMenuItem
          className="w-10 justify-center tabular-nums"
          title={`Reset to ${TEXT_SIZE.default} px`}
          aria-label={`Text size ${textSize} px, reset to ${TEXT_SIZE.default} px`}
          data-testid="text-size-value"
          onSelect={(event) => {
            event.preventDefault();
            onSetTextSize(TEXT_SIZE.default);
          }}
        >
          {textSize}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="px-1.5"
          title="Larger text"
          aria-label="Larger text"
          disabled={textSize >= TEXT_SIZE.max}
          onSelect={(event) => {
            event.preventDefault();
            onSetTextSize(textSize + 1);
          }}
        >
          <Plus className="size-4" />
        </DropdownMenuItem>
      </div>
    </div>
  );
}

export function SettingsDropdownSkeleton() {
  return (
    <div className="mr-1 shrink-0 rounded p-0.5 text-muted-foreground opacity-50">
      <EllipsisVertical className="size-4" />
    </div>
  );
}
