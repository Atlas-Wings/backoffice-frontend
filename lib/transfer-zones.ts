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
// The browser key: the one the owner saved in Settings › Integrations (GET /api/public/keys → mapsBrowserKey),
// else NEXT_PUBLIC_GOOGLE_MAPS_KEY, else none → OpenStreetMap. With a key: the Google Maps JS API (core + Places,
// no Drawing library). Any failure (no key, the script blocked or never answering, gm_authFailure, Google's own
// error box for quota / billing / referrer, a Places quota or denied answer) → our OpenStreetMap map, with the
// same pins and zones. A failure is kept for the rest of the visit.

const ENV_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY || "";
/** null = not asked yet; "" = no key (OpenStreetMap). Never logged, never shown. */
let mapsKey: string | null = null;
let keyAsk: Promise<string> | null = null;

/** The key if it is known already (null = still asking). */
export const mapsKeyNow = () => mapsKey;

/** Ask the server once for the owner's key (4 s at most); no answer → the env key, else none. */
export function loadMapsKey(): Promise<string> {
  if (mapsKey !== null) return Promise.resolve(mapsKey);
  if (keyAsk) return keyAsk;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  keyAsk = fetch("/api/public/keys", { signal: ctl.signal, credentials: "same-origin", headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? (r.json() as Promise<{ mapsBrowserKey?: unknown }>) : null))
    .then(
      (d) => (typeof d?.mapsBrowserKey === "string" ? d.mapsBrowserKey.trim() : ""),
      () => ""
    )
    .then((k) => {
      clearTimeout(timer);
      mapsKey = k || ENV_MAPS_KEY;
      return mapsKey;
    });
  return keyAsk;
}

/* The few Google Maps classes we use (no @types package: no new npm package). */
export type GLatLng = { lat(): number; lng(): number };
export type GMouseEvent = { latLng: GLatLng | null; domEvent?: Event; stop?: () => void };
export type GListener = { remove(): void };
export type GEvented = { addListener(name: string, fn: (e: GMouseEvent) => void): GListener };
export type GBounds = { extend(p: ZonePoint): GBounds; isEmpty(): boolean };
export type GMap = GEvented & {
  fitBounds(b: GBounds, padding?: number): void;
  setCenter(p: ZonePoint): void;
  panTo(p: ZonePoint): void;
  getCenter(): GLatLng | undefined;
  setZoom(z: number): void;
  getZoom(): number | undefined;
  setOptions(o: object): void;
};
export type GShape = GEvented & { setMap(m: GMap | null): void; setOptions(o: object): void };
export type GMarker = GShape & { getPosition(): GLatLng | null };
/** Places (New): suggestions while typing, then one Place's location and address. */
export type GPlacePrediction = { text: { text: string }; mainText?: { text: string } | null; secondaryText?: { text: string } | null; toPlace(): GPlace };
export type GPlace = { location?: GLatLng | null; formattedAddress?: string | null; fetchFields(o: { fields: string[] }): Promise<unknown> };
export type GPlaces = {
  AutocompleteSessionToken: new () => object;
  AutocompleteSuggestion: { fetchAutocompleteSuggestions(r: object): Promise<{ suggestions: { placePrediction?: GPlacePrediction | null }[] }> };
};
export type GMaps = {
  Map: new (el: HTMLElement, o: object) => GMap;
  Polygon: new (o: object) => GShape;
  Polyline: new (o: object) => GShape;
  Circle: new (o: object) => GShape;
  Marker: new (o: object) => GMarker;
  LatLngBounds: new () => GBounds;
  Point: new (x: number, y: number) => object;
  Size: new (w: number, h: number) => object;
  SymbolPath: { CIRCLE: number };
  places?: GPlaces;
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
/** Use Google now? (the key is known and set, and no failure yet in this visit). */
export const googleUsable = () => Boolean(mapsKey) && !googleFailed && typeof window !== "undefined";
/** Google failed in this visit already (a new map starts on OpenStreetMap at once). */
export const googleHasFailed = () => googleFailed;

/** Load the Maps JS API (with Places) once. Rejects (and marks Google as failed) on a load error or after 10 s. */
export function loadGoogleMaps(): Promise<GMaps> {
  if (!googleUsable()) return Promise.reject(new Error("google_off"));
  // Google calls this for a bad / blocked key (InvalidKeyMapError, RefererNotAllowedMapError, billing…), also
  // when the API was on the page already.
  window.gm_authFailure = () => googleFail();
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (loading) return loading;
  loading = new Promise<GMaps>((resolve, reject) => {
    const fail = (why: string) => {
      loading = null;
      googleFail();
      reject(new Error(why));
    };
    const timer = window.setTimeout(() => fail("google_timeout"), 10000);
    window.__awGoogleMapsReady = () => {
      window.clearTimeout(timer);
      if (window.google?.maps?.Map) resolve(window.google.maps);
      else fail("google_empty");
    };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: mapsKey ?? "", v: "weekly", libraries: "places", callback: "__awGoogleMapsReady" })}`;
    s.async = true;
    s.onerror = () => {
      window.clearTimeout(timer);
      fail("google_script");
    };
    document.head.appendChild(s);
  });
  return loading;
}
