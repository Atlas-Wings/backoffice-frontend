// Transfer zones (design/transfer-product/zones-contract.md, draft 2). AIRPORT and IN_CITY ("City"): the owner
// draws each zone on the map (3..100 points, the shape closes itself), with a name and a price, in order (the
// first zone wins on overlap). CITY_TO_CITY and GOLF: rings around one center (km + price; golf rings have no
// price, they only mark the pickup area). null = no zone check.

export type ZonePoint = { lat: number; lng: number };
export type TransferPolygon = { id?: string | null; name: string; price: number | null; points: ZonePoint[] };
export type TransferRing = { id?: string | null; radiusKm: number; price?: number | null };
export type TransferZones =
  | { mode: "drawn"; polygons: TransferPolygon[] }
  | { mode: "radius"; center: ZonePoint & { label?: string | null }; rings: TransferRing[] };
export type ZoneMode = TransferZones["mode"];

/** Which zones a kind uses (contract §1). */
export const zoneModeOf = (kind: string): ZoneMode => (kind === "AIRPORT" || kind === "IN_CITY" ? "drawn" : "radius");

/** Contract §2. */
export const ZONE_LIMITS = { zones: 20, name: 80, points: 100, price: 100000, rings: 10, radiusKm: 300, label: 80 } as const;
/** A zone's colour comes from its place in the list (the same on the map and in the list). */
export const ZONE_COLOURS = ["#2563eb", "#16a34a", "#ea580c", "#9333ea", "#db2777", "#0891b2", "#ca8a04", "#dc2626"] as const;
export const zoneColour = (i: number) => ZONE_COLOURS[i % ZONE_COLOURS.length];

// ---------------- Google Maps (optional) ----------------
// NEXT_PUBLIC_GOOGLE_MAPS_KEY set → the Google Maps JS API (core only, no Drawing library). Any failure (no key,
// the script does not load, gm_authFailure, Google's own error box for quota / billing / referrer) → our
// OpenStreetMap map, with the same zones. A failure is kept for the rest of the visit.

export const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY || "";

/* The few Google Maps classes we use (no @types package: no new npm package). */
export type GLatLng = { lat(): number; lng(): number };
export type GMouseEvent = { latLng: GLatLng | null; domEvent?: Event; stop?: () => void };
export type GListener = { remove(): void };
export type GEvented = { addListener(name: string, fn: (e: GMouseEvent) => void): GListener };
export type GBounds = { extend(p: ZonePoint): GBounds; isEmpty(): boolean };
export type GMap = GEvented & {
  fitBounds(b: GBounds, padding?: number): void;
  setCenter(p: ZonePoint): void;
  setZoom(z: number): void;
  getZoom(): number | undefined;
  setOptions(o: object): void;
};
export type GShape = GEvented & { setMap(m: GMap | null): void; setOptions(o: object): void };
export type GMarker = GShape & { getPosition(): GLatLng | null };
export type GMaps = {
  Map: new (el: HTMLElement, o: object) => GMap;
  Polygon: new (o: object) => GShape;
  Polyline: new (o: object) => GShape;
  Marker: new (o: object) => GMarker;
  LatLngBounds: new () => GBounds;
  SymbolPath: { CIRCLE: number };
};

declare global {
  interface Window {
    google?: { maps?: GMaps };
    gm_authFailure?: () => void;
    __awGoogleMapsReady?: () => void;
  }
}

let googleFailed = false;
let loading: Promise<GMaps> | null = null;
const failListeners = new Set<() => void>();

/** Google said no after the map was shown (bad key, quota…): every Google map switches to OpenStreetMap. */
export function googleFail() {
  googleFailed = true;
  for (const f of [...failListeners]) f();
}
export function onGoogleFail(f: () => void) {
  failListeners.add(f);
  return () => {
    failListeners.delete(f);
  };
}
/** Use Google now? (a key, and no failure yet in this visit). */
export const googleUsable = () => Boolean(GOOGLE_MAPS_KEY) && !googleFailed && typeof window !== "undefined";

/** Load the Maps JS API once. Rejects (and marks Google as failed) on a load error or after 10 s. */
export function loadGoogleMaps(): Promise<GMaps> {
  if (!googleUsable()) return Promise.reject(new Error("google_off"));
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (loading) return loading;
  loading = new Promise<GMaps>((resolve, reject) => {
    const fail = (why: string) => {
      loading = null;
      googleFail();
      reject(new Error(why));
    };
    // Google calls this for a bad / blocked key (InvalidKeyMapError, RefererNotAllowedMapError, billing…).
    window.gm_authFailure = () => googleFail();
    const timer = window.setTimeout(() => fail("google_timeout"), 10000);
    window.__awGoogleMapsReady = () => {
      window.clearTimeout(timer);
      if (window.google?.maps?.Map) resolve(window.google.maps);
      else fail("google_empty");
    };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: GOOGLE_MAPS_KEY, v: "weekly", callback: "__awGoogleMapsReady" })}`;
    s.async = true;
    s.onerror = () => {
      window.clearTimeout(timer);
      fail("google_script");
    };
    document.head.appendChild(s);
  });
  return loading;
}
