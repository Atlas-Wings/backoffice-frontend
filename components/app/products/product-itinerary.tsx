"use client";

import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Tip } from "@/components/app/tip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ADMISSIONS, ITINERARY_STOPS_MAX, STOP_ACTIVITY_MAX, STOP_NAME_MAX, productsApi, type ItineraryRoute } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowDown, IconArrowUp, IconLocation, IconMore, IconRoute, IconTrash } from "./icons";
import type { MapFound } from "./pickup-map";
import { AREA, BlockTitle, Err, Field, NOTE, NumberBox } from "./product-fields";
import { MAP_ROW } from "./product-pickup";
import { Segmented } from "./product-option-more";
import { newKey, stopsKey, type ItineraryDraft, type OptionRow, type StopDraft } from "./product-model";
import { Textarea } from "@/components/app/textarea";

// The itinerary of an option (design/option-itinerary): numbered stops on the pickup map, joined by
// the road line. The server makes the stored route on save; while editing, the preview call draws it.

const MAP_H = "h-(--aw-map-h)";
const PickupMap = dynamic(() => import("./pickup-map"), { ssr: false, loading: () => <span aria-hidden className={cn("h-(--aw-map-h,calc(var(--aw-px)*360))", "block w-full animate-pulse bg-muted motion-reduce:animate-none")} /> });
const NAV_BTN = "grid size-8 place-items-center text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:bg-muted disabled:pointer-events-none disabled:opacity-40 max-md:size-10";

