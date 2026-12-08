// The product page's draft (what the controls hold), what changed, the rules checked
// before saving (design/products/v2, Backend's contract v2), and the server's 400
// reasons mapped to the page's fields.

import { ApiError } from "@/lib/api";
import {
  DESCRIPTION_MAX,
  DURATION_MAX,
  HIGHLIGHTS_MAX,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  KNOW_MAX,
  LIST_MAX,
  NAME_MAX,
  OPTION_DESCRIPTION_MAX,
  OPTION_NAME_MAX,
  OPTIONS_MAX,
  OVERVIEW_MAX,
  PICKUP_NOTE_MAX,
  type ExtraPricing,
  type ExtraType,
  type NeedToKnow,
  type PeopleTypeDef,
  type Product,
  type ProductImage,
  type ProductOptions,
  type ProductRequest,
} from "@/lib/products";

let keySeq = 0;
export const newKey = () => `k${++keySeq}`;
/** A new option gets its own id now (the contract allows a client UUID). */
export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Date.now()}-${++keySeq}`);

/** An image on the server, or a file going up / refused (those are not saved). */
export type ImageItem = { key: string; id: string | null; url: string; state: "ok" | "uploading" | "bad"; pct?: number; fileName?: string; error?: string };
export type TextItem = { key: string; text: string };
export type PriceCell = { price: string; old: string };
export type OptionRow = {
  key: string;
  id: string | null;
  name: string;
  description: string;
  hours: string;
  minutes: string;
  startTimes: string[];
  included: TextItem[];
  notIncluded: TextItem[];
  /** By people type code. */
  prices: Record<string, PriceCell>;
};
export type PeopleCell = { enabled: boolean; minAge: string; maxAge: string; minCount: string; maxCount: string };
export type ExtraRow = { key: string; id: string | null; name: string; type: ExtraType; pricing: ExtraPricing; price: string; byType: Record<string, string> };
export type KnowKey = keyof NeedToKnow;

export type Draft = {
  name: string;
  categoryId: string;
  overview: string;
  description: string;
  images: ImageItem[];
  highlights: TextItem[];
  options: OptionRow[];
  /** By people type code (every type of the server list). */
  people: Record<string, PeopleCell>;
  included: TextItem[];
  notIncluded: TextItem[];
  know: Record<KnowKey, TextItem[]>;
  /** The trust signal codes that are ON. */
  trust: string[];
  cancelOn: boolean;
  cancelHours: string;
  pickupOn: boolean;
  pickupNote: string;
  minPeople: string;
  maxPeople: string;
  seatsPerDay: string;
  extras: ExtraRow[];
};

export const KNOW: { key: KnowKey; label: string; placeholder: string }[] = [
  { key: "whatToBring", label: "What to bring", placeholder: "Add, e.g. Water bottle" },
  { key: "notAllowed", label: "What's not allowed", placeholder: "Add, e.g. Alcohol" },
  { key: "accessibility", label: "Accessibility", placeholder: "Add, e.g. Stroller friendly" },
  { key: "additionalInfo", label: "Additional information", placeholder: "Add a line" },
];

export const SECTIONS = [
  // Owner: Info and Images are one item (one block, Info card then Images card).
  { id: "info", label: "Info and images" },
  { id: "highlights", label: "Highlights" },
  { id: "people", label: "People types" },
  { id: "included", label: "Included / Not included" },
  { id: "know", label: "Need to know" },
  { id: "trust", label: "Trust signals" },
  { id: "cancel", label: "Cancellation and pickup" },
  { id: "capacity", label: "Capacity" },
  { id: "deposit", label: "Deposit" },
  { id: "extras", label: "Extras" },
  // Owner: the tallest section last, so a click on Extras doesn't land in empty space.
  { id: "options", label: "Options and prices" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const items = (list: string[] | undefined): TextItem[] => (list ?? []).map((text) => ({ key: newKey(), text }));
export const imageItems = (list: ProductImage[]): ImageItem[] =>
  [...list].sort((a, b) => a.position - b.position).map((i) => ({ key: i.id, id: i.id, url: i.url, state: "ok" }));

/** The people types the options price: the enabled ones, in the server's order. */
export const enabledTypes = (d: Pick<Draft, "people">, defs: PeopleTypeDef[]) => defs.filter((t) => d.people[t.code]?.enabled);

/** A new product: Adult + Child on (owner: predefined types, each on or off). */
export function emptyProduct(defs: PeopleTypeDef[]): Product {
  return {
    id: "",
    name: "",
    categoryId: "",
    categoryPath: [],
    overview: "",
    description: null,
    highlights: [],
    included: [],
    notIncluded: [],
    needToKnow: { whatToBring: [], notAllowed: [], accessibility: [], additionalInfo: [] },
    trustSignals: [],
    peopleTypes: defs.map((t) => ({ code: t.code, enabled: !t.infant, minAge: t.minAge, maxAge: t.maxAge, minCount: 0, maxCount: null })),
    options: [{ name: "", description: null, durationMinutes: null, startTimes: [], included: [], notIncluded: [], prices: [] }],
    freeCancellationHours: 24,
    pickup: { available: false, note: null },
    capacity: { minPeople: 1, maxPeople: 15, seatsPerDay: 30 },
    extras: [],
    images: [],
    optionCount: 0,
    priceFrom: null,
    currency: "EUR",
    requestCount: 0,
    canDelete: true,
    active: true,
  };
}

export function newOption(): OptionRow {
  return { key: newKey(), id: null, name: "", description: "", hours: "", minutes: "", startTimes: [], included: [], notIncluded: [], prices: {} };
}

export function toDraft(p: Product, o: ProductOptions): Draft {
  const people: Record<string, PeopleCell> = {};
  for (const t of o.peopleTypes) {
    const v = p.peopleTypes.find((x) => x.code === t.code);
    people[t.code] = {
      enabled: v?.enabled ?? false,
      minAge: str(v?.minAge ?? t.minAge),
      maxAge: str(v?.maxAge ?? t.maxAge),
      minCount: str(v?.minCount ?? 0),
      maxCount: str(v?.maxCount),
    };
  }
  return {
    name: p.name,
    categoryId: p.categoryId,
    overview: p.overview ?? "",
    description: p.description ?? "",
    images: imageItems(p.images),
    highlights: items(p.highlights),
    options: p.options.map((x) => ({
      key: newKey(),
      id: x.id ?? null,
      name: x.name,
      description: x.description ?? "",
      hours: x.durationMinutes ? String(Math.floor(x.durationMinutes / 60)) : "",
      minutes: x.durationMinutes && x.durationMinutes % 60 ? String(x.durationMinutes % 60) : "",
      startTimes: [...x.startTimes].sort(),
      included: items(x.included),
      notIncluded: items(x.notIncluded),
      prices: Object.fromEntries(x.prices.map((c) => [c.peopleType, { price: str(c.price), old: str(c.oldPrice) }])),
    })),
    people,
    included: items(p.included),
    notIncluded: items(p.notIncluded),
    know: {
      whatToBring: items(p.needToKnow?.whatToBring),
      notAllowed: items(p.needToKnow?.notAllowed),
      accessibility: items(p.needToKnow?.accessibility),
      additionalInfo: items(p.needToKnow?.additionalInfo),
    },
    trust: o.trustSignals.map((t) => t.code).filter((c) => p.trustSignals.includes(c)),
    cancelOn: p.freeCancellationHours != null,
    cancelHours: String(p.freeCancellationHours ?? o.freeCancellationHours[0] ?? 24),
    pickupOn: p.pickup.available,
    pickupNote: p.pickup.note ?? "",
    minPeople: str(p.capacity.minPeople),
    maxPeople: str(p.capacity.maxPeople),
    seatsPerDay: str(p.capacity.seatsPerDay),
    extras: p.extras.map((x) => ({
      key: newKey(),
      id: x.id ?? null,
      name: x.name,
      type: x.type,
      pricing: x.pricing,
      price: str(x.price),
      byType: Object.fromEntries((x.peopleTypePrices ?? []).map((v) => [v.peopleType, str(v.price)])),
    })),
  };
}

export const num = (v: string) => (v.trim() === "" ? NaN : Number(v.trim().replace(/,/g, ".")));
const orNull = (v: string) => (v.trim() === "" ? null : num(v));
export const mealPerPerson = (x: Pick<ExtraRow, "type" | "pricing">) => x.type === "meal" && x.pricing === "perPerson";
export const optionMinutes = (o: Pick<OptionRow, "hours" | "minutes">) => (o.hours.trim() || o.minutes.trim() ? (Number(o.hours) || 0) * 60 + (Number(o.minutes) || 0) : null);

/** The PUT / POST body (images are not in it: they have their own calls). */
export function toBody(d: Draft, saved: Product, defs: PeopleTypeDef[]): ProductRequest {
  const on = enabledTypes(d, defs);
  const texts = (l: TextItem[]) => l.map((i) => i.text);
  return {
    name: d.name.trim(),
    categoryId: d.categoryId,
    overview: d.overview.trim(),
    description: d.description.trim() || null,
    highlights: texts(d.highlights),
    included: texts(d.included),
    notIncluded: texts(d.notIncluded),
    needToKnow: { whatToBring: texts(d.know.whatToBring), notAllowed: texts(d.know.notAllowed), accessibility: texts(d.know.accessibility), additionalInfo: texts(d.know.additionalInfo) },
    trustSignals: d.trust,
    peopleTypes: defs.map((t) => {
      const v = d.people[t.code];
      return { code: t.code, enabled: v.enabled, minAge: num(v.minAge), maxAge: num(v.maxAge), minCount: orNull(v.minCount) ?? 0, maxCount: orNull(v.maxCount) };
    }),
    options: d.options.map((o) => ({
      ...(o.id ? { id: o.id } : {}),
      name: o.name.trim(),
      description: o.description.trim() || null,
      durationMinutes: optionMinutes(o),
      startTimes: [...o.startTimes].sort(),
      included: texts(o.included),
      notIncluded: texts(o.notIncluded),
      prices: on.map((t) => ({ peopleType: t.code, price: num(o.prices[t.code]?.price ?? ""), oldPrice: orNull(o.prices[t.code]?.old ?? "") })),
    })),
    freeCancellationHours: d.cancelOn ? Number(d.cancelHours) : null,
    pickup: { available: d.pickupOn, note: d.pickupOn ? d.pickupNote.trim() || null : null },
    capacity: { minPeople: num(d.minPeople), maxPeople: num(d.maxPeople), seatsPerDay: num(d.seatsPerDay) },
    // Coming soon: stored only, the page keeps what was there.
    payment: saved.payment,
    extras: d.extras.map((x) => {
      const pricing: ExtraPricing = x.type === "guide" ? "perGroup" : x.pricing;
      const base = { ...(x.id ? { id: x.id } : {}), name: x.name.trim(), type: x.type, pricing };
      return mealPerPerson({ type: x.type, pricing })
        ? { ...base, peopleTypePrices: on.map((t) => ({ peopleType: t.code, price: num(x.byType[t.code] ?? "") })) }
        : { ...base, price: num(x.price) };
    }),
  };
}

/** The parts of the draft that count as one change each in the bar. */
const PARTS: { key: string; of: (d: Draft) => unknown }[] = [
  { key: "name", of: (d) => d.name.trim() },
  { key: "category", of: (d) => d.categoryId },
  { key: "overview", of: (d) => d.overview.trim() },
  { key: "description", of: (d) => d.description.trim() },
  { key: "images", of: (d) => d.images.filter((i) => i.state === "ok").map((i) => i.id) },
  { key: "highlights", of: (d) => d.highlights.map((i) => i.text) },
  {
    key: "options",
    of: (d) => d.options.map((o) => [o.id, o.name.trim(), o.description.trim(), optionMinutes(o), [...o.startTimes].sort(), o.included.map((i) => i.text), o.notIncluded.map((i) => i.text), o.prices]),
  },
  { key: "people", of: (d) => d.people },
  { key: "included", of: (d) => d.included.map((i) => i.text) },
  { key: "notIncluded", of: (d) => d.notIncluded.map((i) => i.text) },
  { key: "know", of: (d) => Object.values(d.know).map((l) => l.map((i) => i.text)) },
  { key: "trust", of: (d) => [...d.trust].sort() },
  { key: "cancel", of: (d) => (d.cancelOn ? d.cancelHours : null) },
  { key: "pickup", of: (d) => [d.pickupOn, d.pickupOn ? d.pickupNote.trim() : ""] },
  { key: "minPeople", of: (d) => d.minPeople },
  { key: "maxPeople", of: (d) => d.maxPeople },
  { key: "seats", of: (d) => d.seatsPerDay },
  { key: "extras", of: (d) => d.extras.map((x) => [x.name.trim(), x.type, x.pricing, x.price, x.byType]) },
];

export function changedParts(d: Draft, saved: Draft): string[] {
  return PARTS.filter((p) => JSON.stringify(p.of(d)) !== JSON.stringify(p.of(saved))).map((p) => p.key);
}

/** Field problems by field key: "name", "opt:<key>:price:adult", "people:child:maxCount", "section:<id>", … */
export type Problems = Record<string, string>;

const whole = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
const money = (v: string) => (/^\d+([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);
const dupes = (l: TextItem[]) => new Set(l.map((i) => i.text.trim().toLowerCase())).size !== l.length;

export function problems(d: Draft, defs: PeopleTypeDef[]): Problems {
  const p: Problems = {};
  // Info
  const name = d.name.trim();
  if (!name) p.name = "Enter a name.";
  else if (name.length < 2) p.name = "Use 2 characters or more.";
  else if (name.length > NAME_MAX) p.name = `Use ${NAME_MAX} characters or fewer.`;
  if (!d.categoryId) p.category = "Choose a category.";
  if (d.overview.trim().length > OVERVIEW_MAX) p.overview = `Use ${OVERVIEW_MAX} characters or fewer.`;
  if (d.description.trim().length > DESCRIPTION_MAX) p.description = `Use ${DESCRIPTION_MAX} characters or fewer.`;
  // Lists
  if (d.highlights.length > HIGHLIGHTS_MAX) p["section:highlights"] = `${HIGHLIGHTS_MAX} highlights at most.`;
  if (d.included.length > LIST_MAX || d.notIncluded.length > LIST_MAX) p["section:included"] = `${LIST_MAX} items at most in each list.`;
  if (KNOW.some((k) => d.know[k.key].length > KNOW_MAX)) p["section:know"] = `${KNOW_MAX} lines at most in each list.`;
  // People types (only the ones that are ON are checked)
  const on = enabledTypes(d, defs);
  if (!on.length) p["section:people"] = "Turn on at least 1 people type.";
  for (const t of on) {
    const v = d.people[t.code];
    const a = whole(v.minAge);
    const b = whole(v.maxAge);
    if (!(a >= 0 && a <= 120)) p[`people:${t.code}:minAge`] = "0 to 120.";
    if (!(b >= 0 && b <= 120)) p[`people:${t.code}:maxAge`] = "0 to 120.";
    else if (a > b) p[`people:${t.code}:maxAge`] = "At least the from age.";
    const lo = v.minCount.trim() ? whole(v.minCount) : 0;
    const hi = v.maxCount.trim() ? whole(v.maxCount) : null;
    if (!(lo >= 0 && lo <= 500)) p[`people:${t.code}:minCount`] = "0 to 500.";
    if (hi !== null && !(hi >= 1 && hi <= 500)) p[`people:${t.code}:maxCount`] = "1 to 500, or empty.";
    else if (hi !== null && lo >= 0 && hi < lo) p[`people:${t.code}:maxCount`] = `At least the min (${lo}).`;
  }
  const ranges = on.map((t, i) => ({ t, i, a: whole(d.people[t.code].minAge), b: whole(d.people[t.code].maxAge) })).filter((r) => r.a <= r.b);
  for (const x of ranges)
    for (const y of ranges)
      if (x.i < y.i && x.a <= y.b && y.a <= x.b && !p[`people:${y.t.code}:minAge`]) p[`people:${y.t.code}:minAge`] = `The ages overlap with ${x.t.label}.`;
  // Options
  if (!d.options.length) p["section:options"] = "Add at least 1 option.";
  if (d.options.length > OPTIONS_MAX) p["section:options"] = `${OPTIONS_MAX} options at most.`;
  const names = new Set<string>();
  d.options.forEach((o) => {
    const k = `opt:${o.key}`;
    const n = o.name.trim().toLowerCase();
    if (!n) p[`${k}:name`] = "Enter a name.";
    else if (o.name.trim().length > OPTION_NAME_MAX) p[`${k}:name`] = `Use ${OPTION_NAME_MAX} characters or fewer.`;
    else if (names.has(n)) p[`${k}:name`] = "Another option has this name.";
    names.add(n);
    if (o.description.trim().length > OPTION_DESCRIPTION_MAX) p[`${k}:description`] = `Use ${OPTION_DESCRIPTION_MAX} characters or fewer.`;
    const mins = optionMinutes(o);
    if (mins !== null && (!(mins >= 5 && mins <= DURATION_MAX) || (o.minutes.trim() && !(whole(o.minutes) < 60)))) p[`${k}:duration`] = "5 minutes to 7 days (minutes: 0 to 59).";
    if (!o.startTimes.length) p[`${k}:times`] = "Add at least 1 start time.";
    if (o.included.length > LIST_MAX || o.notIncluded.length > LIST_MAX || dupes(o.included) || dupes(o.notIncluded)) p[`${k}:lists`] = `${LIST_MAX} items at most, no repeats.`;
    for (const t of on) {
      const c = o.prices[t.code] ?? { price: "", old: "" };
      const price = money(c.price);
      if (!(price >= 0 && price <= 1_000_000)) p[`${k}:price:${t.code}`] = "Enter a price.";
      if (c.old.trim()) {
        const old = money(c.old);
        if (!(old >= 0)) p[`${k}:old:${t.code}`] = "Enter a price, or leave it empty.";
        else if (price >= 0 && !(old > price)) p[`${k}:old:${t.code}`] = "Old price must be higher than the price.";
      }
    }
  });
  // Cancellation and pickup
  if (d.pickupOn && d.pickupNote.trim().length > PICKUP_NOTE_MAX) p.pickupNote = `Use ${PICKUP_NOTE_MAX} characters or fewer.`;
  // Capacity
  const min = whole(d.minPeople);
  const max = whole(d.maxPeople);
  if (!(min >= 1 && min <= 500)) p.minPeople = "A whole number from 1 to 500.";
  if (!(max >= 1 && max <= 500)) p.maxPeople = "A whole number from 1 to 500.";
  else if (min >= 1 && max < min) p.maxPeople = `At least the min people (${min}).`;
  const seats = whole(d.seatsPerDay);
  if (!(seats >= 1 && seats <= 10000)) p.seats = "A whole number from 1 to 10,000.";
  else if (min >= 1 && seats < min) p.seats = `At least the min people (${min}).`;
  // Extras
  if (d.extras.length > 20) p["section:extras"] = "20 extras at most.";
  const extraNames = new Set<string>();
  d.extras.forEach((x) => {
    const n = x.name.trim().toLowerCase();
    if (!n) p[`extra:${x.key}:name`] = "Enter a name.";
    else if (extraNames.has(n)) p[`extra:${x.key}:name`] = "This name is used twice.";
    extraNames.add(n);
    if (mealPerPerson(x)) {
      if (on.some((t) => !(money(x.byType[t.code] ?? "") >= 0))) p[`extra:${x.key}:prices`] = "Enter a price for each people type (0 or more).";
    } else if (!(money(x.price) >= 0)) p[`extra:${x.key}:price`] = "Enter a price (0 or more).";
  });
  return p;
}

/** Which section a problem belongs to. */
export function sectionOf(key: string): SectionId {
  if (key === "section:images") return "info";
  if (key.startsWith("section:")) return key.slice(8) as SectionId;
  if (["name", "category", "overview", "description"].includes(key)) return "info";
  if (key.startsWith("opt:")) return "options";
  if (key.startsWith("people:")) return "people";
  if (key === "pickupNote") return "cancel";
  if (["minPeople", "maxPeople", "seats"].includes(key)) return "capacity";
  if (key.startsWith("extra:")) return "extras";
  return "info";
}
/** The problems of one option (its "N to fix" tag). */
export const optionProblems = (p: Problems, key: string) => Object.keys(p).filter((k) => k.startsWith(`opt:${key}:`)).length;

/**
 * 400 invalid_product: reasons "path: text" (`options[0].prices[1].oldPrice`,
 * `peopleTypes[child].maxCount`, `needToKnow.whatToBring[2]` …) → the page's fields.
 * A reason the page can't place goes to its section's card ("section:<id>").
 */
export function serverProblems(err: unknown, d: Draft, defs: PeopleTypeDef[]): Problems {
  const reasons = err instanceof ApiError ? (err.data?.reasons as unknown) : null;
  const out: Problems = {};
  if (!Array.isArray(reasons)) return out;
  const nice = (t: string) => t.replace(/^./, (c) => c.toUpperCase()).replace(/([^.])$/, "$1.");
  const on = enabledTypes(d, defs);
  for (const r of reasons) {
    if (typeof r !== "string") continue;
    const at = r.indexOf(": ");
    const path = at > 0 ? r.slice(0, at) : "";
    const text = nice(at > 0 ? r.slice(at + 2) : r);
    const parts = path.split(".");
    const head = parts[0].replace(/\[.*\]$/, "");
    const idx = /^\w+\[(\w+)\]/.exec(parts[0])?.[1];
    let key: string;
    if (head === "name") key = "name";
    else if (head === "categoryId") key = "category";
    else if (head === "overview" || head === "description") key = head;
    else if (head === "highlights") key = "section:highlights";
    else if (head === "included" || head === "notIncluded") key = "section:included";
    else if (head === "needToKnow") key = "section:know";
    else if (head === "trustSignals") key = "section:trust";
    else if (head === "peopleTypes") {
      const field = parts[1];
      key = idx && field && ["minAge", "maxAge", "minCount", "maxCount"].includes(field) ? `people:${idx}:${field}` : "section:people";
    } else if (head === "options") {
      const o = idx !== undefined ? d.options[Number(idx)] : undefined;
      const sub = parts[1]?.replace(/\[.*\]$/, "");
      const pi = /\[(\d+)\]/.exec(parts[1] ?? "")?.[1];
      if (!o) key = "section:options";
      else if (sub === "name" || sub === "description") key = `opt:${o.key}:${sub}`;
      else if (sub === "durationMinutes") key = `opt:${o.key}:duration`;
      else if (sub === "startTimes") key = `opt:${o.key}:times`;
      else if (sub === "included" || sub === "notIncluded") key = `opt:${o.key}:lists`;
      else if (sub === "prices" && pi !== undefined && on[Number(pi)]) key = `opt:${o.key}:${parts[2] === "oldPrice" ? "old" : "price"}:${on[Number(pi)].code}`;
      else key = `opt:${o.key}:name`;
    } else if (head === "freeCancellationHours") key = "section:cancel";
    else if (head === "pickup") key = "pickupNote";
    else if (head === "capacity") key = ({ minPeople: "minPeople", maxPeople: "maxPeople", seatsPerDay: "seats" } as Record<string, string>)[parts[1]] ?? "section:capacity";
    else if (head === "payment") key = "section:deposit";
    else if (head === "extras") {
      const x = idx !== undefined ? d.extras[Number(idx)] : undefined;
      const sub = parts[1]?.replace(/\[.*\]$/, "");
      key = !x ? "section:extras" : sub === "name" ? `extra:${x.key}:name` : sub === "price" ? `extra:${x.key}:price` : `extra:${x.key}:prices`;
    } else key = "section:info";
    if (!out[key]) out[key] = text;
  }
  return out;
}

/** Check a file before upload: the reason, or null when fine (the server checks the bytes too). */
export function badFile(f: File): string | null {
  if (!IMAGE_TYPES.includes(f.type)) return "Not a JPG, PNG or WebP";
  if (f.size > IMAGE_MAX_BYTES) return "Bigger than 5 MB";
  return null;
}
