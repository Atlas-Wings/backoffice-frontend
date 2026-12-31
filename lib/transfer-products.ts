// Transfer products (design/transfer-product, backend-contract.md v1): a private car from A to B, stored in
// the products table with type TRANSFER. Owner v1: one fixed price per car class (no distance mode); the
// deposit, night extra and extras come from Transfer settings. TRANSFER_MOCK serves made-up data until the
// backend ships (same shapes).
import { ApiError, api } from "./api";
import { productsApi, type CategoryOption, type ProductImage } from "./products";
import type { TransferZones } from "./transfer-zones";

export const TRANSFER_MOCK = false;

/** IN_CITY = "City" (one city). GOLF: hotel ↔ golf course (owner: a 4th kind, with rings). */
export type TransferKind = "AIRPORT" | "CITY_TO_CITY" | "IN_CITY" | "GOLF";
export type TransferDirection = "BOTH" | "FROM_AIRPORT" | "TO_AIRPORT";
export type TransferStatus = "DRAFT" | "PUBLISHED";

export const TRANSFER_KINDS: { id: TransferKind; name: string; help: string }[] = [
  { id: "AIRPORT", name: "Airport", help: "Airport ↔ hotel or any place" },
  { id: "CITY_TO_CITY", name: "City to city", help: "e.g. Marrakech → Essaouira" },
  { id: "IN_CITY", name: "Inside a city", help: "Two places in one city" },
  { id: "GOLF", name: "Golf", help: "Hotel ↔ golf course, with golf bags" },
];
/** Contract §3 and §5. */
export const TRANSFER_LIMITS = { name: 80, shortDescription: 300, infoBox: 1000, photos: 10, oneWayMax: 100000, minNoticeHours: [0, 720], freeCancellationHours: [1, 168] } as const;

export type TransferRoute = {
  airportId?: string | null;
  direction?: TransferDirection;
  /** AIRPORT: the cities served (1+). */
  areaIds?: string[];
  fromAreaId?: string | null;
  toAreaId?: string | null;
  /** CITY_TO_CITY (owner question 4, proposal): both ways, default on. */
  bothWays?: boolean;
  areaId?: string | null;
  /** GOLF: the product's own golf course (Transfer settings); fromAreaId = the hotel's city, bothWays. */
  golfCourseId?: string | null;
};
export type TransferPrice = { vehicleClassId: string; active: boolean; oneWay: number | null; roundTrip: number | null };
/** null = "Same as settings" (follows later changes). */
export type TransferRules = {
  serviceHours: { from: string; to: string } | null;
  minNoticeHours: number | null;
  /** {hours: null} = no free cancellation. */
  freeCancellation: { hours: number | null } | null;
  flightRequired: boolean;
};

/** POST / PUT body. */
export type TransferRequest = {
  status: TransferStatus;
  name: string;
  kind: TransferKind;
  categoryId: string | null;
  shortDescription: string;
  /** A short message at the top of the transfer form (Backend: 1000 characters, blank = null). */
  infoBox?: string | null;
  slug?: string | null;
  labelIds: string[];
  destinationIds: string[];
  route: TransferRoute;
  /** Where the car goes and the price for each zone (zones-contract.md): drawn zones or rings, by kind. */
  zones?: TransferZones | null;
  /** GOLF only (contract draft 2): one price in EUR for the whole golf trip (there and back). Others: null. */
  fixedPrice?: number | null;
  /** GOLF: [] (one fixed price). */
  prices: TransferPrice[];
  roundTripOn: boolean;
  nightExtraOn: boolean;
  rules: TransferRules;
  /** Owner (30 Dec): false = the transfer form hides the cover photo (it stays saved for the websites). Missing = true. */
  showPhotoOnForm?: boolean;
};
/** GET / POST / PUT response (Backend a8c7721). */
export type TransferProduct = Omit<TransferRequest, "labelIds" | "destinationIds"> & {
  id: string;
  type: "TRANSFER";
  slug: string | null;
  labels?: { id: string }[];
  destinations?: { id: string }[];
  images: Pick<ProductImage, "id" | "url" | "position">[];
  /**
   * Field paths whose value was removed from Transfer settings, or whose car class is off:
   * "route.airportId", "route.areaIds[1]", "prices[0].vehicleClassId". Publishing is refused.
   */
  missing?: string[];
  warnings?: string[];
  createdAt?: string | null;
  updatedAt?: string | null;
};

