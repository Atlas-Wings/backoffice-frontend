// TEMPORARY: the Products API in the browser, with the shapes of Backend's contract v2
// (products-api-contract.md), until the endpoints are live. Only lib/products.ts
// uses it (PRODUCTS_MOCK). The data lives in memory: it resets on a full reload.

import { ApiError } from "./api";
import type { CategoryOption, LinkBrand, PeopleTypeDef, Product, ProductImage, ProductOptionItem, ProductOptions, ProductRequest, ProductRow, TrustSignalDef, VehicleClass } from "./products";

const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
let seq = 100;
const newId = (p: string) => `${p}-${++seq}`;

/** A soft gradient tile in place of a photo. */
const tile = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/></svg>`
  )}`;
const TILES = [tile("#f6d365", "#fda085"), tile("#84fab0", "#8fd3f4"), tile("#a1c4fd", "#c2e9fb"), tile("#fbc2eb", "#a6c1ee"), tile("#d4fc79", "#96e6a1"), tile("#ffecd2", "#fcb69f")];
const images = (list: number[]): ProductImage[] => list.map((t, i) => ({ id: newId("img"), url: TILES[t % TILES.length], contentType: "image/svg+xml", sizeBytes: 900, position: i, main: i === 0 }));
const renumber = (list: ProductImage[]) => list.map((im, i) => ({ ...im, position: i, main: i === 0 }));

// ---------------- categories ----------------
const node = (id: string, name: string, children: CategoryOption[] = [], active = true): CategoryOption => ({
  id,
  parentId: null,
  name,
  active,
  visible: active,
  children: children.map((c) => ({ ...c, parentId: id, visible: c.visible && active })),
});
const CATEGORIES: CategoryOption[] = [
  node("c-transport", "Transport", [node("c-airport", "Airport transfer"), node("c-long", "Long-distance transfer"), node("c-city", "City transfer")]),
  node("c-tours", "Tours", [
    node("c-day", "Day trips", [node("c-ourika", "Ourika valley"), node("c-agafay", "Agafay desert")]),
    node("c-circuits", "Circuits", [node("c-desert", "Desert"), node("c-imperial", "Imperial cities"), node("c-north", "The north (old)", [], false)]),
  ]),
];
function pathOf(id: string): { id: string; name: string }[] {
  const go = (list: CategoryOption[], trail: { id: string; name: string }[]): { id: string; name: string }[] | null => {
    for (const c of list) {
      const here = [...trail, { id: c.id, name: c.name }];
      if (c.id === id) return here;
      const inside = go(c.children, here);
      if (inside) return inside;
    }
    return null;
  };
  return go(CATEGORIES, []) ?? [];
}
const findCategory = (id: string) => {
  let hit: CategoryOption | null = null;
  const go = (l: CategoryOption[]) => l.forEach((c) => (c.id === id ? (hit = c) : go(c.children)));
  go(CATEGORIES);
  return hit as CategoryOption | null;
};

// ---------------- vehicle classes (v2: a list on its own) ----------------
let CLASSES: VehicleClass[] = [
  { id: "vc-comfort", name: "Comfort", description: "Sedan or minivan, air conditioning", displayOrder: 0, active: true, capacity: 3, minCapacity: null },
  { id: "vc-luxury", name: "Luxury", description: "Mercedes E-Class or V-Class", displayOrder: 1, active: true, capacity: 6, minCapacity: null },
  // Min passengers (owner 2026-12-31): the van is offered from 8 people.
  { id: "vc-van", name: "Van", description: "8 to 16 people", displayOrder: 2, active: true, capacity: 16, minCapacity: 8 },
  { id: "vc-4x4", name: "4×4", description: "For desert and mountain roads", displayOrder: 3, active: false },
];

// ---------------- the server lists (/products/options) ----------------
const PEOPLE: PeopleTypeDef[] = [
  { code: "adult", label: "Adult", minAge: 18, maxAge: 99, infant: false },
  { code: "child", label: "Child", minAge: 10, maxAge: 17, infant: false },
  { code: "infant", label: "Infant", minAge: 0, maxAge: 9, infant: true },
];
const TRUST: TrustSignalDef[] = [
  { code: "licensed_driver", label: "Licensed driver" },
  { code: "air_conditioned", label: "Air-conditioned vehicle" },
  { code: "instant_confirmation", label: "Instant confirmation" },
  { code: "local_guide", label: "Local guide" },
  { code: "small_group", label: "Small group" },
  { code: "hotel_pickup", label: "Hotel pickup" },
];

