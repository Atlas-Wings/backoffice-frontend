// Batch 17 · Promo codes (design/batch-17/promo-codes-contract.md, owner approved 2026-12-23).
// Products › Promo codes: codes customers type on the booking forms to get money off.
// PROMO_MOCK = true sends every call to lib/promo-codes-mock.ts (same shapes, in memory) until the
// backend sends the final API shapes; then set it to false (and check the shapes below).

import { api, ApiError, errorMessage } from "./api";
import * as mock from "./promo-codes-mock";
import { bookingsApi } from "./bookings";
import { todayKey } from "./config";

export const PROMO_MOCK = true;

/** Active / Scheduled (from in the future) / Expired (until passed or max uses reached) / Off (switched off). */
export type PromoStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "OFF";
export const PROMO_STATUSES: PromoStatus[] = ["ACTIVE", "SCHEDULED", "EXPIRED", "OFF"];
/** Percent 1..100, or a fixed amount in € (> 0). */
export type PromoType = "PERCENT" | "AMOUNT";
export type PromoAppliesTo = "ALL" | "PRODUCTS" | "CATEGORIES";
export type PromoNamed = { id: string; name: string };

export type PromoCode = {
  id: string;
  /** Upper case, letters, numbers and "-", 4..20. */
  code: string;
  type: PromoType;
  value: number;
  appliesTo: PromoAppliesTo;
  /** PRODUCTS: the chosen ones (else empty). */
  products: PromoNamed[];
  /** CATEGORIES: the chosen ones (else empty). */
  categories: PromoNamed[];
  /** The code also works on the transfer form. */
  transfers: boolean;
  /** "2026-06-01" or null (from now). */
  validFrom: string | null;
  /** "2027-08-31" (until 23:59 Africa/Casablanca) or null (no end). */
  validUntil: string | null;
  /** null = no limit. */
  maxUses: number | null;
  uses: number;
  /** Minimum order total in €, before the discount; null = none. */
  minTotal: number | null;
  onePerEmail: boolean;
  active: boolean;
  status: PromoStatus;
  createdAt: string;
  updatedAt: string | null;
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
  onePerEmail: boolean;
  active: boolean;
};

export type PromoSort = "code" | "-code";
export type PromoQuery = { search?: string; status?: PromoStatus[]; appliesTo?: PromoAppliesTo | ""; page: number; size: number; sort: PromoSort };
export type PromoPage = { items: PromoCode[]; page: number; size: number; totalItems: number; totalPages: number; counts: Record<PromoStatus, number> };

export const PROMO_PAGE_SIZE = 20;

const enc = encodeURIComponent;
export const PROMO_PATHS = {
  list: (q: PromoQuery) => {
    const p = new URLSearchParams({ page: String(q.page), size: String(q.size), sort: q.sort });
    if (q.search?.trim()) p.set("search", q.search.trim());
    if (q.status?.length) p.set("status", q.status.join(","));
    if (q.appliesTo) p.set("appliesTo", q.appliesTo);
    return `/promo-codes?${p}`;
  },
  one: (id: string) => `/promo-codes/${enc(id)}`,
  create: "/promo-codes",
};

export const promoApi = {
  list: (q: PromoQuery): Promise<PromoPage> => (PROMO_MOCK ? mock.list(q) : api<PromoPage>(PROMO_PATHS.list(q))),
  get: (id: string): Promise<PromoCode> => (PROMO_MOCK ? mock.get(id) : api<PromoCode>(PROMO_PATHS.one(id))),
  create: (body: PromoInput): Promise<PromoCode> => (PROMO_MOCK ? mock.create(body) : api<PromoCode>(PROMO_PATHS.create, { method: "POST", body })),
  update: (id: string, body: PromoInput): Promise<PromoCode> => (PROMO_MOCK ? mock.update(id, body) : api<PromoCode>(PROMO_PATHS.one(id), { method: "PUT", body })),
  remove: (id: string): Promise<void> => (PROMO_MOCK ? mock.remove(id) : api<void>(PROMO_PATHS.one(id), { method: "DELETE" })),
  /** The product and category pickers: the Bookings lists (names and ids). */
  choices: async (): Promise<{ products: PromoNamed[]; categories: PromoNamed[] }> => {
    if (PROMO_MOCK) return mock.choices();
    const l = await bookingsApi.lists(todayKey());
    return { products: l.products.map((p) => ({ id: p.id, name: p.name })), categories: l.categories.map((c) => ({ id: c.id, name: c.name })) };
  },
};

