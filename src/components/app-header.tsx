import { ChevronLeft, ChevronRight, EllipsisVertical } from "lucide-react";
import { Link } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";

export interface HeaderBackLink {
  href: string;
  /** The current page's title, shown after the arrow */
  title: string;
  /** The accessible name, which says where the link goes */
  label: string;
}

/** The header frame the web app and the extension share */
export function AppHeader({
  homeHref,
  badge,
  breadcrumb,
  backLink,
  status,
  menuItems,
}: {
  /** Makes "Zamak" a link, which the extension has nowhere to point */
  homeHref?: string;
  /** A label after Zamak or the back link, such as the extension's "ext" */
  badge?: string;
  /** The page under Zamak */
  breadcrumb?: React.ReactNode;
  /** Replaces Zamak and what follows it, for a page that is its own screen */
  backLink?: HeaderBackLink;
  /** A page's own status, shown before the menu */
  status?: React.ReactNode;
  /** The ⋮ menu's items */
  menuItems: React.ReactNode;
}) {
  const badgeView = badge && (
    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium uppercase leading-none text-blue-700 dark:bg-blue-900 dark:text-blue-300">
      {badge}
    </span>
  );

  return (
    <header className="flex h-8 flex-none items-center justify-between border-b px-3 lg:h-10">
      {backLink ? (
        <div className="flex items-center self-stretch">
          <Link
            to={backLink.href}
            title={backLink.label}
            aria-label={backLink.label}
            className="-ml-3 flex items-center gap-1.5 self-stretch pr-3 pl-2 text-sm font-semibold hover:bg-muted"
          >
            <ChevronLeft className="size-4 text-muted-foreground" />
            {backLink.title}
          </Link>
          {badgeView}
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
          {homeHref ? (
            <Link to={homeHref} className="font-semibold">
              Zamak
            </Link>
          ) : (
            <span className="font-semibold">Zamak</span>
          )}
          {badgeView}
          {breadcrumb && (
            <>
              {/* The margin cancels the icon's empty space beside the mark */}
              <ChevronRight className="-mx-[4.5px] size-3 shrink-0 text-muted-foreground" />
              {breadcrumb}
            </>
          )}
        </div>
      )}
      <div className="flex items-center gap-2 text-sm">
        {status}
        <DropdownMenu>
          <DropdownMenuTrigger
            data-testid="header-menu"
            className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted"
          >
            <EllipsisVertical className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-44">
            {menuItems}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
