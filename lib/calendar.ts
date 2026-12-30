// Module 5 · the global Calendar (Workspace › Calendar, design/calendar/v1, owner approved).
// All bookings of all products by day, and two quick functions on selected days:
// Stop reservations and Raise the price (the rules, listed in the rail).
// Backend contract: design/calendar/api-contract.md (v1). GLOBAL_CAL_MOCK sends every
// call to lib/calendar-mock.ts (same shapes, in memory). It follows BOOKINGS_MOCK,
// because a booking opens with the Bookings API (GET /bookings/{id}).

import { api, ApiError, errorMessage } from "./api";
import * as mock from "./calendar-mock";
import { BOOKINGS_MOCK, type Assignee, type BookingStatus, type PaymentStatus, type ScheduleKind, type TimeWindow } from "./bookings";
import { calendarApi, type CalendarDay } from "./product-calendar";

export const GLOBAL_CAL_MOCK = BOOKINGS_MOCK;

// ---------------- types (the contract's JSON) ----------------

/** % or € on top of the product price. Only raises in v1 (lower comes later). */
export type Raise = { type: "percent" | "amount"; value: number };
export type RuleKind = "STOP" | "RAISE";
/** Batch 12 §6 (api-contract): OPTION = one option of one product: `scopeId` = the product, `optionId` = the option. RAISE and STOP. */
export type ScopeType = "ALL" | "CATEGORY" | "BRAND" | "PRODUCT" | "OPTION";

/** A booking in a day (click → GET /bookings/{id}). */
export type CalBooking = {
  id: string;
  reference: string;
  /** null = a time-slot option or no time (see timeText in lib/bookings). */
  startTime: string | null;
  /** Owner 2026-12-30 (Backend 7927b10): "01:00 (next day)", mode, windows. */
  startsNextDay?: boolean;
  scheduleMode?: ScheduleKind | null;
  scheduleWindows?: TimeWindow[] | null;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  productId: string;
  productName: string;
  optionName: string;
  peopleCount: number;
  customerName: string;
  assignedTo: Assignee | null;
  /** Mock only: a sample booking that the Bookings API doesn't know. */
  sample?: boolean;
};
/** Added by the page: the booking's day and the product picture. */
export type DayBooking = CalBooking & { tripDate: string; imageUrl: string | null };

export type DayRule = { id: string; kind: RuleKind; scope: ScopeType; optionId?: string | null; scopeName: string | null };
/** One line per option (V34): seats are per option. `optionId`/`optionName`: older answers have none. */
export type ProductSeats = { productId: string; productName: string; optionId?: string | null; optionName?: string | null; seatsTaken: number; seatsLimit: number | null; full: boolean; open: boolean };
/** "Ourika day trip · Shared tour" (the option's name when there is one). */
export const lineName = (p: { productName: string; optionName?: string | null }) => (p.optionName ? `${p.productName} · ${p.optionName}` : p.productName);

export type CalDay = {
  date: string;
  past: boolean;
  /** Bookings matching the filters. */
  bookingCount: number;
  peopleCount: number;
  /** The top border; null = no seats taken. */
  busiest: { productId: string; productName: string; optionId?: string | null; optionName?: string | null; seatsTaken: number; seatsLimit: number | null; ratio: number } | null;
  /** "2 full". */
  fullProducts: number;
  /** A stop rule hits this day for the filtered scope. */
  stopped: boolean;
  /** The newest raise for the filtered scope. */
  raise: (Raise & { ruleId: string }) | null;
  /** Every rule on this day. */
  rules: DayRule[];
  /** Sorted by start time. */
  bookings: CalBooking[];
  /** Seats per product (Day view): products with bookings, or the filtered product. */
  products: ProductSeats[];
};

/** GET /calendar?from=&to=&… (at most 62 days). */
export type CalRange = { from: string; to: string; today: string; currency: "EUR"; days: CalDay[] };

export type CalRule = {
  id: string;
  kind: RuleKind;
  scope: ScopeType;
  scopeId: string | null;
  /** OPTION only (else null); then scopeName = "<option name> · <product name>". */
  optionId?: string | null;
  scopeName: string | null;
  from: string;
  to: string;
  priceChange: Raise | null;
  reason: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  past: boolean;
};

