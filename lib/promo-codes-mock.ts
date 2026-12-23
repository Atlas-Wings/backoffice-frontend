// Batch 17 · the promo codes in memory (PROMO_MOCK), the same shapes and rules as the contract:
// unique code (any case), percent 1..100 or € > 0, a product / category when "chosen", until ≥ from.

import { ApiError } from "./api";
import type { PromoCode, PromoInput, PromoNamed, PromoPage, PromoQuery, PromoStatus } from "./promo-codes";

const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const fail = (status: number, code: string, message: string, reasons?: string[]) => new ApiError(status, code, message, reasons ? { reasons } : undefined);
const clone = <T,>(x: T): T => structuredClone(x);

/** Today in Morocco ("2026-12-23"). */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());

// The mock's products and categories (the same ids and names as the Bookings mock lists).
const PRODUCTS: PromoNamed[] = [
  { id: "p-ourika", name: "Ourika valley day trip" },
  { id: "p-aga", name: "Agafay desert sunset and dinner" },
  { id: "p-mer", name: "3-day desert tour to Merzouga" },
  { id: "p-ess", name: "Marrakech to Essaouira — private transfer" },
  { id: "p-rak", name: "Private airport transfer — Marrakech Menara (RAK) to your hotel or riad" },
];
const CATEGORIES: PromoNamed[] = [
  { id: "c-tours", name: "Tours" },
  { id: "c-day", name: "Day trips" },
  { id: "c-desert", name: "Desert tours" },
  { id: "c-airport", name: "Airport transfers" },
];
const nameOf = (list: PromoNamed[], id: string) => list.find((x) => x.id === id) ?? { id, name: id };

export function statusOf(p: Pick<PromoCode, "active" | "validFrom" | "validUntil" | "maxUses" | "uses">, t = today()): PromoStatus {
  if (!p.active) return "OFF";
  if ((p.validUntil && p.validUntil < t) || (p.maxUses != null && p.uses >= p.maxUses)) return "EXPIRED";
  if (p.validFrom && p.validFrom > t) return "SCHEDULED";
  return "ACTIVE";
}

type Seed = Partial<PromoCode> & Pick<PromoCode, "code" | "type" | "value">;
let DB: PromoCode[] | null = null;
let seq = 0;
function make(s: Seed, i: number): PromoCode {
  const p: PromoCode = {
    id: `promo-${++seq}`,
    appliesTo: "ALL",
    products: [],
    categories: [],
    transfers: false,
    validFrom: null,
    validUntil: null,
    maxUses: null,
    uses: 0,
    minTotal: null,
    onePerEmail: false,
    active: true,
    status: "ACTIVE",
    createdAt: new Date(Date.now() - (40 - i) * 86400000).toISOString(),
    updatedAt: null,
    ...s,
  };
  p.status = statusOf(p);
  return p;
}
function db(): PromoCode[] {
  if (DB) return DB;
  const base: Seed[] = [
    { code: "SUMMER10", type: "PERCENT", value: 10, transfers: true, validFrom: "2026-06-01", validUntil: "2027-08-31", uses: 12, maxUses: 100, onePerEmail: true },
    { code: "WELCOME10", type: "PERCENT", value: 10, transfers: true, uses: 34, onePerEmail: true },
    { code: "RIAD5", type: "AMOUNT", value: 5, appliesTo: "PRODUCTS", products: [nameOf(PRODUCTS, "p-ourika"), nameOf(PRODUCTS, "p-aga"), nameOf(PRODUCTS, "p-mer")], validFrom: "2026-12-01", validUntil: "2027-01-31", uses: 7, maxUses: 50, minTotal: 40 },
    { code: "DESERT15", type: "PERCENT", value: 15, appliesTo: "CATEGORIES", categories: [nameOf(CATEGORIES, "c-desert")], validFrom: "2027-01-01", validUntil: "2027-02-28", uses: 0, maxUses: 200, onePerEmail: true },
    { code: "AIRPORT8", type: "AMOUNT", value: 8, appliesTo: "CATEGORIES", categories: [nameOf(CATEGORIES, "c-airport")], transfers: true, validUntil: "2027-06-30", uses: 41 },
    { code: "XMAS25", type: "PERCENT", value: 25, validFrom: "2026-12-20", validUntil: "2026-12-26", uses: 60, maxUses: 60, onePerEmail: true },
    { code: "BIG20", type: "PERCENT", value: 20, uses: 3, minTotal: 100, onePerEmail: true },
    { code: "PARTNER-RIADLAILA", type: "PERCENT", value: 12, appliesTo: "CATEGORIES", categories: [nameOf(CATEGORIES, "c-day")], uses: 18, active: false },
    { code: "SPRING-EARLYBIRD-2027", type: "AMOUNT", value: 10, transfers: true, validFrom: "2027-03-01", validUntil: "2027-04-30", maxUses: 300, minTotal: 60, onePerEmail: true },
  ];
  const more: Seed[] = Array.from({ length: 14 }, (_, i) => ({
    code: `GROUP${(i + 2) * 3}`,
    type: i % 2 ? "AMOUNT" : "PERCENT",
    value: i % 2 ? 10 + i : 5 + i,
    ...(i % 3 ? {} : { appliesTo: "CATEGORIES" as const, categories: [nameOf(CATEGORIES, "c-day")] }),
    transfers: i % 4 === 0,
    validUntil: `2027-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 4) + 1).padStart(2, "0")}`,
    uses: i * 2,
    maxUses: 50,
    active: i % 5 !== 0,
    onePerEmail: true,
  }));
  DB = [...base, ...more].map(make);
  return DB;
}

