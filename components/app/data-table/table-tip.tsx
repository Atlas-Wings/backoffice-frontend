"use client";

import { useState, type ReactElement, type ReactNode } from "react";
import { useTooltipsOn } from "@/components/app/tip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * A tooltip for click targets inside the table (details arrow, ⋯, lock icons):
 * placed beside the target (right by default) and never catching clicks, so
 * it can't cover this or the next row's button. Follows "Show tooltips".
 */
export function TableTip({
  label,
  children,
  side = "right",
}: {
  label: ReactNode;
  children: ReactElement;
  side?: "right" | "left" | "top" | "bottom";
}) {
  if (!useTooltipsOn()) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} sideOffset={6} className="pointer-events-none max-w-[min(20rem,calc(100vw-2rem))]">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A column header's full name when it is cut with "…" (owner: "Peo…"). Opens on
 * hover and on keyboard focus of the grip or the sort button (the trigger is the
 * header's content), only when the label is really cut, never while a column
 * moves. `measure` = the label element. Follows "Show tooltips".
 */
export function HeadTip({
  label,
  measure,
  hidden,
  children,
}: {
  label: string;
  measure: () => HTMLElement | null | undefined;
  hidden?: boolean;
  children: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  if (!useTooltipsOn()) return children;
  const cut = () => {
    const el = measure();
    return Boolean(el && el.scrollWidth > el.clientWidth + 1);
  };
  return (
    <Tooltip open={open && !hidden} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger render={children} />
      <TooltipContent side="top" sideOffset={6} className="pointer-events-none max-w-[min(20rem,calc(100vw-2rem))]">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      </TooltipContent>
    </Tooltip>
  );
}
