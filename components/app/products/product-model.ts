// The product page's draft (what the controls hold), what changed, the rules checked
// before saving (design/products/v2, Backend's contract v2), and the server's 400
// reasons mapped to the page's fields.

import { ApiError } from "@/lib/api";
import type { ProductLabel } from "@/lib/labels";
import {
  DESCRIPTION_MAX,
  DURATION_DAYS_MAX,
  DURATION_MAX,
  FAQ_ANSWER_MAX,
  FAQ_MAX,
  FAQ_QUESTION_MAX,
  HIGHLIGHTS_MAX,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  LIST_MAX,
  NAME_MAX,
  OPTION_DESCRIPTION_MAX,
  OPTION_NAME_MAX,
  OPTIONS_MAX,
  OVERVIEW_MAX,
  PICKUP_NOTE_MAX,
  PICKUP_PLACE_NAME_MAX,
  PICKUP_PLACES_MAX,
  PICKUP_RADIUS_MAX_KM,
  PICKUP_RINGS_MAX,
  type OptionPickup,
  DROPOFF_ADDRESS_MAX,
  DROPOFF_NAME_MAX,
  OPTION_MAX_PEOPLE,
  OPTION_SEATS_MAX,
  OTHER_LANGUAGE_MAX,
  type Capacity,
  type DropoffMode,
  type GuideLanguage,
  type GuideType,
  type OptionDropoff,
  type OptionGuide,
  type PickupMode,
  SLUG_MAX,
  SLUG_MIN,
  SLUG_RESERVED,
  SLUG_RULE,
  type ExtraPricing,
  type ExtraType,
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
/** Pickup of one option (design/pickup-zones). Prices and km as typed ("" price = free). */
export type PlaceRow = { key: string; id: string | null; name: string; lat: number; lng: number; price: string };
export type RingRow = { key: string; id: string | null; km: string; price: string };
export type PickupDraft = { mode: PickupMode; note: string; places: PlaceRow[]; center: { lat: number; lng: number; label: string | null } | null; rings: RingRow[] };
export const emptyPickup = (): PickupDraft => ({ mode: "none", note: "", places: [], center: null, rings: [] });
export function pickupDraft(p: OptionPickup | null | undefined): PickupDraft {
  if (!p) return emptyPickup();
  return {
    mode: p.mode ?? "none",
    note: p.note ?? "",
    places: (p.places ?? []).map((x) => ({ key: newKey(), id: x.id ?? null, name: x.name, lat: x.lat, lng: x.lng, price: str(x.price) })),
    center: p.center ? { lat: p.center.lat, lng: p.center.lng, label: p.center.label ?? null } : null,
    rings: (p.rings ?? []).map((r) => ({ key: newKey(), id: r.id ?? null, km: str(r.radiusKm), price: str(r.price) })),
  };
}

/** Guide of one option (design/option-capacity-guide-dropoff). Price as typed. */
export type GuideDraft = { provided: boolean; type: GuideType | null; languages: GuideLanguage[]; other: string; included: boolean; price: string };
/** Drop-off of one option: "other" is a named map pin OR a typed address (`how`). */
export type DropoffDraft = { mode: DropoffMode; how: "pin" | "address"; place: { name: string; lat: number; lng: number } | null; address: string };
export const emptyGuide = (): GuideDraft => ({ provided: false, type: null, languages: [], other: "", included: true, price: "" });
export const emptyDropoff = (): DropoffDraft => ({ mode: "none", how: "pin", place: null, address: "" });
const DEFAULT_CAPACITY: Capacity = { minPeople: 1, maxPeople: 15, seatsPerDay: 30 };
function guideDraft(g: OptionGuide | null | undefined): GuideDraft {
  if (!g || !g.provided) return emptyGuide();
  return { provided: true, type: g.type ?? null, languages: [...(g.languages ?? [])], other: g.otherLanguage ?? "", included: g.included ?? true, price: str(g.price) };
}
function dropoffDraft(d: OptionDropoff | null | undefined): DropoffDraft {
  if (!d) return emptyDropoff();
  return { mode: d.mode ?? "none", how: d.address && !d.place ? "address" : "pin", place: d.place ? { ...d.place } : null, address: d.address ?? "" };
}

export type OptionRow = {
  key: string;
  id: string | null;
  name: string;
  description: string;
  /** Duration boxes (owner): days + hours. The API keeps minutes. */
  days: string;
  hours: string;
  /** The saved minutes: sent as they are until a box is edited (an old 90 stays 90). */
  savedMinutes: number | null;
  durationEdited: boolean;
  startTimes: string[];
  included: TextItem[];
  notIncluded: TextItem[];
  pickup: PickupDraft;
  /** Capacity of this option (it moved here from the product). */
  minPeople: string;
  maxPeople: string;
  seats: string;
  guide: GuideDraft;
  dropoff: DropoffDraft;
  /** By people type code. */
  prices: Record<string, PriceCell>;
};
export type PeopleCell = { enabled: boolean; minAge: string; maxAge: string; minCount: string; maxCount: string };
export type ExtraRow = { key: string; id: string | null; name: string; type: ExtraType; pricing: ExtraPricing; price: string; byType: Record<string, string> };
/** One FAQ item (design/product-faq). */
export type FaqRow = { key: string; question: string; answer: string };

export type Draft = {
  name: string;
  /** The website URL name (design/product-slug). */
  slug: string;
  /** Edited by hand: it stops following the name (a saved product: always, so its URL stays). */
  slugTouched: boolean;
  categoryId: string;
  /** Labels (design/labels): sorted by name. */
  labels: ProductLabel[];
  overview: string;
  description: string;
  images: ImageItem[];
  highlights: TextItem[];
  options: OptionRow[];
  /** By people type code (every type of the server list). */
  people: Record<string, PeopleCell>;
  included: TextItem[];
  notIncluded: TextItem[];
  /** FAQ, in order. */
  faqs: FaqRow[];
  /** The trust signal codes that are ON. */
  trust: string[];
  cancelOn: boolean;
  cancelHours: string;
  extras: ExtraRow[];
};

export const SECTIONS = [
  // Owner: Info and Images are one item (one block, Info card then Images card).
  { id: "info", label: "Info and images" },
  { id: "highlights", label: "Highlights" },
  { id: "people", label: "People types" },
  { id: "included", label: "Included / Not included" },
  { id: "faq", label: "FAQ" },
  { id: "trust", label: "Trust signals" },
  { id: "cancel", label: "Cancellation" },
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
  return { key: newKey(), id: null, name: "", description: "", days: "", hours: "", savedMinutes: null, durationEdited: false, startTimes: [], included: [], notIncluded: [], pickup: emptyPickup(), ...capacityDraft(DEFAULT_CAPACITY), guide: emptyGuide(), dropoff: emptyDropoff(), prices: {} };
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
    slug: p.slug ?? "",
    slugTouched: Boolean(p.id),
    categoryId: p.categoryId,
    labels: (p.labels ?? []).map((l) => ({ id: l.id, name: l.name, colour: l.colour, active: l.active })),
    overview: p.overview ?? "",
    description: p.description ?? "",
    images: imageItems(p.images),
    highlights: items(p.highlights),
    options: p.options.map((x) => ({
      key: newKey(),
      id: x.id ?? null,
      name: x.name,
      description: x.description ?? "",
      ...durationBoxes(x.durationMinutes),
      savedMinutes: x.durationMinutes ?? null,
      durationEdited: false,
      startTimes: [...x.startTimes].sort(),
      included: items(x.included),
      notIncluded: items(x.notIncluded),
      pickup: pickupDraft(x.pickup),
      // Older data without its own capacity: the product's (the migration copies it the same way).
      ...capacityDraft(x.capacity ?? p.capacity ?? DEFAULT_CAPACITY),
      guide: guideDraft(x.guide),
      dropoff: dropoffDraft(x.dropoff),
      prices: Object.fromEntries(x.prices.map((c) => [c.peopleType, { price: str(c.price), old: str(c.oldPrice) }])),
    })),
    people,
    included: items(p.included),
    notIncluded: items(p.notIncluded),
    faqs: (p.faqs ?? []).map((f) => ({ key: newKey(), question: f.question, answer: f.answer })),
    trust: o.trustSignals.map((t) => t.code).filter((c) => p.trustSignals.includes(c)),
    cancelOn: p.freeCancellationHours != null,
    cancelHours: String(p.freeCancellationHours ?? o.freeCancellationHours[0] ?? 24),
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
/** The minutes to save: the saved ones until a box is edited, then days × 1440 + hours × 60. */
export const optionMinutes = (o: Pick<OptionRow, "days" | "hours" | "savedMinutes" | "durationEdited">) =>
  !o.durationEdited ? o.savedMinutes : o.days.trim() || o.hours.trim() ? (Number(o.days) || 0) * 1440 + (Number(o.hours) || 0) * 60 : null;
/** Saved minutes → the boxes, rounded to the nearest hour (90 → 2 h; the page notes "Was 1 h 30 min"). */
export function durationBoxes(minutes: number | null | undefined): { days: string; hours: string } {
  if (!minutes) return { days: "", hours: "" };
  const total = Math.round(minutes / 60);
  const d = Math.floor(total / 24);
  const h = total % 24;
  return { days: d ? String(d) : "", hours: h ? String(h) : "" };
}

/** The PUT / POST body (images are not in it: they have their own calls). */
export function toBody(d: Draft, saved: Product, defs: PeopleTypeDef[]): ProductRequest {
  const on = enabledTypes(d, defs);
  const texts = (l: TextItem[]) => l.map((i) => i.text);
  return {
    name: d.name.trim(),
    // A URL that only follows the name is left out: the server makes it from the name (and adds -2… if taken).
    ...(d.slugTouched ? { slug: d.slug.trim() || null } : {}),
    categoryId: d.categoryId,
    labelIds: d.labels.map((l) => l.id),
    overview: d.overview.trim(),
    description: d.description.trim() || null,
    highlights: texts(d.highlights),
    included: texts(d.included),
    notIncluded: texts(d.notIncluded),
    // Need to know is off the page now (owner: FAQ instead). The backend clears it when left
    // out, so the stored lists go back unchanged (like payment).
    needToKnow: saved.needToKnow ?? { whatToBring: [], notAllowed: [], accessibility: [], additionalInfo: [] },
    faqs: d.faqs.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })),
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
      pickup: pickupBody(o.pickup),
      capacity: { minPeople: num(o.minPeople), maxPeople: num(o.maxPeople), seatsPerDay: num(o.seats) },
      guide: guideBody(o.guide),
      dropoff: dropoffBody(o.dropoff, o.pickup.mode),
    })),
    freeCancellationHours: d.cancelOn ? Number(d.cancelHours) : null,
    // The old product-level pickup is off the page (owner: pickup is per option now); it goes back unchanged.
    pickup: saved.pickup ?? { available: false, note: null },
    // Capacity is per option now; the product-level one goes back unchanged (no longer used or shown).
    capacity: saved.capacity ?? DEFAULT_CAPACITY,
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
  { key: "slug", of: (d) => d.slug.trim() },
  { key: "category", of: (d) => d.categoryId },
  { key: "labels", of: (d) => d.labels.map((l) => l.id).sort() },
  { key: "overview", of: (d) => d.overview.trim() },
  { key: "description", of: (d) => d.description.trim() },
  { key: "images", of: (d) => d.images.filter((i) => i.state === "ok").map((i) => i.id) },
  { key: "highlights", of: (d) => d.highlights.map((i) => i.text) },
  {
    key: "options",
    of: (d) => d.options.map((o) => [o.id, o.name.trim(), o.description.trim(), optionMinutes(o), [...o.startTimes].sort(), o.included.map((i) => i.text), o.notIncluded.map((i) => i.text), o.prices, pickupBody(o.pickup), [o.minPeople, o.maxPeople, o.seats], guideBody(o.guide), dropoffBody(o.dropoff, o.pickup.mode)]),
  },
  { key: "people", of: (d) => d.people },
  { key: "included", of: (d) => d.included.map((i) => i.text) },
  { key: "notIncluded", of: (d) => d.notIncluded.map((i) => i.text) },
  { key: "faq", of: (d) => d.faqs.map((f) => [f.question.trim(), f.answer.trim()]) },
  { key: "trust", of: (d) => [...d.trust].sort() },
  { key: "cancel", of: (d) => (d.cancelOn ? d.cancelHours : null) },
  { key: "extras", of: (d) => d.extras.map((x) => [x.name.trim(), x.type, x.pricing, x.price, x.byType]) },
];

