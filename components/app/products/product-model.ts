// The product page's draft (what the controls hold), what changed, the rules checked
// before saving (design/products/v2, Backend's contract v2), and the server's 400
// reasons mapped to the page's fields.

import { ApiError } from "@/lib/api";
import { ruleBody, ruleDraft, ruleKey, ruleOf, ruleProblem, type RuleDraft } from "@/lib/payment-rule";
import type { ProductLabel } from "@/lib/labels";
import { noticeFromHours, noticeHours, noticeProblem, type NoticeUnit } from "@/lib/notice";
import {
  DESCRIPTION_MAX,
  DURATION_DAYS_MAX,
  DURATION_HOURS_MAX,
  type OptionPrivacy,
  EVERY_MINUTES,
  VEHICLE_ROWS_MAX,
  ADDITIONAL_INFO_MAX_BYTES,
  FIXED_TIMES_MAX,
  GENERATED_TIMES_MAX,
  OPTION_PEOPLE_TYPES,
  TRAVELER,
  WEEKDAYS,
  WINDOWS_MAX,
  type OptionPeople,
  SEAT_PRICE_MAX,
  VEHICLE_PRICE_RANGES_MAX,
  SAFETY_KINDS,
  SAFETY_MAX_QUANTITY,
  type SafetyItem,
  type SafetyKind,
  TICKET_RANGES_MAX,
  type VehiclePrice,
  type OptionSchedule,
  type PeopleCode,
  type PeopleMode,
  type ProductOptionItem,
  type ScheduleMode,
  type Weekday,
  ITINERARY_STOPS_MAX,
  STOP_ACTIVITY_MAX,
  STOP_MINUTES_MAX,
  STOP_NAME_MAX,
  type Admission,
  type ItineraryRoute,
  type OptionItinerary,
  BABIES_AGE_MAX,
  type Accessibility,
  type Difficulty,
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
  type OptionTier,
  RIBBON_MAX,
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
  type OptionGuideItem,
  GUIDE_EXTRA_MAX,
  GUIDE_NAME_MAX,
  GUIDES_MAX,
  defaultGuide,
  optionGuides,
  type PickupMode,
  SLUG_MAX,
  SLUG_MIN,
  SLUG_RESERVED,
  SLUG_RULE,
  type ExtraPricing,
  PERK_NAME_MAX,
  type ExtraType,
  type PeopleTypeDef,
  type Product,
  type ProductImage,
  type ProductOptions,
  type ProductRequest,
  repeatingStarts,
  scheduleTimes,
  windowSpan,
} from "@/lib/products";
import { inRange, inSlots, type TimeSlots } from "./time-slots";

let keySeq = 0;

export const newKey = () => `k${++keySeq}`;