// ---------------- products ----------------
type P3 = [number, number | null];
const people = (on: Record<string, [number, number | null] | false>) =>
  PEOPLE.map((t) => {
    const v = on[t.code];
    return { code: t.code, label: t.label, infant: t.infant, enabled: Boolean(v), minAge: t.minAge, maxAge: t.maxAge, minCount: v ? v[0] : 0, maxCount: v ? v[1] : null };
  });
const option = (name: string, description: string, durationMinutes: number | null, startTimes: string[], prices: Record<string, P3>, extra: Partial<ProductOptionItem> = {}): ProductOptionItem => ({
  id: newId("o"),
  name,
  description,
  durationMinutes,
  startTimes,
  included: [],
  notIncluded: [],
  prices: Object.entries(prices).map(([peopleType, [price, oldPrice]]) => ({ peopleType, price, oldPrice, discountPercent: discount(price, oldPrice) })),
  ...extra,
});
const discount = (price: number, old: number | null) => (old != null && old > price ? Math.round((1 - price / old) * 100) : null);
const priceFrom = (opts: ProductOptionItem[]) => {
  const adult = opts.flatMap((o) => o.prices.filter((p) => p.peopleType === "adult").map((p) => p.price));
  const any = opts.flatMap((o) => o.prices.map((p) => p.price));
  const list = adult.length ? adult : any;
  return list.length ? Math.min(...list) : null;
};
const EMPTY_KNOW = { whatToBring: [], notAllowed: [], accessibility: [], additionalInfo: [] };

function make(id: string, name: string, overview: string, categoryId: string, options: ProductOptionItem[], requestCount: number, active: boolean, imgs: number[], extra: Partial<Product> = {}): Product {
  const base: Product = {
    id,
    name,
    overview,
    description: null,
    categoryId,
    categoryPath: pathOf(categoryId),
    highlights: [],
    included: [],
    notIncluded: [],
    needToKnow: EMPTY_KNOW,
    trustSignals: ["licensed_driver", "air_conditioned"],
    peopleTypes: people({ adult: [1, 10], child: [0, 9], infant: false }),
    options,
    freeCancellationHours: 24,
    pickup: { available: true, note: null },
    capacity: { minPeople: 1, maxPeople: 16, seatsPerDay: 30 },
    payment: { depositType: "none", depositValue: null, allowFullPayment: true },
    extras: [],
    images: images(imgs),
    optionCount: options.length,
    priceFrom: priceFrom(options),
    currency: "EUR",
    requestCount,
    canDelete: requestCount === 0,
    active,
    createdAt: "2026-11-02T10:00:00Z",
    updatedAt: "2026-12-01T10:00:00Z",
    updatedBy: { id: "u-owner", displayName: "Owner" },
  };
  const p = { ...base, ...extra };
  return { ...p, optionCount: p.options.length, priceFrom: priceFrom(p.options) };
}