/** POST /calendar/rules and /calendar/rules/preview. */
/** OPTION: `scopeId` = the product, `optionId` = its option (both required); other scopes leave `optionId` out. */
export type RuleInput = { kind: RuleKind; scope: ScopeType; scopeId: string | null; optionId?: string | null; from: string; to: string; priceChange?: Raise; reason?: string | null };
/** `example.optionName`: the option for OPTION, else null. */
export type RulePreview = { bookingsKept: number; productsAffected: number; example: { productId: string; productName: string; price: number; raisedPrice: number; optionName?: string | null } | null };

export type CalQuery = { from: string; to: string; categoryId?: string; brandId?: string; productId?: string; assignedTo?: string; statuses: BookingStatus[] };

/** One product's own day (product calendar v3): the price tag and the seats of the "one product" cells. */
export type ProductCell = Pick<CalendarDay, "date" | "price" | "basePrice" | "seatsTaken" | "seatsLimit" | "full" | "active">;

// ---------------- paths + calls ----------------

const enc = encodeURIComponent;
export const CAL_PATHS = {
  range: (q: CalQuery) => {
    const p = new URLSearchParams({ from: q.from, to: q.to });
    if (q.categoryId) p.set("categoryId", q.categoryId);
    if (q.brandId) p.set("brandId", q.brandId);
    if (q.productId) p.set("productId", q.productId);
    if (q.assignedTo) p.set("assignedTo", q.assignedTo);
    p.set("status", q.statuses.join(","));
    return `/calendar?${p}`;
  },
  rules: (all?: boolean) => `/calendar/rules${all ? "?include=all" : ""}`,
  preview: "/calendar/rules/preview",
  create: "/calendar/rules",
  rule: (id: string) => `/calendar/rules/${enc(id)}`,
};
export const MAX_RANGE_DAYS = 62;

export const calApi = {
  range: (q: CalQuery): Promise<CalRange> => (GLOBAL_CAL_MOCK ? mock.range(q) : api<CalRange>(CAL_PATHS.range(q))),
  rules: (): Promise<CalRule[]> => (GLOBAL_CAL_MOCK ? mock.rules() : api<CalRule[]>(CAL_PATHS.rules())),
  preview: (body: RuleInput): Promise<RulePreview> => (GLOBAL_CAL_MOCK ? mock.preview(body) : api<RulePreview>(CAL_PATHS.preview, { method: "POST", body })),
  addRule: (body: RuleInput): Promise<CalRule> => (GLOBAL_CAL_MOCK ? mock.addRule(body) : api<CalRule>(CAL_PATHS.create, { method: "POST", body })),
  /** Reopen a stop / remove a raise: the whole rule (v1). */
  removeRule: (id: string): Promise<void> => (GLOBAL_CAL_MOCK ? mock.removeRule(id) : api<void>(CAL_PATHS.rule(id), { method: "DELETE" })),
  /** "Filter = one product": its own calendar (v3), which includes the stops and raises. */
  productCells: async (productId: string, from: string, to: string): Promise<ProductCell[]> => (GLOBAL_CAL_MOCK ? mock.productCells(productId, from, to) : (await calendarApi.range(productId, from, to)).days),
};

/** A selection can have gaps: the contract takes from–to, so one rule per run of days. */
export function runs(dates: string[]): [string, string][] {
  const s = [...new Set(dates)].sort();
  const out: [string, string][] = [];
  for (const d of s) {
    const last = out[out.length - 1];
    if (last && Math.round((Date.parse(d) - Date.parse(last[1])) / 86400000) === 1) last[1] = d;
    else out.push([d, d]);
  }
  return out;
}

/** The preview of a selection (several runs: added up). */
export async function previewOf(base: Omit<RuleInput, "from" | "to">, dates: string[]): Promise<RulePreview> {
  const all = await Promise.all(runs(dates).map(([from, to]) => calApi.preview({ ...base, from, to })));
  return { bookingsKept: all.reduce((n, p) => n + p.bookingsKept, 0), productsAffected: Math.max(0, ...all.map((p) => p.productsAffected)), example: all.find((p) => p.example)?.example ?? null };
}
/** Create the rule(s) of a selection. */
export const addRules = (base: Omit<RuleInput, "from" | "to">, dates: string[]) => Promise.all(runs(dates).map(([from, to]) => calApi.addRule({ ...base, from, to })));

