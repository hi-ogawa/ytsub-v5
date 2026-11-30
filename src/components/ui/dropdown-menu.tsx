import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { usePortalContainer } from "./portal-container.tsx";

const DropdownMenuOpenContext = createContext<
  [boolean, (open: boolean) => void] | undefined
>(undefined);

/**
 * Menus are non-modal. A modal menu sets pointer-events:none and
 * overflow:hidden on document.body while it's open, and each change restyles
 * the whole document, which is slow on the watch page with its row for every
 * caption.
 */
function DropdownMenu(
  props: Omit<
    ComponentProps<typeof DropdownMenuPrimitive.Root>,
    "modal" | "open" | "defaultOpen" | "onOpenChange"
  >,
) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenuOpenContext.Provider value={[open, setOpen]}>
      <DropdownMenuPrimitive.Root
        modal={false}
        open={open}
        onOpenChange={setOpen}
        {...props}
      />
    </DropdownMenuOpenContext.Provider>
  );
}

/**
 * Radix toggles the menu on pointerdown, before the browser knows whether a
 * touch is a tap or a scroll, so a scroll that starts on the trigger would open
 * the menu. The trigger toggles on click instead, which the browser fires only
 * for a tap.
 *
 * A press on the trigger of an open menu closes the menu on pointerdown, as a
 * press outside its content, before the click arrives. So the click toggles
 * from the state the menu had when the press started, and only for a press
 * that started on the trigger.
 */
function DropdownMenuTrigger({
  onPointerDown,
  onClick,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  const [open, setOpen] = useContext(DropdownMenuOpenContext)!;
  const pressRef = useRef<{ wasOpen: boolean }>(undefined);
  return (
    <DropdownMenuPrimitive.Trigger
      onPointerDown={(event) => {
        onPointerDown?.(event);
        pressRef.current = { wasOpen: open };
        // Radix skips its toggle when the event is already default-prevented.
        event.preventDefault();
      }}
      onClick={(event) => {
        onClick?.(event);
        if (pressRef.current) {
          setOpen(!pressRef.current.wasOpen);
          pressRef.current = undefined;
        }
      }}
      {...props}
    />
  );
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  const container = usePortalContainer();
  return (
    <DropdownMenuPrimitive.Portal container={container}>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        className={
          "z-50 min-w-[8rem] overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md" +
          (className ? ` ${className}` : "")
        }
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      className={
        "flex w-full cursor-default items-center rounded-sm px-2 py-1.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50" +
        (className ? ` ${className}` : "")
      }
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
};
