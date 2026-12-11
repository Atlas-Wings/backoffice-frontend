"use client";

import type { ReactElement, ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { cn } from "@/lib/utils";

/**
 * A small popover for the table toolbar (filter chips, Columns menu).
 * `trigger` is one element; it gets the open state as data-popup-open.
 */
export function ToolbarPopover({
  trigger,
  children,
  label,
  open,
  onOpenChange,
  align = "start",
  className,
}: {
  trigger: ReactElement;
  children: ReactNode;
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align={align} sideOffset={6} className="isolate z-50 outline-none">
          <Popover.Popup
            aria-label={label}
            className={cn(
              "aw-layer z-50 max-h-(--available-height) origin-(--transform-origin) overflow-y-auto rounded-[calc(var(--radius)*1.1)] bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
              className
            )}
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
