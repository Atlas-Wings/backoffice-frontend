// Transfer products (design/transfer-product, backend-contract.md v1): a private car from A to B, stored in
// the products table with type TRANSFER. Owner v1: one fixed price per car class (no distance mode); the
// deposit, night extra and extras come from Transfer settings. TRANSFER_MOCK serves made-up data until the
// backend ships (same shapes).
import { ApiError, api } from "./api";
import { productsApi, type CategoryOption, type ProductImage } from "./products";

export const TRANSFER_MOCK = false;

export type TransferKind = "AIRPORT" | "CITY_TO_CITY" | "IN_CITY";
export type TransferDirection = "BOTH" | "FROM_AIRPORT" | "TO_AIRPORT";
export type TransferStatus = "DRAFT" | "PUBLISHED";

export const TRANSFER_KINDS: { id: TransferKind; name: string; help: string }[] = [
  { id: "AIRPORT", name: "Airport", help: "Airport ↔ hotel or any place" },
  { id: "CITY_TO_CITY", name: "City to city", help: "e.g. Marrakech → Essaouira" },
  { id: "IN_CITY", name: "Inside a city", help: "Two places in one city" },
];
/** Contract §3 and §5. */
export const TRANSFER_LIMITS = { name: 80, shortDescription: 300, photos: 10, oneWayMax: 100000, minNoticeHours: [0, 720], freeCancellationHours: [1, 168] } as const;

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
  slug?: string | null;
  labelIds: string[];
  destinationIds: string[];
  route: TransferRoute;
  prices: TransferPrice[];
  roundTripOn: boolean;
  nightExtraOn: boolean;
  rules: TransferRules;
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
  vehicleClasses: { id: string; name: string; active: boolean; maxPeople: number | null; maxBags: number | null; imageUrl: string | null }[];
  defaults: {
    serviceHours: { from: string; to: string };
    minNoticeHours: number;
    freeCancellationHours: number | null;
    flightRequired: boolean;
    /** Round trips on in Transfer settings (off = no round trip anywhere). */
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
export const transferLink = (slug: string) => `transfer.atlaswings.ma/?p=${slug}`;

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
    kinds: ["AIRPORT", "CITY_TO_CITY", "IN_CITY"],
    formActive: false,
    airports: [
      { id: "ap-rak", code: "RAK", name: "Marrakech Menara", fee: 0 },
      { id: "ap-cmn", code: "CMN", name: "Casablanca Mohammed V", fee: 5 },
    ],
    areas: ["Marrakech", "Palmeraie", "Agafay", "Ourika", "Essaouira", "Ouarzazate"].map((name) => ({ id: `ar-${name.toLowerCase()}`, name })),
    vehicleClasses: [
      { id: "vc-sedan", name: "Sedan", active: true, maxPeople: 3, maxBags: 3, imageUrl: null },
      { id: "vc-van", name: "Van", active: true, maxPeople: 7, maxBags: 7, imageUrl: null },
      { id: "vc-minibus", name: "Minibus", active: true, maxPeople: 16, maxBags: 16, imageUrl: null },
    ],
    defaults: {
      serviceHours: { from: "00:00", to: "23:59" },
      minNoticeHours: 12,
      freeCancellationHours: 24,
      flightRequired: true,
      roundTrip: true,
      roundTripDiscountPercent: 10,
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
    if (!body.prices.some((p) => p.active && p.oneWay)) reasons.push("prices: turn on at least one car class with a price");
    if (reasons.length) throw new ApiError(400, "cannot_publish", "This transfer is not ready to publish.", { code: "cannot_publish", reasons });
  }
  return { ...body, id: id ?? `tp-${++mockSeq}`, type: "TRANSFER", slug: body.slug || null, images: [], missing: [], warnings: ["transfer_form_off"] };
}

export const transferApi = {
  options: (): Promise<TransferOptions> => (TRANSFER_MOCK ? mockOptions() : api<TransferOptions>(TRANSFER_PATHS.options)),
  get: (id: string): Promise<TransferProduct> => api<TransferProduct>(TRANSFER_PATHS.one(id)),
  /**
   * Save with the photos (shared with day trips: /products/{id}/images). New photos must be there before
   * a publish (the cover is checked), so: an existing transfer gets its photo changes first, then the PUT;
   * a new one is created as a draft, gets its photos, then is published (POST /products/{id}/activate).
   */
  save: async (id: string | null, body: TransferRequest, photos: { files: File[]; removed: string[]; order: string[] | null }, onCreated: (id: string) => void = () => {}, progress: (pct: number) => void = () => {}): Promise<TransferProduct> => {
    if (TRANSFER_MOCK) return mockSave(id, body, photos.files.length + (photos.order?.length ?? 0));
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
    // The order the owner set (the server's ids, then the new ones as uploaded).
    const order = [...(photos.order ?? []), ...added];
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
