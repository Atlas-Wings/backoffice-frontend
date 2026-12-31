// Module 3 · Products (design/products/v2, owner approved: layout A, section menu on the right).
// Types and calls follow Backend's contract v2 (products-api-contract.md): EUR, options with
// prices per people type, predefined people types and trust signals.
// ONE switch: PRODUCTS_MOCK. While the backend builds the API, every call goes to
// the in-browser mock (lib/products-mock.ts, same shapes). When the API is ready:
// set PRODUCTS_MOCK = false and delete the mock file.

import { ApiError, api } from "./api";
import type { ProductLabel } from "./labels";
import * as mock from "./products-mock";

export const PRODUCTS_MOCK = false;

// ---------------- types (the contract's JSON, v2) ----------------

export type By = { id: string; displayName: string | null } | null;

/** GET /config/vehicle-classes (Owner). v2: no longer linked to products. */
export type VehicleClass = {
  id: string;
  name: string;
  description: string | null;
  displayOrder: number;
  active: boolean;
  /** design/vehicle-class-images: 0..10, ordered (the first is the cover). */
  images?: VehicleClassImage[];
  /** batch-6 §2: max passengers (1..60). Older classes: null until set (needed for "By vehicle"). */
  capacity?: number | null;
  /** Owner 2026-12-31 (design/today-2026-12-31/min-passengers): the car is offered from this many people, 1..capacity;
   *  null = no minimum. Left out on PUT = unchanged, null = cleared. */
  minCapacity?: number | null;
  /** Transfer form (contract (a)): max bags 0..60, null = no limit. Left out on PUT = unchanged. */
  maxBags?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: By;
};
export type VehicleClassImage = { id: string; url: string; width?: number | null; height?: number | null; sizeBytes?: number; contentType?: string };
export const CLASS_IMAGES_MAX = 10;

/** The category tree in /products/options. Only a visible one (active, every parent active) can be picked. */
export type CategoryOption = { id: string; parentId: string | null; name: string; active: boolean; visible: boolean; children: CategoryOption[] };
/** A predefined people type (server list; it can grow). Ages = the defaults for a new product. */
export type PeopleTypeDef = { code: string; label: string; minAge: number; maxAge: number; infant: boolean };
/** A predefined trust signal; `description`: one short line (backend: the 12-signal list). */
export type TrustSignalDef = { code: string; label: string; description?: string | null };
/** GET /products/options: what the edit page needs (Managers can't read /config). */
export type ProductOptions = {
  categories: CategoryOption[];
  peopleTypes: PeopleTypeDef[];
  trustSignals: TrustSignalDef[];
  freeCancellationHours: number[];
  infantsCountTowardMax: boolean;
  currency: "EUR";
  /** design/perks (V45): the catalog and the pricings. */
  perkTypes?: PerkTypeDef[];
  perkPricings?: string[];
  /** Form settings › Time slots: the start times an option may use (missing = the whole day). */
  timeSlots?: { firstSlot: string; lastSlot: string; slotStepMinutes: number };
  /** Form settings › Booking form › Minimum notice (hours): the general one an option's own notice overrides. */
  minNoticeHours?: number | null;
};

export type ProductRow = {
  id: string;
  /** Backend a8c7721: DAY_TRIP or TRANSFER (an older server leaves it out = a day trip). */
  type?: "DAY_TRIP" | "TRANSFER";
  name: string;
  overview: string;
  categoryId: string;
  categoryPath: string[];
  mainImageUrl: string | null;
  optionCount: number;
  priceFrom: number | null;
  currency: "EUR";
  requestCount: number;
  /** Requests in January…December of the asked year (always 12; zeros until Module 4). */
  requestsPerMonth?: number[];
  /** Asked of Backend (owner's list columns): the old price of the cheapest price, seats per day, pickup. */
  priceFromOldPrice?: number | null;
  seatsPerDay?: number | null;
  pickupAvailable?: boolean | null;
  active: boolean;
  updatedAt?: string | null;
  /** Labels (design/labels): sorted by name. */
  labels?: ProductLabel[];
  /** Destinations (batch-7 §B): {id, name, colour}, A to Z. */
  destinations?: ProductLabel[];
  /** The website URL name (design/product-slug). */
  slug?: string;
};
export type ProductPage = { items: ProductRow[]; page: number; size: number; totalItems: number; totalPages: number };

export type PeopleTypeSetting = {
  code: string;
  enabled: boolean;
  minAge: number;
  maxAge: number;
  minCount: number | null;
  maxCount: number | null;
  /** In the answer only. */
  label?: string;
  infant?: boolean;
};
export type OptionPrice = { peopleType: string; price: number; oldPrice: number | null; discountPercent?: number | null };
/** Option tiers (design/option-tiers, owner): a level on the form's ticket. null = no tier. Two options may share one. */
export type OptionTier = "STARTER" | "CLASSIC" | "MOST_POPULAR" | "PREMIUM" | "ULTIMATE";
/** In order (level 1 to 5); Most popular is the highlighted one. Plain text labels (they may change later). */
export const OPTION_TIERS: { value: OptionTier; label: string }[] = [
  { value: "STARTER", label: "Starter" },
  { value: "CLASSIC", label: "Classic" },
  { value: "MOST_POPULAR", label: "Most popular" },
  { value: "PREMIUM", label: "Premium" },
  { value: "ULTIMATE", label: "Ultimate" },
];

/** The ribbon (options[i].ribbon): trimmed, 24 characters at most, one line. */
export const RIBBON_MAX = 24;
/** The strip's colour on the booking form when the option has none (booking.css .oc-rib: "our fixed green, not the accent"). */
export const RIBBON_DEFAULT_COLOR = "#008768";