let PRODUCTS: Product[] = [
  make("p-rak", "Private airport transfer — Marrakech Menara (RAK) to your hotel or riad", "Meet and greet in the arrivals hall, flight tracking.", "c-airport", [option("Private car", "Up to 3 people", 30, ["00:00", "06:00", "12:00", "18:00"], { adult: [25, null], child: [0, null] })], 642, true, [0, 2]),
  make("p-ess", "Marrakech to Essaouira — private transfer", "Door to door, about 2 h 45 min.", "c-long", [option("Private car", "Up to 3 people", 165, ["08:00", "14:00"], { adult: [90, null], child: [45, null] })], 118, true, [1]),
  make(
    "p-ourika",
    "Ourika valley day trip",
    "Waterfalls, a Berber village and lunch by the river, one day from Marrakech.",
    "c-ourika",
    [
      option("Guided group tour + lunch", "Small group (up to 15), shared vehicle, lunch in a Berber house.", 480, ["08:00", "09:30", "14:00"], { adult: [20, 24], child: [10, null], infant: [0, null] }, {
        tier: "MOST_POPULAR",
        // Its own minimum notice (overrides the general 24 h).
        minNoticeHours: 2,
        // design/multiple-guides: the made-up guides of the SPEC (an unnamed local guide, Salma, Youssef).
        guides: [
          { id: "g-local", active: true, name: null, type: "local", languages: ["en"], otherLanguage: null, included: false, price: 25, extra: null },
          { id: "g-salma", active: true, name: "Salma", type: "certified", languages: ["en", "fr", "es", "ar"], otherLanguage: null, included: false, price: 40, extra: null },
          { id: "g-youssef", active: true, name: "Youssef", type: "local", languages: ["fr", "ar"], otherLanguage: null, included: false, price: 55, extra: "Teaches you how to cook a tagine" },
        ],
        included: ["Lunch in a Berber house", "English or French guide"],
        notIncluded: ["Private vehicle", "Drinks at lunch"],
      }),
      option("Guided private tour + lunch", "Your own car and guide, at your pace.", 480, ["08:00"], { adult: [45, 55], child: [25, null], infant: [0, null] }, { tier: "PREMIUM", included: ["Private vehicle", "Lunch in a Berber house"], guide: { provided: true, type: "driver", languages: ["en", "fr"], otherLanguage: null, included: true, price: null } }),
    ],
    214,
    true,
    [2, 1, 4, 0],
    {
      description:
        "We pick you up at your hotel or riad at 08:00 and drive to the Ourika valley (about 1 hour). On the way we stop at a Berber village and an argan cooperative. Then a short walk to the waterfalls, lunch by the river, and back to Marrakech at about 17:00.",
      highlights: ["See the Setti Fatma waterfalls", "Visit a traditional Berber house", "Lunch by the river in the Atlas mountains", "Stop at an argan oil cooperative"],
      included: ["Pickup and drop-off at your hotel", "Air-conditioned vehicle", "Local guide in the village"],
      notIncluded: ["Drinks", "Tips"],
      needToKnow: {
        whatToBring: ["Comfortable shoes", "Sun hat", "Cash for tips"],
        notAllowed: ["Pets", "Drones"],
        accessibility: ["Not wheelchair accessible", "Infants sit on a lap"],
        additionalInfo: ["Hotel pickup is 30 minutes before the start time"],
      },
      peopleTypes: people({ adult: [1, 10], child: [0, 9], infant: [0, 4] }),
      pickup: { available: true, note: "Hotels and riads in Marrakech. Medina riads: pickup at the nearest gate." },
      capacity: { minPeople: 1, maxPeople: 15, seatsPerDay: 30 },
    }
  ),
  make("p-merzouga", "3-day desert tour to Merzouga", "Camel ride, one night in a desert camp.", "c-desert", [option("Shared camp", "", 4320, ["07:00"], { adult: [390, null], child: [250, null] })], 87, true, [3]),
  make("p-agafay", "Agafay desert sunset and dinner", "Quad, camel and dinner under the stars.", "c-agafay", [option("Sunset + dinner", "", 300, ["15:00"], { adult: [75, 90], child: [40, null] })], 0, true, [4]),
  make("p-imperial", "Imperial cities — 5 days", "Fes, Meknes, Rabat and Marrakech.", "c-imperial", [option("Comfort hotels", "", 7200, ["08:00"], { adult: [620, null], child: [400, null] })], 12, false, [5]),
  make("p-city", "City transfer inside Marrakech", "Hotel, riad, restaurant or station.", "c-city", [option("Private car", "", 30, ["08:00"], { adult: [12, null] })], 0, false, []),
];
{
  // Ourika: a guide, a lunch with a price per people type, a camel ride.
  const o = PRODUCTS.find((p) => p.id === "p-ourika")!;
  o.extras = [
    { id: "x-guide", name: "Private guide", type: "other", pricing: "perGroup", price: 30 },
    { id: "x-lunch", name: null, type: "food_drinks", item: "lunch", pricing: "perPerson", price: 12 },
    { id: "x-camel", name: "Camel ride", type: "other", pricing: "perPerson", price: 15 },
  ];
}

