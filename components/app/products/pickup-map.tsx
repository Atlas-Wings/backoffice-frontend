"use client";

// The pickup map (design/pickup-zones): Leaflet + OpenStreetMap tiles (no key), attribution shown.
// Loaded client-only (product-pickup.tsx imports it with next/dynamic, ssr: false).
// v2 (owner): our own zoom / fit buttons (Leaflet's are <a href="#"> links), an address search
// (OpenStreetMap Nominatim), numbered pins that light up with their row, labels on the rings.
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Loader2, LocateFixed, Minus, Plus, Search, X } from "lucide-react";
import { Tip } from "@/components/app/tip";
import { MAP_HOME, type PickupMode } from "@/lib/products";
import { cn } from "@/lib/utils";

/** The map's box changed size (e.g. a hidden product tab is shown again): Leaflet measures again. */
export function SizeWatch() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

export type MapPin = { key: string; n: number; lat: number; lng: number; name: string };
export type MapRing = { km: number; label: string; colour: string };
/** A search result picked: where, and a short name for it. */
export type MapFound = { lat: number; lng: number; name: string };

const r6 = (n: number) => Number(n.toFixed(6));

/** The location pin (a teardrop, like Iconsax "location"): the tip is the point. Inline SVG, no image files. */
const PIN_PATH = "M12 1C6.2 1 1.5 5.6 1.5 11.3c0 3.4 1.6 6.4 3.9 9.2 2.1 2.6 4.6 5 5.9 6.9.3.4.9.4 1.2 0 1.3-1.9 3.8-4.3 5.9-6.9 2.3-2.8 3.9-5.8 3.9-9.2C22.5 5.6 17.8 1 12 1z";
function pinSvg(w: number, fill: string, inner: string) {
  const h = Math.round((w * 29) / 24);
  return L.divIcon({
    className: "",
    iconSize: [w, h],
    // The bottom tip sits exactly on the point.
    iconAnchor: [w / 2, h - 1],
    html: `<svg width="${w}" height="${h}" viewBox="0 0 24 29" style="display:block;overflow:visible;filter:drop-shadow(0 2px 3px rgb(0 0 0/.35));transition:all .15s"><path d="${PIN_PATH}" fill="${fill}" stroke="#fff" stroke-width="1.6"/>${inner}</svg>`,
  });
}
/** A numbered pin; `on`: its row is hovered or selected (bigger, primary blue). */
const pinIcon = (n: number, on: boolean) =>
  pinSvg(on ? 34 : 28, on ? "#2563eb" : "#18181b", `<text x="12" y="11.6" text-anchor="middle" dominant-baseline="central" fill="#fff" style="font:700 ${n > 9 ? 8.5 : 10}px system-ui,sans-serif">${n}</text>`);
/** The radius center: a blue pin with a white dot (drag to move). */
const centerIcon = pinSvg(30, "#2563eb", `<circle cx="12" cy="11.3" r="3.6" fill="#fff"/>`);
/** A ring's label, on its top edge. */
const ringLabel = (text: string, colour: string) =>
  L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;background:#fff;color:#111827;border:1.5px solid ${colour};border-radius:999px;padding:1px 7px;font:600 11px/1.4 system-ui,sans-serif;box-shadow:0 1px 4px rgb(0 0 0/.2)">${text.replace(/[<>&]/g, "")}</span>`,
  });

function Clicks({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(r6(e.latlng.lat), r6(e.latlng.lng)) });
  return null;
}

/** The view that shows everything: the biggest ring, or all pins. null = nothing yet. */
function boundsOf(pins: MapPin[], center: { lat: number; lng: number } | null, maxKm: number, line?: [number, number][]): L.LatLngBounds | null {
  if (center) return L.latLng(center.lat, center.lng).toBounds(Math.max(maxKm, 1) * 2000);
  if (pins.length) return L.latLngBounds([...pins.map((p) => [p.lat, p.lng] as [number, number]), ...(line ?? [])]);
  return null;
}