export type ProductOptionItem = {
  id?: string;
  name: string;
  /** Option tiers: null or left out = no tier. */
  tier?: OptionTier | null;
  /** Owner 2026-12-26 (Backend 9e0dc34): the words on the strip of this option's card on the booking form. null = no ribbon. */
  ribbon?: string | null;
  /** Owner 2026-12-30 (Backend 1ae99d4): the strip's own colour "#rrggbb"; null or left out = today's green. Kept while the ribbon is off. */
  ribbonColor?: string | null;
  /** The strip's own font: one of the 16 Form settings font ids; null or left out = the form's font. Kept while the ribbon is off. */
  ribbonFont?: string | null;
  /** Owner 2026-12-31: the words' own colour "#rrggbb"; null or left out = Auto (dark or white by contrast). */
  ribbonTextColor?: string | null;
  /** Owner (spot-hold): false = not on the booking forms (staff still see it; bookings stay). Left out = true. */
  active?: boolean;
  description: string | null;
  durationMinutes: number | null;
  startTimes: string[];
  included: string[];
  notIncluded: string[];
  prices: OptionPrice[];
  /** Pickup of this option (design/pickup-zones). Left out (older data) = none. */
  pickup?: OptionPickup | null;
  /** design/option-capacity-guide-dropoff: each option has its own capacity, guide and drop-off. */
  capacity?: Capacity | null;
  /** Update 2: "Is this option private?" Yes / No / Both. Required on save; migrated options: null. */
  privacy?: OptionPrivacy | null;
  guide?: OptionGuide | null;
  /**
   * The option's own minimum notice in hours (0–720; 0 = until the last minute), overriding the general one.
   * null = the general one. Left out (a server before it) = the field is hidden and no key is sent.
   */
  minNoticeHours?: number | null;
  /** Several guides (design/multiple-guides). Left out (a server before it) = read `guide` as one, see optionGuides. */
  guides?: OptionGuideItem[] | null;
  dropoff?: OptionDropoff | null;
  /** design/option-itinerary: stops in order; the server computes the road route on save. */
  itinerary?: OptionItinerary | null;
  /** design/option-schedule-people-info: weekdays + fixed times or repeating windows. Left out (older data) = all days, fixed startTimes. */
  schedule?: OptionSchedule | null;
  /** People pricing per option. Left out (older data) = travelers. */
  people?: OptionPeople | null;
  /** batch-6 §1: the product perks this option includes (ids of `extras`). */
  perkIds?: string[];
  /** Batch 19: the option's safety items (booster / child seat), each kind once, in the owner's order. */
  safety?: SafetyItem[] | null;
};

// ---------------- schedule and people per option (design/option-schedule-people-info) ----------------
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const WEEKDAYS: { value: Weekday; label: string }[] = [
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
  { value: "thu", label: "Thu" },
  { value: "fri", label: "Fri" },
  { value: "sat", label: "Sat" },
  { value: "sun", label: "Sun" },
];
/** batch-6 §4: "open" = opening hours (windows), no start time. */
/** "none" (owner 2026-12-30, "No time"): a date only, the weekdays stay; no times, no windows. */
export type ScheduleMode = "fixed" | "repeating" | "open" | "none";
export type OptionSchedule = { weekdays: Weekday[]; mode: ScheduleMode; times: string[]; windows: { from: string; to: string }[]; everyMinutes: number | null };
export const EVERY_MINUTES = [15, 30, 45, 60] as const;
export const FIXED_TIMES_MAX = 48;
export const WINDOWS_MAX = 6;
export const GENERATED_TIMES_MAX = 96;
export type PeopleCode = "adult" | "senior" | "youth" | "child" | "infant";
/**
 * batch-6 §2: byVehicle = a price per whole vehicle (batch 13: whole vehicle only).
 * batch 13 (design/batch-13/by-seat-contract.md): bySeat = vehicle cards, each with seat ranges and a price per seat.
 */
export type PeopleMode = "travelers" | "byType" | "byVehicle" | "bySeat";
/** bySeat: ALL_SEATS = the range holding the seat count prices every seat. STEPPED (seat by seat) is gone in batch 15; only read. */
export type SeatRule = "ALL_SEATS" | "STEPPED";
/** One seat range of a bySeat card: whole numbers, the first `from` is 1, each next `from` = the previous `to` + 1. */
export type SeatRange = { from: number; to: number; price: number; oldPrice: number | null };
/** maxPeople in answers = the vehicle class capacity (read-only). `price` is ignored for bySeat cards; `seatRanges` only for bySeat. */
/**
 * Batch 18 (design/batch-18/vehicle-ranges-contract.md): byVehicle = per vehicle, rows "from–to people → one price for
 * the whole vehicle" (`priceRanges`). `price` in answers = the cheapest row; a vehicle with only `price` = one row
 * 1..capacity. `seatRanges` is the removed bySeat mode (read only, before migration V67).
 */
export type VehiclePrice = { vehicleClassId: string; maxPeople?: number | null; /** Read live from the class; left out when it has none. Never sent. */ minCapacity?: number | null; price?: number; priceRanges?: SeatRange[]; seatRanges?: SeatRange[] };
/** batch-10 §3, removed in batch 13 (never sent; an older answer's "SEAT" is read as bySeat). */
export type VehicleCharge = "VEHICLE" | "SEAT";
/**
 * Batch 15 (design/batch-15/pricing-ranges-contract.md): Travelers priced by group size, `people.priceRanges`.
 * The range holding the total ticket count prices every ticket (2 tickets €100 each; from 3, €90 each).
 * Left out / [] / null = the single Traveler price. With ranges the server sets prices[traveler] (the cheapest range).
 */
