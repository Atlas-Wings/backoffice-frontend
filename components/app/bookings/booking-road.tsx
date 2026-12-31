"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { decodePolyline } from "@/lib/polyline";
import { PIN_SHAPE } from "@/components/app/products/pickup-map-parts";
import { productsApi, type ItineraryRoute } from "@/lib/products";
import { cn } from "@/lib/utils";
import type { RoadPoint } from "./road-map";

// The road map of a transfer booking (owner 2026-12-31, version A of design/today-2026-12-31/booking-road-map): a wide
// map right under Pickup and Drop-off, lined up with the values, pins A and B, then "7.8 km · about 12 min by road"
// and "Open in Google Maps". No box around it. The road: the booking's transfer.geometry; a booking without one (from before the
// roads were kept, or the road service was busy) asks /api/routing/preview with its two points. Never a straight line: loading = the pins and
// "Finding the road…", one automatic retry, then "Road not found". No points stored = no map at all.

/** Same height on every screen; the skeleton uses it too. */
export const ROAD_MAP_H = "h-[calc(var(--aw-px)*156)]";
/** Under the rows: the empty key column on desktop (the map lines up with the values), full width on phones. */
export const ROAD_GRID = "grid grid-cols-[calc(var(--aw-px)*136)_minmax(0,1fr)] gap-x-3 pt-[calc(var(--aw-px)*2)] pb-[calc(var(--aw-px)*7)] max-md:grid-cols-1";
const META = "text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]";

type Road = { a: RoadPoint; b: RoadPoint; geometry: string | null | undefined; km: number | null; minutes: number | null; leg: string | null; roundTrip: boolean };

const point = (v: unknown): RoadPoint | null => {
  const p = v as { lat?: unknown; lng?: unknown; label?: unknown } | null;
  return p && typeof p.lat === "number" && typeof p.lng === "number" && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat, lng: p.lng, label: typeof p.label === "string" ? p.label : "" } : null;
};

/** The road of a transfer booking: null = no points stored (no map). geometry: a string = the road; null = none
 *  was found when booked; undefined = an older booking. Both ask the preview by themselves. */
export function transferRoad(transfer: Record<string, unknown> | null | undefined): Road | null {
  if (!transfer) return null;
  const a = point(transfer.from);
  const b = point(transfer.to);
  if (!a || !b) return null;
  const g = transfer.geometry;
  return {
    a,
    b,
    geometry: "geometry" in transfer ? (typeof g === "string" && g ? g : null) : undefined,
    km: typeof transfer.km === "number" && transfer.km > 0 ? transfer.km : null,
    minutes: typeof transfer.minutes === "number" && transfer.minutes > 0 ? transfer.minutes : null,
    leg: typeof transfer.leg === "string" ? transfer.leg : null,
    roundTrip: transfer.tripType === "roundTrip",
  };
}

const kmText = (km: number) => (km < 20 ? `${Number(km.toFixed(1))} km` : `${Math.round(km)} km`);
const minText = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")}`);
const mapsLink = (r: Road) => `https://www.google.com/maps/dir/?api=1&origin=${r.a.lat},${r.a.lng}&destination=${r.b.lat},${r.b.lng}&travelmode=driving`;

/** The row icon of Pickup (A) and Drop-off (B): a small pin with its letter, as on the map. */
export function MiniPin({ letter }: { letter: string }) {
  return (
    // "!": the row's icon rule ([&_svg]:size-3.5) would squash it and its letter.
    <svg viewBox="0 0 24 29" aria-hidden className="h-[calc(var(--aw-px)*19)]! w-[calc(var(--aw-px)*16)]! shrink-0 text-foreground">
      <path d={PIN_SHAPE} fill="currentColor" />
      <text x="12" y="11.6" textAnchor="middle" dominantBaseline="central" className="fill-background" style={{ font: "700 13px system-ui,sans-serif" }}>
        {letter}
      </text>
    </svg>
  );
}

const RoadMap = dynamic(() => import("./road-map"), { ssr: false, loading: () => <span aria-hidden className="block h-full w-full animate-pulse bg-muted motion-reduce:animate-none" /> });

