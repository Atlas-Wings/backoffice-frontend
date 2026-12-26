"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toDay, type StatPoint } from "@/lib/config";
import { cn } from "@/lib/utils";
import { Truncate } from "@/components/app/data-table/truncate";

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const weekFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const QUARTER_MONTHS = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"];
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
/** "March 2026" for the month that starts on `start` (YYYY-MM-DD). */
export const monthTitle = (start: string) => monthFmt.format(new Date(`${start.slice(0, 10)}T00:00:00Z`));

/** "Q2 2026 · Apr–Jun" for the quarter that starts on `start` (YYYY-MM-DD). */
export function quarterTitle(start: string) {
  const [y, m] = start.split("-").map(Number);
  const q = Math.floor((m - 1) / 3);
  return `Q${q + 1} ${y} · ${QUARTER_MONTHS[q]}`;
}
const n = (v: number) => v.toLocaleString("en");

/**
 * Visits sparkline (SPEC §6a): 1.5px accent line, a soft gradient under it, a
 * dot on the last point. Grey when the channel is inactive; a flat dashed line
 * when there are no visits. Hover a point (or focus it and use the arrows, or
 * tap on a phone) for "Wed 18 Nov 2026 · 229 visits · 9 requests · 3 bookings" (bookings: Channels only).
 */
export function Sparkline({
  points,
  bucket,
  metric = "visits",
  active = true,
  width = 120,
  height = 30,
  label,
}: {
  points: StatPoint[];
  bucket: "day" | "week" | "month" | "quarter";
  /** What the line shows: visits (Channels, with requests in the tooltip) or requests only (Brands). */
  metric?: "visits" | "requests";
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
  const val = (p: StatPoint) => (metric === "visits" ? p.visits : p.requests);
  const max = Math.max(0, ...points.map(val));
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
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(val(p)).toFixed(1)}`).join("");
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
  const title = p ? (bucket === "quarter" ? quarterTitle(p.start) : bucket === "month" ? monthTitle(p.start) : bucket === "week" ? `Week of ${weekFmt.format(toDay(p.start))}` : dayFmt.format(toDay(p.start)).replace(",", "")) : "";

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
            <circle cx={x(at)} cy={y(val(p))} r={3.2} fill="currentColor" stroke="var(--background)" strokeWidth={1.2} />
          </>
        ) : (
          <circle cx={x(last)} cy={y(val(points[last]))} r={2} fill="currentColor" />
        )}
      </svg>
      {p &&
        rect &&
        at !== null &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-[calc(var(--radius)*0.9)] bg-foreground px-2.5 py-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] whitespace-nowrap text-background shadow-lg"
            style={{ left: rect.left + (x(at) / width) * rect.width, top: rect.top - 6 }}
          >
            <p className="font-semibold">{title}</p>
            {metric === "visits" && (
              <p className="mt-0.5 flex items-center gap-1.5">
                <i className="size-2 rounded-[calc(var(--aw-px)*2)] bg-primary ring-1 ring-background/70" />
                {n(p.visits)} {p.visits === 1 ? "visit" : "visits"}
              </p>
            )}
            <p className={cn("flex items-center gap-1.5", metric === "requests" && "mt-0.5")}>
              <i className={cn("size-2 rounded-[calc(var(--aw-px)*2)]", metric === "requests" ? "bg-primary ring-1 ring-background/70" : "bg-background/50")} />
              {n(p.requests)} {p.requests === 1 ? "request" : "requests"}
            </p>
            {metric === "visits" && (
              <p className="flex items-center gap-1.5">
                <i className="size-2 rounded-[calc(var(--aw-px)*2)] bg-background ring-1 ring-background/70" />
                {n(p.bookings ?? 0)} {(p.bookings ?? 0) === 1 ? "booking" : "bookings"}
              </p>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

/**
 * The ONE trend cell (owner: every page uses exactly this): the total in bold +
 * one small line on the left, the sparkline on the right. The chart has a fixed
 * width and never shrinks; the number block takes the rest and ends with "…"
 * (full text in a tooltip), so they never overlap. Channels Visits, Brands Requests.
 */
export function TrendCell({
  total,
  sub,
  empty,
  compact,
  chart,
}: {
  /** Bold number, or null when there is nothing yet. */
  total: string | null;
  /** The small line under it ("402 requests · 6.6%", "Q4: 343 · −20% on Q3"). */
  sub: string;
  /** Shown instead of the number when `total` is null ("No visits yet"). */
  empty: string;
  compact?: boolean;
  chart: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        {total === null ? (
          <Truncate text={empty} className="text-muted-foreground" />
        ) : (
          <Truncate text={total} className="text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-semibold tabular-nums" />
        )}
        {!compact && <Truncate text={sub} className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums" />}
      </span>
      <span className="shrink-0">{chart}</span>
    </span>
  );
}
