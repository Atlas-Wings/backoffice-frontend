// Batch 17 · Promo codes (design/batch-17/promo-codes-contract.md, "FINAL API", Backend 2026-12-23).
// Products › Promo codes: codes customers type on the booking forms to get money off.
// PROMO_MOCK follows BOOKINGS_MOCK: every call goes to lib/promo-codes-mock.ts (same shapes, in memory).

import { api, ApiError, errorMessage } from "./api";
import * as mock from "./promo-codes-mock";
import { BOOKINGS_MOCK, bookingsApi } from "./bookings";
import { todayKey } from "./config";

export const PROMO_MOCK = BOOKINGS_MOCK;

/** active / scheduled (validFrom in the future) / expired (validUntil passed or max uses reached) / off (switched off). */
export type PromoStatus = "active" | "scheduled" | "expired" | "off";
export const PROMO_STATUSES: PromoStatus[] = ["active", "scheduled", "expired", "off"];
/** percent 1..100, or a fixed amount in € (> 0, 2 decimals). */
export type PromoType = "percent" | "fixed";
/** "none" + transfers on = "Transfers only" (the transfer form only). */
export type PromoAppliesTo = "all" | "products" | "categories" | "none";
export type PromoNamed = { id: string; name: string };

export type PromoCode = {
  id: string;
  /** Upper case, letters, numbers and "-", 4..20. */
  code: string;
  type: PromoType;
  value: number;
  appliesTo: PromoAppliesTo;
  productIds: string[];
  /** The chosen products with their names. */
  products: PromoNamed[];
  categoryIds: string[];
  categories: PromoNamed[];
  /** The code also works on the transfer form. */
  transfers: boolean;
  /** "2026-06-01" or null (from now). */
  validFrom: string | null;
  /** "2027-08-31" (until 23:59 Africa/Casablanca) or null (no end). */
  validUntil: string | null;
  /** null = no limit. */
  maxUses: number | null;
  /** The code's non-cancelled bookings. */
  uses: number;
  /** Minimum order total in €, before the discount; null = none. */
  minTotal: number | null;
  oncePerEmail: boolean;
  active: boolean;
  status: PromoStatus;
  createdAt: string;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
};

/** POST / PUT body. */
export type PromoInput = {
  code: string;
  type: PromoType;
  value: number;
  appliesTo: PromoAppliesTo;
  productIds: string[];
  categoryIds: string[];
  transfers: boolean;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
  minTotal: number | null;
  oncePerEmail: boolean;
  active: boolean;
};

export type PromoSort = "code" | "-code" | "uses" | "-uses" | "validUntil" | "-validUntil" | "createdAt" | "-createdAt";
/** The Applies-to filter: an appliesTo value, or "transfers" (works on the transfer form). */
export type PromoAppliesFilter = PromoAppliesTo | "transfers";
/** `page`: 1 = the first page (the API counts from 0). */
export type PromoQuery = { search?: string; status?: PromoStatus[]; appliesTo?: PromoAppliesFilter[]; page: number; size: number; sort: PromoSort };
export type PromoCounts = { all: number } & Record<PromoStatus, number>;
/** `page` from the API: 0 = the first page. */
export type PromoPage = { items: PromoCode[]; page: number; size: number; totalItems: number; totalPages: number; counts: PromoCounts };

export const PROMO_PAGE_SIZE = 20;

const enc = encodeURIComponent;
export const PROMO_PATHS = {
  list: (q: PromoQuery) => {
    const p = new URLSearchParams({ page: String(q.page - 1), size: String(q.size), sort: q.sort });
    if (q.search?.trim()) p.set("search", q.search.trim());
    if (q.status?.length) p.set("status", q.status.join(","));
    if (q.appliesTo?.length) p.set("appliesTo", q.appliesTo.join(","));
    return `/promo-codes?${p}`;
  },
  one: (id: string) => `/promo-codes/${enc(id)}`,
  active: (id: string) => `/promo-codes/${enc(id)}/active`,
  create: "/promo-codes",
  generate: "/promo-codes/generate",
};

export const promoApi = {
  list: (q: PromoQuery): Promise<PromoPage> => (PROMO_MOCK ? mock.list(q) : api<PromoPage>(PROMO_PATHS.list(q))),
  get: (id: string): Promise<PromoCode> => (PROMO_MOCK ? mock.get(id) : api<PromoCode>(PROMO_PATHS.one(id))),
  create: (body: PromoInput): Promise<PromoCode> => (PROMO_MOCK ? mock.create(body) : api<PromoCode>(PROMO_PATHS.create, { method: "POST", body })),
  update: (id: string, body: PromoInput): Promise<PromoCode> => (PROMO_MOCK ? mock.update(id, body) : api<PromoCode>(PROMO_PATHS.one(id), { method: "PUT", body })),
  /** Turn off / on. */
  setActive: (id: string, active: boolean): Promise<PromoCode> => (PROMO_MOCK ? mock.setActive(id, active) : api<PromoCode>(PROMO_PATHS.active(id), { method: "PATCH", body: { active } })),
  /** 409 promo_used when it was used: turn it off instead. */
  remove: (id: string): Promise<void> => (PROMO_MOCK ? mock.remove(id) : api<void>(PROMO_PATHS.one(id), { method: "DELETE" })),
  /** A free code like "K7Q2-MX4P" (not saved). */
  generate: async (): Promise<string> => (PROMO_MOCK ? mock.generate() : (await api<{ code: string }>(PROMO_PATHS.generate)).code),
  /** The product and category pickers: the Bookings lists (names and ids). */
  choices: async (): Promise<{ products: PromoNamed[]; categories: PromoNamed[] }> => {
    if (PROMO_MOCK) return mock.choices();
    const l = await bookingsApi.lists(todayKey());
    return { products: l.products.map((p) => ({ id: p.id, name: p.name })), categories: l.categories.map((c) => ({ id: c.id, name: c.name })) };
  },
};