export function changedParts(d: Draft, saved: Draft): string[] {
  return PARTS.filter((p) => JSON.stringify(p.of(d)) !== JSON.stringify(p.of(saved))).map((p) => p.key);
}

/** Field problems by field key: "name", "opt:<key>:price:adult", "people:child:maxCount", "section:<id>", … */
export type Problems = Record<string, string>;

const whole = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
const money = (v: string) => (/^\d+([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);

// ---------------- pickup per option (design/pickup-zones) ----------------

/** "" = free (null); otherwise the number as typed. */
const pickupPrice = (v: string) => (v.trim() === "" ? null : Number(v.trim().replace(",", ".")));
/** Km: > 0, ≤ 300, one decimal at most. */
const km = (v: string) => (/^\d+([.,]\d)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);

/** The option's pickup as the API wants it. Mode none: everything else empty (the server stores it empty too). */
export function pickupBody(p: PickupDraft): OptionPickup {
  const note = p.note.trim() || null;
  if (p.mode === "places")
    return { mode: "places", note, center: null, rings: [], places: p.places.map((x) => ({ ...(x.id ? { id: x.id } : {}), name: x.name.trim(), lat: x.lat, lng: x.lng, price: pickupPrice(x.price) })) };
  if (p.mode === "radius")
    return { mode: "radius", note, places: [], center: p.center, rings: p.rings.map((r) => ({ ...(r.id ? { id: r.id } : {}), radiusKm: km(r.km), price: pickupPrice(r.price) })) };
  return { mode: "none", note, places: [], center: null, rings: [] };
}

/** The pickup rules (the contract's): keys "opt:<key>:pickup", "…:place:<row>:name|price", "…:ring:<row>:km|price". */
function pickupProblems(o: OptionRow, p: Problems) {
  const k = `opt:${o.key}`;
  const pk = o.pickup;
  if (pk.note.trim().length > PICKUP_NOTE_MAX) p[`${k}:pickupNote`] = `Use ${PICKUP_NOTE_MAX} characters or fewer.`;
  const badPrice = (v: string) => v.trim() !== "" && !(money(v) >= 0 && money(v) <= 1_000_000);
  if (pk.mode === "places") {
    if (!pk.places.length) p[`${k}:pickup`] = "Click the map to add at least 1 place.";
    else if (pk.places.length > PICKUP_PLACES_MAX) p[`${k}:pickup`] = `${PICKUP_PLACES_MAX} places at most.`;
    const seen = new Set<string>();
    for (const x of pk.places) {
      const n = x.name.trim().toLowerCase();
      if (!n) p[`${k}:place:${x.key}:name`] = "Enter a name.";
      else if (x.name.trim().length > PICKUP_PLACE_NAME_MAX) p[`${k}:place:${x.key}:name`] = `Use ${PICKUP_PLACE_NAME_MAX} characters or fewer.`;
      else if (seen.has(n)) p[`${k}:place:${x.key}:name`] = "Another place has this name.";
      seen.add(n);
      if (badPrice(x.price)) p[`${k}:place:${x.key}:price`] = "Enter a price, or leave it empty (free).";
    }
  } else if (pk.mode === "radius") {
    if (!pk.center) p[`${k}:pickup`] = "Click the map to set the center.";
    else if (!pk.rings.length) p[`${k}:pickup`] = "Add at least 1 ring.";
    if (pk.rings.length > PICKUP_RINGS_MAX) p[`${k}:pickup`] = `${PICKUP_RINGS_MAX} rings at most.`;
    let last = 0;
    for (const r of pk.rings) {
      const v = km(r.km);
      if (!(v > 0 && v <= PICKUP_RADIUS_MAX_KM)) p[`${k}:ring:${r.key}:km`] = `0.1 to ${PICKUP_RADIUS_MAX_KM} km (one decimal).`;
      else if (!(v > last)) p[`${k}:ring:${r.key}:km`] = "Each ring must be bigger than the one before.";
      if (v > 0) last = Math.max(last, v);
      if (badPrice(r.price)) p[`${k}:ring:${r.key}:price`] = "Enter a price, or leave it empty (free).";
    }
  }
}

/** A server reason under `options[i].pickup…` → the field: places[j].name, rings[j].radiusKm, center, note… */
function pickupKey(o: OptionRow, rest: string[]): string {
  const k = `opt:${o.key}`;
  const head = rest[0] ?? "";
  const j = /\[(\d+)\]/.exec(head)?.[1];
  const field = rest[1];
  if (head.startsWith("places") && j !== undefined && o.pickup.places[Number(j)]) return `${k}:place:${o.pickup.places[Number(j)].key}:${field === "price" ? "price" : "name"}`;
  if (head.startsWith("rings") && j !== undefined && o.pickup.rings[Number(j)]) return `${k}:ring:${o.pickup.rings[Number(j)].key}:${field === "price" ? "price" : "km"}`;
  if (head === "note") return `${k}:pickupNote`;
  return `${k}:pickup`;
}

// ---------------- capacity, guide and drop-off per option (design/option-capacity-guide-dropoff) ----------------

const capacityDraft = (c: Capacity) => ({ minPeople: str(c.minPeople), maxPeople: str(c.maxPeople), seats: str(c.seatsPerDay) });

/** Not provided: everything else empty (the server ignores it anyway). */
export function guideBody(g: GuideDraft): OptionGuide {
  if (!g.provided) return { provided: false, type: null, languages: [], otherLanguage: null, included: true, price: null };
  return {
    provided: true,
    type: g.type,
    languages: g.languages,
    otherLanguage: g.languages.includes("other") ? g.other.trim() || null : null,
    included: g.included,
    price: g.included ? null : g.price.trim() === "" ? null : Number(g.price.trim().replace(",", ".")),
  };
}
/** "Same as pickup" is only possible with a pickup; "other" sends the pin OR the address. */
export function dropoffBody(d: DropoffDraft, pickup: PickupDraft["mode"]): OptionDropoff {
  if (d.mode === "samePickup" && pickup !== "none") return { mode: "samePickup", place: null, address: null };
  if (d.mode === "other")
    return d.how === "pin"
      ? { mode: "other", place: d.place ? { ...d.place, name: d.place.name.trim() } : null, address: null }
      : { mode: "other", place: null, address: d.address.trim() || null };
  return { mode: d.mode === "samePickup" ? "samePickup" : "none", place: null, address: null };
}

/** Keys: "opt:<key>:minPeople|maxPeople|seats", "…:guide:type|languages|other|price", "…:dropoff", "…:dropoff:name|address". */
function optionMoreProblems(o: OptionRow, p: Problems) {
  const k = `opt:${o.key}`;
  // Capacity (the same rules as before, now per option).
  const min = whole(o.minPeople);
  const max = whole(o.maxPeople);
  const seats = whole(o.seats);
  if (!(min >= 1 && min <= OPTION_MAX_PEOPLE)) p[`${k}:minPeople`] = `A whole number from 1 to ${OPTION_MAX_PEOPLE}.`;
  if (!(max >= 1 && max <= OPTION_MAX_PEOPLE)) p[`${k}:maxPeople`] = `A whole number from 1 to ${OPTION_MAX_PEOPLE}.`;
  else if (min >= 1 && max < min) p[`${k}:maxPeople`] = `At least the min people (${min}).`;
  if (!(seats >= 1 && seats <= OPTION_SEATS_MAX)) p[`${k}:seats`] = "A whole number from 1 to 10,000.";
  else if (min >= 1 && seats < min) p[`${k}:seats`] = `At least the min people (${min}).`;
  // Guide
  const g = o.guide;
  if (g.provided) {
    if (!g.type) p[`${k}:guide:type`] = "Choose the guide type.";
    if (!g.languages.length) p[`${k}:guide:languages`] = "Pick at least 1 language.";
    if (g.languages.includes("other")) {
      const other = g.other.trim();
      if (!other) p[`${k}:guide:other`] = "Enter the other language.";
      else if (other.length > OTHER_LANGUAGE_MAX) p[`${k}:guide:other`] = `Use ${OTHER_LANGUAGE_MAX} characters or fewer.`;
    }
    if (!g.included && !(money(g.price) >= 0 && money(g.price) <= 1_000_000)) p[`${k}:guide:price`] = "Enter the price per booking (0 or more).";
  }
  // Drop-off
  const d = o.dropoff;
  // "Same as pickup" with the pickup off is sent as None (the block shows None), so no error here.
  if (d.mode === "other") {
    if (d.how === "pin") {
      if (!d.place) p[`${k}:dropoff`] = "Click the map or search to set the drop-off point.";
      else if (!d.place.name.trim()) p[`${k}:dropoff:name`] = "Name the drop-off point.";
      else if (d.place.name.trim().length > DROPOFF_NAME_MAX) p[`${k}:dropoff:name`] = `Use ${DROPOFF_NAME_MAX} characters or fewer.`;
    } else {
      const a = d.address.trim();
      if (!a) p[`${k}:dropoff:address`] = "Enter the drop-off address.";
      else if (a.length > DROPOFF_ADDRESS_MAX) p[`${k}:dropoff:address`] = `Use ${DROPOFF_ADDRESS_MAX} characters or fewer.`;
    }
  }
}
const dupes = (l: TextItem[]) => new Set(l.map((i) => i.text.trim().toLowerCase())).size !== l.length;

export function problems(d: Draft, defs: PeopleTypeDef[]): Problems {
  const p: Problems = {};
  // Info
  const name = d.name.trim();
  if (!name) p.name = "Enter a name.";
  else if (name.length < 2) p.name = "Use 2 characters or more.";
  else if (name.length > NAME_MAX) p.name = `Use ${NAME_MAX} characters or fewer.`;
  // URL: checked only when typed by hand (one that follows the name is made by the server).
  const slug = d.slug.trim();
  if (!d.slugTouched) {
    // Nothing to check.
  } else if (!slug) p.slug = "Enter a URL.";
  else if (slug.length < SLUG_MIN || slug.length > SLUG_MAX || !SLUG_RULE.test(slug)) p.slug = `Use a-z, 0-9 and single hyphens, ${SLUG_MIN} to ${SLUG_MAX} characters.`;
  else if (SLUG_RESERVED.has(slug)) p.slug = "This word is reserved. Pick another.";
  if (!d.categoryId) p.category = "Choose a category.";
  if (d.overview.trim().length > OVERVIEW_MAX) p.overview = `Use ${OVERVIEW_MAX} characters or fewer.`;
  if (d.description.trim().length > DESCRIPTION_MAX) p.description = `Use ${DESCRIPTION_MAX} characters or fewer.`;
  // Lists
  if (d.highlights.length > HIGHLIGHTS_MAX) p["section:highlights"] = `${HIGHLIGHTS_MAX} highlights at most.`;
  if (d.included.length > LIST_MAX || d.notIncluded.length > LIST_MAX) p["section:included"] = `${LIST_MAX} items at most in each list.`;
  // FAQ: every item needs both (like Extras and Options: an empty one shows its errors).
  if (d.faqs.length > FAQ_MAX) p["section:faq"] = `${FAQ_MAX} questions at most.`;
  d.faqs.forEach((f) => {
    const q = f.question.trim();
    const a = f.answer.trim();
    if (!q) p[`faq:${f.key}:question`] = "Enter a question.";
    else if (q.length > FAQ_QUESTION_MAX) p[`faq:${f.key}:question`] = `Use ${FAQ_QUESTION_MAX} characters or fewer.`;
    if (!a) p[`faq:${f.key}:answer`] = "Enter an answer.";
    else if (a.length > FAQ_ANSWER_MAX) p[`faq:${f.key}:answer`] = `Use ${FAQ_ANSWER_MAX} characters or fewer.`;
  });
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
    if (o.durationEdited && mins !== null) {
      const dd = o.days.trim() ? whole(o.days) : 0;
      const hh = o.hours.trim() ? whole(o.hours) : 0;
      if (!(dd >= 0 && dd <= DURATION_DAYS_MAX)) p[`${k}:duration`] = `Days: 0 to ${DURATION_DAYS_MAX}.`;
      else if (!(hh >= 0 && hh <= 23)) p[`${k}:duration`] = "Hours: 0 to 23.";
      else if (!(mins > 0)) p[`${k}:duration`] = "Enter a duration longer than 0.";
      else if (mins > DURATION_MAX) p[`${k}:duration`] = `${DURATION_DAYS_MAX} days at most.`;
    }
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
    pickupProblems(o, p);
    optionMoreProblems(o, p);
  });
  // Cancellation and pickup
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
  if (["name", "slug", "category", "labels", "overview", "description"].includes(key)) return "info";
  if (key.startsWith("opt:")) return "options";
  if (key.startsWith("people:")) return "people";
  if (key.startsWith("extra:")) return "extras";
  if (key.startsWith("faq:")) return "faq";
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
    else if (head === "slug") {
      key = "slug";
      if (/taken/i.test(text)) out.slug = "Already used by another product.";
      else if (/reserved/i.test(text)) out.slug = "This word is reserved. Pick another.";
    }
    else if (head === "labelIds") key = "labels";
    else if (head === "overview" || head === "description") key = head;
    else if (head === "highlights") key = "section:highlights";
    else if (head === "included" || head === "notIncluded") key = "section:included";
    else if (head === "needToKnow") key = "section:info";
    else if (head === "faqs") {
      const f = idx !== undefined ? d.faqs[Number(idx)] : undefined;
      key = f && (parts[1] === "question" || parts[1] === "answer") ? `faq:${f.key}:${parts[1]}` : "section:faq";
    }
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
      else if (sub === "pickup") key = pickupKey(o, parts.slice(2));
      else if (sub === "capacity") key = `opt:${o.key}:${({ minPeople: "minPeople", maxPeople: "maxPeople", seatsPerDay: "seats" } as Record<string, string>)[parts[2]] ?? "seats"}`;
      else if (sub === "guide") key = `opt:${o.key}:guide:${({ type: "type", languages: "languages", otherLanguage: "other", price: "price" } as Record<string, string>)[(parts[2] ?? "").replace(/\[.*\]$/, "")] ?? "type"}`;
      else if (sub === "dropoff") key = `opt:${o.key}:dropoff${parts[2] === "address" ? ":address" : parts[2] === "place" ? ":name" : ""}`;
      else key = `opt:${o.key}:name`;
    } else if (head === "freeCancellationHours") key = "section:cancel";
    // The old product-level pickup is passed through unchanged: a reason on it goes to Cancellation.
    else if (head === "pickup") key = "section:cancel";
    // The product-level capacity is passed through unchanged (capacity is per option now).
    else if (head === "capacity") key = "section:options";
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