/** A ribbon colour: "#rrggbb". */
export const RIBBON_HEX = /^#[0-9a-f]{6}$/i;
/** The ribbon colour as sent: lower case, or null (empty / not a colour yet = default). */
export const ribbonColorBody = (v: string | null) => (v?.trim() && RIBBON_HEX.test(v.trim()) ? v.trim().toLowerCase() : null);
/** A new option gets its own id now (the contract allows a client UUID). */
export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Date.now()}-${++keySeq}`);

/** An image on the server, or a file going up / refused (those are not saved). */
/**
 * An image: on the server ("ok"), going up, refused, or "staged" (a new product: kept in the
 * browser with a preview, uploaded right after the product is created). `contentType` / `bytes`:
 * the cover card's info line.
 */
export type ImageItem = { key: string; id: string | null; url: string; state: "ok" | "uploading" | "bad" | "staged"; pct?: number; fileName?: string; error?: string; file?: File; contentType?: string; bytes?: number };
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

/**
 * One guide of an option (design/multiple-guides): the client picks one per booking. Price, name and extra as
 * typed. `id` null = new (the server gives one). No Delete: Active off hides it on the form.
 */
export type GuideRow = { key: string; id: string | null; active: boolean; name: string; type: GuideType | null; languages: GuideLanguage[]; other: string; included: boolean; price: string; extra: string };
/** Drop-off of one option: "other" is a named map pin OR a typed address (`how`); "radius" = center + rings (batch 13). */
export type DropoffDraft = { mode: DropoffMode; how: "pin" | "address"; place: { name: string; lat: number; lng: number } | null; address: string; center: PickupDraft["center"]; rings: RingRow[] };
/** A new guide (SPEC B): a local guide with a price per booking, no language yet; it opens unfolded. */
export const newGuide = (): GuideRow => ({ key: newKey(), id: null, active: true, name: "", type: "local", languages: [], other: "", included: false, price: "", extra: "" });
export const emptyDropoff = (): DropoffDraft => ({ mode: "none", how: "pin", place: null, address: "", center: null, rings: [] });
const DEFAULT_CAPACITY: Capacity = { minPeople: 1, maxPeople: 15, seatsPerDay: 30 };
/** The option's guides (an older server's single `guide` = one guide, see optionGuides). */
function guidesDraft(x: { guide?: OptionGuide | null; guides?: OptionGuideItem[] | null }): GuideRow[] {
  return optionGuides(x).map((g) => ({ key: newKey(), id: g.id ?? null, active: g.active !== false, name: g.name ?? "", type: g.type ?? null, languages: [...(g.languages ?? [])], other: g.otherLanguage ?? "", included: g.included ?? false, price: str(g.price), extra: g.extra ?? "" }));
}
function dropoffDraft(d: OptionDropoff | null | undefined): DropoffDraft {
  if (!d) return emptyDropoff();
  return {
    mode: d.mode ?? "none",
    how: d.address && !d.place ? "address" : "pin",
    place: d.place ? { ...d.place } : null,
    address: d.mode === "radius" ? "" : (d.address ?? ""),
    center: d.center ? { lat: d.center.lat, lng: d.center.lng, label: d.center.label ?? null } : null,
    rings: (d.rings ?? []).map((x) => ({ key: newKey(), id: x.id ?? null, km: str(x.radiusKm), price: str(x.price) })),
  };
}

export type OptionRow = {
  key: string;
  id: string | null;
  /** Shown on the booking forms (options[i].active; an older server leaves it out = true). */
  active: boolean;
  name: string;
  /** Option tiers (options[i].tier): no longer shown (owner 2026-12-26); kept as stored and sent back unchanged. */
  tier: OptionTier | null;
  /** The ribbon on the form's option card: null = off; a string (maybe "") = on. Empty when on = sent as null. */
  ribbon: string | null;
  /** The strip's colour as typed ("" or null = default green); sent lower case, or null. Kept while the ribbon is off. */
  ribbonColor: string | null;
  /** The strip's font id (null = the form's font). Kept while the ribbon is off. */
  ribbonFont: string | null;
  /** The words' colour as typed ("" or null = Auto: dark or white by contrast); sent lower case, or null. */
  ribbonTextColor: string | null;
  description: string;
  /** Update 2: "Is this option private?" (null = migrated, the owner must pick). */
  privacy: OptionPrivacy | null;
  /** Update 2: a Days | Hours switch + one whole number. The API keeps minutes. */
  durUnit: "days" | "hours";
  durAmount: string;
  /** The saved minutes: sent as they are until a box is edited (an old 90 stays 90). */
  savedMinutes: number | null;
  durationEdited: boolean;
  /** Fixed times (the chips). */
  startTimes: string[];
  /** design/option-schedule-people-info: the open weekdays, fixed or repeating windows. */
  weekdays: Weekday[];
  schedMode: ScheduleMode;
  windows: WindowRow[];
  every: number;
  /**
   * The times this option had when it was loaded (the server's TimeSlots rule: a time the option already had is kept;
   * a NEW one outside the Form settings range is refused). Start times, and a Time slot window's from / same-day to.
   */
  savedStarts: string[];
  savedWindowTimes: string[];
  /** People pricing of this option: one Traveler price, or a price per age type. */
  peopleMode: PeopleMode;
  ptypes: Record<PeopleCode, AgeRow>;
  /** Batch 18 "By vehicle": one card per vehicle class, each with its people ranges (a price for the whole vehicle). */
  vcards: VehicleCard[];
  /** Batch 19: the safety items in the owner's order (both kinds, on or off). */
  safety: SafetyRow[];
  /** Batch 15: Travelers priced by group size (empty = the single Traveler price). Rows like the seat ranges. */
  tranges: SeatRangeRow[];
  /** batch-6 §1: the product perks this option includes (perk ids; new perks start off). */
  perkIds: string[];
  included: TextItem[];
  notIncluded: TextItem[];
  pickup: PickupDraft;
  /** Capacity of this option (it moved here from the product). */
  minPeople: string;
  maxPeople: string;
  seats: string;
  /** Update 3: no daily seat limit (seatsPerDay null). */
  seatsUnlimited: boolean;
  guides: GuideRow[];
  /** The option's own minimum notice as typed ("" = the general one from Form settings; "0" = until the last minute). */
  notice: string;
  noticeUnit: NoticeUnit;
  dropoff: DropoffDraft;
  itinerary: ItineraryDraft;
  /** By people type code. */
  prices: Record<string, PriceCell>;
};
export type PeopleCell = { enabled: boolean; minAge: string; maxAge: string; minCount: string; maxCount: string };
/** `required` (batch 12 §3): always added on the form; only for Per person / Per group. */
export type ExtraRow = { key: string; id: string | null; type: ExtraType; item: string | null; name: string; pricing: ExtraPricing; price: string; required: boolean };
/** Accessibility and fitness (design/product-accessibility). null = not answered. */
export type AccessDraft = {
  wheelchair: boolean | null;
  allSurfaces: boolean | null;
  stroller: boolean | null;
  animals: boolean | null;
  babies: boolean;
  babiesAge: string;
  back: boolean;
  pregnant: boolean;
  heart: boolean;
  difficulty: Difficulty | null;
};
export type WindowRow = { key: string; from: string; to: string };
/** A safety item as typed (price "" = 0 = free; max "" = up to 20). */
export type SafetyRow = { kind: SafetyKind; active: boolean; price: string; max: string };
/** The saved items in their order, then any kind not there yet (off). */
export function safetyDraft(list: SafetyItem[] | null | undefined): SafetyRow[] {
  const saved = [...(list ?? [])].sort((a, b) => a.position - b.position).filter((x) => SAFETY_KINDS.some((k) => k.kind === x.kind));
  const rows: SafetyRow[] = saved.map((x) => ({ kind: x.kind, active: x.active, price: x.price ? str(x.price) : "", max: str(x.maxQuantity) }));
  for (const k of SAFETY_KINDS) if (!rows.some((x) => x.kind === k.kind)) rows.push({ kind: k.kind, active: false, price: "", max: "" });
  return rows;
}
export const safetyBody = (rows: SafetyRow[]): SafetyItem[] =>
  rows.map((x, i) => ({ kind: x.kind, active: x.active, price: x.price.trim() ? num(x.price) : 0, maxQuantity: x.max.trim() ? num(x.max) : null, position: i }));
/** A range row: `from` is not stored (the first `from`, then the previous `to` + 1). */
export type SeatRangeRow = { key: string; to: string; price: string; old: string };
/**
 * A By vehicle card (batch 18): a vehicle class (its capacity kept, for the checks), the first row's From (`start`,
 * 1 or more: a group smaller than it gets no price) and 1..60 rows "up to `to` people → price for the whole vehicle".
 */
export type VehicleCard = { key: string; vehicleClassId: string; capacity: number | null; start: string; ranges: SeatRangeRow[] };
export const newSeatRange = (to = ""): SeatRangeRow => ({ key: newKey(), to, price: "", old: "" });
export const newVehicleCard = (): VehicleCard => ({ key: newKey(), vehicleClassId: "", capacity: null, start: "1", ranges: [newSeatRange()] });
/** The `from` of each range: `start` (1 by default), then the previous `to` + 1 (NaN when it is not a number yet). */
export const seatFroms = (ranges: SeatRangeRow[], start = 1): number[] => {
  const out: number[] = [];
  ranges.forEach((r, i) => out.push(i === 0 ? start : /^\d+$/.test(ranges[i - 1].to.trim()) ? Number(ranges[i - 1].to) + 1 : NaN));
  return out;
};
/** A card's first From as a number (NaN when not a whole number). */
export const cardStart = (c: Pick<VehicleCard, "start">) => (/^\d+$/.test(c.start.trim()) ? Number(c.start.trim()) : NaN);
export type AgeRow = { on: boolean; minAge: string; maxAge: string };
const ALL_DAYS: Weekday[] = WEEKDAYS.map((w) => w.value);
const defaultAges = (): Record<PeopleCode, AgeRow> =>
  Object.fromEntries(OPTION_PEOPLE_TYPES.map((t) => [t.code, { on: t.code === "adult", minAge: String(t.minAge), maxAge: String(t.maxAge) }])) as Record<PeopleCode, AgeRow>;
/** The price rows of an option: "Traveler", or its enabled age types (Adult first). */
export function optionTypes(o: Pick<OptionRow, "peopleMode" | "ptypes">): { code: string; label: string }[] {
  if (o.peopleMode === "travelers") return [{ code: TRAVELER, label: "Traveler" }];
  // By vehicle / By seat: the prices are on the vehicle rows or cards, not per person.
  if (o.peopleMode === "byVehicle" || o.peopleMode === "bySeat") return [];
  return OPTION_PEOPLE_TYPES.filter((t) => t.code === "adult" || o.ptypes[t.code].on).map((t) => ({ code: t.code, label: t.label }));
}
const toMin = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : NaN);
/** Repeating: from, from + every … up to and including to, for each window (sorted, unique). Fixed: the chips. */
export function generatedTimes(o: Pick<OptionRow, "schedMode" | "startTimes" | "windows" | "every">): string[] {
  if (o.schedMode === "fixed") return [...o.startTimes].sort();
  // Time slot ("open") and "No time": no start times.
  if (o.schedMode !== "repeating") return [];
  // Evening first, then the starts after midnight (the next day), as Backend 7927b10 lists them.
  return repeatingStarts(o.windows, o.every).map((x) => x.time);
}
/** A Time slot window's times the server checks: its from, and its to when it ends the same day (TimeSlots.used). */
const usedWindowTimes = (windows: { from: string; to: string }[]) => windows.flatMap((w) => [w.from, ...(w.to > w.from ? [w.to] : [])]);

/**
 * New times outside the Form settings time slots (the server refuses them; times the option already had are kept):
 * an error at the window (repeating starts, Time slot from / to) or at the times (fixed). null slots = the whole day.
 */
export function slotProblems(d: Draft, slots: TimeSlots | null): Problems {
  const p: Problems = {};
  if (!slots) return p;
  const text = `Outside the booking time slots (${slots.first}–${slots.last}). Change them in Form settings.`;
  for (const o of d.options) {
    const k = `opt:${o.key}`;
    const newStart = (t: string) => !o.savedStarts.includes(t) && !inSlots(t, slots);
    if (o.schedMode === "fixed") {
      if (o.startTimes.some(newStart)) p[`${k}:times`] = text;
    } else if (o.schedMode === "repeating") {
      for (const w of o.windows) if (repeatingStarts([w], o.every).some((x) => newStart(x.time))) p[`${k}:win:${w.key}`] = text;
    } else if (o.schedMode === "open") {
      for (const w of o.windows) if (usedWindowTimes([w]).some((t) => !o.savedWindowTimes.includes(t) && !inRange(t, slots))) p[`${k}:win:${w.key}`] = text;
    }
  }
  return p;
}
function scheduleDraft(x: ProductOptionItem) {
  const s = x.schedule;
  return {
    weekdays: s?.weekdays?.length ? ALL_DAYS.filter((d) => s.weekdays.includes(d)) : [...ALL_DAYS],
    schedMode: s?.mode ?? "fixed",
    startTimes: [...(s?.mode === "fixed" ? s.times : s ? [] : x.startTimes)].sort(),
    windows: (s?.windows ?? []).map((w) => ({ key: newKey(), from: w.from, to: w.to })),
    every: s?.everyMinutes ?? 30,
    savedStarts: scheduleTimes(s, x.startTimes),
    savedWindowTimes: usedWindowTimes(s?.mode === "open" ? s.windows : []),
  } satisfies Pick<OptionRow, "weekdays" | "schedMode" | "startTimes" | "windows" | "every" | "savedStarts" | "savedWindowTimes">;
}
export const scheduleBody = (o: OptionRow): OptionSchedule => ({
  weekdays: ALL_DAYS.filter((d) => o.weekdays.includes(d)),
  mode: o.schedMode,
  times: o.schedMode === "fixed" ? [...o.startTimes].sort() : [],
  windows: o.schedMode === "repeating" || o.schedMode === "open" ? o.windows.map((w) => ({ from: w.from, to: w.to })) : [],
  everyMinutes: o.schedMode === "repeating" ? o.every : null,
});
/**
 * One vehicle of an answer as a card. `seat` = an older per-seat answer (bySeat, or byVehicle + "SEAT" before V57),
 * read as migration V67 does: one row per group size n = 1..capacity at n × that size's seat price (same totals).
 */
function vehicleCard(v: VehiclePrice, seat: boolean): VehicleCard {
  const capacity = v.maxPeople ?? null;
  const base = { key: newKey(), vehicleClassId: v.vehicleClassId, capacity };
  if (seat) {
    const ranges = v.seatRanges ?? [];
    const cap = capacity ?? ranges[ranges.length - 1]?.to ?? 1;
    const seatPrice = (n: number) => ranges.find((x) => n >= x.from && n <= x.to)?.price ?? v.price ?? 0;
    const rows = Array.from({ length: Math.max(1, cap) }, (_, i) => ({ key: newKey(), to: String(i + 1), price: str(Math.round((i + 1) * seatPrice(i + 1) * 100) / 100), old: "" }));
    return { ...base, start: "1", ranges: rows };
  }
  if (v.priceRanges?.length) return { ...base, start: str(v.priceRanges[0].from), ranges: v.priceRanges.map((x) => ({ key: newKey(), to: str(x.to), price: str(x.price), old: str(x.oldPrice) })) };
  // Only a price (older answer): one row 1..capacity.
  return { ...base, start: "1", ranges: [{ key: newKey(), to: str(capacity), price: str(v.price), old: "" }] };
}
function peopleDraft(x: ProductOptionItem): Pick<OptionRow, "peopleMode" | "ptypes" | "vcards" | "tranges" | "perkIds"> {
  const ptypes = defaultAges();
  for (const t of x.people?.types ?? []) if (ptypes[t.code]) ptypes[t.code] = { on: true, minAge: String(t.minAge), maxAge: String(t.maxAge) };
  const list = x.people?.vehicles ?? [];
  // Batch 18: "By seat" is gone; an older per-seat answer becomes By vehicle rows (as the migration).
  const seat = x.people?.mode === "bySeat" || (x.people?.mode === "byVehicle" && x.people.vehicleCharge === "SEAT");
  const mode: PeopleMode = seat ? "byVehicle" : (x.people?.mode ?? "travelers");
  const vcards = mode === "byVehicle" ? list.map((v) => vehicleCard(v, seat)) : [];
  const tranges = mode === "travelers" ? (x.people?.priceRanges ?? []).map((t) => ({ key: newKey(), to: str(t.to), price: str(t.price), old: str(t.oldPrice) })) : [];
  return { peopleMode: mode, ptypes, vcards, tranges, perkIds: x.perkIds ?? [] };
}
export const peopleBody = (o: OptionRow): OptionPeople => ({
  mode: o.peopleMode,
  types: o.peopleMode === "byType" ? OPTION_PEOPLE_TYPES.filter((t) => t.code === "adult" || o.ptypes[t.code].on).map((t) => ({ code: t.code, minAge: num(o.ptypes[t.code].minAge), maxAge: num(o.ptypes[t.code].maxAge) })) : [],
  // Batch 18: per vehicle, its rows "from–to people → price for the whole vehicle".
  ...(o.peopleMode === "byVehicle"
    ? {
        vehicles: o.vcards.map((c) => {
          const froms = seatFroms(c.ranges, cardStart(c));
          return { vehicleClassId: c.vehicleClassId, priceRanges: c.ranges.map((x, i) => ({ from: froms[i], to: num(x.to), price: num(x.price), oldPrice: orNull(x.old) })) };
        }),
      }
    : {}),
  ...(o.peopleMode === "travelers" && o.tranges.length
    ? (() => {
        const froms = seatFroms(o.tranges);
        return { priceRanges: o.tranges.map((x, i) => ({ from: froms[i], to: num(x.to), price: num(x.price), oldPrice: orNull(x.old) })) };
      })()
    : {}),
});
/** Older options are "travelers" now: the traveler price is the Adult one, else the lowest (as the migration). */
function travelerCell(x: ProductOptionItem): Record<string, PriceCell> {
  if (x.people || x.prices.some((c) => c.peopleType === TRAVELER) || !x.prices.length) return {};
  const pick = x.prices.find((c) => c.peopleType === "adult") ?? [...x.prices].sort((a, b) => a.price - b.price)[0];
  return { [TRAVELER]: { price: str(pick.price), old: str(pick.oldPrice) } };
}
/** One itinerary stop (design/option-itinerary). */
export type StopDraft = { key: string; id: string | null; name: string; lat: number; lng: number; activity: string; minutes: string; admission: Admission | null };
/** routeKey: the stops' points the stored route was made for ("" = none). */
export type ItineraryDraft = { stops: StopDraft[]; route: ItineraryRoute | null; routeKey: string };
export const stopsKey = (stops: Pick<StopDraft, "lat" | "lng">[]) => stops.map((s) => `${s.lat},${s.lng}`).join(";");
function itineraryDraft(i: OptionItinerary | null | undefined): ItineraryDraft {
  const stops = (i?.stops ?? []).map((s) => ({ key: newKey(), id: s.id ?? null, name: s.name, lat: s.lat, lng: s.lng, activity: s.activity ?? "", minutes: str(s.durationMinutes), admission: s.admission ?? null }));
  return { stops, route: i?.route ?? null, routeKey: i?.route ? stopsKey(stops) : "" };
}
export const itineraryBody = (i: ItineraryDraft): OptionItinerary => ({
  stops: i.stops.map((s) => ({ ...(s.id ? { id: s.id } : {}), name: s.name.trim(), lat: s.lat, lng: s.lng, activity: s.activity.trim() || null, durationMinutes: orNull(s.minutes), admission: s.admission })),
});
/** One FAQ item (design/product-faq). */
export type FaqRow = { key: string; question: string; answer: string };

export type Draft = {
  /** The server knows an option's own minimum notice (it sent minNoticeHours): else the field is hidden, no key sent. */
  noticeKnown: boolean;
  name: string;
  /** The website URL name (design/product-slug). */
  slug: string;
  /** Edited by hand: it stops following the name (a saved product: always, so its URL stays). */
  slugTouched: boolean;
  categoryId: string;
  /** Labels (design/labels): sorted by name. */
  labels: ProductLabel[];
  /** Destinations (batch-5 §4): like labels, many per product. */
  destinations: ProductLabel[];
  overview: string;
  description: string;
  images: ImageItem[];
  access: AccessDraft;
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
  /** Additional information (Tiptap JSON of the reduced editor); null = none. */
  additionalInfo: Record<string, unknown> | null;
  extras: ExtraRow[];
  /** Batch 11: the deposit rule (Product › Deposit). New products: "Use the default". */
  pay: RuleDraft;
};

// Owner's order (menu, phone chips and page). People types is a block inside Options and prices.
export const SECTIONS = [
  { id: "info", label: "Info and images" },
  { id: "access", label: "Accessibility and fitness" },
  { id: "highlights", label: "Highlights" },
  { id: "included", label: "Included / Not included" },
  { id: "faq", label: "FAQ" },
  // Owner: "Extras" is called "Perks (Optional)" (the data stays `extras`).
  // Batch 12 §2: "Experience add-ons" (the data stays `extras`).
  { id: "extras", label: "Experience add-ons" },
  { id: "trust", label: "Trust signals" },
  { id: "cancel", label: "Cancellation" },
  { id: "additional", label: "Additional information" },
  { id: "options", label: "Options and prices" },
  { id: "deposit", label: "Deposit" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const items = (list: string[] | undefined): TextItem[] => (list ?? []).map((text) => ({ key: newKey(), text }));
export const imageItems = (list: ProductImage[]): ImageItem[] =>
  [...list].sort((a, b) => a.position - b.position).map((i) => ({ key: i.id, id: i.id, url: i.url, state: "ok", contentType: i.contentType, bytes: i.sizeBytes }));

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
    // Owner: a new option has no daily seat limit (Unlimited) until set, and "No time" (2026-12-30).
    options: [{ name: "", description: null, durationMinutes: null, startTimes: [], schedule: { weekdays: [...ALL_DAYS], mode: "none", times: [], windows: [], everyMinutes: null }, included: [], notIncluded: [], prices: [], capacity: { minPeople: 1, maxPeople: 15, seatsPerDay: null } }],
    freeCancellationHours: 24,
    pickup: { available: false, note: null },
    capacity: { minPeople: 1, maxPeople: 15, seatsPerDay: 30 },
    extras: [],
    payment: { depositType: "default", depositValue: null, allowFullPayment: true },
    images: [],
    optionCount: 0,
    priceFrom: null,
    currency: "EUR",
    requestCount: 0,
    canDelete: true,
    active: true,
  };
}

/** A new option added to a product: "No time" (owner 2026-12-30), Unlimited seats. */
export function newOption(): OptionRow {
  return { key: newKey(), id: null, active: true, name: "", tier: null, ribbon: null, ribbonColor: null, ribbonFont: null, ribbonTextColor: null, description: "", privacy: null, durUnit: "hours", durAmount: "", savedMinutes: null, durationEdited: false, startTimes: [], weekdays: [...ALL_DAYS], schedMode: "none", windows: [], every: 30, savedStarts: [], savedWindowTimes: [], peopleMode: "travelers", ptypes: defaultAges(), vcards: [], safety: safetyDraft(null), tranges: [], perkIds: [], included: [], notIncluded: [], pickup: emptyPickup(), ...capacityDraft(DEFAULT_CAPACITY), seatsUnlimited: true, guides: [], notice: "", noticeUnit: "hours", dropoff: emptyDropoff(), itinerary: { stops: [], route: null, routeKey: "" }, prices: {} };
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
    noticeKnown: typeof o.minNoticeHours === "number" || p.options.some((x) => "minNoticeHours" in x),
    name: p.name,
    slug: p.slug ?? "",
    slugTouched: Boolean(p.id),
    categoryId: p.categoryId,
    labels: (p.labels ?? []).map((l) => ({ id: l.id, name: l.name, colour: l.colour, active: l.active })),
    destinations: (p.destinations ?? []).map((l) => ({ id: l.id, name: l.name, colour: l.colour, active: l.active })),
    overview: p.overview ?? "",
    description: p.description ?? "",
    images: imageItems(p.images),
    highlights: items(p.highlights),
    options: p.options.map((x) => ({
      key: newKey(),
      id: x.id ?? null,
      name: x.name,
      description: x.description ?? "",
      privacy: x.privacy ?? null,
      ...durationBoxes(x.durationMinutes),
      savedMinutes: x.durationMinutes ?? null,
      durationEdited: false,
      ...scheduleDraft(x),
      ...peopleDraft(x),
      included: items(x.included),
      notIncluded: items(x.notIncluded),
      pickup: pickupDraft(x.pickup),
      // Older data without its own capacity: the product's (the migration copies it the same way).
      ...capacityDraft(x.capacity ?? p.capacity ?? DEFAULT_CAPACITY),
      guides: guidesDraft(x),
      ...(x.minNoticeHours != null ? (({ value, unit }) => ({ notice: value, noticeUnit: unit }))(noticeFromHours(x.minNoticeHours)) : { notice: "", noticeUnit: "hours" as NoticeUnit }),
      dropoff: dropoffDraft(x.dropoff),
      active: x.active !== false,
      tier: x.tier ?? null,
      ribbon: x.ribbon ?? null,
      ribbonColor: x.ribbonColor ?? null,
      ribbonFont: x.ribbonFont ?? null,
      ribbonTextColor: x.ribbonTextColor ?? null,
      safety: safetyDraft(x.safety),
      itinerary: itineraryDraft(x.itinerary),
      prices: { ...Object.fromEntries(x.prices.map((c) => [c.peopleType, { price: str(c.price), old: str(c.oldPrice) }])), ...travelerCell(x) },
    })),
    people,
    included: items(p.included),
    notIncluded: items(p.notIncluded),
    faqs: (p.faqs ?? []).map((f) => ({ key: newKey(), question: f.question, answer: f.answer })),
    access: accessDraft(p.accessibility),
    trust: o.trustSignals.map((t) => t.code).filter((c) => p.trustSignals.includes(c)),
    additionalInfo: p.additionalInfo?.content ?? null,
    cancelOn: p.freeCancellationHours != null,
    cancelHours: String(p.freeCancellationHours ?? o.freeCancellationHours[0] ?? 24),
    extras: p.extras.map((x) => {
      // design/perks migration: an older "meal" = Food & drinks › Lunch; "guide" = Other with its name.
      const old = x.type as string;
      const type: ExtraType = old === "meal" ? "food_drinks" : old === "guide" ? "other" : x.type;
      return {
        key: newKey(),
        id: x.id ?? null,
        type,
        item: old === "meal" ? (x.item ?? "lunch") : type === "other" ? null : (x.item ?? null),
        name: x.name ?? "",
        pricing: x.pricing,
        price: str(x.price ?? (x.peopleTypePrices?.find((v) => v.peopleType === "adult") ?? x.peopleTypePrices?.[0])?.price),
        required: x.pricing !== "included" && x.required === true,
      };
    }),
    // An older product without a rule keeps "No deposit" (the server keeps its rule too).
    pay: ruleDraft(ruleOf(p.payment, p.id ? "none" : "default")),
  };
}

export const num = (v: string) => (v.trim() === "" ? NaN : Number(v.trim().replace(/,/g, ".")));
const orNull = (v: string) => (v.trim() === "" ? null : num(v));
/** The minutes to save: the saved ones until the box is edited, then the number × 1440 (days) or × 60 (hours). */
export const optionMinutes = (o: Pick<OptionRow, "durUnit" | "durAmount" | "savedMinutes" | "durationEdited">) =>
  !o.durationEdited ? o.savedMinutes : o.durAmount.trim() ? (Number(o.durAmount) || 0) * (o.durUnit === "days" ? 1440 : 60) : null;
/**
 * Saved minutes → the switch and the box (Update 2): a multiple of 24 h opens in Days, else Hours.
 * Not whole hours: rounded to the nearest hour (the page notes "Was 1 h 30 min").
 */
export function durationBoxes(minutes: number | null | undefined): { durUnit: "days" | "hours"; durAmount: string } {
  if (!minutes) return { durUnit: "hours", durAmount: "" };
  const h = Math.max(1, Math.round(minutes / 60));
  return h % 24 === 0 ? { durUnit: "days", durAmount: String(h / 24) } : { durUnit: "hours", durAmount: String(h) };
}

const ACCESS_EMPTY: AccessDraft = { wheelchair: null, allSurfaces: null, stroller: null, animals: null, babies: false, babiesAge: "", back: false, pregnant: false, heart: false, difficulty: null };
export function accessDraft(a: Accessibility | null | undefined): AccessDraft {
  if (!a) return { ...ACCESS_EMPTY };
  const n = a.notSuitableFor ?? { babiesUnderAge: null, backProblems: false, pregnant: false, heartProblems: false };
  return {
    wheelchair: a.wheelchair ?? null,
    allSurfaces: a.wheelchair ? (a.allSurfacesAccessible ?? null) : null,
    stroller: a.stroller ?? null,
    animals: a.serviceAnimals ?? null,
    babies: n.babiesUnderAge != null,
    babiesAge: str(n.babiesUnderAge),
    back: Boolean(n.backProblems),
    pregnant: Boolean(n.pregnant),
    heart: Boolean(n.heartProblems),
    difficulty: a.difficulty ?? null,
  };
}
export function accessBody(a: AccessDraft): Accessibility {
  return {
    wheelchair: a.wheelchair,
    // Asked only under Wheelchair = Yes; otherwise null (the server refuses it).
    allSurfacesAccessible: a.wheelchair ? a.allSurfaces : null,
    stroller: a.stroller,
    serviceAnimals: a.animals,
    notSuitableFor: { babiesUnderAge: a.babies ? num(a.babiesAge) : null, backProblems: a.back, pregnant: a.pregnant, heartProblems: a.heart },
    difficulty: a.difficulty,
  };
}
/** The questions not answered yet (the section's "N to answer"). Saving is allowed anyway (MVP). */
export const accessTodo = (a: AccessDraft) =>
  [a.wheelchair, a.wheelchair ? a.allSurfaces : true, a.stroller, a.animals, a.difficulty].filter((v) => v === null).length;

/** The PUT / POST body (images are not in it: they have their own calls). */
export function toBody(d: Draft, saved: Product, defs: PeopleTypeDef[]): ProductRequest {
  const texts = (l: TextItem[]) => l.map((i) => i.text);
  return {
    name: d.name.trim(),
    // A URL that only follows the name is left out: the server makes it from the name (and adds -2… if taken).
    ...(d.slugTouched ? { slug: d.slug.trim() || null } : {}),
    categoryId: d.categoryId,
    labelIds: d.labels.map((l) => l.id),
    destinationIds: d.destinations.map((l) => l.id),
    overview: d.overview.trim(),
    description: d.description.trim() || null,
    highlights: texts(d.highlights),
    included: texts(d.included),
    notIncluded: texts(d.notIncluded),
    // Need to know is off the page now (owner: FAQ instead). The backend clears it when left
    // out, so the stored lists go back unchanged (like payment).
    needToKnow: saved.needToKnow ?? { whatToBring: [], notAllowed: [], accessibility: [], additionalInfo: [] },
    faqs: d.faqs.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })),
    accessibility: accessBody(d.access),
    trustSignals: d.trust,
    peopleTypes: defs.map((t) => {
      const v = d.people[t.code];
      return { code: t.code, enabled: v.enabled, minAge: num(v.minAge), maxAge: num(v.maxAge), minCount: orNull(v.minCount) ?? 0, maxCount: orNull(v.maxCount) };
    }),
    options: d.options.map((o) => ({
      ...(o.id ? { id: o.id } : {}),
      active: o.active,
      tier: o.tier,
      ribbon: o.ribbon?.trim() || null,
      ribbonColor: ribbonColorBody(o.ribbonColor),
      ribbonFont: o.ribbonFont || null,
      ribbonTextColor: ribbonColorBody(o.ribbonTextColor),
      name: o.name.trim(),
      description: o.description.trim() || null,
      privacy: o.privacy,
      durationMinutes: optionMinutes(o),
      // Kept for older readers: the times of the schedule (fixed chips, or the generated ones).
      startTimes: generatedTimes(o),
      schedule: scheduleBody(o),
      people: peopleBody(o),
      // Only perks the product still has (a removed perk leaves every option).
      perkIds: o.perkIds.filter((id) => d.extras.some((x) => x.id === id)),
      safety: safetyBody(o.safety),
      included: texts(o.included),
      notIncluded: texts(o.notIncluded),
      prices: optionTypes(o).map((t) => {
        // Batch 15: with group-size ranges the server sets this row itself (the cheapest range) and ignores it.
        const c = t.code === TRAVELER && o.tranges.length ? o.tranges[0] : o.prices[t.code];
        return { peopleType: t.code, price: num(c?.price ?? ""), oldPrice: orNull(c?.old ?? "") };
      }),
      pickup: pickupBody(o.pickup),
      capacity: { minPeople: num(o.minPeople), maxPeople: num(o.maxPeople), seatsPerDay: o.seatsUnlimited ? null : num(o.seats) },
      // Both shapes: a server with multiple guides reads `guides` (it wins); an older one reads `guide`.
      guide: guideBody(o.guides),
      guides: guidesBody(o.guides),
      ...(d.noticeKnown ? { minNoticeHours: noticeBody(o) } : {}),
      dropoff: dropoffBody(o.dropoff, o.pickup.mode),
      itinerary: itineraryBody(o.itinerary),
    })),
    freeCancellationHours: d.cancelOn ? Number(d.cancelHours) : null,
    additionalInfo: infoBody(d.additionalInfo),
    // The old product-level pickup is off the page (owner: pickup is per option now); it goes back unchanged.
    pickup: saved.pickup ?? { available: false, note: null },
    // Capacity is per option now; the product-level one goes back unchanged (no longer used or shown).
    capacity: saved.capacity ?? DEFAULT_CAPACITY,
    // Batch 11: the product's own rule, or "default".
    payment: ruleBody(d.pay),
    extras: d.extras.map((x) => ({
      ...(x.id ? { id: x.id } : {}),
      type: x.type,
      item: x.type === "other" ? null : x.item,
      name: x.type === "other" ? x.name.trim() : null,
      pricing: x.pricing,
      price: x.pricing === "included" ? null : num(x.price),
      required: x.pricing !== "included" && x.required,
    })),
  };
}

/** The parts of the draft that count as one change each in the bar. */
const PARTS: { key: string; of: (d: Draft) => unknown }[] = [
  { key: "name", of: (d) => d.name.trim() },
  { key: "slug", of: (d) => d.slug.trim() },
  { key: "category", of: (d) => d.categoryId },
  { key: "labels", of: (d) => d.labels.map((l) => l.id).sort() },
  { key: "destinations", of: (d) => d.destinations.map((l) => l.id).sort() },
  { key: "overview", of: (d) => d.overview.trim() },
  { key: "description", of: (d) => d.description.trim() },
  { key: "images", of: (d) => d.images.filter((i) => i.state === "ok" || i.state === "staged").map((i) => i.id ?? `staged:${i.key}`) },
  { key: "access", of: (d) => accessBody(d.access) },
  { key: "highlights", of: (d) => d.highlights.map((i) => i.text) },
  {
    key: "options",
    of: (d) => d.options.map((o) => [o.id, o.active, o.tier, o.ribbon?.trim() || null, ribbonColorBody(o.ribbonColor), o.ribbonFont || null, ribbonColorBody(o.ribbonTextColor), o.privacy, o.name.trim(), o.description.trim(), optionMinutes(o), scheduleBody(o), peopleBody(o), o.perkIds, safetyBody(o.safety), o.included.map((i) => i.text), o.notIncluded.map((i) => i.text), optionTypes(o).map((t) => [t.code, o.prices[t.code] ?? null]), pickupBody(o.pickup), [o.minPeople, o.maxPeople, o.seatsUnlimited ? null : o.seats], guidesBody(o.guides), noticeBody(o), dropoffBody(o.dropoff, o.pickup.mode), itineraryBody(o.itinerary)]),
  },
  { key: "people", of: (d) => d.people },
  { key: "included", of: (d) => d.included.map((i) => i.text) },
  { key: "notIncluded", of: (d) => d.notIncluded.map((i) => i.text) },
  { key: "faq", of: (d) => d.faqs.map((f) => [f.question.trim(), f.answer.trim()]) },
  { key: "trust", of: (d) => [...d.trust].sort() },
  { key: "cancel", of: (d) => (d.cancelOn ? d.cancelHours : null) },
  { key: "additional", of: (d) => infoBody(d.additionalInfo) },
  { key: "payment", of: (d) => ruleKey(d.pay) },
  { key: "extras", of: (d) => d.extras.map((x) => [x.type, x.item, x.type === "other" ? x.name.trim() : null, x.pricing, x.pricing === "included" ? null : x.price, x.pricing !== "included" && x.required]) },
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
  } else if (pk.mode === "radius") radiusProblems(pk, `${k}:pickup`, `${k}:ring`, p);
}

/** Radius rules (pickup and drop-off, the same contract): a center, 1..10 rings, km growing, prices ≥ 0 or empty. */
function radiusProblems(z: { center: PickupDraft["center"]; rings: RingRow[] }, baseKey: string, ringKey: string, p: Problems) {
  const badPrice = (v: string) => v.trim() !== "" && !(money(v) >= 0 && money(v) <= 1_000_000);
  if (!z.center) p[baseKey] = "Click the map to set the center.";
  else if (!z.rings.length) p[baseKey] = "Add at least 1 ring.";
  if (z.rings.length > PICKUP_RINGS_MAX) p[baseKey] = `${PICKUP_RINGS_MAX} rings at most.`;
  let last = 0;
  for (const r of z.rings) {
    const v = km(r.km);
    if (!(v > 0 && v <= PICKUP_RADIUS_MAX_KM)) p[`${ringKey}:${r.key}:km`] = `0.1 to ${PICKUP_RADIUS_MAX_KM} km (one decimal).`;
    else if (!(v > last)) p[`${ringKey}:${r.key}:km`] = "Each ring must be bigger than the one before.";
    if (v > 0) last = Math.max(last, v);
    if (badPrice(r.price)) p[`${ringKey}:${r.key}:price`] = "Enter a price, or leave it empty (free).";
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

/** A server reason under `options[i].dropoff…` → the field: rings[j].radiusKm|price (radius), place, address, center… */
function dropoffKey(o: OptionRow, rest: string[]): string {
  const k = `opt:${o.key}`;
  const head = rest[0] ?? "";
  const j = /\[(\d+)\]/.exec(head)?.[1];
  const ring = j !== undefined ? o.dropoff.rings[Number(j)] : undefined;
  if (head.startsWith("rings") && ring) return `${k}:dring:${ring.key}:${rest[1] === "price" ? "price" : "km"}`;
  if (head === "address") return `${k}:dropoff:address`;
  if (head === "place") return `${k}:dropoff:name`;
  return `${k}:dropoff`;
}

// ---------------- capacity, guide and drop-off per option (design/option-capacity-guide-dropoff) ----------------

const capacityDraft = (c: Capacity) => ({ minPeople: str(c.minPeople), maxPeople: str(c.maxPeople), seats: str(c.seatsPerDay), seatsUnlimited: c.seatsPerDay === null });

/** The option's own notice in hours; "" = null (the general one). 0 is a real value (until the last minute). */
export const noticeBody = (o: Pick<OptionRow, "notice" | "noticeUnit">): number | null => (o.notice.trim() === "" ? null : noticeHours(o.notice, o.noticeUnit));
const guidePrice = (g: GuideRow) => (g.included ? null : g.price.trim() === "" ? null : Number(g.price.trim().replace(",", ".")));
/** The whole list, in order (API.md): a new guide has no id; a stored one is never left out (off instead). */
export function guidesBody(list: GuideRow[]): OptionGuideItem[] {
  return list.map((g) => ({
    ...(g.id ? { id: g.id } : {}),
    active: g.active,
    name: g.name.trim() || null,
    type: g.type ?? "local",
    languages: g.languages,
    otherLanguage: g.languages.includes("other") ? g.other.trim() || null : null,
    included: g.included,
    price: guidePrice(g),
    extra: g.extra.trim() || null,
  }));
}
/** The old single `guide` (for a server before multiple guides): the default guide, or none. */
export function guideBody(list: GuideRow[]): OptionGuide {
  const g = defaultGuide(list);
  if (!g) return { provided: false, type: null, languages: [], otherLanguage: null, included: true, price: null };
  return { provided: true, type: g.type, languages: g.languages, otherLanguage: g.languages.includes("other") ? g.other.trim() || null : null, included: g.included, price: guidePrice(g) };
}
/** "Same as pickup" is only possible with a pickup; "other" sends the pin OR the address. */
export function dropoffBody(d: DropoffDraft, pickup: PickupDraft["mode"]): OptionDropoff {
  if (d.mode === "samePickup" && pickup !== "none") return { mode: "samePickup", place: null, address: null };
  // Batch 13: the same body as pickup radius (center + rings; price per booking, "" = free).
  if (d.mode === "radius") return { mode: "radius", place: null, address: null, center: d.center, rings: d.rings.map((x) => ({ ...(x.id ? { id: x.id } : {}), radiusKm: km(x.km), price: pickupPrice(x.price) })) };
  if (d.mode === "other")
    return d.how === "pin"
      ? { mode: "other", place: d.place ? { ...d.place, name: d.place.name.trim() } : null, address: null }
      : { mode: "other", place: null, address: d.address.trim() || null };
  return { mode: d.mode === "samePickup" ? "samePickup" : "none", place: null, address: null };
}

/** Keys: "opt:<key>:minPeople|maxPeople|seats", "…:guides", "…:guide:<guide key>:type|languages|other|price|name|extra", "…:dropoff", "…:dropoff:name|address". */
function optionMoreProblems(o: OptionRow, p: Problems) {
  const k = `opt:${o.key}`;
  // Capacity (the same rules as before, now per option).
  const min = whole(o.minPeople);
  const max = whole(o.maxPeople);
  const seats = whole(o.seats);
  if (!(min >= 1 && min <= OPTION_MAX_PEOPLE)) p[`${k}:minPeople`] = `A whole number from 1 to ${OPTION_MAX_PEOPLE}.`;
  if (!(max >= 1 && max <= OPTION_MAX_PEOPLE)) p[`${k}:maxPeople`] = `A whole number from 1 to ${OPTION_MAX_PEOPLE}.`;
  else if (min >= 1 && max < min) p[`${k}:maxPeople`] = `At least the min people (${min}).`;
  if (o.seatsUnlimited) {
    // Unlimited (Update 3): no number to check.
  } else if (!(seats >= 1 && seats <= OPTION_SEATS_MAX)) p[`${k}:seats`] = "A whole number from 1 to 10,000.";
  else if (min >= 1 && seats < min) p[`${k}:seats`] = `At least the min people (${min}).`;
  // Its own minimum notice: empty = the general one; else a whole number in its unit (0 is fine).
  if (o.notice.trim() !== "") {
    const np = noticeProblem(o.notice, o.noticeUnit);
    if (np) p[`${k}:notice`] = np;
  }
  // Guides (design/multiple-guides): no name error (optional), no error for several included guides.
  if (o.guides.length > GUIDES_MAX) p[`${k}:guides`] = `${GUIDES_MAX} guides at most.`;
  for (const g of o.guides) {
    const gk = `${k}:guide:${g.key}`;
    if (!g.type) p[`${gk}:type`] = "Choose the guide type.";
    if (!g.languages.length) p[`${gk}:languages`] = "Pick at least one language";
    if (g.languages.includes("other")) {
      const other = g.other.trim();
      if (!other) p[`${gk}:other`] = "Enter the other language.";
      else if (other.length > OTHER_LANGUAGE_MAX) p[`${gk}:other`] = `Use ${OTHER_LANGUAGE_MAX} characters or fewer.`;
    }
    if (!g.included && !(money(g.price) >= 0 && money(g.price) <= 1_000_000)) p[`${gk}:price`] = "Set a price, or mark it as included";
    if (g.name.trim().length > GUIDE_NAME_MAX) p[`${gk}:name`] = `${GUIDE_NAME_MAX} characters at most.`;
    if (g.extra.trim().length > GUIDE_EXTRA_MAX) p[`${gk}:extra`] = `${GUIDE_EXTRA_MAX} characters at most.`;
  }
  // Drop-off
  const d = o.dropoff;
  // "Same as pickup" with the pickup off is sent as None (the block shows None), so no error here.
  if (d.mode === "radius") radiusProblems(d, `${k}:dropoff`, `${k}:dring`, p);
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
/** An editor document with no text and no table counts as none. */
function hasContent(n: unknown): boolean {
  if (!n || typeof n !== "object") return false;
  const x = n as { type?: string; text?: string; content?: unknown[] };
  if (x.type === "table") return true;
  if (typeof x.text === "string" && x.text.trim()) return true;
  return (x.content ?? []).some(hasContent);
}
export const infoBody = (doc: Record<string, unknown> | null) => (doc && hasContent(doc) ? { content: doc } : null);
function scheduleProblems(o: OptionRow, p: Problems) {
  const k = `opt:${o.key}`;
  if (!o.weekdays.length) p[`${k}:days`] = "Tick at least 1 day.";
  if (o.schedMode === "fixed") {
    if (!o.startTimes.length) p[`${k}:times`] = "Add at least 1 start time.";
    else if (o.startTimes.length > FIXED_TIMES_MAX) p[`${k}:times`] = `${FIXED_TIMES_MAX} times at most.`;
    return;
  }
  // "No time": a date only (the weekdays stay).
  if (o.schedMode === "none") return;
  const open = o.schedMode === "open";
  if (!o.windows.length) p[`${k}:times`] = "Add at least 1 window.";
  else if (o.windows.length > WINDOWS_MAX) p[`${k}:times`] = `${WINDOWS_MAX} windows at most.`;
  const ok: { key: string; a: number; b: number; i: number }[] = [];
  o.windows.forEach((w, i) => {
    // A "To" earlier than "From" ends the next day (18:00–03:00); 00:00 = until midnight (Backend 7927b10).
    const span = windowSpan(w.from, w.to);
    if (Number.isNaN(toMin(w.from)) || Number.isNaN(toMin(w.to))) p[`${k}:win:${w.key}`] = "Enter both times.";
    else if (!span) p[`${k}:win:${w.key}`] = "Use two different times.";
    else ok.push({ key: w.key, a: span[0], b: span[1], i });
  });
  // Around the clock (the same windows come back every open day): 18:00–03:00 overlaps 01:00–05:00. Touching counts.
  const meet = (x: (typeof ok)[number], y: (typeof ok)[number]) => [-1440, 0, 1440].some((d) => x.a <= y.b + d && y.a + d <= x.b);
  for (const x of ok) for (const y of ok) if (x.i < y.i && meet(x, y) && !p[`${k}:win:${y.key}`]) p[`${k}:win:${y.key}`] = `They overlap: window ${x.i + 1} and window ${y.i + 1}.`;
  if (open) return;
  if (!(EVERY_MINUTES as readonly number[]).includes(o.every)) p[`${k}:times`] = "Choose every 15, 30, 45 or 60 min.";
  else if (generatedTimes(o).length > GENERATED_TIMES_MAX) p[`${k}:times`] = `${GENERATED_TIMES_MAX} start times a day at most. Use fewer or shorter windows.`;
}
function peopleProblems(o: OptionRow, p: Problems) {
  const k = `opt:${o.key}`;
  if (o.peopleMode === "byVehicle") {
    // Batch 18 contract: 1..10 vehicles, a class once (with a capacity); per vehicle 1..60 rows, the first From 1 or
    // more, the next From = the previous To + 1 (computed: no gaps or overlaps), To ≥ From, the last To ≤ the capacity;
    // a price for the whole vehicle more than 0; the old price higher.
    if (!o.vcards.length) p[`${k}:people`] = "Add at least 1 vehicle.";
    else if (o.vcards.length > VEHICLE_ROWS_MAX) p[`${k}:people`] = `${VEHICLE_ROWS_MAX} vehicles at most.`;
    const seen = new Set<string>();
    for (const c of o.vcards) {
      const ck = `${k}:veh:${c.key}`;
      if (!c.vehicleClassId) p[ck] = "Choose a vehicle class.";
      else if (seen.has(c.vehicleClassId)) p[ck] = "This class is in the list twice.";
      else if (c.capacity !== null && !(c.capacity > 0)) p[ck] = "Give this vehicle class a capacity first.";
      seen.add(c.vehicleClassId);
      if (!c.ranges.length) p[`${ck}:ranges`] = "Add at least 1 range.";
      else if (c.ranges.length > VEHICLE_PRICE_RANGES_MAX) p[`${ck}:ranges`] = `${VEHICLE_PRICE_RANGES_MAX} ranges at most.`;
      const start = cardStart(c);
      if (!(start >= 1)) p[`${ck}:start`] = "1 or more (a whole number).";
      const froms = seatFroms(c.ranges, start);
      c.ranges.forEach((x, i) => {
        const rk = `${ck}:r:${x.key}`;
        const to = whole(x.to);
        if (!(to >= 1)) p[`${rk}:to`] = "Enter the last group size (a whole number).";
        else if (froms[i] >= 1 && to < froms[i]) p[`${rk}:to`] = `At least ${froms[i]} (the “From”).`;
        const price = money(x.price);
        if (!(price > 0 && price <= SEAT_PRICE_MAX)) p[`${rk}:price`] = "Enter the price for the whole vehicle (more than 0).";
        if (x.old.trim()) {
          const old = money(x.old);
          if (!(old >= 0 && old <= SEAT_PRICE_MAX)) p[`${rk}:old`] = "Enter a number, or leave it empty.";
          else if (price > 0 && !(old > price)) p[`${rk}:old`] = "The old price must be higher than the price.";
        }
      });
      const last = whole(c.ranges[c.ranges.length - 1]?.to ?? "");
      if (c.capacity && last > c.capacity && !p[`${ck}:ranges`]) p[`${ck}:ranges`] = `The last range ends after the vehicle's ${c.capacity} seats.`;
    }
    return;
  }
  if (o.peopleMode === "travelers" && o.tranges.length) {
    // Batch 15 contract: 1..10 ranges from 1 (from is computed, so no gaps), to ≥ from, the last to ≤ the option's
    // max people; a price per ticket 0..1 000 000; old price higher.
    if (o.tranges.length > TICKET_RANGES_MAX) p[`${k}:tranges`] = `${TICKET_RANGES_MAX} ranges at most.`;
    const froms = seatFroms(o.tranges);
    o.tranges.forEach((x, i) => {
      const rk = `${k}:tr:${x.key}`;
      const to = whole(x.to);
      if (!(to >= 1)) p[`${rk}:to`] = "Enter the last ticket count (a whole number).";
      else if (froms[i] >= 1 && to < froms[i]) p[`${rk}:to`] = `At least ${froms[i]} (the “From”).`;
      const price = money(x.price);
      if (!(price >= 0 && price <= 1_000_000)) p[`${rk}:price`] = "Enter a price per ticket (0 or more).";
      if (x.old.trim()) {
        const old = money(x.old);
        if (!(old >= 0 && old <= 1_000_000)) p[`${rk}:old`] = "Enter a number, or leave it empty.";
        else if (price >= 0 && !(old > price)) p[`${rk}:old`] = "The old price must be higher than the price.";
      }
    });
    const last = whole(o.tranges[o.tranges.length - 1].to);
    const max = whole(o.maxPeople);
    if (max >= 1 && last > max && !p[`${k}:tranges`]) p[`${k}:tranges`] = `The last range ends after the option's max people (${max}).`;
    return;
  }
  if (o.peopleMode !== "byType") return;
  const on = OPTION_PEOPLE_TYPES.filter((t) => t.code === "adult" || o.ptypes[t.code].on);
  const ok: { code: string; label: string; a: number; b: number; i: number }[] = [];
  on.forEach((t, i) => {
    const a = whole(o.ptypes[t.code].minAge);
    const b = whole(o.ptypes[t.code].maxAge);
    if (!(a >= 0 && a <= 99) || !(b >= 0 && b <= 99)) p[`${k}:age:${t.code}`] = "Ages 0 to 99.";
    else if (a > b) p[`${k}:age:${t.code}`] = "“To” must be at least “From”.";
    else ok.push({ code: t.code, label: t.label, a, b, i });
  });
  for (const x of ok) for (const y of ok) if (x.i < y.i && x.a <= y.b && y.a <= x.b && !p[`${k}:age:${y.code}`]) p[`${k}:age:${y.code}`] = `The ages overlap with ${x.label}.`;
}
const dupes = (l: TextItem[]) => new Set(l.map((i) => i.text.trim().toLowerCase())).size !== l.length;