/** 400 reasons ("from: 2020-01-01 is in the past") as plain sentences. */
export function calError(e: unknown): string {
  if (e instanceof ApiError) {
    const reasons = e.data?.reasons;
    if (Array.isArray(reasons) && reasons.length)
      return reasons
        // Batch 12 §6: the OPTION reasons in plain words.
        .map((r) =>
          /^optionId: required/.test(String(r))
            ? "x: choose the option."
            : /^optionId: not an option/.test(String(r))
              ? "x: this option is not part of the product. Choose it again."
              : /^optionId: only for/.test(String(r))
                ? "x: an option can be chosen only with “One option”."
                : /^scopeId: unknown product/.test(String(r))
                  ? "x: this product no longer exists."
                  : r
        )
        .map((r) => String(r).replace(/^[\w.[\]]+:\s*/, ""))
        .map((r) => r.charAt(0).toUpperCase() + r.slice(1))
        .join(" ");
    if (e.status === 404) return "This rule was already removed.";
    if (e.code === "invalid_range") return "These dates can't be shown.";
  }
  return errorMessage(e);
}

// ---------------- rules of the page ----------------

/** The default status filter (owner): New + Confirmed + Assigned (+ Awaiting payment: its seats are held). Done and Cancelled show only when picked. */
export const DEFAULT_STATUSES: BookingStatus[] = ["NEW", "AWAITING_PAYMENT", "CONFIRMED", "ASSIGNED"];
export const RAISE_PERCENT_MAX = 1000;
export const RAISE_AMOUNT_MAX = 1_000_000;
/** Amber from 75% of the seats (as the product calendar). */
export const WARN_AT = 0.75;

/** Half up to 2 decimals. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** The new price; a lower never goes below €0. */
export const raised = (price: number, r: Raise | null | undefined) => (!r ? price : Math.max(0, round2(r.type === "percent" ? (price * (100 + r.value)) / 100 : price + r.value)));
/** "+20%", "+€10"; a lower (negative value): "−20%", "−€10". */
export const raiseText = (r: Raise) => {
  const sign = r.value < 0 ? "−" : "+";
  const n = Math.abs(Number(r.value));
  return r.type === "percent" ? `${sign}${n}%` : `${sign}€${n}`;
};
/** A lower = a negative value (owner: promos). */
export const isLower = (r: Raise) => r.value < 0;

export type Load = "ok" | "warn" | "full" | "past";
/** The top border (owner): the busiest product. Null = no seats taken (or stopped). */
export function dayLoad(d: CalDay, today: string): Load | null {
  if (d.past || d.date < today) return "past";
  if (d.stopped) return null;
  if (d.fullProducts > 0 || (d.busiest && d.busiest.ratio >= 1)) return "full";
  if (!d.busiest) return null;
  return d.busiest.ratio >= WARN_AT ? "warn" : "ok";
}
/** null limit = unlimited: never full or filling up (Update 3). */
export const seatsLoad = (p: { seatsTaken: number; seatsLimit: number | null; full?: boolean }) => (p.seatsLimit == null ? "ok" : p.full || (p.seatsLimit > 0 && p.seatsTaken >= p.seatsLimit) ? "full" : p.seatsLimit > 0 && p.seatsTaken / p.seatsLimit >= WARN_AT ? "warn" : "ok");

/** "Ourika", "Airport", "Essaouira", "Merzouga", "Agafay" (the month cells). */
export function shortName(name: string) {
  const to = /\bto ([A-Z][\p{L}-]+)/u.exec(name);
  if (to) return to[1];
  const words = name.split(/[\s—–-]+/).filter(Boolean);
  const skip = new Set(["private", "shared", "the", "a", "an", "day", "full", "half"]);
  const w = words.find((x) => !skip.has(x.toLowerCase()) && !/^\d/.test(x)) ?? words[0] ?? name;
  return w.charAt(0).toUpperCase() + w.slice(1);
}

const F = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const short = (d: string) => F.format(new Date(`${d}T00:00:00Z`)).replace(",", "");
/** "Thu 24 – Fri 25 Dec", "Wed 30 Dec". */
export function rangeText(from: string, to: string) {
  if (from === to) return short(from);
  return from.slice(0, 7) === to.slice(0, 7) ? `${short(from).replace(/ \w+$/, "")} – ${short(to)}` : `${short(from)} – ${short(to)}`;
}
/** "Category Desert", "Option Sunset camel ride · Desert trip" (OPTION: scopeName = "<option> · <product>"). */
export const scopeLabel = (scope: ScopeType, name: string | null) =>
  scope === "ALL" ? "All products" : `${scope === "CATEGORY" ? "Category" : scope === "BRAND" ? "Brand" : scope === "OPTION" ? "Option" : "Product"} ${name ?? ""}`.trim();
