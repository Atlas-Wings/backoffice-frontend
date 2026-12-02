"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { toDay, type StatPoint } from "@/lib/config";
import { cn } from "@/lib/utils";

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const weekFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const n = (v: number) => v.toLocaleString("en");

/**
 * Visits sparkline (SPEC §6a): 1.5px accent line, a soft gradient under it, a
 * dot on the last point. Grey when the channel is inactive; a flat dashed line
 * when there are no visits. Hover a point (or focus it and use the arrows, or
 * tap on a phone) for "Wed 18 Nov 2026 · 229 visits · 9 requests".
 */
export function Sparkline({
  points,
  bucket,
  active = true,
  width = 120,
  height = 30,
  label,
}: {
  points: StatPoint[];
  bucket: "day" | "week";
  active?: boolean;
  width?: number;
  height?: number;
  label: string;
}) {
  const id = useId();
  const box = useRef<SVGSVGElement>(null);
  const [at, setAtIndex] = useState<number | null>(null);
  // Where the sparkline is on screen, read in the event (not during render).
  const [rect, setRect] = useState<DOMRect | null>(null);
  const setAt = (v: number | null | ((old: number | null) => number | null)) => {
    if (box.current) setRect(box.current.getBoundingClientRect());
    setAtIndex(v);
  };
  const max = Math.max(0, ...points.map((p) => p.visits));
  const pad = 3;
  const empty = max === 0 || points.length === 0;

  if (empty) {
    return (
      <svg width={width} height={height} aria-hidden className="shrink-0 overflow-visible text-muted-foreground/45">
        <line x1={0} x2={width} y1={height / 2} y2={height / 2} stroke="currentColor" strokeWidth={1.2} strokeDasharray="3 3" />
      </svg>
    );
  }

  const x = (i: number) => (points.length === 1 ? width / 2 : (i / (points.length - 1)) * (width - pad * 2) + pad);
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.visits).toFixed(1)}`).join("");
  const area = `${line}L${x(points.length - 1).toFixed(1)},${height}L${x(0).toFixed(1)},${height}Z`;
  const last = points.length - 1;
  const colour = active ? "text-primary" : "text-muted-foreground";

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = Math.min(1, Math.max(0, (e.clientX - r.left - pad) / (r.width - pad * 2)));
    setAt(Math.round(rel * last));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      setAt((v) => Math.min(last, Math.max(0, (v ?? last) + (e.key === "ArrowLeft" ? -1 : 1))));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setAt(e.key === "Home" ? 0 : last);
    } else if (e.key === "Escape") setAt(null);
  };

  const p = at !== null ? points[at] : null;
  const title = p ? (bucket === "week" ? `Week of ${weekFmt.format(toDay(p.start))}` : dayFmt.format(toDay(p.start)).replace(",", "")) : "";

  return (
    <>
      <svg
        ref={box}
        width={width}
        height={height}
        role="img"
        tabIndex={0}
        aria-label={`${label}. Use the left and right arrows to read each ${bucket}.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        onKeyDown={onKey}
        onBlur={() => setAt(null)}
        className={cn("shrink-0 cursor-crosshair touch-none overflow-visible rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", colour)}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity={0.22} />
            <stop offset="1" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${id}g)`} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        {p && at !== null ? (
          <>
            <line x1={x(at)} x2={x(at)} y1={0} y2={height} stroke="currentColor" strokeOpacity={0.5} strokeWidth={1} strokeDasharray="2 2" />
            <circle cx={x(at)} cy={y(p.visits)} r={3.2} fill="currentColor" stroke="var(--background)" strokeWidth={1.2} />
          </>
        ) : (
          <circle cx={x(last)} cy={y(points[last].visits)} r={2} fill="currentColor" />
        )}
      </svg>
      {p &&
        rect &&
        at !== null &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-[calc(var(--radius)*0.9)] bg-foreground px-2.5 py-1.5 text-[length:calc(11.5px*var(--aw-text-scale))] whitespace-nowrap text-background shadow-lg"
            style={{ left: rect.left + (x(at) / width) * rect.width, top: rect.top - 6 }}
          >
            <p className="font-semibold">{title}</p>
            <p className="mt-0.5 flex items-center gap-1.5">
              <i className="size-2 rounded-[2px] bg-primary ring-1 ring-background/70" />
              {n(p.visits)} {p.visits === 1 ? "visit" : "visits"}
            </p>
            <p className="flex items-center gap-1.5">
              <i className="size-2 rounded-[2px] bg-background/50" />
              {n(p.requests)} {p.requests === 1 ? "request" : "requests"}
            </p>
          </div>,
          document.body
        )}
    </>
  );
}