export function problems(d: Draft): Problems {
  const p: Problems = {};
  const deposit = ruleProblem(d.pay);
  if (deposit) p["section:deposit"] = deposit;
  // Accessibility: only the babies age is checked (the questions are optional, MVP).
  if (d.access.babies) {
    const age = whole(d.access.babiesAge);
    if (!(age >= 0 && age <= BABIES_AGE_MAX)) p["access:babies"] = `Enter an age, 0 to ${BABIES_AGE_MAX}.`;
  }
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
  // batch-10 §1 (owner): at least 1 destination and 1 label, on every save.
  if (!d.destinations.length) p.destinations = "Choose where the trip departs from.";
  if (!d.labels.length) p.labels = "Choose at least 1 label.";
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
  // The product-level people types are no longer on the page (owner: people live in each option);
  // they go back unchanged. Perks priced per person still use the ones that are on.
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
    const rb = o.ribbon?.trim() ?? "";
    if (rb.length > RIBBON_MAX) p[`${k}:ribbon`] = `Use ${RIBBON_MAX} characters or fewer.`;
    else if (/[\r\n]/.test(o.ribbon ?? "")) p[`${k}:ribbon`] = "One line of plain text.";
    if (o.ribbonColor?.trim() && !RIBBON_HEX.test(o.ribbonColor.trim())) p[`${k}:ribbonColor`] = "Enter a colour like #008768.";
    if (o.ribbonTextColor?.trim() && !RIBBON_HEX.test(o.ribbonTextColor.trim())) p[`${k}:ribbonTextColor`] = "Enter a colour like #ffffff.";
    names.add(n);
    if (o.description.trim().length > OPTION_DESCRIPTION_MAX) p[`${k}:description`] = `Use ${OPTION_DESCRIPTION_MAX} characters or fewer.`;
    const mins = optionMinutes(o);
    if (!o.privacy) p[`${k}:privacy`] = "Choose Yes, No or Both.";
    if (o.durationEdited && mins !== null) {
      const n = whole(o.durAmount);
      if (!(n >= 1)) p[`${k}:duration`] = "Enter a whole number above 0.";
      else if (mins > DURATION_MAX) p[`${k}:duration`] = o.durUnit === "days" ? `${DURATION_DAYS_MAX} days at most.` : `${DURATION_HOURS_MAX} hours at most.`;
    }
    scheduleProblems(o, p);
    peopleProblems(o, p);
    // Batch 19: safety items: price 0 or more (2 decimals), limit 1..20 or empty.
    for (const x of o.safety) {
      if (x.price.trim() && !(money(x.price) >= 0 && money(x.price) <= 1_000_000)) p[`${k}:safety:${x.kind}:price`] = "Enter a price (0 or more), or leave it empty (free).";
      if (x.max.trim() && !(whole(x.max) >= 1 && whole(x.max) <= SAFETY_MAX_QUANTITY)) p[`${k}:safety:${x.kind}:max`] = `1 to ${SAFETY_MAX_QUANTITY}, or empty (up to ${SAFETY_MAX_QUANTITY}).`;
    }
    if (o.itinerary.stops.length > ITINERARY_STOPS_MAX) p[`${k}:itinerary`] = `${ITINERARY_STOPS_MAX} stops at most.`;
    for (const s of o.itinerary.stops) {
      const sk = `${k}:stop:${s.key}`;
      if (!s.name.trim()) p[`${sk}:name`] = "Enter a name.";
      else if (s.name.trim().length > STOP_NAME_MAX) p[`${sk}:name`] = `Use ${STOP_NAME_MAX} characters or fewer.`;
      if (s.activity.trim().length > STOP_ACTIVITY_MAX) p[`${sk}:activity`] = `Use ${STOP_ACTIVITY_MAX} characters or fewer.`;
      if (s.minutes.trim() && !(whole(s.minutes) >= 0 && whole(s.minutes) <= STOP_MINUTES_MAX)) p[`${sk}:minutes`] = `0 to ${STOP_MINUTES_MAX} minutes.`;
    }
    if (o.included.length > LIST_MAX || o.notIncluded.length > LIST_MAX || dupes(o.included) || dupes(o.notIncluded)) p[`${k}:lists`] = `${LIST_MAX} items at most, no repeats.`;
    for (const t of optionTypes(o)) {
      // Travelers with group-size ranges: the ranges are checked instead (peopleProblems).
      if (t.code === TRAVELER && o.tranges.length) continue;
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
  // Additional information
  if (d.additionalInfo && JSON.stringify(d.additionalInfo).length > ADDITIONAL_INFO_MAX_BYTES) p["section:additional"] = "Too long: make it shorter (100 KB at most).";
  // Extras
  if (d.extras.length > 20) p["section:extras"] = "20 add-ons at most.";
  const seen = new Set<string>();
  d.extras.forEach((x) => {
    const id = x.type === "other" ? `other:${x.name.trim().toLowerCase()}` : `${x.type}:${x.item}`;
    if (x.type === "other" && !x.name.trim()) p[`extra:${x.key}:name`] = "Enter a name.";
    else if (x.type === "other" && x.name.trim().length > PERK_NAME_MAX) p[`extra:${x.key}:name`] = `Use ${PERK_NAME_MAX} characters or fewer.`;
    else if (x.type !== "other" && !x.item) p[`extra:${x.key}:name`] = "Choose an add-on.";
    else if (seen.has(id)) p[`extra:${x.key}:name`] = "Already in the list.";
    seen.add(id);
    if (x.pricing !== "included" && !(money(x.price) >= 0)) p[`extra:${x.key}:price`] = "Enter a price (0 or more).";
  });
  return p;
}

/** Which section a problem belongs to. */
export function sectionOf(key: string): SectionId {
  if (key === "section:images") return "info";
  // People types lives inside Options and prices now.
  if (key === "section:people") return "options";
  if (key.startsWith("section:")) return key.slice(8) as SectionId;
  if (["name", "slug", "category", "labels", "destinations", "overview", "description"].includes(key)) return "info";
  if (key.startsWith("opt:")) return "options";
  if (key.startsWith("people:")) return "options";
  if (key.startsWith("extra:")) return "extras";
  if (key.startsWith("faq:")) return "faq";
  if (key.startsWith("access:")) return "access";
  return "info";
}
/** The problems of one option (its "N to fix" tag). */
export const optionProblems = (p: Problems, key: string) => Object.keys(p).filter((k) => k.startsWith(`opt:${key}:`)).length;

/**
 * 400 invalid_product: reasons "path: text" (`options[0].prices[1].oldPrice`,
 * `peopleTypes[child].maxCount`, `needToKnow.whatToBring[2]` …) → the page's fields.
 * A reason the page can't place goes to its section's card ("section:<id>").
 */
export function serverProblems(err: unknown, d: Draft): Problems {
  const reasons = err instanceof ApiError ? (err.data?.reasons as unknown) : null;
  const out: Problems = {};
  if (!Array.isArray(reasons)) return out;
  const nice = (t: string) => t.replace(/^./, (c) => c.toUpperCase()).replace(/([^.])$/, "$1.");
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
    else if (head === "destinationIds") key = "destinations";
    else if (head === "overview" || head === "description") key = head;
    else if (head === "highlights") key = "section:highlights";
    else if (head === "included" || head === "notIncluded") key = "section:included";
    else if (head === "needToKnow") key = "section:info";
    else if (head === "faqs") {
      const f = idx !== undefined ? d.faqs[Number(idx)] : undefined;
      key = f && (parts[1] === "question" || parts[1] === "answer") ? `faq:${f.key}:${parts[1]}` : "section:faq";
    }
    else if (head === "trustSignals") key = "section:trust";
    else if (head === "additionalInfo") key = "section:additional";
    else if (head === "accessibility") key = parts[2] === "babiesUnderAge" ? "access:babies" : "section:access";
    else if (head === "peopleTypes") {
      const field = parts[1];
      key = idx && field && ["minAge", "maxAge", "minCount", "maxCount"].includes(field) ? `people:${idx}:${field}` : "section:people";
    } else if (head === "options") {
      const o = idx !== undefined ? d.options[Number(idx)] : undefined;
      const sub = parts[1]?.replace(/\[.*\]$/, "");
      const pi = /\[(\d+)\]/.exec(parts[1] ?? "")?.[1];
      if (!o) key = "section:options";
      else if (sub === "name" || sub === "description" || sub === "tier" || sub === "ribbon" || sub === "ribbonColor" || sub === "ribbonTextColor" || sub === "ribbonFont") key = `opt:${o.key}:${sub}`;
      else if (sub === "durationMinutes") key = `opt:${o.key}:duration`;
      else if (sub === "startTimes" || sub === "schedule") key = parts[2] === "weekdays" ? `opt:${o.key}:days` : `opt:${o.key}:times`;
      else if (sub === "people") key = peopleKey(o, parts.slice(2));
      else if (sub === "safety") {
        // Batch 19: options[i].safety[j].price|maxQuantity|kind → that item's box (j = its place in the list sent).
        const x = pi !== undefined ? o.safety[Number(pi)] : undefined;
        key = x && (parts[2] === "price" || parts[2] === "maxQuantity") ? `opt:${o.key}:safety:${x.kind}:${parts[2] === "maxQuantity" ? "max" : "price"}` : `opt:${o.key}:safety`;
      } else if (sub === "included" || sub === "notIncluded") key = `opt:${o.key}:lists`;
      else if (sub === "prices" && pi !== undefined && optionTypes(o)[Number(pi)]) key = `opt:${o.key}:${parts[2] === "oldPrice" ? "old" : "price"}:${optionTypes(o)[Number(pi)].code}`;
      else if (sub === "pickup") key = pickupKey(o, parts.slice(2));
      else if (sub === "privacy") key = `opt:${o.key}:privacy`;
      else if (sub === "itinerary") {
        const si = /\[(\d+)\]/.exec(parts[2] ?? "")?.[1];
        const s = si !== undefined ? o.itinerary.stops[Number(si)] : undefined;
        const f = ({ name: "name", activity: "activity", durationMinutes: "minutes" } as Record<string, string>)[parts[3] ?? ""];
        key = s && f ? `opt:${o.key}:stop:${s.key}:${f}` : `opt:${o.key}:itinerary`;
      }
      else if (sub === "capacity") key = `opt:${o.key}:${({ minPeople: "minPeople", maxPeople: "maxPeople", seatsPerDay: "seats" } as Record<string, string>)[parts[2]] ?? "seats"}`;
      else if (sub === "minNoticeHours") key = `opt:${o.key}:notice`;
      else if (sub === "guide" || sub === "guides") {
        // options[i].guides[j].name|… → that guide's field; the old options[i].guide.… → the default guide's.
        const gs = sub === "guides" ? (pi !== undefined ? o.guides[Number(pi)] : undefined) : (defaultGuide(o.guides) ?? o.guides[0]);
        const f = ({ type: "type", languages: "languages", otherLanguage: "other", price: "price", name: "name", extra: "extra" } as Record<string, string>)[(parts[2] ?? "").replace(/\[.*\]$/, "")];
        key = gs ? `opt:${o.key}:guide:${gs.key}:${f ?? "languages"}` : `opt:${o.key}:guides`;
      }
      else if (sub === "dropoff") key = dropoffKey(o, parts.slice(2));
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

/** `options[i].people.<rest>` → the field: a By seat card / range / its To, Price or Old price; a By vehicle row. */
function peopleKey(o: OptionRow, rest: string[]): string {
  const k = `opt:${o.key}`;
  const at = (s: string | undefined) => /\[(\d+)\]/.exec(s ?? "")?.[1];
  const vi = at(rest[0]);
  // Batch 15: people.priceRanges[j].to|price|oldPrice (a wrong "from" = the previous range's To).
  if (rest[0]?.startsWith("priceRanges")) {
    const x = vi !== undefined ? o.tranges[Number(vi)] : undefined;
    if (!x) return `${k}:tranges`;
    if (rest[1] === "from") {
      const prev = o.tranges[Number(vi) - 1];
      return prev ? `${k}:tr:${prev.key}:to` : `${k}:tranges`;
    }
    return `${k}:tr:${x.key}:${({ to: "to", price: "price", oldPrice: "old" } as Record<string, string>)[rest[1] ?? ""] ?? "to"}`;
  }
  if (!rest[0]?.startsWith("vehicles") || vi === undefined) return `${k}:people`;
  // Batch 18: vehicles[j].vehicleClassId → the card; vehicles[j].priceRanges[k].from|to|price|oldPrice → the row
  // (a wrong "from": the first row's From box, else the previous row's To, which sets it).
  const c = o.vcards[Number(vi)];
  if (!c) return `${k}:people`;
  const ck = `${k}:veh:${c.key}`;
  if (!rest[1]?.startsWith("priceRanges")) return ck;
  const ri = at(rest[1]);
  const x = ri !== undefined ? c.ranges[Number(ri)] : undefined;
  if (!x) return `${ck}:ranges`;
  if (rest[2] === "from") {
    const prev = c.ranges[Number(ri) - 1];
    return prev ? `${ck}:r:${prev.key}:to` : `${ck}:start`;
  }
  return `${ck}:r:${x.key}:${({ to: "to", price: "price", oldPrice: "old" } as Record<string, string>)[rest[2] ?? ""] ?? "to"}`;
}

/** Check a file before upload: the reason, or null when fine (the server checks the bytes too). */
export function badFile(f: File): string | null {
  if (!IMAGE_TYPES.includes(f.type)) return "Not a JPG, PNG or WebP";
  if (f.size > IMAGE_MAX_BYTES) return "Bigger than 5 MB";
  return null;
}
