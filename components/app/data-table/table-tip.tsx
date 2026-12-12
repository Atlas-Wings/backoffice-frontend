"use client";

import type { ReactElement, ReactNode } from "react";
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