export type TicketRange = { from: number; to: number; price: number; oldPrice: number | null };
export type OptionPeople = { mode: PeopleMode; types: { code: PeopleCode; minAge: number; maxAge: number }[]; vehicles?: VehiclePrice[]; seatRule?: SeatRule; vehicleCharge?: VehicleCharge; priceRanges?: TicketRange[] | null };
/** Travelers: price ranges by group size. */
export const TICKET_RANGES_MAX = 10;
export const VEHICLE_ROWS_MAX = 10;
/**
 * Batch 19 (design/batch-19/safety-section-contract.md): per option, a Booster seat and a Child seat. `active` off =
 * not on the form (kept); price per unit ≥ 0 (0 = free); maxQuantity 1..20 per booking (null = up to 20); the server
 * sorts by `position` and renumbers it.
 */
export type SafetyKind = "booster" | "child_seat";
export type SafetyItem = { kind: SafetyKind; active: boolean; price: number; maxQuantity: number | null; position: number };
export const SAFETY_KINDS: { kind: SafetyKind; label: string }[] = [
  { kind: "booster", label: "Booster seat" },
  { kind: "child_seat", label: "Child seat" },
];
export const SAFETY_MAX_QUANTITY = 20;
/** Batch 18: price rows per vehicle (a migrated by-seat option has one row per group size). */
export const VEHICLE_PRICE_RANGES_MAX = 60;
/** bySeat: ranges per vehicle card. */
export const SEAT_RANGES_MAX = 10;
export const SEAT_PRICE_MAX = 1_000_000;
export const VEHICLE_CAPACITY_MAX = 60;
/** The one rule (min-passengers SPEC): a car is offered when people <= its max and, when it has one, >= its minimum. */
export const carFits = (people: number, max: number | null | undefined, min?: number | null) => (max == null || people <= max) && (min == null || people >= min);
/** "8 to 14" with a minimum, "Up to 14" without; null = no max set. */
export const passengersText = (max: number | null | undefined, min?: number | null) => (max ? (min ? `${min} to ${max}` : `Up to ${max}`) : null);
/** The 5 types, in order, with the owner's default ages. Adult is always on in "By age type". */
export const OPTION_PEOPLE_TYPES: { code: PeopleCode; label: string; minAge: number; maxAge: number }[] = [
  { code: "adult", label: "Adult", minAge: 18, maxAge: 64 },
  { code: "senior", label: "Senior", minAge: 65, maxAge: 99 },
  { code: "youth", label: "Youth", minAge: 13, maxAge: 17 },
  { code: "child", label: "Child", minAge: 4, maxAge: 12 },
  { code: "infant", label: "Infant", minAge: 0, maxAge: 3 },
];
/** Travelers mode: one price row with this code. */
export const TRAVELER = "traveler";
const hm = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : NaN);
/**
 * A window in minutes from its day's start (Backend 7927b10, option-times B): a "to" at or before "from" ends the
 * NEXT day (18:00–03:00 = 1080–1620; 18:00–00:00 = until midnight, 1080–1440). null = a time missing, or from = to.
 */
export function windowSpan(from: string, to: string): [number, number] | null {
  const a = hm(from);
  const b = hm(to);
  if (Number.isNaN(a) || Number.isNaN(b) || a === b) return null;
  return [a, b < a ? b + 1440 : b];
}
/** "ends the next day" (past midnight) / "until midnight" (ends at 00:00) / null (same day or not valid). */
export function windowEnd(from: string, to: string): "nextDay" | "midnight" | null {
  const s = windowSpan(from, to);
  return !s ? null : s[1] > 1440 ? "nextDay" : s[1] === 1440 ? "midnight" : null;
}
/**
 * The starts a repeating schedule makes, in the order of its day: from, from + every … up to and including to, per
 * window; a start after midnight (inside a window that began the evening before) is on the next day and comes last.
 */
