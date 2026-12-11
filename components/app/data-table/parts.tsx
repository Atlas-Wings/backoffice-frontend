"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { spCss } from "@/lib/px";

/** The 6-dot drag grip (8 × 12). */
export function GripDots({ className }: { className?: string }) {
  return (
    <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden className={className}>
      <g fill="currentColor">
        {[2, 6, 10].map((y) => (
          <g key={y}>
            <circle cx="2" cy={y} r="1.1" />
            <circle cx="6" cy={y} r="1.1" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Phone loaders: skeleton cards fill about the top HALF of the screen (whole
 * cards): 5 on a usual phone, fewer on short screens. Render PHONE_SKELETON_CARDS
 * cards in a <ul> with this class.
 */
export const PHONE_SKELETON_CARDS = 5;
export const PHONE_SKELETON_HALF =
  "[@media(max-height:760px)]:[&>li:nth-child(n+5)]:hidden [@media(max-height:640px)]:[&>li:nth-child(n+4)]:hidden [@media(max-height:520px)]:[&>li:nth-child(n+3)]:hidden";

/** A loading bone: fixed size, so the skeleton has the real row height. */
export function Bone({ w, h = 9, r, className, style }: { w: number | string; h?: number; r?: number; className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden
      className={cn("block shrink-0 animate-pulse rounded-[calc(var(--aw-px)*4)] bg-muted motion-reduce:animate-none", className)}
      // Design sizes: they follow the app scale (lib/px.ts).
      style={{ width: spCss(w), height: spCss(h), borderRadius: spCss(r), ...style }}
    />
  );
}

/** A small key cap ("Space", "←"). */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-[calc(var(--aw-px)*18)] min-w-[calc(var(--aw-px)*18)] items-center justify-center rounded-[calc(var(--aw-px)*4)] border bg-background px-1 font-sans text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] text-muted-foreground">
      {children}
    </kbd>
  );
}

/** Empty, no results and error: same frame, under the real header. */
export function TableMessage({
  icon,
  title,
  text,
  action,
  tone,
}: {
  icon: ReactNode;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  tone?: "danger";
}) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
      <span
        className={cn(
          "mb-1.5 flex size-10 items-center justify-center rounded-[calc(var(--radius)*1.1)] bg-muted text-muted-foreground [&_svg]:size-5",
          tone === "danger" && "bg-destructive/10 text-destructive"
        )}
      >
        {icon}
      </span>
      <p className="text-sm font-semibold">{title}</p>
      {text && <p className="text-xs text-muted-foreground">{text}</p>}
      {action && <div className="mt-2.5">{action}</div>}
    </div>
  );
}
