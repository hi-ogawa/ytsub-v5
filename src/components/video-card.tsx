import { Archive } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { VideoListLayout } from "../lib/video-list-preferences.ts";

export function VideoCard({
  layout,
  youtubeId,
  href,
  title,
  titleRight,
  channelName,
  archived,
  bookmarkCount,
  editTime,
  syncBadge,
}: {
  layout: VideoListLayout;
  youtubeId: string;
  href: string;
  title: string;
  titleRight?: ReactNode;
  channelName: string;
  archived: boolean;
  bookmarkCount: ReactNode;
  editTime: ReactNode;
  syncBadge?: ReactNode;
}) {
  const thumbnailSrc = `https://img.youtube.com/vi/${youtubeId}/mqdefault.jpg`;
  const channel = channelName || "Unknown channel";

  if (layout === "list") {
    return (
      <Link
        to={href}
        data-testid={`video-card-${youtubeId}`}
        className="flex gap-3 rounded px-2 py-2.5 hover:bg-muted/60"
      >
        <Thumbnail
          src={thumbnailSrc}
          archived={archived}
          className="w-28 shrink-0 overflow-hidden rounded sm:w-40"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-1">
            <h2
              data-testid="video-card-title"
              className={`line-clamp-2 flex-1 text-sm font-medium leading-5 sm:text-base sm:leading-6 ${archived ? "text-muted-foreground" : ""}`}
            >
              {title}
            </h2>
            {titleRight}
          </div>
          <div className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <p data-testid="video-card-channel" className="min-w-0 truncate">
              {channel}
            </p>
            <span aria-hidden className="shrink-0">
              ·
            </span>
            <span className="shrink-0">{bookmarkCount}</span>
            {/* On a phone, the time would leave the channel only a few characters */}
            <span aria-hidden className="hidden shrink-0 sm:inline">
              ·
            </span>
            <span className="hidden shrink-0 sm:inline">{editTime}</span>
            {syncBadge && (
              <span className="-my-1.5 -mr-1.5 ml-auto shrink-0">
                {syncBadge}
              </span>
            )}
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={href}
      data-testid={`video-card-${youtubeId}`}
      className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-all hover:border-ring hover:shadow-md"
    >
      <Thumbnail src={thumbnailSrc} archived={archived} />
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1 flex items-start gap-1">
          <h2
            data-testid="video-card-title"
            className={`line-clamp-2 flex-1 font-semibold leading-snug ${archived ? "text-muted-foreground" : ""}`}
          >
            {title}
          </h2>
          {titleRight}
        </div>
        <p
          data-testid="video-card-channel"
          className="mb-3 truncate text-sm text-muted-foreground"
        >
          {channel}
        </p>
        <div
          data-testid="video-card-badge"
          className="mt-auto flex items-center gap-2 text-xs text-muted-foreground"
        >
          {bookmarkCount}
          <span aria-hidden>·</span>
          {editTime}
          {syncBadge && <span className="ml-auto">{syncBadge}</span>}
        </div>
      </div>
    </Link>
  );
}

function Thumbnail({
  src,
  archived,
  className,
}: {
  src: string;
  archived: boolean;
  className?: string;
}) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <img
        src={src}
        alt=""
        loading="lazy"
        className={`aspect-video w-full object-cover ${archived ? "opacity-50" : ""}`}
      />
      {archived && (
        <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
          <Archive className="size-3" />
          Archived
        </span>
      )}
    </div>
  );
}