// ---------------- text ----------------

export const PROMO_STATUS_LABEL: Record<PromoStatus, string> = { active: "Active", scheduled: "Scheduled", expired: "Expired", off: "Off" };

const euroNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
/** "−10%" or "−€5". */
export const discountText = (p: { type: PromoType; value: number }) => (p.type === "percent" ? `−${euroNum(p.value)}%` : `−€${euroNum(p.value)}`);

/** "All products", "Transfers only", "Category: Desert tours", "3 products: Ourika…, Agafay…". */
export function appliesText(p: Pick<PromoCode, "appliesTo" | "products" | "categories">) {
  if (p.appliesTo === "all") return "All products";
  if (p.appliesTo === "none") return "Transfers only";
  const list = p.appliesTo === "products" ? p.products : p.categories;
  const one = p.appliesTo === "products" ? "Product" : "Category";
  const many = p.appliesTo === "products" ? "products" : "categories";
  if (list.length === 1) return `${one}: ${list[0].name}`;
  return `${list.length} ${many}: ${list.map((x) => x.name).join(", ")}`;
}
/** "Transfers too · Min. €40" ("Transfer form only" for Transfers only). */
export const appliesSub = (p: Pick<PromoCode, "appliesTo" | "transfers" | "minTotal">) =>
  [p.appliesTo === "none" ? "Transfer form only" : p.transfers ? "Transfers too" : "No transfers", p.minTotal ? `Min. €${euroNum(p.minTotal)}` : null].filter(Boolean).join(" · ");

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "1 Jun 2026". */
export const promoDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
/** "1 Jun 2026 – 31 Aug 2027", "Now – 30 Jun 2027", "1 Mar 2027 – no end", "Always". */
export const validText = (p: Pick<PromoCode, "validFrom" | "validUntil">) =>
  !p.validFrom && !p.validUntil ? "Always" : `${p.validFrom ? promoDay(p.validFrom) : "Now"} – ${p.validUntil ? promoDay(p.validUntil) : "no end"}`;

/** Letters, numbers and "-", 4..20 (stored upper case). */
export const CODE_RE = /^[A-Z0-9-]{4,20}$/;
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
/** The highest fixed amount the sheet allows (the design: "from €1 to €500"). */
export const MAX_AMOUNT = 500;

/** The fields the sheet paints red. */
export type PromoField = "code" | "value" | "appliesTo" | "productIds" | "categoryIds" | "transfers" | "validFrom" | "validUntil" | "maxUses" | "minTotal";
const FIELDS: PromoField[] = ["code", "value", "appliesTo", "productIds", "categoryIds", "transfers", "validFrom", "validUntil", "maxUses", "minTotal"];

/** The API's reasons in plain words (the rest: its own text, capitalised). */
function reasonText(field: PromoField, text: string, code: string): string {
  if (field === "code" && /already/.test(text)) return `${code || "This code"} already exists. Each code must be different.`;
  if (field === "code") return "Use 4 to 20 letters, numbers or -.";
  if (field === "value" && /%/.test(text)) return "Enter a percent from 1 to 100.";
  if (field === "value") return "Enter an amount more than €0.";
  if (field === "validUntil") return "The end is before the start.";
  if (field === "maxUses") return "Enter 1 or more, or leave it empty.";
  if (field === "minTotal") return "Enter €0 or more, or leave it empty.";
  if (field === "transfers") return "Turn on the transfer form, or choose products.";
  const t = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** 400 invalid_promo: the field-prefixed reasons, one per field ("code: already used" → code). */
export function promoErrors(e: unknown, code = ""): { fields: Partial<Record<PromoField, string>>; other: string | null } {
  if (e instanceof ApiError) {
    const reasons: unknown[] = Array.isArray(e.data?.reasons) ? e.data.reasons : [];
    const fields: Partial<Record<PromoField, string>> = {};
    const rest: string[] = [];
    for (const r of reasons.map(String)) {
      const m = /^(\w+):\s*(.*)$/.exec(r);
      const key = m?.[1] as PromoField | undefined;
      if (m && key && FIELDS.includes(key)) {
        if (!fields[key]) fields[key] = reasonText(key, m[2], code);
      } else rest.push(r);
    }
    if (Object.keys(fields).length || rest.length) return { fields, other: rest.length ? rest.join(" ") : null };
    if (e.code === "promo_not_found" || e.status === 404) return { fields: {}, other: "This promo code was deleted. Reload the list." };
  }
  return { fields: {}, other: errorMessage(e) };
}