/** The old price that goes with the "from" price (the cheapest adult price), if any. */
const oldOfFrom = (p: Product) => {
  const all = p.options.flatMap((o) => o.prices.filter((x) => x.peopleType === "adult"));
  const best = all.sort((a, b) => a.price - b.price)[0];
  return best?.oldPrice ?? null;
};
const row = (p: Product): ProductRow => ({
  id: p.id,
  // The car rides show as transfers in the list (the Type column).
  type: p.id === "p-ess" || p.id === "p-city" || p.id === "p-rak" ? "TRANSFER" : "DAY_TRIP",
  name: p.name,
  overview: p.overview,
  categoryId: p.categoryId,
  categoryPath: pathOf(p.categoryId).map((c) => c.name),
  mainImageUrl: p.images[0]?.url ?? null,
  optionCount: p.options.length,
  priceFrom: p.priceFrom,
  priceFromOldPrice: oldOfFrom(p),
  seatsPerDay: p.capacity.seatsPerDay,
  pickupAvailable: p.pickup.available,
  currency: "EUR",
  requestCount: p.requestCount,
  active: p.active,
  updatedAt: p.updatedAt,
});
const notFound = () => new ApiError(404, "product_not_found", "This product does not exist.");
const find = (id: string) => {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) throw notFound();
  return p;
};
const put = (p: Product) => {
  PRODUCTS = PRODUCTS.some((x) => x.id === p.id) ? PRODUCTS.map((x) => (x.id === p.id ? p : x)) : [...PRODUCTS, p];
  return clone(p);
};

// ---------------- calls ----------------
/** Two active brands (and one off), so the brand picker shows. */
export async function brands(): Promise<LinkBrand[]> {
  await wait(250);
  return [
    { id: "b-1", publicId: "brand_k3m9x2pq", name: "Daytrip", websiteUrl: "https://daytrip.ma", active: true },
    { id: "b-2", publicId: "brand_7hd2wq4n", name: "Atlas Wings", websiteUrl: "https://atlaswings.ma", active: true },
    { id: "b-3", publicId: "brand_old00001", name: "Old brand", websiteUrl: "https://old.example.com", active: false },
  ];
}