/** GET /transfer-products/options (contract §4): Managers can't read /config. */
export type TransferOptions = {
  kinds: TransferKind[];
  directions?: TransferDirection[];
  formActive: boolean;
  airports: { id: string; code: string; name: string; fee: number }[];
  areas: { id: string; name: string }[];
  /** GOLF: the golf courses of Transfer settings. */
  golfCourses?: { id: string; name: string }[];
  vehicleClasses: { id: string; name: string; active: boolean; maxPeople: number | null; /** Min passengers (owner 2026-12-31), information only; null / left out = none. */ minCapacity?: number | null; maxBags: number | null; imageUrl: string | null }[];
  defaults: {
    serviceHours: { from: string; to: string };
    minNoticeHours: number;
    freeCancellationHours: number | null;
    flightRequired: boolean;
    /** Always true and 0 now (server 4de479d: the round trip belongs to each product); kept for old tabs. */
    roundTrip: boolean;
    roundTripDiscountPercent: number;
    roundingStep: number;
    night: { enabled: boolean; from: string; to: string; type: "percent" | "fixed"; value: number };
    extras: { name: string; price: number }[];
  };
  categories: CategoryOption[];
};

export const TRANSFER_PATHS = {
  options: "/transfer-products/options",
  create: "/transfer-products",
  one: (id: string) => `/transfer-products/${encodeURIComponent(id)}`,
  activate: (id: string) => `/products/${encodeURIComponent(id)}/activate`,
  deactivate: (id: string) => `/products/${encodeURIComponent(id)}/deactivate`,
};
/** The transfer page of a saved transfer (the day-trip editor answers 409 wrong_product_type). */
export const transferHref = (id: string) => `/products/transfer/${encodeURIComponent(id)}`;
/** The Transfer form (owner, live bug: the form needs the brand, else 400 brand_required). NEXT_PUBLIC_TRANSFER_FORM_URL overrides it. */
export const TRANSFER_FORM_URL = (process.env.NEXT_PUBLIC_TRANSFER_FORM_URL || "https://transfer.atlaswings.ma").replace(/\/+$/, "");
/** "https://transfer.atlaswings.ma/?p=<slug>&aw_brand=<brand publicId>". */
export const transferLink = (slug: string, brandPublicId: string) => `${TRANSFER_FORM_URL}/?${new URLSearchParams({ p: slug, aw_brand: brandPublicId })}`;

/** one way × 2 − the round-trip discount, rounded with the settings step (contract §3 "prices"). */
export function autoRoundTrip(oneWay: number, discountPercent: number, step: number): number {
  const raw = oneWay * 2 * (1 - discountPercent / 100);
  const s = step > 0 ? step : 0.01;
  return Math.round(Math.round(raw / s) * s * 100) / 100;
}

