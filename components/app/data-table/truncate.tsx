"use client";

import { useRef, useState, type ReactNode } from "react";
import { useTooltipsOn } from "@/components/app/tip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Long-text rule (tables SPEC §2a): one line, cut with "…", never wider or
 * taller. The full text shows in a tooltip only when it is really cut. With
 * "Show tooltips" off, the full text stays in the title.
 */
export function Truncate({ text, children, className }: { text: string; children?: ReactNode; className?: string }) {
  const tooltips = useTooltipsOn();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const cut = () => {
    const el = ref.current;
    return Boolean(el && el.scrollWidth > el.clientWidth + 1);
  };
  const span = (
    <span ref={ref} title={tooltips ? undefined : text} className={cn("block min-w-0 truncate", className)}>
      {children ?? text}
    </span>
  );
  if (!tooltips) return span;
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger render={span} />
      <TooltipContent className="pointer-events-none max-w-[min(calc(var(--aw-px)*360),calc(100vw-2rem))]">
        <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
      </TooltipContent>
    </Tooltip>
  );
}
