"use client";

import type { ComponentProps, ReactElement, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePrefs } from "@/components/app/preferences-provider";

/** Settings › General › Comfort › Show tooltips (on by default; login pages: on). */
export function useTooltipsOn() {
  return usePrefs().prefs.showTooltips !== false;
}

type TipProps = {
  /** The tooltip text. */
  label: ReactNode;
  /** The trigger: one element (a button, a link…). It is rendered as it is when tooltips are off. */
  children: ReactElement;
} & Pick<ComponentProps<typeof TooltipContent>, "side" | "align" | "sideOffset">;

/**
 * The app's one tooltip: use it instead of <Tooltip> from components/ui/tooltip,
 * so "Show tooltips" turns every tooltip off at once. Off, only the trigger
 * renders. A tooltip is never a name: an icon-only trigger keeps its own
 * aria-label, so screen readers get it with tooltips on or off.
 *
 *   <Tip label="Delete"><Button size="icon" aria-label="Delete">…</Button></Tip>
 */
export function Tip({ label, children, ...content }: TipProps) {
  if (!useTooltipsOn()) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent {...content}>{label}</TooltipContent>
    </Tooltip>
  );
}
