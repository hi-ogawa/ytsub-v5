import { EllipsisVertical } from "lucide-react";
import { Link } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";

/** The header frame the web app and the extension share */
export function AppHeader({
  homeHref,
  badge,
  breadcrumb,
  menuItems,
  children,
}: {
  /** Makes "Zamak" a link, which the extension has nowhere to point */
  homeHref?: string;
  /** A label after Zamak, such as the extension's "ext" */
  badge?: string;
  /** The page under Zamak */
  breadcrumb?: React.ReactNode;
  /** The ⋮ menu's items */
  menuItems: React.ReactNode;
  /** A page's own status, shown before the menu */
  children?: React.ReactNode;
}) {
  return (
    <header className="flex h-8 flex-none items-center justify-between border-b px-3 lg:h-10">
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        {homeHref ? (
          <Link to={homeHref} className="font-semibold">
            Zamak
          </Link>
        ) : (
          <span className="font-semibold">Zamak</span>
        )}
        {badge && (
          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium uppercase leading-none text-blue-700 dark:bg-blue-900 dark:text-blue-300">
            {badge}
          </span>
        )}
        {breadcrumb && (
          <>
            <span className="text-muted-foreground">/</span>
            {breadcrumb}
          </>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm">
        {children}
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