export async function options(): Promise<ProductOptions> {
  await wait(250);
  return clone({ categories: CATEGORIES, peopleTypes: PEOPLE, trustSignals: TRUST, freeCancellationHours: [24, 48, 72], infantsCountTowardMax: true, currency: "EUR" as const, timeSlots: { firstSlot: "08:00", lastSlot: "20:00", slotStepMinutes: 15 }, minNoticeHours: 24 });
}
export async function list(year: number): Promise<ProductRow[]> {
  await wait();
  // Made-up requests per month (from the total), months after today = 0.
  const now = new Date();
  const last = year === now.getUTCFullYear() ? now.getUTCMonth() : year < now.getUTCFullYear() ? 11 : -1;
  const shape = [5, 6, 8, 9, 10, 8, 7, 8, 10, 11, 9, 9];
  return PRODUCTS.map((p) => ({ ...row(p), requestsPerMonth: shape.map((w, m) => (m <= last ? Math.round((p.requestCount * w) / 100) : 0)) }));
}
export async function get(id: string): Promise<Product> {
  await wait();
  return clone(find(id));
}
/** The server's checks that the page can't see (to try the red reasons). */
function serverCheck(body: ProductRequest, id: string | null) {
  const reasons: string[] = [];
  const c = findCategory(body.categoryId);
  if (!c) reasons.push("categoryId: not found");
  else if (!c.visible && PRODUCTS.find((p) => p.id === id)?.categoryId !== c.id) reasons.push("categoryId: this category is off");
  if (PRODUCTS.some((p) => p.id !== id && p.name.trim().toLowerCase() === body.name.trim().toLowerCase())) reasons.push("name: another product has this name");
  if (reasons.length) throw new ApiError(400, "invalid_product", "Check the fields in red.", { error: "invalid_product", reasons });
}
export async function save(id: string | null, body: ProductRequest): Promise<Product> {
  await wait(600);
  serverCheck(body, id);
  const old = id ? find(id) : null;
  const options = body.options.map((o) => ({
    ...o,
    id: o.id ?? newId("o"),
    startTimes: [...o.startTimes].sort(),
    prices: o.prices.map((x) => ({ ...x, discountPercent: discount(x.price, x.oldPrice) })),
    // Several guides: a new guide gets an id, active left out = true (as the server).
    ...(o.guides ? { guides: o.guides.map((g) => ({ ...g, id: g.id ?? newId("g"), active: g.active !== false })) } : {}),
  }));
  const peopleTypes = PEOPLE.map((t) => {
    const v = body.peopleTypes.find((x) => x.code === t.code);
    return { code: t.code, label: t.label, infant: t.infant, enabled: v?.enabled ?? false, minAge: v?.minAge ?? t.minAge, maxAge: v?.maxAge ?? t.maxAge, minCount: v?.minCount ?? 0, maxCount: v?.maxCount ?? null };
  });
  return put({
    ...clone(body),
    peopleTypes,
    options,
    pickup: { available: body.pickup.available, note: body.pickup.available ? body.pickup.note : null },
    payment: body.payment ?? old?.payment ?? { depositType: "none", depositValue: null, allowFullPayment: true },
    extras: body.extras.map((x) => ({ ...x, id: x.id ?? newId("x") })),
    id: old?.id ?? newId("p"),
    categoryPath: pathOf(body.categoryId),
    images: old?.images ?? [],
    optionCount: options.length,
    priceFrom: priceFrom(options),
    currency: "EUR",
    requestCount: old?.requestCount ?? 0,
    canDelete: (old?.requestCount ?? 0) === 0,
    active: body.active ?? old?.active ?? true,
    createdAt: old?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: { id: "u-owner", displayName: "Owner" },
  });
}
export async function remove(id: string): Promise<void> {
  await wait();
  if (find(id).requestCount > 0) throw new ApiError(409, "product_has_requests", "It has requests. Turn it off instead.");
  PRODUCTS = PRODUCTS.filter((x) => x.id !== id);
}
export async function setActive(id: string, on: boolean): Promise<Product> {
  await wait(300);
  return put({ ...find(id), active: on });
}
export async function upload(productId: string, file: File, progress: (pct: number) => void): Promise<ProductImage> {
  const p = find(productId);
  if (p.images.length >= 20) throw new ApiError(409, "too_many_images", "20 images at most");
  for (const pct of [12, 34, 62, 88, 100]) {
    await wait(260);
    progress(pct);
  }
  const im: ProductImage = { id: newId("img"), url: URL.createObjectURL(file), contentType: file.type, sizeBytes: file.size, position: p.images.length, main: p.images.length === 0 };
  put({ ...find(productId), images: [...find(productId).images, im] });
  return clone(im);
}
export async function orderImages(productId: string, ids: string[]): Promise<ProductImage[]> {
  await wait(250);
  const p = find(productId);
  const next = renumber(ids.map((id) => p.images.find((i) => i.id === id)!).filter(Boolean));
  put({ ...p, images: next });
  return clone(next);
}
export async function removeImage(productId: string, imageId: string): Promise<void> {
  await wait(250);
  const p = find(productId);
  put({ ...p, images: renumber(p.images.filter((i) => i.id !== imageId)) });
}
export async function classes(): Promise<VehicleClass[]> {
  await wait();
  return clone([...CLASSES].sort((a, b) => a.displayOrder - b.displayOrder));
}
export async function saveClass(id: string | null, body: { name: string; description: string | null; capacity?: number | null; minCapacity?: number | null }): Promise<VehicleClass> {
  await wait();
  // The server's checks (min-passengers API.md): the minimum is 1..max; the max can't go under a stored minimum.
  const was = CLASSES.find((c) => c.id === id);
  const cap = body.capacity !== undefined ? body.capacity : (was?.capacity ?? null);
  const min = body.minCapacity !== undefined ? body.minCapacity : (was?.minCapacity ?? null);
  if (min != null && cap != null && (min < 1 || min > cap))
    throw new ApiError(400, "validation_error", "Check the fields in red.", { error: "validation_error", reasons: body.minCapacity !== undefined ? [`minCapacity: 1 to the max passengers (${cap})`] : [`capacity: not under the min passengers (${min})`] });
  if (CLASSES.some((c) => c.id !== id && c.name.trim().toLowerCase() === body.name.trim().toLowerCase()))
    throw new ApiError(409, "vehicle_class_name_taken", "A vehicle class with this name already exists.");
  const made = id ? null : newId("vc");
  CLASSES = id ? CLASSES.map((c) => (c.id === id ? { ...c, ...body } : c)) : [...CLASSES, { id: made!, ...body, displayOrder: CLASSES.length, active: true }];
  return clone(CLASSES.find((c) => c.id === (id ?? made))!);
}
export async function setClassActive(id: string, on: boolean): Promise<VehicleClass> {
  await wait(300);
  CLASSES = CLASSES.map((c) => (c.id === id ? { ...c, active: on } : c));
  return clone(CLASSES.find((c) => c.id === id)!);
}
export async function orderClasses(ids: string[]): Promise<VehicleClass[]> {
  await wait(200);
  CLASSES = CLASSES.map((c) => ({ ...c, displayOrder: ids.indexOf(c.id) }));
  return classes();
}