export function repeatingStarts(windows: { from: string; to: string }[], every: number, max = GENERATED_TIMES_MAX): { time: string; nextDay: boolean }[] {
  const at = new Map<number, string>();
  if (!(every > 0)) return [];
  for (const w of windows) {
    const s = windowSpan(w.from, w.to);
    if (!s) continue;
    for (let m = s[0]; m <= s[1] && at.size <= max; m += every) {
      const c = m % 1440;
      at.set(m, `${String(Math.floor(c / 60)).padStart(2, "0")}:${String(c % 60).padStart(2, "0")}`);
    }
  }
  const seen = new Set<string>();
  return [...at.entries()]
    .sort((x, y) => x[0] - y[0])
    .filter(([, t]) => !seen.has(t) && Boolean(seen.add(t)))
    .map(([m, time]) => ({ time, nextDay: m >= 1440 }));
}
/** The start times of a schedule: fixed times, or the repeating starts (next-day ones last); open / none: none. */
export function scheduleTimes(s: OptionSchedule | null | undefined, fallback: string[] = []): string[] {
  if (!s) return [...fallback].sort();
  if (s.mode === "fixed") return [...s.times].sort();
  if (s.mode !== "repeating") return [];
  return repeatingStarts(s.windows, s.everyMinutes ?? 0, GENERATED_TIMES_MAX - 1).map((x) => x.time);
}
/** "mon" … "sun" of a YYYY-MM-DD day. */
export const weekdayOf = (date: string): Weekday => (["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const)[new Date(`${date}T00:00:00Z`).getUTCDay()];

// ---------------- itinerary per option (design/option-itinerary) ----------------
export type Admission = "included" | "free" | "notIncluded";
export const ADMISSIONS: { value: Admission; label: string }[] = [
  { value: "included", label: "Included" },
  { value: "free", label: "Free" },
  { value: "notIncluded", label: "Not included" },
];
export type ItineraryStop = { id?: string | null; name: string; lat: number; lng: number; activity: string | null; durationMinutes: number | null; admission: Admission | null };
/** geometry: an encoded polyline (precision 5). source "straight" = the road service failed. */
export type ItineraryRoute = { geometry: string; distanceKm: number; durationMinutes: number | null; source: "osrm" | "straight" };
/** The route is the server's (left out of the request). */
export type OptionItinerary = { stops: ItineraryStop[]; route?: ItineraryRoute | null };
export const ITINERARY_STOPS_MAX = 25;
export const STOP_NAME_MAX = 80;
/** Batch 12 §4: 300 → 1000. */
export const STOP_ACTIVITY_MAX = 1000;
export const STOP_MINUTES_MAX = 1440;

// ---------------- guide and drop-off per option (design/option-capacity-guide-dropoff) ----------------
export type GuideType = "driver" | "local" | "certified" | "cookingInstructor";
export type GuideLanguage = "en" | "fr" | "es" | "it" | "ar" | "other";
/** provided=false: everything else empty. price: per booking, required (≥ 0) when not included. */
export type OptionGuide = { provided: boolean; type: GuideType | null; languages: GuideLanguage[]; otherLanguage: string | null; included: boolean; price: number | null };
export const GUIDE_TYPES: { value: GuideType; label: string }[] = [
  { value: "driver", label: "Driver" },
  { value: "local", label: "Local guide" },
  { value: "certified", label: "Certified guide" },
  { value: "cookingInstructor", label: "Cooking instructor" },
];
/** The flag shown for each language (Arabic = Morocco). */
export const GUIDE_LANGUAGES: { value: GuideLanguage; label: string; flag: string | null }[] = [
  { value: "en", label: "English", flag: "GB" },
  { value: "fr", label: "French", flag: "FR" },
  { value: "es", label: "Spanish", flag: "ES" },
  { value: "it", label: "Italian", flag: "IT" },
  { value: "ar", label: "Arabic", flag: "MA" },
  { value: "other", label: "Other", flag: null },
];
export const OTHER_LANGUAGE_MAX = 40;
/**
 * Several guides per option (design/multiple-guides, API.md): the client picks one per booking. `id` left out =
 * a new guide (the server gives one); `active` left out = true; name / extra null = none (the form shows the type).
 * No Delete: a stored guide is turned off, never left out of the PUT.
 */
export type OptionGuideItem = { id?: string | null; active?: boolean; name: string | null; type: GuideType; languages: GuideLanguage[]; otherLanguage: string | null; included: boolean; price: number | null; extra: string | null };
export const GUIDES_MAX = 10;
export const GUIDE_NAME_MAX = 60;
export const GUIDE_EXTRA_MAX = 80;
/** The type's name ("Local guide"). */
export const guideTypeLabel = (t: GuideType | null | undefined) => GUIDE_TYPES.find((x) => x.value === t)?.label ?? "Guide";
/** A guide's title everywhere: its name, else its type's name. */
export const guideLabel = (g: { name?: string | null; type: GuideType | null }) => g.name?.trim() || guideTypeLabel(g.type);
/** "English, French" (Other = its text). */
export const guideLanguagesText = (g: { languages: GuideLanguage[]; otherLanguage?: string | null }) => g.languages.map((l) => (l === "other" ? g.otherLanguage || "Other" : (GUIDE_LANGUAGES.find((x) => x.value === l)?.label ?? l))).join(", ");
/**
 * The option's guides as a list. A server before multiple guides sends only `guide`: read it as one guide
 * (no id, no name), so the page works whichever side goes live first.
 */
export function optionGuides(x: { guide?: OptionGuide | null; guides?: OptionGuideItem[] | null }): OptionGuideItem[] {
  if (Array.isArray(x.guides)) return x.guides;
  const g = x.guide;
  if (!g?.provided || !g.type) return [];
  return [{ id: null, active: true, name: null, type: g.type, languages: [...(g.languages ?? [])], otherLanguage: g.otherLanguage ?? null, included: g.included ?? true, price: g.price ?? null, extra: null }];
}
/** The "default guide" (API.md): the first active included guide, else the first active guide. */
export const defaultGuide = <G extends { active?: boolean; included: boolean }>(list: G[]): G | null => list.find((g) => g.active !== false && g.included) ?? list.find((g) => g.active !== false) ?? null;
export type OptionPrivacy = "private" | "shared" | "both";
export const PRIVACY_CHOICES: { value: OptionPrivacy; label: string }[] = [
  { value: "private", label: "Yes" },
  { value: "shared", label: "No" },
  { value: "both", label: "Both" },
];
/** Update 2: the duration as one whole number of days OR hours, at most 7 days (168 h). */
export const DURATION_HOURS_MAX = 168;
/** batch 13 (design/batch-13/dropoff-radius-contract.md): "radius" = rings around a center, like pickup radius. */
export type DropoffMode = "none" | "samePickup" | "other" | "radius";
/** other: exactly one point, a named map pin OR a typed address. Free. radius: center + rings (price per booking); only then. */
export type OptionDropoff = { mode: DropoffMode; place: { name: string; lat: number; lng: number } | null; address: string | null; center?: PickupCenter | null; rings?: PickupRing[] };
export const DROPOFF_ADDRESS_MAX = 200;
export const DROPOFF_NAME_MAX = 80;
export const OPTION_MAX_PEOPLE = 999;
export const OPTION_SEATS_MAX = 10000;
/** "Local guide · English, French, German" (the booking pages). */
export function guideText(g: { type: GuideType | null; languages: GuideLanguage[]; otherLanguage?: string | null }): string {
  const type = GUIDE_TYPES.find((t) => t.value === g.type)?.label ?? "Guide";
  const langs = g.languages.map((l) => (l === "other" ? g.otherLanguage || "Other" : (GUIDE_LANGUAGES.find((x) => x.value === l)?.label ?? l)));
  return langs.length ? `${type} · ${langs.join(", ")}` : type;
}
/** "Same as pickup", the place's name, or the address; null = no drop-off. */
export function dropoffText(d: { mode: DropoffMode; place: { name: string } | null; address: string | null } | null | undefined): string | null {
  if (!d || d.mode === "none") return null;
  if (d.mode === "samePickup") return "Same as pickup";
  // A radius booking's copy: the address the customer gave, if any.
  if (d.mode === "radius") return d.address || "In the drop-off zone";
  return d.place?.name || d.address || null;
}

// ---------------- pickup zones per option (design/pickup-zones) ----------------
export type PickupMode = "none" | "places" | "radius";
/** price: per booking; null or 0 = free. */
export type PickupPlace = { id?: string | null; name: string; lat: number; lng: number; price: number | null };
export type PickupRing = { id?: string | null; radiusKm: number; price: number | null };
export type PickupCenter = { lat: number; lng: number; label?: string | null };
export type OptionPickup = { mode: PickupMode; note: string | null; places: PickupPlace[]; center: PickupCenter | null; rings: PickupRing[] };
export const PICKUP_PLACES_MAX = 30;
export const PICKUP_PLACE_NAME_MAX = 80;
export const PICKUP_RINGS_MAX = 10;
export const PICKUP_RADIUS_MAX_KM = 300;
/** The map's first view (owner): Marrakech. */
export const MAP_HOME = { lat: 31.6295, lng: -7.9811, zoom: 11 };
export type NeedToKnow = { whatToBring: string[]; notAllowed: string[]; accessibility: string[]; additionalInfo: string[] };
/** seatsPerDay null = unlimited (Update 3). */
export type Capacity = { minPeople: number; maxPeople: number; seatsPerDay: number | null };
/** Batch 11: "default" = use Form settings › Booking form › Online payment's default rule (value and full are then null / ignored). */
export type Payment = { depositType: "default" | "none" | "fixed" | "percent"; depositValue: number | null; allowFullPayment: boolean };
/** design/perks: Type → Perk (catalog item; Other = a free name) → Pricing → Price. "meal" is gone. */
export type ExtraType = "food_drinks" | "accommodation" | "transport" | "experience" | "fees" | "other";
export type ExtraPricing = "included" | "perPerson" | "perGroup";
export type Extra = {
  id?: string | null;
  type: ExtraType;
  /** The catalog item; null for Other. */
  item?: string | null;
  /** Other: the free name (1..80). Others: the catalog's label (sent as null). */
  name: string | null;
  pricing: ExtraPricing;
  /** null when included; ≥ 0 otherwise. */
  price?: number | null;
  /** Batch 12 §3: always added on the form (Per person / Per group only; false for Included). */
  required?: boolean;
  /** Older data only (no longer sent). */
  peopleTypePrices?: { peopleType: string; price: number }[] | null;
};
/** The perks catalog (design/perks, V45: GET /products/options `perkTypes`). */
export type PerkTypeDef = { code: ExtraType; label: string; items: { code: string; label: string }[] };
/** Fallback only, when the options answer has no `perkTypes` (the server's list is the one used). */
export const PERK_CATALOG: PerkTypeDef[] = [
  { code: "food_drinks", label: "Food & drinks", items: [["coffee_tea", "Coffee or tea"], ["breakfast", "Breakfast"], ["brunch", "Brunch"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snacks", "Snacks"], ["bottled_water", "Bottled water"]].map(([code, label]) => ({ code, label })) },
  { code: "accommodation", label: "Hotel & accommodation", items: [["hotel_night", "Hotel night"], ["riad_night", "Riad night"], ["desert_camp_night", "Desert camp night"], ["room_upgrade", "Room upgrade"]].map(([code, label]) => ({ code, label })) },
  { code: "transport", label: "Transportation & amenities", items: [["ac_vehicle", "Air-conditioned vehicle"], ["private_transport", "Private transportation"], ["wifi_on_board", "Wi-Fi on board"], ["luxury_transport", "Luxury transportation"]].map(([code, label]) => ({ code, label })) },
  { code: "experience", label: "Experience", items: [["camel_ride", "Camel ride"], ["quad", "Quad"], ["buggy", "Buggy"]].map(([code, label]) => ({ code, label })) },
  { code: "fees", label: "Fees", items: [["admission_fee", "Admission fee"], ["entrance_fee", "Entrance fee"], ["gratuities", "Gratuities"], ["local_guide", "Local guide"]].map(([code, label]) => ({ code, label })) },
  { code: "other", label: "Other", items: [] },
];
export const PERK_NAME_MAX = 80;
/** A perk's shown name: the catalog label (the server also sets it as `name`), or the free name (Other). */
export const perkName = (x: Pick<Extra, "type" | "item" | "name">, catalog: PerkTypeDef[] = PERK_CATALOG) =>
  (x.type !== "other" && catalog.find((t) => t.code === x.type)?.items.find((i) => i.code === x.item)?.label) || x.name || "";
/** "Included", "€12 per person", "€60 per group". */
export const perkPriceText = (x: Pick<Extra, "pricing" | "price">, eur: (n: number) => string) =>
  x.pricing === "included" ? "Included" : `${eur(x.price ?? 0)} ${x.pricing === "perPerson" ? "per person" : "per group"}`;

/** A question and its answer on the product page (design/product-faq). */
export type ProductFaqInput = { question: string; answer: string };

/** design/product-accessibility: null = not answered yet (all optional for saving). */
export type Difficulty = "easy" | "moderate" | "challenging";
export type Accessibility = {
  wheelchair: boolean | null;
  /** Asked only when wheelchair = true (else null). */
  allSurfacesAccessible: boolean | null;
  stroller: boolean | null;
  serviceAnimals: boolean | null;
  notSuitableFor: { babiesUnderAge: number | null; backProblems: boolean; pregnant: boolean; heartProblems: boolean };
  difficulty: Difficulty | null;
};
export const BABIES_AGE_MAX = 17;
export const DIFFICULTIES: { value: Difficulty; label: string; description: string }[] = [
  { value: "easy", label: "Easy", description: "Most travelers can participate." },
  { value: "moderate", label: "Moderate", description: "Travelers should have a moderate physical fitness level." },
  { value: "challenging", label: "Challenging", description: "Travelers should have a strong physical fitness level." },
];
export type ProductFaq = ProductFaqInput & { id?: string };

/** POST / PUT /products (always the full product; a list left out = empty). */
export type ProductRequest = {
  name: string;
  categoryId: string;
  overview: string;
  description: string | null;
  highlights: string[];
  included: string[];
  notIncluded: string[];
  needToKnow: NeedToKnow;
  trustSignals: string[];
  peopleTypes: PeopleTypeSetting[];
  options: ProductOptionItem[];
  freeCancellationHours: number | null;
  pickup: { available: boolean; note: string | null };
  capacity: Capacity;
  payment?: Payment;
  extras: Extra[];
  active?: boolean;
  /** Labels (design/labels). Update: left out = they stay as they are; [] removes them all. */
  labelIds?: string[];
  /** Destinations (batch-5 §4): the full list; left out = they stay. */
  destinationIds?: string[];
  /** FAQ (design/product-faq): the full list, in order. */
  faqs?: ProductFaqInput[];
  /** The website URL name (design/product-slug). Create: left out = made from the name. Update: left out = stays. */
  slug?: string | null;
  /** design/product-accessibility. */
  accessibility?: Accessibility | null;
  /** design/option-schedule-people-info: Tiptap JSON; the server makes the html. null = none. */
  additionalInfo?: { content: Record<string, unknown>; html?: string } | null;
};
export const ADDITIONAL_INFO_MAX_BYTES = 100_000;

export type ProductImage = { id: string; url: string; contentType?: string; sizeBytes?: number; position: number; main: boolean };

/** GET /products/{id}. */
export type Product = ProductRequest & {
  id: string;
  categoryPath: { id: string; name: string }[];
  images: ProductImage[];
  optionCount: number;
  priceFrom: number | null;
  currency: "EUR";
  requestCount: number;
  canDelete: boolean;
  active: boolean;
  /** Labels (design/labels): sorted by name. */
  labels?: ProductLabel[];
  /** Destinations (batch-5 §4), sorted by name. */
  destinations?: ProductLabel[];
  /** FAQ (design/product-faq), in order. */
  faqs?: ProductFaq[];
  createdAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: By;
};

/** Requests per month of a year (built from the rows' requestsPerMonth). */
export type ProductMonth = { start: string; month: number; requests: number };
export type ProductStatsLine = { productId: string; requests: number; series: ProductMonth[] };

// The calendar (day overrides, v3) has its own client: lib/product-calendar.ts.

// ---------------- paths ----------------

const enc = encodeURIComponent;
export const PRODUCT_PATHS = {
  options: "/products/options",
  list: "/products?size=100&sort=name",
  products: "/products",
  product: (id: string) => `/products/${enc(id)}`,
  active: (id: string, on: boolean) => `/products/${enc(id)}/${on ? "activate" : "deactivate"}`,
  images: (id: string) => `/products/${enc(id)}/images`,
  imagesOrder: (id: string) => `/products/${enc(id)}/images/order`,
  image: (id: string, imageId: string) => `/products/${enc(id)}/images/${enc(imageId)}`,
  slugAvailable: (slug: string, excludeId?: string | null) => `/products/slug-available?${new URLSearchParams({ slug, ...(excludeId ? { excludeId } : {}) })}`,
  classes: "/config/vehicle-classes",
  classItem: (id: string) => `/config/vehicle-classes/${enc(id)}`,
  classActive: (id: string, on: boolean) => `/config/vehicle-classes/${enc(id)}/${on ? "activate" : "deactivate"}`,
  classOrder: "/config/vehicle-classes/order",
  // design/vehicle-class-images (mirrors the product image calls), under the classes' own path.
  classImages: (id: string) => `/config/vehicle-classes/${enc(id)}/images`,
  classImagesOrder: (id: string) => `/config/vehicle-classes/${enc(id)}/images/order`,
  classImage: (id: string, imageId: string) => `/config/vehicle-classes/${enc(id)}/images/${enc(imageId)}`,
  // design/option-itinerary: the road line while editing, and a retry for a saved straight line.
  routePreview: "/routing/preview",
  optionRoute: (id: string, optionId: string) => `/products/${enc(id)}/options/${enc(optionId)}/itinerary/route`,
};

// ---------------- booking link ----------------

/**
 * The public booking form (design/bookings/public-api-contract.md). The one place for its
 * address: NEXT_PUBLIC_BOOKING_FORM_URL overrides it (e.g. a test form).
 */
export const BOOKING_FORM_URL = (process.env.NEXT_PUBLIC_BOOKING_FORM_URL || "https://book.atlaswings.ma").replace(/\/+$/, "");
/** "https://book.atlaswings.ma/?aw_brand=<brand publicId>&aw_product=<product id>". */
export const bookingLink = (brandPublicId: string, productId: string) =>
  `${BOOKING_FORM_URL}/?aw_brand=${encodeURIComponent(brandPublicId)}&aw_product=${encodeURIComponent(productId)}`;
/** A brand for the link picker (from GET /config/brands, Owner only). */
export type LinkBrand = { id: string; publicId: string; name: string; websiteUrl: string; active: boolean; /** The logo address (with its ?v=); left out = built from the id. */ logoUrl?: string | null };

// ---------------- calls (mock or real) ----------------

export const productsApi = {
  options: (): Promise<ProductOptions> => (PRODUCTS_MOCK ? mock.options() : api<ProductOptions>(PRODUCT_PATHS.options)),
  /** The ACTIVE brands, for "Copy booking link" (the list may come as an array or a page). */
  brands: async (): Promise<LinkBrand[]> => {
    const data = PRODUCTS_MOCK ? await mock.brands() : await api<unknown>("/config/brands");
    const list = Array.isArray(data) ? (data as LinkBrand[]) : ((data as { items?: LinkBrand[] })?.items ?? []);
    return list.filter((b) => b.active && b.publicId);
  },
  /** The lists are small for now: one page of 100, then search / filter / sort in the browser. */
  list: async (year = new Date().getFullYear()): Promise<ProductRow[]> => (PRODUCTS_MOCK ? mock.list(year) : (await api<ProductPage>(`${PRODUCT_PATHS.list}&year=${year}`)).items),
  get: (id: string): Promise<Product> => (PRODUCTS_MOCK ? mock.get(id) : api<Product>(PRODUCT_PATHS.product(id))),
  save: (id: string | null, body: ProductRequest): Promise<Product> =>
    PRODUCTS_MOCK ? mock.save(id, body) : api<Product>(id ? PRODUCT_PATHS.product(id) : PRODUCT_PATHS.products, { method: id ? "PUT" : "POST", body }),
  remove: async (id: string): Promise<void> => {
    if (PRODUCTS_MOCK) return mock.remove(id);
    await api(PRODUCT_PATHS.product(id), { method: "DELETE" });
  },
  setActive: (id: string, on: boolean): Promise<Product> => (PRODUCTS_MOCK ? mock.setActive(id, on) : api<Product>(PRODUCT_PATHS.active(id, on), { method: "POST" })),
  /** Adds the image last on a SAVED product; `progress` gets 0–100. */
  upload: (productId: string, file: File, progress: (pct: number) => void): Promise<ProductImage> =>
    PRODUCTS_MOCK ? mock.upload(productId, file, progress) : uploadImage(PRODUCT_PATHS.images(productId), file, progress),
  orderImages: (productId: string, ids: string[]): Promise<ProductImage[]> =>
    PRODUCTS_MOCK ? mock.orderImages(productId, ids) : api<ProductImage[]>(PRODUCT_PATHS.imagesOrder(productId), { method: "PUT", body: { ids } }),
  removeImage: async (productId: string, imageId: string): Promise<void> => {
    if (PRODUCTS_MOCK) return mock.removeImage(productId, imageId);
    await api(PRODUCT_PATHS.image(productId, imageId), { method: "DELETE" });
  },
  /** The road line between the stops, before saving (design/option-itinerary). */
  routePreview: (points: { lat: number; lng: number }[]): Promise<ItineraryRoute> =>
    PRODUCTS_MOCK ? Promise.reject(new Error("mock")) : api<ItineraryRoute>(PRODUCT_PATHS.routePreview, { method: "POST", body: { points } }),
  /** Recompute a saved option's route (it was saved with straight lines). Answers the route or the itinerary. */
  retryRoute: async (productId: string, optionId: string): Promise<ItineraryRoute | null> => {
    const r = await api<ItineraryRoute | OptionItinerary>(PRODUCT_PATHS.optionRoute(productId, optionId), { method: "POST" });
    return r && "geometry" in r ? r : ((r as OptionItinerary | null)?.route ?? null);
  },
  /** A hint while typing (the save checks again). Needs products.create or products.edit. */
  slugAvailable: (slug: string, excludeId?: string | null): Promise<SlugCheck> => api<SlugCheck>(PRODUCT_PATHS.slugAvailable(slug, excludeId)),
  classes: (): Promise<VehicleClass[]> => (PRODUCTS_MOCK ? mock.classes() : api<VehicleClass[]>(PRODUCT_PATHS.classes)),
  saveClass: (id: string | null, body: { name: string; description: string | null; capacity?: number | null; minCapacity?: number | null }): Promise<VehicleClass> =>
    PRODUCTS_MOCK ? mock.saveClass(id, body) : api<VehicleClass>(id ? PRODUCT_PATHS.classItem(id) : PRODUCT_PATHS.classes, { method: id ? "PUT" : "POST", body }),
  setClassActive: (id: string, on: boolean): Promise<VehicleClass> =>
    PRODUCTS_MOCK ? mock.setClassActive(id, on) : api<VehicleClass>(PRODUCT_PATHS.classActive(id, on), { method: "POST" }),
  /** One file; `progress` gets 0–100. The answer: the class's images (the contract), or the one image. */
  uploadClassImage: async (classId: string, file: File, progress: (pct: number) => void): Promise<VehicleClassImage[]> => {
    const r = (await uploadImage(PRODUCT_PATHS.classImages(classId), file, progress)) as unknown;
    return Array.isArray(r) ? (r as VehicleClassImage[]) : [r as VehicleClassImage];
  },
  orderClassImages: (classId: string, ids: string[]): Promise<VehicleClassImage[]> => api<VehicleClassImage[]>(PRODUCT_PATHS.classImagesOrder(classId), { method: "PUT", body: { ids } }),
  removeClassImage: async (classId: string, imageId: string): Promise<void> => {
    await api(PRODUCT_PATHS.classImage(classId, imageId), { method: "DELETE" });
  },
  orderClasses: (ids: string[]): Promise<VehicleClass[]> => (PRODUCTS_MOCK ? mock.orderClasses(ids) : api<VehicleClass[]>(PRODUCT_PATHS.classOrder, { method: "PUT", body: { ids } })),
};

/** A row's months as a chart line (month start dates; missing = zeros). */
export function monthLine(row: Pick<ProductRow, "id" | "requestsPerMonth">, year: number): ProductStatsLine {
  const m = row.requestsPerMonth?.length === 12 ? row.requestsPerMonth : Array.from({ length: 12 }, () => 0);
  const series = m.map((requests, i) => ({ start: `${year}-${String(i + 1).padStart(2, "0")}-01`, month: i + 1, requests }));
  return { productId: row.id, requests: m.reduce((n, x) => n + x, 0), series };
}

const IMAGE_ERRORS: Record<string, string> = {
  invalid_image: "Not a JPG, PNG or WebP",
  file_too_large: "Bigger than 5 MB",
  too_many_images: "20 images at most",
};

/** Multipart "file" (the JSON helper can't send files; XHR gives the progress). Same CSRF header as lib/api. */
function uploadImage(path: string, file: File, progress: (pct: number) => void): Promise<ProductImage> {
  const token = () => document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.slice(11);
  return new Promise((resolve, reject) => {
    const go = () => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api${path}`);
      xhr.setRequestHeader("Accept", "application/json");
      xhr.setRequestHeader("X-XSRF-TOKEN", decodeURIComponent(token() ?? ""));
      xhr.upload.onprogress = (e) => e.lengthComputable && progress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve(JSON.parse(xhr.responseText) as ProductImage);
        let code = "unknown_error";
        try {
          code = (JSON.parse(xhr.responseText) as { error?: string }).error ?? code;
        } catch {
          // Not JSON.
        }
        reject(new ApiError(xhr.status, code, IMAGE_ERRORS[code] ?? "Could not upload"));
      };
      xhr.onerror = () => reject(new ApiError(0, "network_error", "Could not upload"));
      const body = new FormData();
      body.append("file", file);
      xhr.send(body);
    };
    if (token()) go();
    else void fetch("/api/auth/csrf", { credentials: "same-origin" }).finally(go);
  });
}
export const imageError = (err: unknown) => (err instanceof ApiError ? (IMAGE_ERRORS[err.code] ?? err.message) : "Could not upload");

// ---------------- rules (the backend checks the same) ----------------

export const CURRENCY = "EUR";
export const NAME_MAX = 120;
export const OVERVIEW_MAX = 160;
export const DESCRIPTION_MAX = 5000;
export const ITEM_MAX = 120;
export const HIGHLIGHTS_MAX = 10;
export const LIST_MAX = 30;
export const KNOW_MAX = 20;
export const OPTIONS_MAX = 20;
export const OPTION_NAME_MAX = 80;
export const OPTION_DESCRIPTION_MAX = 160;
export const PICKUP_NOTE_MAX = 200;
export const DURATION_MAX = 10080;
/** The duration boxes (owner): days + hours. 7 days at most (DURATION_MAX). */
export const DURATION_DAYS_MAX = Math.floor(DURATION_MAX / 1440);
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGES_MAX = 20;
/** FAQ (design/product-faq). */
export const FAQ_MAX = 20;
export const FAQ_QUESTION_MAX = 200;
export const FAQ_ANSWER_MAX = 2000;

// ---------------- website URL name (design/product-slug) ----------------

export type SlugCheck = { available: boolean; normalized: string | null; reason: "invalid" | "reserved" | "taken" | null };
export const SLUG_MIN = 3;
export const SLUG_MAX = 80;
export const SLUG_RULE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SLUG_RESERVED = new Set(["new", "edit", "api", "admin", "login", "logout", "search", "product", "products", "category", "categories", "book", "booking", "bookings", "cart", "checkout", "settings", "public", "static", "assets", "www"]);
/**
 * The server's cleaning: lower case, no accents, every other character → "-", no repeats.
 * `typing`: keep one hyphen at the end (the next word comes); otherwise drop it.
 * "  Valet  Eureka_Été! " → "valet-eureka-ete".
 */
export function slugify(text: string, typing = false): string {
  const s = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "");
  return (typing ? s : s.replace(/-+$/, "")).slice(0, SLUG_MAX + (typing ? 1 : 0));
}

const euroFmt = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
/** "€20", "€12.50" ("—" when there is no price). */
export const euro = (n: number | null | undefined) => (n == null ? "—" : euroFmt.format(n));
/** Days + hours (owner): "2 days 3 h", "5 h", "1 day". Older values that aren't whole hours keep their minutes ("1 h 30 min"). */
export function durationText(minutes: number | null | undefined) {
  if (!minutes) return null;
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return [d ? `${d} ${d === 1 ? "day" : "days"}` : "", h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
}
/** The form's discount: round((1 − price ÷ old price) × 100), only when old price > price. */
export const discountOf = (price: number, oldPrice: number | null) => (oldPrice != null && oldPrice > price && oldPrice > 0 ? Math.round((1 - price / oldPrice) * 100) : null);
export const pathText = (parts: string[]) => parts.join(" › ");

/** Every option of the tree, with its level and path. */
export function walkOptions(roots: CategoryOption[], visit: (c: CategoryOption, depth: number, path: string[]) => void) {
  const go = (c: CategoryOption, depth: number, trail: string[]) => {
    const path = [...trail, c.name];
    visit(c, depth, path);
    for (const k of c.children ?? []) go(k, depth + 1, path);
  };
  for (const r of roots) go(r, 0, []);
}
/** The path of a category id, top first ([] if not found). */
export function optionPath(roots: CategoryOption[], id: string | null | undefined): string[] {
  let hit: string[] = [];
  if (id) walkOptions(roots, (c, _d, path) => c.id === id && (hit = path));
  return hit;
}