// ---------------- mock ----------------
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
async function mockOptions(): Promise<TransferOptions> {
  await wait();
  const categories = await productsApi.options().then((o) => o.categories, () => []);
  return {
    kinds: ["AIRPORT", "CITY_TO_CITY", "IN_CITY", "GOLF"],
    formActive: false,
    airports: [
      { id: "ap-rak", code: "RAK", name: "Marrakech Menara", fee: 0 },
      { id: "ap-cmn", code: "CMN", name: "Casablanca Mohammed V", fee: 5 },
    ],
    areas: ["Marrakech", "Palmeraie", "Agafay", "Ourika", "Essaouira", "Ouarzazate"].map((name) => ({ id: `ar-${name.toLowerCase()}`, name })),
    golfCourses: [
      { id: "gc-royal", name: "Royal Golf Marrakech" },
      { id: "gc-amelkis", name: "Amelkis Golf Club" },
    ],
    vehicleClasses: [
      { id: "vc-sedan", name: "Sedan", active: true, maxPeople: 3, maxBags: 3, imageUrl: null },
      { id: "vc-van", name: "Van", active: true, maxPeople: 7, maxBags: 7, imageUrl: null },
      { id: "vc-minibus", name: "Minibus", active: true, maxPeople: 16, minCapacity: 8, maxBags: 16, imageUrl: null },
    ],
    defaults: {
      serviceHours: { from: "00:00", to: "23:59" },
      minNoticeHours: 12,
      freeCancellationHours: 24,
      flightRequired: true,
      roundTrip: true,
      roundTripDiscountPercent: 0,
      roundingStep: 1,
      night: { enabled: true, from: "22:00", to: "06:00", type: "percent", value: 20 },
      extras: [
        { name: "Child seat", price: 5 },
        { name: "Name sign", price: 0 },
        { name: "Extra stop", price: 10 },
      ],
    },
    categories,
  };
}
let mockSeq = 0;
async function mockSave(id: string | null, body: TransferRequest, images: number): Promise<TransferProduct> {
  await wait(500);
  // The publish checks the page can't see (contract §5), so the red reasons can be tried.
  if (body.status === "PUBLISHED") {
    const reasons: string[] = [];
    if (!images) reasons.push("images: add a cover photo");
    if (body.kind !== "GOLF" && !body.prices.some((p) => p.active && p.oneWay)) reasons.push("prices: turn on at least one car class with a price");
    if (reasons.length) throw new ApiError(400, "cannot_publish", "This transfer is not ready to publish.", { code: "cannot_publish", reasons });
  }
  if (body.status === "PUBLISHED" && body.kind === "GOLF" && !body.fixedPrice)
    throw new ApiError(400, "cannot_publish", "This transfer is not ready to publish.", { code: "cannot_publish", reasons: ["fixedPrice: set the golf price"] });
  // The server gives every zone and ring an id, and keeps it on later saves.
  const z = body.zones;
  const zones: TransferZones | null =
    z?.mode === "drawn" ? { ...z, polygons: z.polygons.map((x) => ({ ...x, id: x.id ?? `zn-${++mockSeq}` })) } : z?.mode === "radius" ? { ...z, rings: z.rings.map((x) => ({ ...x, id: x.id ?? `rg-${++mockSeq}` })) } : null;
  const golf = body.kind === "GOLF";
  const out: TransferProduct = { ...body, showPhotoOnForm: body.showPhotoOnForm ?? true, zones, fixedPrice: golf ? body.fixedPrice ?? null : null, prices: golf ? [] : body.prices, id: id ?? `tp-${++mockSeq}`, type: "TRANSFER", slug: body.slug || null, images: mockImages(images), missing: [], warnings: ["transfer_form_off"] };
  mockStore.set(out.id, out);
  return out;
}
const mockStore = new Map<string, TransferProduct>();
/** Made-up saved transfers (zones): /products/transfer/tp-demo-airport, tp-demo-city, tp-demo-golf. */
const MOCK_DEMOS: Record<string, () => TransferProduct> = {
  // The contract's examples (zones-contract.md §2a / §2b).
  "tp-demo-airport": () => ({
    ...mockBase("tp-demo-airport", "Marrakech Airport ↔ Hotel", "AIRPORT"),
    // Active (public); the other demos are switched off.
    status: "PUBLISHED",
    route: { airportId: "ap-rak", direction: "BOTH", areaIds: ["ar-marrakech", "ar-palmeraie"] },
    zones: {
      mode: "drawn",
      polygons: [
        { id: "zn-medina", name: "Medina and Gueliz", price: 0, points: [ { lat: 31.64, lng: -8.02 }, { lat: 31.64, lng: -7.97 }, { lat: 31.6, lng: -7.97 }, { lat: 31.6, lng: -8.02 } ] },
        { id: "zn-palmeraie", name: "Palmeraie", price: 15, points: [ { lat: 31.68, lng: -7.99 }, { lat: 31.68, lng: -7.93 }, { lat: 31.65, lng: -7.93 } ] },
      ],
    },
  }),
  "tp-demo-city": () => ({
    ...mockBase("tp-demo-city", "Marrakech → Essaouira", "CITY_TO_CITY"),
    route: { fromAreaId: "ar-marrakech", toAreaId: "ar-essaouira", bothWays: true },
    zones: { mode: "radius", center: { lat: 31.6295, lng: -7.9811, label: "Jemaa el-Fna" }, rings: [ { id: "rg-1", radiusKm: 5, price: 0 }, { id: "rg-2", radiusKm: 15, price: 10 }, { id: "rg-3", radiusKm: 30, price: 25 } ] },
  }),
  "tp-demo-golf": () => ({
    ...mockBase("tp-demo-golf", "Golf day at Royal Golf", "GOLF"),
    route: { fromAreaId: "ar-marrakech", golfCourseId: "gc-royal", bothWays: true },
    fixedPrice: 120,
    prices: [],
    zones: { mode: "radius", center: { lat: 31.6295, lng: -7.9811, label: "Jemaa el-Fna" }, rings: [ { id: "rg-4", radiusKm: 20, price: null } ] },
  }),
};
function mockBase(id: string, name: string, kind: TransferKind): TransferProduct {
  return {
    id,
    type: "TRANSFER",
    status: "DRAFT",
    name,
    kind,
    categoryId: "c-transport",
    shortDescription: "Private car with a driver. Fixed price, no meter.",
    slug: null,
    route: {},
    prices: [
      { vehicleClassId: "vc-sedan", active: true, oneWay: 25, roundTrip: null },
      { vehicleClassId: "vc-van", active: true, oneWay: 40, roundTrip: null },
    ],
    roundTripOn: true,
    nightExtraOn: true,
    rules: { serviceHours: null, minNoticeHours: null, freeCancellation: null, flightRequired: true },
    showPhotoOnForm: true,
    images: mockImages(1),
    missing: [],
  };
}
/** Made-up photos (a plain tile), so a saved mock transfer keeps its cover. */
function mockImages(n: number): TransferProduct["images"] {
  const url = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#9ec5e8"/></svg>')}`;
  return Array.from({ length: n }, (_, i) => ({ id: `im-${++mockSeq}`, url, position: i }));
}
async function mockGet(id: string): Promise<TransferProduct> {
  await wait();
  const p = mockStore.get(id) ?? MOCK_DEMOS[id]?.();
  if (!p) throw new ApiError(404, "not_found", "This transfer does not exist.", { code: "not_found" });
  return p;
}