// ---------------- text ----------------

export const PROMO_STATUS_LABEL: Record<PromoStatus, string> = { ACTIVE: "Active", SCHEDULED: "Scheduled", EXPIRED: "Expired", OFF: "Off" };

const euroNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
/** "−10%" or "−€5". */
export const discountText = (p: Pick<PromoCode, "type" | "value">) => (p.type === "PERCENT" ? `−${euroNum(p.value)}%` : `−€${euroNum(p.value)}`);

/** "All products", "Category: Desert tours", "3 products: Ourika…, Agafay…". */
export function appliesText(p: Pick<PromoCode, "appliesTo" | "products" | "categories">) {
  if (p.appliesTo === "ALL") return "All products";
  const list = p.appliesTo === "PRODUCTS" ? p.products : p.categories;
  const one = p.appliesTo === "PRODUCTS" ? "Product" : "Category";
  const many = p.appliesTo === "PRODUCTS" ? "products" : "categories";
  if (list.length === 1) return `${one}: ${list[0].name}`;
  return `${list.length} ${many}: ${list.map((x) => x.name).join(", ")}`;
}
/** "Transfers too · Min. €40". */
export const appliesSub = (p: Pick<PromoCode, "transfers" | "minTotal">) => [p.transfers ? "Transfers too" : "No transfers", p.minTotal ? `Min. €${euroNum(p.minTotal)}` : null].filter(Boolean).join(" · ");

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "1 Jun 2026". */
export const promoDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
/** "1 Jun 2026 – 31 Aug 2027", "Now – 30 Jun 2027", "1 Mar 2027 – no end", "Always". */
export const validText = (p: Pick<PromoCode, "validFrom" | "validUntil">) =>
  !p.validFrom && !p.validUntil ? "Always" : `${p.validFrom ? promoDay(p.validFrom) : "Now"} – ${p.validUntil ? promoDay(p.validUntil) : "no end"}`;

/** Letters, numbers and "-", 4..20 (stored upper case). */
export const CODE_RE = /^[A-Z0-9-]{4,20}$/;
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
/** "WINTER-7K3P" style: easy to read (no 0/O, 1/I). */
export function generateCode(prefix = "") {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rand = Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
  return cleanCode(prefix ? `${prefix}-${rand}` : rand);
}
/** The highest fixed amount staff can set (the design: "from €1 to €500"). */
export const MAX_AMOUNT = 500;

/** The API's 400 reasons, by field ("code: already exists" → { code: "…" }). */
export function promoErrors(e: unknown): { fields: Partial<Record<keyof PromoInput, string>>; other: string | null } {
  if (e instanceof ApiError) {
    const reasons: unknown[] = Array.isArray(e.data?.reasons) ? e.data.reasons : [];
    const fields: Partial<Record<keyof PromoInput, string>> = {};
    const rest: string[] = [];
    for (const r of reasons.map(String)) {
      const m = /^(\w+):\s*(.*)$/.exec(r);
      const key = m?.[1] as keyof PromoInput | undefined;
      const text = m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : r;
      if (key && ["code", "value", "productIds", "categoryIds", "validFrom", "validUntil", "maxUses", "minTotal", "type"].includes(key)) fields[key] = /\.$/.test(text) ? text : `${text}.`;
      else rest.push(text);
    }
    if (e.code === "promo_code_taken" && !fields.code) fields.code = "This code already exists. Each code must be different.";
    if (Object.keys(fields).length || rest.length) return { fields, other: rest.length ? rest.join(" ") : null };
    if (e.status === 404) return { fields: {}, other: "This promo code was deleted. Reload the list." };
  }
  return { fields: {}, other: errorMessage(e) };
}