/** First view: the saved pins / rings, else Marrakech. Only once. */
function FirstView({ bounds }: { bounds: L.LatLngBounds | null }) {
  const map = useMap();
  useEffect(() => {
    if (bounds) map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return null;
}

/** A box on the map that never passes clicks / scrolls to the map (no pin drops by mistake). */
export function Overlay({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);
  return (
    <div ref={ref} className={cn("absolute z-[1000]", className)}>
      {children}
    </div>
  );
}

const CTRL = "grid size-8 place-items-center bg-background text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring max-md:size-10 [&_svg]:size-4";

/** Zoom in / out and "Fit": the app's buttons (not Leaflet's links). */
export function Controls({ fit, fitLabel }: { fit: L.LatLngBounds | null; fitLabel: string }) {
  const map = useMap();
  return (
    <Overlay className="top-2 right-2 flex flex-col gap-1.5">
      <div className="flex flex-col overflow-hidden rounded-lg border shadow-sm">
        <Tip label="Zoom in" side="left">
          <button type="button" aria-label="Zoom in" className={CTRL} onClick={() => map.zoomIn()}>
            <Plus />
          </button>
        </Tip>
        <span aria-hidden className="h-px bg-border" />
        <Tip label="Zoom out" side="left">
          <button type="button" aria-label="Zoom out" className={CTRL} onClick={() => map.zoomOut()}>
            <Minus />
          </button>
        </Tip>
      </div>
      {fit && (
        <Tip label={fitLabel} side="left">
          <button type="button" aria-label={fitLabel} className={cn(CTRL, "rounded-lg border shadow-sm")} onClick={() => map.flyToBounds(fit, { padding: [32, 32], maxZoom: 14, duration: 0.6 })}>
            <LocateFixed />
          </button>
        </Tip>
      )}
    </Overlay>
  );
}

// ---------------- address search (OpenStreetMap Nominatim) ----------------
// Usage policy: at most 1 request a second, results cached, an identifying Referer (the browser
// sends the site's origin; a browser can't set User-Agent). Only the typed text is sent.

type Hit = { lat: number; lng: number; name: string; line: string };
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const cache = new Map<string, Hit[]>();
let lastCall = 0;

async function geocode(q: string, near: L.LatLng, signal: AbortSignal): Promise<Hit[]> {
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const wait = lastCall + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (signal.aborted) throw new DOMException("aborted", "AbortError");
  lastCall = Date.now();
  // Results near the map first (a box of about 1° around its center), but not only there.
  const box = [near.lng - 1, near.lat + 1, near.lng + 1, near.lat - 1].map((n) => n.toFixed(3)).join(",");
  const params = new URLSearchParams({ q, format: "jsonv2", limit: "6", addressdetails: "0", "accept-language": "en", viewbox: box, bounded: "0" });
  const res = await fetch(`${NOMINATIM}?${params}`, { signal, referrerPolicy: "strict-origin-when-cross-origin", headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as { lat: string; lon: string; name?: string; display_name: string }[];
  const hits = data.map((d) => {
    const parts = d.display_name.split(", ");
    return { lat: r6(Number(d.lat)), lng: r6(Number(d.lon)), name: (d.name || parts[0]).slice(0, 80), line: parts.slice(1, 4).join(", ") };
  });
  cache.set(key, hits);
  return hits;
}

export function SearchBox({ placeholder, onFound }: { placeholder: string; onFound: (f: MapFound) => void }) {
  const map = useMap();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setState("busy");
      geocode(text, map.getCenter(), ctl.signal).then(
        (h) => {
          setHits(h);
          setState("idle");
        },
        (e) => e?.name !== "AbortError" && setState("error")
      );
    }, 500);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, map]);
  const short = q.trim().length < 3;
  const pick = (h: Hit) => {
    map.flyTo([h.lat, h.lng], 15, { duration: 0.6 });
    onFound({ lat: h.lat, lng: h.lng, name: h.name });
    setOpen(false);
    setQ("");
    setHits(null);
  };
  return (
    <Overlay className="top-2 left-2 w-[min(20rem,calc(100%-4.5rem))]">
      <div className="flex h-9 items-center gap-2 rounded-lg border bg-background px-2.5 shadow-sm focus-within:ring-2 focus-within:ring-ring/50 max-md:h-10">
        {state === "busy" ? <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" /> : <Search className="size-4 shrink-0 text-muted-foreground" />}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter") {
              e.preventDefault();
              if (hits?.[0]) pick(hits[0]);
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground max-md:text-base"
        />
        {q && (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={() => {
              setQ("");
              setHits(null);
            }}
            className="grid size-6 place-items-center rounded text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {open && !short && (
        <div role="listbox" aria-label="Places found" className="mt-1 max-h-64 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
          {state === "error" ? (
            <p className="px-2 py-2 text-xs text-destructive">The search did not answer. Try again in a moment.</p>
          ) : hits === null ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">Searching…</p>
          ) : hits.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">Nothing found. Try a hotel name, a district or “airport”.</p>
          ) : (
            hits.map((h, i) => (
              <button key={`${h.lat},${h.lng},${i}`} type="button" role="option" aria-selected={false} onClick={() => pick(h)} className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                <span className="truncate text-sm font-medium">{h.name}</span>
                {h.line && <span className="truncate text-xs text-muted-foreground">{h.line}</span>}
              </button>
            ))
          )}
          <p className="px-2 pt-1 pb-0.5 text-[0.6875rem] text-muted-foreground">Search by OpenStreetMap Nominatim</p>
        </div>
      )}
    </Overlay>
  );
}

