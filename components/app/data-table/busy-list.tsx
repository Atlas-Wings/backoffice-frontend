"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./busy.css";
import { BUSY_BAR, useSlow } from "./use-busy";

/** Phones: the cards while the list loads again: after 300 ms a bar slides on top and the old cards fade (the height stays). */
export function BusyList({ busy, children, className }: { busy: boolean; children: ReactNode; className?: string }) {
  const slow = useSlow(busy);
  return (
    <div aria-busy={slow || undefined} className={cn("relative", className)}>
      {slow && (
        <span aria-hidden className={cn(BUSY_BAR, "-top-1.5 rounded-full")}>
          <i className="aw-dt-busy-bar block h-full w-2/5 rounded-full bg-primary" />
        </span>
      )}
      <div className={cn(slow && "pointer-events-none opacity-55 transition-opacity")}>{children}</div>
    </div>
  );
}
