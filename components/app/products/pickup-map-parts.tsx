"use client";

// What the Google and the OpenStreetMap pickup maps share (pickup, drop-off, itinerary stops, a booking's
// point): the props, the pins' drawing, the first view, and the look of the search box and the buttons.
// No map library here: each map wires its own clicks and zoom.
import { Loader2, LocateFixed, Minus, Plus, Search, X } from "lucide-react";
import { Tip } from "@/components/app/tip";
import type { PickupMode } from "@/lib/products";
import { cn } from "@/lib/utils";

export type MapPin = { key: string; n: number; lat: number; lng: number; name: string };
export type MapRing = { km: number; label: string; colour: string };
/** A search result picked: where, and a short name for it. */
export type MapFound = { lat: number; lng: number; name: string };

export type PickupMapProps = {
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
};

/** The search text lives above both maps, so a switch to OpenStreetMap keeps what was typed. */
export type SearchText = { q: string; setQ: (q: string) => void };

export const r6 = (n: number) => Number(n.toFixed(6));

export const searchPlaceholder = (p: PickupMapProps) => p.searchLabel ?? (p.mode === "places" ? "Search a hotel, an airport, a district…" : "Search the center: a hotel, a district…");
export const fitName = (p: PickupMapProps) => p.fitLabel ?? (p.mode === "places" ? "Fit to places" : "Fit to rings");

// ---------------- pins ----------------

/** The location pin (a teardrop, like Iconsax "location"): the tip is the point. Inline SVG, no image files. */
const PIN_PATH = "M12 1C6.2 1 1.5 5.6 1.5 11.3c0 3.4 1.6 6.4 3.9 9.2 2.1 2.6 4.6 5 5.9 6.9.3.4.9.4 1.2 0 1.3-1.9 3.8-4.3 5.9-6.9 2.3-2.8 3.9-5.8 3.9-9.2C22.5 5.6 17.8 1 12 1z";
export type PinArt = { w: number; h: number; svg: string };
function pinArt(w: number, fill: string, inner: string, shadow: boolean): PinArt {
  const h = Math.round((w * 29) / 24);
  const style = shadow ? "display:block;overflow:visible;filter:drop-shadow(0 2px 3px rgb(0 0 0/.35));transition:all .15s" : "display:block;overflow:visible";
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 24 29" style="${style}"><path d="${PIN_PATH}" fill="${fill}" stroke="#fff" stroke-width="1.6"/>${inner}</svg>` };
}
/** A numbered pin; `on`: its row is hovered or selected (bigger, primary blue). */
export const numberPin = (n: number, on: boolean, shadow = true) =>
  pinArt(on ? 34 : 28, on ? "#2563eb" : "#18181b", `<text x="12" y="11.6" text-anchor="middle" dominant-baseline="central" fill="#fff" style="font:700 ${n > 9 ? 8.5 : 10}px system-ui,sans-serif">${n}</text>`, shadow);
/** A lettered pin (a transfer booking's road map: A = pickup, B = drop-off). */
export const letterPin = (letter: string, shadow = true) =>
  pinArt(26, "#18181b", `<text x="12" y="11.6" text-anchor="middle" dominant-baseline="central" fill="#fff" style="font:700 10px system-ui,sans-serif">${letter}</text>`, shadow);
export const PIN_SHAPE = PIN_PATH;
/** The radius center: a blue pin with a white dot (drag to move). */
export const centerPin = (shadow = true) => pinArt(30, "#2563eb", `<circle cx="12" cy="11.3" r="3.6" fill="#fff"/>`, shadow);
export const cleanLabel = (text: string) => text.replace(/[<>&"]/g, "");

// ---------------- the view ----------------

export type Box = { south: number; west: number; north: number; east: number };
/** The view that shows everything: the biggest ring, or all pins (and the line). null = nothing yet. */
export function viewBox(p: PickupMapProps): Box | null {
  const pins = p.mode === "places" ? p.pins : [];
  const center = p.mode === "radius" ? p.center : null;
  if (center) {
    const km = Math.max(p.rings.length ? Math.max(...p.rings.map((r) => r.km)) : 0, 1) * 2;
    const dLat = km / 111.32;
    const dLng = km / (111.32 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.01));
    return { south: center.lat - dLat / 2, north: center.lat + dLat / 2, west: center.lng - dLng / 2, east: center.lng + dLng / 2 };
  }
  const all = [...pins.map((x) => [x.lat, x.lng] as [number, number]), ...(pins.length ? (p.line ?? []) : [])];
  if (!all.length) return null;
  return { south: Math.min(...all.map((x) => x[0])), north: Math.max(...all.map((x) => x[0])), west: Math.min(...all.map((x) => x[1])), east: Math.max(...all.map((x) => x[1])) };
}

// ---------------- search box and buttons (the look; each map does the work) ----------------

export type Hit = { lat: number; lng: number; name: string; line: string; ref?: unknown };
export type SearchState = "idle" | "busy" | "error";

export function SearchPanel({ placeholder, q, setQ, hits, state, open, setOpen, onPick, credit }: { placeholder: string; q: string; setQ: (q: string) => void; hits: Hit[] | null; state: SearchState; open: boolean; setOpen: (o: boolean) => void; onPick: (h: Hit) => void; credit: string }) {
  const short = q.trim().length < 3;
  return (
    <>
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
              if (hits?.[0]) onPick(hits[0]);
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground max-md:text-base"
        />
        {q && (
          <button type="button" aria-label="Clear the search" onClick={() => setQ("")} className="grid size-6 place-items-center rounded text-muted-foreground hover:text-foreground">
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
              <button key={`${h.name},${h.line},${i}`} type="button" role="option" aria-selected={false} onClick={() => onPick(h)} className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                <span className="truncate text-sm font-medium">{h.name}</span>
                {h.line && <span className="truncate text-xs text-muted-foreground">{h.line}</span>}
              </button>
            ))
          )}
          <p className="px-2 pt-1 pb-0.5 text-[0.6875rem] text-muted-foreground">{credit}</p>
        </div>
      )}
    </>
  );
}

const CTRL = "grid size-8 place-items-center bg-background text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring max-md:size-10 [&_svg]:size-4";

/** Zoom in / out and "Fit": the app's buttons (not the map library's). */
export function ControlButtons({ zoomIn, zoomOut, fit, fitLabel }: { zoomIn: () => void; zoomOut: () => void; fit: (() => void) | null; fitLabel: string }) {
  return (
    <>
      <div className="flex flex-col overflow-hidden rounded-lg border shadow-sm">
        <Tip label="Zoom in" side="left">
          <button type="button" aria-label="Zoom in" className={CTRL} onClick={zoomIn}>
            <Plus />
          </button>
        </Tip>
        <span aria-hidden className="h-px bg-border" />
        <Tip label="Zoom out" side="left">
          <button type="button" aria-label="Zoom out" className={CTRL} onClick={zoomOut}>
            <Minus />
          </button>
        </Tip>
      </div>
      {fit && (
        <Tip label={fitLabel} side="left">
          <button type="button" aria-label={fitLabel} className={cn(CTRL, "rounded-lg border shadow-sm")} onClick={fit}>
            <LocateFixed />
          </button>
        </Tip>
      )}
    </>
  );
}

/** The search box's place on the map (top left) and the buttons' (top right). */
export const SEARCH_SPOT = "top-2 left-2 w-[min(20rem,calc(100%-4.5rem))]";
export const CONTROLS_SPOT = "top-2 right-2 flex flex-col gap-1.5";
