"use client";

// The pickup map on OpenStreetMap (design/pickup-zones): Leaflet + OpenStreetMap tiles (no key), attribution
// shown. The fallback of the Google map (pickup-map.tsx), with the same pins, rings, buttons and clicks.
// v2 (owner): our own zoom / fit buttons (Leaflet's are <a href="#"> links), an address search
// (OpenStreetMap Nominatim: never Google results on this map), numbered pins that light up with their row,
// labels on the rings.
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { MAP_HOME } from "@/lib/products";
import { cn } from "@/lib/utils";
import { CONTROLS_SPOT, ControlButtons, SEARCH_SPOT, SearchPanel, centerPin, cleanLabel, fitName, numberPin, r6, searchPlaceholder, viewBox, type Hit, type MapFound, type PickupMapProps, type PinArt, type SearchState, type SearchText } from "./pickup-map-parts";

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

const divPin = (a: PinArt) => L.divIcon({ className: "", iconSize: [a.w, a.h], iconAnchor: [a.w / 2, a.h - 1], html: a.svg });
const centerIcon = divPin(centerPin());
/** A ring's label, on its top edge. */
const ringLabel = (text: string, colour: string) =>
  L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;background:#fff;color:#111827;border:1.5px solid ${colour};border-radius:999px;padding:1px 7px;font:600 11px/1.4 system-ui,sans-serif;box-shadow:0 1px 4px rgb(0 0 0/.2)">${cleanLabel(text)}</span>`,
  });

function Clicks({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(r6(e.latlng.lat), r6(e.latlng.lng)) });
  return null;
}

const toBounds = (b: ReturnType<typeof viewBox>) => (b ? L.latLngBounds([b.south, b.west], [b.north, b.east]) : null);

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

/** Zoom in / out and "Fit": the app's buttons (not Leaflet's links). */
export function Controls({ fit, fitLabel }: { fit: L.LatLngBounds | null; fitLabel: string }) {
  const map = useMap();
  return (
    <Overlay className={CONTROLS_SPOT}>
      <ControlButtons zoomIn={() => map.zoomIn()} zoomOut={() => map.zoomOut()} fit={fit ? () => map.flyToBounds(fit, { padding: [32, 32], maxZoom: 14, duration: 0.6 }) : null} fitLabel={fitLabel} />
    </Overlay>
  );
}

// ---------------- address search (OpenStreetMap Nominatim) ----------------
// Usage policy: at most 1 request a second, results cached, an identifying Referer (the browser
// sends the site's origin; a browser can't set User-Agent). Only the typed text is sent.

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

/** The search box. `text`: kept above the map (the pickup map), else its own (the zone map). */
export function SearchBox({ placeholder, onFound, text }: { placeholder: string; onFound: (f: MapFound) => void; text?: SearchText }) {
  const map = useMap();
  const [ownQ, setOwnQ] = useState("");
  const q = text ? text.q : ownQ;
  const setQ = text ? text.setQ : setOwnQ;
  // Each answer keeps the text it is for: a newer text shows "Searching…", never old places.
  const [found, setFound] = useState<{ q: string; hits: Hit[] } | null>(null);
  const hits = found && found.q === q.trim() ? found.hits : null;
  const [state, setState] = useState<SearchState>("idle");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t0 = q.trim();
    if (t0.length < 3) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setState("busy");
      geocode(t0, map.getCenter(), ctl.signal).then(
        (h) => {
          setFound({ q: t0, hits: h });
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
  const pick = (h: Hit) => {
    map.flyTo([h.lat, h.lng], 15, { duration: 0.6 });
    onFound({ lat: h.lat, lng: h.lng, name: h.name });
    setOpen(false);
    setQ("");
  };
  return (
    <Overlay className={SEARCH_SPOT}>
      <SearchPanel placeholder={placeholder} q={q} setQ={setQ} hits={hits} state={state} open={open} setOpen={setOpen} onPick={pick} credit="Search by OpenStreetMap Nominatim" />
    </Overlay>
  );
}

export default function OsmPickupMap(props: PickupMapProps & { text: SearchText }) {
  const { mode, pins, active, center, rings, onPick, onFound, onPinClick, onCenterMove, label, onPinMove, line, lineDashed, centerFixed, text } = props;
  const icons = useMemo(() => new Map(pins.map((p) => [p.key, divPin(numberPin(p.n, p.key === active))])), [pins, active]);
  const fit = toBounds(viewBox(props));
  return (
    <MapContainer center={[MAP_HOME.lat, MAP_HOME.lng]} zoom={MAP_HOME.zoom} zoomControl={false} scrollWheelZoom={false} className="h-full w-full" style={{ cursor: "crosshair" }} aria-label={label}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FirstView bounds={fit} />
      <SizeWatch />
      <Clicks onPick={onPick} />
      <SearchBox placeholder={searchPlaceholder(props)} onFound={onFound} text={text} />
      <Controls fit={fit} fitLabel={fitName(props)} />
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