export async function list(q: PromoQuery): Promise<PromoPage> {
  await wait();
  const all = db().map((p) => ({ ...p, status: statusOf(p) }));
  const s = q.search?.trim().toUpperCase() ?? "";
  const shown = all
    .filter((p) => !s || p.code.includes(s))
    .filter((p) => !q.appliesTo || p.appliesTo === q.appliesTo)
    .sort((a, b) => (q.sort === "-code" ? b.code.localeCompare(a.code) : a.code.localeCompare(b.code)));
  const counts = { ACTIVE: 0, SCHEDULED: 0, EXPIRED: 0, OFF: 0 } as Record<PromoStatus, number>;
  shown.forEach((p) => counts[p.status]++);
  const rows = q.status?.length ? shown.filter((p) => q.status!.includes(p.status)) : shown;
  const start = (q.page - 1) * q.size;
  return clone({ items: rows.slice(start, start + q.size), page: q.page, size: q.size, totalItems: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / q.size)), counts });
}

export async function get(id: string): Promise<PromoCode> {
  await wait(120);
  const p = db().find((x) => x.id === id);
  if (!p) throw fail(404, "promo_code_not_found", "This promo code does not exist.");
  return clone({ ...p, status: statusOf(p) });
}

function check(body: PromoInput, id: string | null) {
  const reasons: string[] = [];
  const code = body.code.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,20}$/.test(code)) reasons.push("code: letters, numbers and -, 4 to 20");
  else if (db().some((p) => p.code === code && p.id !== id)) reasons.push(`code: ${code} already exists. Each code must be different`);
  if (body.type === "PERCENT" && !(body.value >= 1 && body.value <= 100)) reasons.push("value: enter a percent from 1 to 100");
  if (body.type === "AMOUNT" && !(body.value >= 1 && body.value <= 500)) reasons.push("value: enter an amount from €1 to €500");
  if (body.appliesTo === "PRODUCTS" && !body.productIds.length) reasons.push("productIds: choose at least one product");
  if (body.appliesTo === "CATEGORIES" && !body.categoryIds.length) reasons.push("categoryIds: choose at least one category");
  if (body.validFrom && body.validUntil && body.validUntil < body.validFrom) reasons.push("validUntil: the end is before the start");
  if (body.maxUses != null && !(body.maxUses >= 1)) reasons.push("maxUses: 1 or more, or leave it empty");
  if (body.minTotal != null && !(body.minTotal > 0)) reasons.push("minTotal: more than €0, or leave it empty");
  if (reasons.length) throw fail(400, "invalid_promo_code", "Check the promo code.", reasons);
  return code;
}
function apply(p: PromoCode, body: PromoInput, code: string) {
  Object.assign(p, {
    code,
    type: body.type,
    value: Math.round(body.value * 100) / 100,
    appliesTo: body.appliesTo,
    products: body.appliesTo === "PRODUCTS" ? body.productIds.map((id) => nameOf(PRODUCTS, id)) : [],
    categories: body.appliesTo === "CATEGORIES" ? body.categoryIds.map((id) => nameOf(CATEGORIES, id)) : [],
    transfers: body.transfers,
    validFrom: body.validFrom,
    validUntil: body.validUntil,
    maxUses: body.maxUses,
    minTotal: body.minTotal,
    onePerEmail: body.onePerEmail,
    active: body.active,
  });
  p.status = statusOf(p);
}

export async function create(body: PromoInput): Promise<PromoCode> {
  await wait(300);
  const code = check(body, null);
  const p = make({ code, type: body.type, value: body.value }, 40);
  p.createdAt = new Date().toISOString();
  apply(p, body, code);
  db().unshift(p);
  return clone(p);
}

export async function update(id: string, body: PromoInput): Promise<PromoCode> {
  await wait(300);
  const p = db().find((x) => x.id === id);
  if (!p) throw fail(404, "promo_code_not_found", "This promo code does not exist.");
  const code = check(body, id);
  apply(p, body, code);
  p.updatedAt = new Date().toISOString();
  return clone(p);
}

export async function remove(id: string): Promise<void> {
  await wait(250);
  const before = db().length;
  DB = db().filter((p) => p.id !== id);
  if (DB.length === before) throw fail(404, "promo_code_not_found", "This promo code does not exist.");
}

/** The pickers' lists (the real page reads the Bookings lists). */
export async function choices(): Promise<{ products: PromoNamed[]; categories: PromoNamed[] }> {
  await wait(120);
  return clone({ products: PRODUCTS, categories: CATEGORIES });
}
