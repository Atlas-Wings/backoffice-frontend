// Module 3 · Product calendar v3 (design/products/calendar-v3, owner approved).
// Backend contract: design/products/calendar-v3/api-contract.md (product_day_overrides).
// CALENDAR_MOCK = true sends every call to lib/product-calendar-mock.ts (same shapes, in memory).

import { ApiError, api, errorMessage } from "./api";
import * as mock from "./product-calendar-mock";
import { PRODUCTS_MOCK, type Product } from "./products";

/** Follows the products switch: the calendar's product ids come from the same place. */
export const CALENDAR_MOCK = PRODUCTS_MOCK;

// ---------------- types (the contract's JSON) ----------------

/** The API's price change: always a positive value + a direction. */
export type ApiPriceChange = { direction: "raise" | "lower"; type: "percent" | "amount"; value: number };
/** In the app: + / − a percent or an amount in € (negative = lower). */
export type PriceChange = { type: "percent" | "amount"; value: number };

/** What the owner changed for one day. */
export type DayOverride = { active: boolean; seatsLimit: number | null; priceChange: PriceChange | null };

/** Seats per start time. Not in the API (counts are 0 until Module 4); the mock sends made-up ones. */
export type StartTimeLoad = { time: string; seats: number; bookings: number };

export type CalendarDay = {
  date: string; // YYYY-MM-DD (Africa/Casablanca)
  /** false = not offered on the form (hatched "Inactive"). */
  active: boolean;
  /** The day's seats limit (override or the product's); null = unlimited (Update 3): never full. */
  seatsLimit: number | null;
  /** 0 until Module 4. */
  seatsTaken: number;
  bookings: number;
  full: boolean;
  past: boolean;
  /** The product price (Adult price of the cheapest option): the crossed old price when changed. */
  basePrice: number | null;
  /** The price of this day (the tag). */
  price: number | null;
  /** The day has changes (the ring). */
  custom: boolean;
  override: DayOverride | null;
  startTimes?: StartTimeLoad[];
};

/** GET /products/{id}/calendar?from=&to= (both included, at most 366 days). */
export type CalendarRange = {
  productId: string;
  from: string;
  to: string;
  today: string;
  currency: "EUR";
  /** The option shown (V34: seats and day changes are per option). */
  optionId?: string | null;
  optionName?: string | null;
  /** The option's seats per day and base price (its Adult price, else its lowest). */
  /** null = unlimited (Update 3). */
  seatsPerDay: number | null;
  basePrice: number | null;
  /** Product switch off = no day is on the form. */
  productActive: boolean;
  days: CalendarDay[];
};

/** PUT /products/{id}/calendar/days: only what is sent changes. */
export type DaysChange = { dates: string[]; active?: boolean; seatsLimit?: number; priceChange?: PriceChange; /** The options it applies to (left out = every option). */ optionIds?: string[] };

type ApiOverride = { active: boolean; seatsLimit: number | null; priceChange: ApiPriceChange | null };
export type ApiDay = Omit<CalendarDay, "override"> & { override: ApiOverride | null };
export type ApiCalendar = Omit<CalendarRange, "days"> & { days: ApiDay[] };
export type ApiDaysChange = { dates: string[]; active?: boolean; seatsLimit?: number; price?: ApiPriceChange; optionIds?: string[] };

export const toApiChange = (c: PriceChange): ApiPriceChange => ({ direction: c.value < 0 ? "lower" : "raise", type: c.type, value: Math.abs(c.value) });
export const fromApiChange = (c: ApiPriceChange): PriceChange => ({ type: c.type, value: c.direction === "lower" ? -c.value : c.value });
const fromApiDay = (d: ApiDay): CalendarDay => ({ ...d, override: d.override ? { ...d.override, priceChange: d.override.priceChange ? fromApiChange(d.override.priceChange) : null } : null });
const fromApiCalendar = (c: ApiCalendar): CalendarRange => ({ ...c, days: c.days.map(fromApiDay) });

// ---------------- paths + calls ----------------

const enc = encodeURIComponent;
export const CALENDAR_PATHS = {
  range: (id: string, from: string, to: string, optionId?: string | null) => `/products/${enc(id)}/calendar?from=${from}&to=${to}${optionId ? `&optionId=${enc(optionId)}` : ""}`,
  days: (id: string) => `/products/${enc(id)}/calendar/days`,
};
/** The API's limit for one GET and one change. */
export const MAX_RANGE_DAYS = 366;

