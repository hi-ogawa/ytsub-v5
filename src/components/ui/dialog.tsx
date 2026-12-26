import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import type { ComponentProps } from "react";
import { usePortalContainer } from "./portal-container.tsx";

const Dialog = DialogPrimitive.Root;

function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={
        "fixed inset-0 z-50 bg-overlay" + (className ? ` ${className}` : "")
      }
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal container={usePortalContainer()}>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={
          "fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-card p-6 shadow-lg" +
          (className ? ` ${className}` : "")
        }
        {...props}
      >
        <VisuallyHidden.Root asChild>
          <DialogPrimitive.Description />
        </VisuallyHidden.Root>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={
        "mb-4 text-lg font-semibold" + (className ? ` ${className}` : "")
      }
      {...props}
    />
  );
}

export { Dialog, DialogContent, DialogTitle };