export const transferApi = {
  options: (): Promise<TransferOptions> => (TRANSFER_MOCK ? mockOptions() : api<TransferOptions>(TRANSFER_PATHS.options)),
  get: (id: string): Promise<TransferProduct> => (TRANSFER_MOCK ? mockGet(id) : api<TransferProduct>(TRANSFER_PATHS.one(id))),
  /**
   * Save with the photos (shared with day trips: /products/{id}/images). New photos must be there before
   * a publish (the cover is checked), so: an existing transfer gets its photo changes first, then the PUT;
   * a new one is created as a draft, gets its photos, then is published (POST /products/{id}/activate).
   */
  save: async (id: string | null, body: TransferRequest, photos: { files: File[]; removed: string[]; order: string[] | null; /** The full order: a server id, or null = the next new file (so a new cover stays first). */ slots?: (string | null)[] }, onCreated: (id: string) => void = () => {}, progress: (pct: number) => void = () => {}): Promise<TransferProduct> => {
    if (TRANSFER_MOCK) {
      // Mock: a photo named "fail…" is refused, like a real upload error: a new transfer is created switched off first.
      if (photos.files.some((f) => f.name.toLowerCase().startsWith("fail"))) {
        if (!id) onCreated((await mockSave(null, { ...body, status: "DRAFT" }, 0)).id);
        throw new ApiError(413, "file_too_large", "The photo is too large (5 MB at most).");
      }
      return mockSave(id, body, photos.slots?.length ?? photos.files.length + (photos.order?.length ?? 0));
    }
    const publishLater = !id && body.status === "PUBLISHED";
    let pid = id;
    if (!pid) {
      pid = (await api<TransferProduct>(TRANSFER_PATHS.create, { method: "POST", body: { ...body, status: "DRAFT" } })).id;
      // Known at once: if a photo upload fails next, the next save updates this transfer (no second one).
      onCreated(pid);
    }
    for (const imageId of photos.removed) await productsApi.removeImage(pid, imageId);
    const added: string[] = [];
    for (const f of photos.files) added.push((await productsApi.upload(pid, f, progress)).id);
    // The order the owner set: the slots (new files where they were put), else the server's ids then the new ones.
    let n = 0;
    const order = photos.slots ? photos.slots.map((x) => x ?? added[n++]).filter((x): x is string => Boolean(x)) : [...(photos.order ?? []), ...added];
    if (order.length > 1 && (added.length || photos.order)) await productsApi.orderImages(pid, order);
    if (id || !publishLater) return api<TransferProduct>(TRANSFER_PATHS.one(pid), { method: "PUT", body });
    await api(TRANSFER_PATHS.activate(pid), { method: "POST" });
    return api<TransferProduct>(TRANSFER_PATHS.one(pid));
  },
};

/** 400 reasons ("route: …", "prices[0].oneWay: …") → the page's field keys. */
export function transferReasonKey(reason: string, prices: { vehicleClassId: string }[]): string {
  const path = reason.split(":")[0].trim();
  const m = /^prices\[(\d+)\]/.exec(path);
  if (m) {
    const row = prices[Number(m[1])];
    return row ? `price:${row.vehicleClassId}` : "vehicles";
  }
  if (path === "prices") return "vehicles";
  if (path === "fixedPrice") return "fixedPrice";
  // zones.polygons[i].name… : the editor finds the row (zoneReasonKey).
  if (path.startsWith("zones")) return path;
  if (path === "images") return "photos";
  if (path.startsWith("route")) return "route";
  if (path === "name") return "name";
  if (path === "categoryId") return "category";
  if (path === "shortDescription") return "short";
  if (path === "rules.serviceHours") return "hours";
  if (path === "rules.minNoticeHours") return "minNotice";
  if (path.startsWith("rules.freeCancellation")) return "freeCancel";
  if (path === "slug") return "name";
  return "page";
}