type Ask = { state: "busy" | "ok" | "failed"; route: ItineraryRoute | null };

export function BookingRoad({ road: r }: { road: Road }) {
  // No road kept with the booking (an older booking, or the road service was busy when the client booked): the
  // preview is asked by itself (pilot 2026-12-31); "Try again" asks once more after a failure.
  const [retry, setRetry] = useState(0);
  const [ask, setAsk] = useState<Ask | null>(null);
  const needs = typeof r.geometry !== "string" || retry > 0;
  const key = `${r.a.lat},${r.a.lng};${r.b.lat},${r.b.lng}`;
  useEffect(() => {
    if (!needs) return;
    let live = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    const points = [
      { lat: r.a.lat, lng: r.a.lng },
      { lat: r.b.lat, lng: r.b.lng },
    ];
    const road = (x: ItineraryRoute | null) => !!x && x.source !== "straight" && !!x.geometry;
    const once = (left: number) =>
      productsApi.routePreview(points).then(
        (x) => {
          if (!live) return;
          if (road(x)) setAsk({ state: "ok", route: x });
          else if (left) t = setTimeout(() => once(left - 1), 1500);
          else setAsk({ state: "failed", route: null });
        },
        () => {
          if (!live) return;
          if (left) t = setTimeout(() => once(left - 1), 1500);
          else setAsk({ state: "failed", route: null });
        }
      );
    once(1);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // `key` stands for the two points.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needs, retry]);

  const geometry = typeof r.geometry === "string" ? r.geometry : ask?.state === "ok" ? ask.route!.geometry : null;
  const line = useMemo(() => (geometry ? decodePolyline(geometry) : null), [geometry]);
  const busy = needs && !line && ask?.state !== "failed";
  const failed = !line && !busy;
  // The numbers of the road that is drawn: the booking's own when its road was kept (they match its price), else
  // the preview's (an estimate's km and minutes would not match the line on the map).
  const own = typeof r.geometry === "string";
  const km = own ? r.km : ask?.state === "ok" ? ask.route!.distanceKm : null;
  const minutes = own ? r.minutes : ask?.state === "ok" ? ask.route!.durationMinutes : null;
  const leg = r.leg === "return" ? "way back" : r.roundTrip ? "way there" : null;

  return (
    <div className={ROAD_GRID}>
      <span aria-hidden className="max-md:hidden" />
      <div className="flex min-w-0 flex-col gap-2">
        <div className={cn(ROAD_MAP_H, "relative z-0 overflow-hidden rounded-[calc(var(--radius)*1.1)] bg-muted")}>
          <RoadMap a={r.a} b={r.b} line={line} label={`Map of the road from ${r.a.label || "the pickup"} (A) to ${r.b.label || "the drop-off"} (B)`} />
        </div>
        <div className={cn(META, "flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground tabular-nums")} aria-live="polite">
          {busy ? (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-3 animate-spin rounded-full border-[1.5px] border-current border-t-transparent motion-reduce:animate-none" />
              Finding the road…
            </span>
          ) : failed ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <span aria-hidden className="size-1.5 rounded-full bg-current" />
                Road not found
              </span>
              <span aria-hidden className="text-muted-foreground/60">·</span>
              <span>the pins show pickup and drop-off</span>
              <button type="button" onClick={() => (setAsk(null), setRetry((n) => n + 1))} className="font-medium text-foreground underline decoration-border underline-offset-[3px] outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring">
                Try again
              </button>
            </>
          ) : (
            <>
              {km != null && <b className="font-semibold text-foreground">{kmText(km)}</b>}
              {km != null && minutes != null && <span aria-hidden className="text-muted-foreground/60">·</span>}
              {minutes != null && <span>about {minText(minutes)} by road</span>}
              {leg && (
                <>
                  <span aria-hidden className="text-muted-foreground/60">·</span>
                  <span>{leg}</span>
                </>
              )}
            </>
          )}
          <a
            href={mapsLink(r)}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto font-medium text-foreground underline decoration-border underline-offset-[3px] outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:ml-0 max-md:basis-full max-md:py-1"
          >
            Open in Google Maps
          </a>
        </div>
      </div>
    </div>
  );
}
