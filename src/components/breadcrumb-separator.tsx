import { ChevronRight } from "lucide-react";

/** The chevron between the parts of the header path */
export function BreadcrumbSeparator() {
  // The margin cancels the icon's empty space beside the mark
  return (
    <ChevronRight className="-mx-[4.5px] size-3 shrink-0 text-muted-foreground" />
  );
}