export default function PickupMap({
  mode,
  pins,
  active,
  center,
  rings,
  onPick,
  onFound,
  onPinClick,
  onCenterMove,
  label,
  searchLabel,
  fitLabel,
  onPinMove,
  line,
  lineDashed,
  centerFixed,
}: {
  mode: Exclude<PickupMode, "none">;
  pins: MapPin[];
  /** The pin whose row is hovered or focused. */
  active: string | null;
  center: { lat: number; lng: number } | null;
  /** The valid rings, inner first, with their label ("5–8 km · €100") and colour. */
  rings: MapRing[];
  onPick: (lat: number, lng: number) => void;
  onFound: (f: MapFound) => void;
  onPinClick: (key: string) => void;
  onCenterMove: (lat: number, lng: number) => void;
  label: string;
  /** Other uses (the drop-off point): the search box's text and the Fit button's name. */
  searchLabel?: string;
  fitLabel?: string;
  /** The itinerary (design/option-itinerary): pins can be dragged, and a line joins them. */
  onPinMove?: (key: string, lat: number, lng: number) => void;
  line?: [number, number][];
  /** Straight segments (the road service failed): dashed. */
  lineDashed?: boolean;
  /** A booking's drop-off pin (batch 13): the zone's center is shown, not moved. */
  centerFixed?: boolean;
}) {
  const maxKm = rings.length ? Math.max(...rings.map((r) => r.km)) : 0;
  const icons = useMemo(() => new Map(pins.map((p) => [p.key, pinIcon(p.n, p.key === active)])), [pins, active]);
  const fit = boundsOf(mode === "places" ? pins : [], mode === "radius" ? center : null, maxKm, line);
  return (
    <MapContainer center={[MAP_HOME.lat, MAP_HOME.lng]} zoom={MAP_HOME.zoom} zoomControl={false} scrollWheelZoom={false} className="h-full w-full" style={{ cursor: "crosshair" }} aria-label={label}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FirstView bounds={fit} />
      <SizeWatch />
      <Clicks onPick={onPick} />
      <SearchBox placeholder={searchLabel ?? (mode === "places" ? "Search a hotel, an airport, a district…" : "Search the center: a hotel, a district…")} onFound={onFound} />
      <Controls fit={fit} fitLabel={fitLabel ?? (mode === "places" ? "Fit to places" : "Fit to rings")} />
      {line && line.length > 1 && (
        <>
          <Polyline positions={line} pathOptions={{ color: "#ffffff", weight: 7, opacity: 0.9 }} interactive={false} />
          <Polyline positions={line} pathOptions={{ color: "#2563eb", weight: 4, opacity: 0.95, dashArray: lineDashed ? "8 8" : undefined }} interactive={false} />
        </>
      )}
      {/* Places, or a pin on the rings (a booking's drop-off point). */}
      {(mode === "places" || pins.length > 0) &&
        pins.map((p) => (
          <Marker
            key={p.key}
            position={[p.lat, p.lng]}
            icon={icons.get(p.key)!}
            zIndexOffset={p.key === active ? 1000 : 0}
            title={`${p.n}. ${p.name || "Place"}${onPinMove ? " (drag to move)" : ""}`}
            draggable={Boolean(onPinMove)}
            eventHandlers={{
              click: () => onPinClick(p.key),
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng();
                onPinMove?.(p.key, r6(ll.lat), r6(ll.lng));
              },
            }}
          />
        ))}
      {mode === "radius" && center && (
        <>
          {/* Outer first, so the smaller rings stay on top. */}
          {rings
            .map((r, i) => ({ ...r, i }))
            .reverse()
            .map((r) => (
              <Circle key={`c-${r.i}-${r.km}`} center={[center.lat, center.lng]} radius={r.km * 1000} pathOptions={{ color: r.colour, weight: 2, fillOpacity: 0.07 }} interactive={false} />
            ))}
          {rings.map((r, i) => (
            <Marker key={`l-${i}-${r.km}`} position={[center.lat + r.km / 111.32, center.lng]} icon={ringLabel(r.label, r.colour)} interactive={false} keyboard={false} />
          ))}
          <Marker
            position={[center.lat, center.lng]}
            icon={centerIcon}
            draggable={!centerFixed}
            title={centerFixed ? "Center of the zone" : "Center (drag to move)"}
            eventHandlers={{
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng();
                onCenterMove(r6(ll.lat), r6(ll.lng));
              },
            }}
          />
        </>
      )}
    </MapContainer>
  );
}