/** An encoded polyline (precision 5) → [lat, lng] points. */
export function decodePolyline(s: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = s.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && i < s.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < s.length) {
    lat += next();
    lng += next();
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

const kmText = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
const timeText = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

type Preview = { key: string; state: "busy" | "ok" | "failed"; route: ItineraryRoute | null };

export function ItineraryBlock({ option: o, productId, issues, onChange, copy }: { option: OptionRow; productId: string | null; issues: Record<string, string>; onChange: (i: ItineraryDraft) => void; /** "Copy to option…" (the options section owns it). */ copy?: ReactNode }) {
  const it = o.itinerary;
  const e = (f: string) => issues[`opt:${o.key}:${f}`];
  const set = (change: Partial<ItineraryDraft>) => onChange({ ...it, ...change });
  const setStops = (stops: StopDraft[]) => set({ stops });
  const editStop = (key: string, change: Partial<StopDraft>) => setStops(it.stops.map((s) => (s.key === key ? { ...s, ...change } : s)));
  const [active, setActive] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [retry, setRetry] = useState(0);
  const full = it.stops.length >= ITINERARY_STOPS_MAX;

  const key = stopsKey(it.stops);
  const stored = it.route && it.routeKey === key ? it.route : null;
  // Owner 2026-12-31 (real-roads): never a straight line that looks like a route. The stored road is used
  // while the stops are the saved ones; else (stops moved, or a stored "straight" route) the road is asked
  // again by itself: loading = the pins only; one automatic retry; then "Road not found. Try again".
  const needs = it.stops.length > 1 && (!stored || stored.source === "straight");
  useEffect(() => {
    if (!needs) return;
    let live = true;
    const points = it.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
    // A saved option whose stored route is straight: the server makes it again (and keeps it); else the preview.
    const again = !!(o.id && productId && stored?.source === "straight");
    const ask = (): Promise<ItineraryRoute | null> => (again ? productsApi.retryRoute(productId!, o.id!) : productsApi.routePreview(points));
    const road = (r: ItineraryRoute | null) => !!r && r.source !== "straight" && !!r.geometry;
    let t = setTimeout(() => {
      setPreview({ key, state: "busy", route: null });
      const once = (left: number) =>
        ask().then(
          (r) => {
            if (!live) return;
            if (road(r)) setPreview({ key, state: "ok", route: r });
            else if (left) t = setTimeout(() => once(left - 1), 1500);
            else setPreview({ key, state: "failed", route: null });
          },
          () => {
            if (!live) return;
            if (left) t = setTimeout(() => once(left - 1), 1500);
            else setPreview({ key, state: "failed", route: null });
          }
        );
      once(1);
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // `key` stands for the points.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needs, retry]);

  const fresh = preview?.key === key ? preview : null;
  const route = needs ? (fresh?.state === "ok" ? fresh.route : null) : stored;
  const failed = needs && fresh?.state === "failed";
  const busy = needs && !failed && !route;
  // Only a real road is drawn: while loading or when it failed, the map shows the pins alone.
  const line = it.stops.length > 1 && route ? decodePolyline(route.geometry) : undefined;
  const summary = it.stops.length < 2 ? null : route ? [kmText(route.distanceKm), route.durationMinutes != null ? timeText(route.durationMinutes) : null].filter(Boolean).join(" · ") : "";

  const add = (lat: number, lng: number, name = "") => {
    if (full) return;
    const k = newKey();
    setStops([...it.stops, { key: k, id: null, name, lat, lng, activity: "", minutes: "", admission: null }]);
    setActive(k);
    setTimeout(() => document.getElementById(`it-stop-${k}`)?.focus(), 50);
  };
  // Owner: one stop at a time in the side panel (the selected one; else the first).
  const idx = Math.max(0, it.stops.findIndex((x) => x.key === active));
  const s = it.stops[idx] ?? null;
  const go = (n: number) => it.stops[n] && setActive(it.stops[n].key);
  const move = (by: -1 | 1) => {
    const to = idx + by;
    if (!s || to < 0 || to >= it.stops.length) return;
    const next = [...it.stops];
    next.splice(idx, 1);
    next.splice(to, 0, s);
    setStops(next);
  };
  const se = (f: string) => (s ? issues[`opt:${o.key}:stop:${s.key}:${f}`] : undefined);
  const bad = (x: StopDraft) => ["name", "activity", "minutes"].some((f) => issues[`opt:${o.key}:stop:${x.key}:${f}`]);

  const panel = !s ? (
    <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-6 text-center lg:h-full">
      <IconLocation className="size-5 text-muted-foreground" />
      <p className="text-sm font-medium">No stops yet</p>
      <p className={NOTE}>Click the map or search to add the first stop.</p>
    </div>
  ) : (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Stop n of N: previous / next, and a small menu to move or delete it. */}
      <div className="flex items-center gap-1.5">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">{idx + 1}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums">
          Stop {idx + 1} of {it.stops.length}
        </span>
        <span className="inline-flex overflow-hidden rounded-md border">
          <Tip label="Previous stop">
            <button type="button" aria-label="Previous stop" disabled={idx === 0} onClick={() => go(idx - 1)} className={NAV_BTN}>
              <IconArrowUp className="size-4" />
            </button>
          </Tip>
          <span aria-hidden className="w-px bg-border" />
          <Tip label="Next stop">
            <button type="button" aria-label="Next stop" disabled={idx >= it.stops.length - 1} onClick={() => go(idx + 1)} className={NAV_BTN}>
              <IconArrowDown className="size-4" />
            </button>
          </Tip>
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={`Actions for stop ${idx + 1}`} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11">
            <IconMore className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem disabled={idx === 0} onClick={() => move(-1)}>
              <IconArrowUp />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={idx >= it.stops.length - 1} onClick={() => move(1)}>
              <IconArrowDown />
              Move down
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                const rest = it.stops.filter((x) => x.key !== s.key);
                setStops(rest);
                setActive(rest[Math.min(idx, rest.length - 1)]?.key ?? null);
              }}
            >
              <IconTrash />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {/* The stops as small numbers: a red one has a problem. */}
      <div className="flex flex-wrap gap-1">
        {it.stops.map((x, n) => (
          <button
            key={x.key}
            type="button"
            aria-label={`Stop ${n + 1}: ${x.name || "no name"}`}
            aria-current={n === idx ? "true" : undefined}
            onClick={() => setActive(x.key)}
            className={cn(
              "grid size-6 place-items-center rounded-full text-[calc(var(--aw-px)*11)] font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-8",
              n === idx ? "bg-primary text-primary-foreground" : bad(x) ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {n + 1}
          </button>
        ))}
      </div>
      <Field id={`it-stop-${s.key}`} label="Name" error={se("name")}>
        <Input id={`it-stop-${s.key}`} value={s.name} maxLength={STOP_NAME_MAX + 10} placeholder="e.g. Ourika Valley" aria-invalid={se("name") ? true : undefined} onChange={(ev) => editStop(s.key, { name: ev.target.value })} />
      </Field>
      <Field label="What you’ll do" error={se("activity")}>
        <Textarea
          rows={3}
          value={s.activity}
          maxLength={STOP_ACTIVITY_MAX}
          placeholder="e.g. Visit a Berber house, tea and bread"
          aria-label="What you’ll do"
          aria-invalid={se("activity") ? true : undefined}
          onChange={(ev) => editStop(s.key, { activity: ev.target.value.replace(/\n/g, " ") })}
          className={cn(AREA, "resize-none")}
        />
      </Field>
      <Field label="Time there" error={se("minutes")}>
        <NumberBox value={s.minutes} unit="min" label="Time there" placeholder="e.g. 45" invalid={Boolean(se("minutes"))} onChange={(v) => editStop(s.key, { minutes: v.replace(/\D/g, "").slice(0, 4) })} className="w-[calc(var(--aw-px)*140)] max-md:w-full" />
      </Field>
      <Field label="Admission">
        <Segmented label="Admission" value={s.admission} options={ADMISSIONS} onChange={(admission) => editStop(s.key, { admission })} className="self-start max-md:self-stretch" />
      </Field>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <BlockTitle
        icon={<IconRoute className="size-4 text-muted-foreground" />}
        title="Itinerary"
        aside={
          <>
            <span className="text-xs text-muted-foreground tabular-nums">
              {it.stops.length} {it.stops.length === 1 ? "stop" : "stops"} · {ITINERARY_STOPS_MAX} at most
            </span>
            {copy}
          </>
        }
      />
      <p className={NOTE}>Click the map or search to add a stop. Click a pin to see it; drag a pin to move it. The line follows the roads.</p>

      {/* Owner: the stop panel left (1/3), the map right (2/3); phones: the map first. */}
      <div className={cn(MAP_ROW, "grid grid-cols-3 items-start gap-4 max-lg:grid-cols-1")}>
        {/* Exactly the map's height on desktop (the empty state too); scrolls inside when longer. */}
        <div className="min-w-0 max-lg:order-2 lg:h-(--aw-map-h) lg:overflow-y-auto lg:pr-2 lg:[scrollbar-gutter:stable]">{panel}</div>
        <div className="col-span-2 flex min-w-0 flex-col gap-1.5 max-lg:order-1 max-lg:col-span-1">
          <div className={cn(MAP_H, "relative z-0 min-w-0 overflow-hidden rounded-[calc(var(--radius)*1.1)] border", e("itinerary") && "border-destructive")}>
            <PickupMap
              mode="places"
              pins={it.stops.map((x, n) => ({ key: x.key, n: n + 1, lat: x.lat, lng: x.lng, name: x.name }))}
              active={s?.key ?? null}
              center={null}
              rings={[]}
              onPick={(lat, lng) => add(lat, lng)}
              onFound={(f: MapFound) => add(f.lat, f.lng, f.name)}
              onPinClick={(k) => setActive(k)}
              onCenterMove={() => {}}
              onPinMove={(k, lat, lng) => editStop(k, { lat, lng })}
              line={line}
              label="Map: click to add a stop"
              searchLabel="Search a place: a village, a waterfall…"
              fitLabel="Fit to the stops"
            />
          </div>
          {summary != null && (
            <div className="flex min-h-4 flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-live="polite">
              {busy ? (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span aria-hidden className="size-3 animate-spin rounded-full border-[1.5px] border-current border-t-transparent motion-reduce:animate-none" />
                  Finding the road…
                </span>
              ) : failed ? (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  Road not found.
                  <button type="button" onClick={() => (setPreview(null), setRetry((n) => n + 1))} className="font-semibold text-foreground underline underline-offset-2 hover:no-underline">
                    Try again
                  </button>
                </span>
              ) : (
                <span className="font-medium tabular-nums">{summary}</span>
              )}
            </div>
          )}
          {e("itinerary") && <Err text={e("itinerary")!} />}
        </div>
      </div>
    </div>
  );
}