export const calendarApi = {
  /** `optionId` left out = the first option. */
  range: async (id: string, from: string, to: string, optionId?: string | null): Promise<CalendarRange> =>
    fromApiCalendar(CALENDAR_MOCK ? await mock.range(id, from, to) : await api<ApiCalendar>(CALENDAR_PATHS.range(id, from, to, optionId))),
  change: async (id: string, c: DaysChange): Promise<CalendarDay[]> => {
    const body: ApiDaysChange = { dates: c.dates, active: c.active, seatsLimit: c.seatsLimit, price: c.priceChange ? toApiChange(c.priceChange) : undefined, optionIds: c.optionIds };
    const r = CALENDAR_MOCK ? await mock.change(id, body) : await api<{ days: ApiDay[] }>(CALENDAR_PATHS.days(id), { method: "PUT", body });
    return r.days.map(fromApiDay);
  },
  /** Back to the product settings (price, seats limit, active). */
  reset: async (id: string, dates: string[], optionIds?: string[]): Promise<CalendarDay[]> => {
    const r = CALENDAR_MOCK ? await mock.reset(id, dates) : await api<{ days: ApiDay[] }>(CALENDAR_PATHS.days(id), { method: "DELETE", body: { dates, optionIds } });
    return r.days.map(fromApiDay);
  },
};

/** 400 invalid_day_change: the server's reasons ("price.value: a price can't go below 0 (…)") as plain sentences. */
export function calendarError(e: unknown): string {
  if (e instanceof ApiError) {
    const reasons = e.data?.reasons;
    if (Array.isArray(reasons) && reasons.length) {
      return reasons
        .map((r) => String(r).replace(/^[\w.[\]]+:\s*/, ""))
        .map((r) => r.charAt(0).toUpperCase() + r.slice(1))
        .join(" ");
    }
    if (e.code === "product_not_found") return "This product no longer exists.";
    if (e.code === "invalid_range") return "These dates can't be shown.";
  }
  return errorMessage(e);
}

// ---------------- rules ----------------

/** Amber from 75% of the seats limit (owner decision; one setting). */
export const WARN_AT = 0.75;
export const SEATS_LIMIT_MAX = 10000;
export const RAISE_PERCENT_MAX = 1000;
export const AMOUNT_MAX = 1_000_000;

/** ok < 75% · warn 75–99% · full · past (grey) · off (inactive). */
export type DayStatus = "ok" | "warn" | "full" | "past" | "off";
export function dayStatus(d: CalendarDay, today: string): DayStatus {
  if (!d.active) return "off";
  if (d.past || d.date < today) return "past";
  // Unlimited (null): never full (Update 3).
  if (d.seatsLimit == null) return "ok";
  if (d.full || (d.seatsLimit > 0 && d.seatsTaken >= d.seatsLimit)) return "full";
  return d.seatsLimit > 0 && d.seatsTaken / d.seatsLimit >= WARN_AT ? "warn" : "ok";
}
export const STATUS_TEXT: Record<DayStatus, string> = { ok: "space left", warn: "filling up", full: "full", past: "past day", off: "inactive" };

export const isCustom = (d: CalendarDay) => d.custom;
/** Price changed = the accent tag + the crossed product price. */
export const priceChanged = (d: CalendarDay) => d.price != null && d.basePrice != null && d.price !== d.basePrice;

/** Half up to 2 decimals (as the backend). */
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** A price after the day's change (the backend formula): percent = price × (100 ± v) / 100, amount = price ± v; never under 0. */
export function applyChange(price: number, change: PriceChange | null | undefined) {
  if (!change || !change.value) return price;
  const next = change.type === "percent" ? (price * (100 + change.value)) / 100 : price + change.value;
  return Math.max(0, round2(next));
}
/** "+20%", "−€5". */
export function changeText(c: PriceChange) {
  const sign = c.value > 0 ? "+" : "−";
  const v = Math.abs(c.value);
  return c.type === "percent" ? `${sign}${v}%` : `${sign}€${v}`;
}

/** The product's start times (every option), sorted. */
export const productTimes = (p: Pick<Product, "options">) => [...new Set(p.options.flatMap((o) => o.startTimes))].sort();
/** The day's seats per start time (0 until Module 4 when the API doesn't send them). */
export const dayTimes = (d: CalendarDay, times: string[]): StartTimeLoad[] => times.map((time) => d.startTimes?.find((s) => s.time === time) ?? { time, seats: 0, bookings: 0 });

// ---------------- dates (plain YYYY-MM-DD strings, UTC math) ----------------

export const casablancaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
export const utc = (day: string) => new Date(`${day}T00:00:00Z`);
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
export const addMonths = (day: string, n: number) => {
  const d = utc(`${day.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
};
/** 0 = Monday … 6 = Sunday. */
export const weekday = (day: string) => (utc(day).getUTCDay() + 6) % 7;
export const mondayOf = (day: string) => addDays(day, -weekday(day));
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
export const monthEnd = (day: string) => addDays(addMonths(day, 1), -1);
export const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 86400000);
/** Every day from a to b (both included). */
export function dayList(a: string, b: string) {
  const out: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}

/** A seats limit as text: "20", or "∞" when unlimited (Update 3). */
export const limitText = (n: number | null | undefined) => (n == null ? "∞" : String(n));
