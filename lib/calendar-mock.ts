// TEMPORARY: the Calendar API (design/calendar/api-contract.md) in the browser
// (lib/calendar.ts, GLOBAL_CAL_MOCK) until the endpoints are live. It reads the Bookings
// mock (real, openable bookings; the seats and day prices of the booking form) and
// adds "sample" bookings so the days look lived-in. Rules live in memory.

import { ApiError } from "./api";
import * as bookings from "./bookings-mock";
import type { BookingLists, BookingStatus, PaymentStatus } from "./bookings";
import { addDays, todayKey } from "./config";
import type { CalBooking, CalDay, CalQuery, CalRange, CalRule, ProductCell, ProductSeats, Raise, RuleInput, RulePreview } from "./calendar";

const key = (b: { startTime: string | null; startsNextDay?: boolean }) => (b.startTime ? `${b.startsNextDay ? 1 : 0}${b.startTime}` : "9");
const wait = (ms = 320) => new Promise((r) => setTimeout(r, ms));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const bad = (...reasons: string[]) => new ApiError(400, "invalid_rule", "Some information is not valid.", { reasons });
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const raisedBy = (p: number, r: Raise | null) => (!r ? p : Math.max(0, round2(r.type === "percent" ? (p * (100 + r.value)) / 100 : p + r.value)));
const dom = (d: string) => Number(d.slice(8, 10));
const dow = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
function dayList(a: string, b: string) {
  const out: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}

// ---------------- products (the Bookings mock + what it keeps to itself) ----------------

type P = { id: string; name: string; category: string | null; brands: string[]; seats: number; basePrice: number | null; options: { id: string; name: string; adult: number | null }[] };
/** Seats a day and the brands that sell each product (the Bookings mock doesn't show them). */
const FACTS: Record<string, { seats: number; brands: string[] }> = {
  "p-ourika": { seats: 30, brands: ["b-aw"] },
  "p-rak": { seats: 40, brands: ["b-mt", "b-aw"] },
  "p-ess": { seats: 24, brands: ["b-mt", "b-aw"] },
  "p-mer": { seats: 20, brands: ["b-aw"] },
  "p-aga": { seats: 40, brands: ["b-aw"] },
};
let CACHE: { lists: BookingLists; products: P[] } | null = null;
async function base() {
  if (CACHE) return CACHE;
  const lists = await bookings.lists();
  const fulls = await Promise.all(lists.products.map((p) => bookings.product(p.id)));
  const products: P[] = [];
  for (const [i, p] of lists.products.entries()) {
    const adult = fulls[i].options.map((o) => o.prices.adult).filter((x): x is number => typeof x === "number");
    products.push({
      id: p.id,
      name: p.name,
      category: lists.categories.find((c) => c.name === p.categoryPath[0])?.id ?? null,
      brands: FACTS[p.id]?.brands ?? lists.brands.map((b) => b.id),
      seats: FACTS[p.id]?.seats ?? 20,
      basePrice: adult.length ? Math.min(...adult) : null,
      options: fulls[i].options.map((o) => ({ id: o.id, name: o.name, adult: typeof o.prices.adult === "number" ? o.prices.adult : null })),
    });
  }
  CACHE = { lists, products };
  return CACHE;
}

// ---------------- rules ----------------

let RULES: CalRule[] | null = null;
let seq = 0;
const ME = { id: "u-owner", name: "Owner" };
function db(): CalRule[] {
  if (RULES) return RULES;
  const t = todayKey();
  const inMonth = (n: number) => `${t.slice(0, 8)}${String(n).padStart(2, "0")}`;
  const end = addDays(`${addDays(`${t.slice(0, 8)}01`, 32).slice(0, 8)}01`, -1);
  const sat = dayList(t, end).find((d) => dow(d) === 6) ?? t;
  const made = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  const rule = (r: Omit<CalRule, "past" | "createdBy"> & { createdBy?: CalRule["createdBy"] }): CalRule => ({ createdBy: ME, ...r, past: r.to < t });
  RULES = [
    rule({ id: "r-1", kind: "STOP", scope: "ALL", scopeId: null, scopeName: null, from: inMonth(24), to: inMonth(25), priceChange: null, reason: "Christmas", createdAt: made(9) }),
    rule({ id: "r-2", kind: "RAISE", scope: "CATEGORY", scopeId: "c-tours", scopeName: "Tours", from: addDays(end, -1), to: end, priceChange: { type: "percent", value: 20 }, reason: "New Year", createdAt: made(6) }),
    rule({ id: "r-3", kind: "RAISE", scope: "ALL", scopeId: null, scopeName: null, from: sat, to: addDays(sat, 1), priceChange: { type: "amount", value: 10 }, reason: "Weekend", createdAt: made(3), createdBy: { id: "u-sara", name: "Sara" } }),
  ];
  seq = RULES.length;
  return RULES;
}

export async function rules(): Promise<CalRule[]> {
  await wait(220);
  const t = todayKey();
  return clone(db().filter((r) => r.to >= t).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

async function check(body: RuleInput) {
  const t = todayKey();
  const { lists, products } = await base();
  const reasons: string[] = [];
  if (body.from < t) reasons.push(`from: ${body.from} is in the past`);
  if (body.to < body.from) reasons.push("to: must be on or after from");
  if (span(body.from, body.to) > 366) reasons.push("to: 366 days at most");
  const list = body.scope === "CATEGORY" ? lists.categories : body.scope === "BRAND" ? lists.brands : body.scope === "PRODUCT" ? products : [];
  // Batch 12 §6: OPTION = scopeId the product + optionId; its name "<option> · <product>".
  const prod = body.scope === "OPTION" ? products.find((x) => x.id === body.scopeId) : undefined;
  const opt = prod?.options.find((o) => o.id === body.optionId);
  if (body.scope === "OPTION" && !body.optionId) reasons.push("optionId: required for OPTION");
  else if (body.scope === "OPTION" && prod && !opt) reasons.push("optionId: not an option of this product");
  if (body.scope !== "OPTION" && body.optionId) reasons.push("optionId: only for OPTION");
  const name = body.scope === "ALL" ? null : body.scope === "OPTION" ? (prod && opt ? `${opt.name} · ${prod.name}` : null) : (list.find((x) => x.id === body.scopeId)?.name ?? null);
  if (body.scope !== "ALL" && !name) reasons.push("scopeId: choose one");
  if (body.kind === "RAISE") {
    const r = body.priceChange;
    // A lower is a negative value (owner: promos; api-contract.md): zero refused, -100% at most.
    if (!r || !Number.isFinite(r.value) || r.value === 0) reasons.push("priceChange.value: not 0");
    else if (r.type === "percent" && r.value < -100) reasons.push("priceChange.value: -100% at least");
    else if (r.type === "percent" && r.value > 1000) reasons.push("priceChange.value: 1000% at most");
    else if (r.type === "amount" && r.value > 1_000_000) reasons.push("priceChange.value: too big");
  }
  if ((body.reason ?? "").length > 200) reasons.push("reason: 200 characters at most");
  if (reasons.length) throw bad(...reasons);
  return name;
}

const hits = (r: Pick<CalRule, "scope" | "scopeId">, p: P) => r.scope === "ALL" || ((r.scope === "PRODUCT" || r.scope === "OPTION") && r.scopeId === p.id) || (r.scope === "CATEGORY" && r.scopeId === p.category) || (r.scope === "BRAND" && p.brands.includes(r.scopeId ?? ""));

export async function preview(body: RuleInput): Promise<RulePreview> {
  await wait(200);
  await check(body);
  const { products } = await base();
  const inScope = products.filter((p) => hits(body, p));
  const all = await allBookings(body.from, body.to, {}, inScope);
  const kept = all.filter((b) => b.status !== "CANCELLED").length;
  const ex = body.kind === "RAISE" ? inScope.find((p) => p.basePrice != null) : null;
  const opt = body.scope === "OPTION" ? ex?.options.find((o) => o.id === body.optionId) : undefined;
  const price = opt ? opt.adult : (ex?.basePrice ?? null);
  return { bookingsKept: kept, productsAffected: inScope.length, example: ex && price != null ? { productId: ex.id, productName: ex.name, price, raisedPrice: raisedBy(price, body.priceChange ?? null), optionName: opt?.name ?? null } : null };
}

export async function addRule(body: RuleInput): Promise<CalRule> {
  await wait(400);
  const name = await check(body);
  const t = todayKey();
  const rule: CalRule = { id: `r-${++seq}`, kind: body.kind, scope: body.scope, scopeId: body.scope === "ALL" ? null : body.scopeId, optionId: body.scope === "OPTION" ? (body.optionId ?? null) : null, scopeName: name, from: body.from, to: body.to, priceChange: body.kind === "RAISE" ? (body.priceChange ?? null) : null, reason: body.reason?.trim() || null, createdAt: new Date().toISOString(), createdBy: ME, past: body.to < t };
  db().push(rule);
  return clone(rule);
}

export async function removeRule(id: string): Promise<void> {
  await wait(300);
  if (!db().some((r) => r.id === id)) throw new ApiError(404, "rule_not_found", "This rule was already removed.");
  RULES = db().filter((r) => r.id !== id);
}

const onDay = (kind: CalRule["kind"], date: string, keep: (r: CalRule) => boolean) =>
  db()
    .filter((r) => r.kind === kind && r.from <= date && date <= r.to && keep(r))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// ---------------- bookings: the real ones + samples ----------------

const NAMES = ["Hannah Schmidt", "Liam O'Brien", "Sofia Rossi", "Lucas Pereira", "Noah Martin", "Yuki Tanaka", "Chloé Dubois", "Aisha Al-Mansouri", "Omar Haddad", "Emma Laurent", "Tom Baker", "Marta Nowak"];
const TIMES: Record<string, string[]> = { "p-ourika": ["08:00", "09:30"], "p-rak": ["06:30", "11:15", "14:30", "21:40"], "p-ess": ["07:00", "10:00"], "p-mer": ["07:00"], "p-aga": ["16:00", "17:00"] };
type B = CalBooking & { tripDate: string; brandId: string | null };

function samples(date: string, p: P, fleet: BookingLists["fleet"], today: string): B[] {
  const n0 = (dom(date) * 7 + p.id.length * 3 + dow(date)) % 4;
  const n = Math.max(0, n0 - (p.id === "p-mer" ? 2 : 0) + (dow(date) === 6 || dow(date) === 0 ? 1 : 0));
  const times = TIMES[p.id] ?? ["09:00"];
  return Array.from({ length: n }, (_, i) => {
    const k = dom(date) * 13 + i * 7 + p.id.length;
    const status: BookingStatus = date < today ? (k % 11 === 0 ? "CANCELLED" : "DONE") : k % 9 === 0 ? "CANCELLED" : k % 4 === 0 ? "NEW" : k % 3 === 0 ? "CONFIRMED" : "ASSIGNED";
    const f = status === "ASSIGNED" || status === "DONE" ? fleet[k % fleet.length] : null;
    const pay: PaymentStatus = k % 3 === 0 ? "DEPOSIT_PAID" : "UNPAID";
    return {
      id: `sample-${p.id}-${date}-${i}`,
      reference: `AW-${(k * 7919).toString(36).toUpperCase().slice(-5).padStart(5, "X")}`,
      tripDate: date,
      startTime: times[(i + dom(date)) % times.length],
      status,
      paymentStatus: pay,
      productId: p.id,
      productName: p.name,
      optionName: "",
      peopleCount: 1 + (k % 5),
      customerName: NAMES[k % NAMES.length],
      assignedTo: f ? { id: f.id, name: f.name, fleetType: f.fleetType } : null,
      sample: true,
      brandId: p.brands[k % p.brands.length],
    };
  });
}

/** Every booking (any status) of these products and dates; brand / driver filters applied. */
async function allBookings(from: string, to: string, q: Partial<CalQuery>, products: P[]): Promise<B[]> {
  const { lists } = await base();
  const today = todayKey();
  const ids = new Set(products.map((p) => p.id));
  const out: B[] = [];
  for (let page = 0; page < 10; page++) {
    const r = await bookings.list({ from, to, brandId: q.brandId, assignedTo: q.assignedTo, size: 100, page, sort: "tripDate" });
    for (const b of r.items)
      if (ids.has(b.product.id))
        out.push({ id: b.id, reference: b.reference, tripDate: b.tripDate, startTime: b.startTime, startsNextDay: b.startsNextDay, scheduleMode: b.scheduleMode, scheduleWindows: b.scheduleWindows, status: b.status, paymentStatus: b.paymentStatus, productId: b.product.id, productName: b.product.name, optionName: b.optionName, peopleCount: b.peopleCount, customerName: b.customerName, assignedTo: b.assignedTo, brandId: q.brandId ?? null });
    if (page + 1 >= r.totalPages) break;
  }
  const fleetOk = (b: B) => !q.assignedTo || (q.assignedTo === "none" ? !b.assignedTo : b.assignedTo?.id === q.assignedTo);
  const extra = dayList(from, to)
    .flatMap((d) => products.flatMap((p) => samples(d, p, lists.fleet, today)))
    .filter((b) => (!q.brandId || b.brandId === q.brandId) && fleetOk(b));
  return [...out, ...extra];
}

// ---------------- seats and prices of a product day ----------------

type Avail = { price: number | null; basePrice: number | null; seatsLeft: number | null; state: string };
async function availOf(products: P[], from: string, to: string) {
  const months = [...new Set(dayList(from, to).map((d) => d.slice(0, 7)))];
  const m = new Map<string, Avail>();
  const jobs = products.flatMap((p) => months.map(async (mm) => ({ p, list: await bookings.month(p.id, mm) })));
  for (const { p, list } of await Promise.all(jobs)) for (const a of list) m.set(`${p.id}|${a.date}`, a);
  return m;
}
function seatsOn(p: P, date: string, a: Avail | undefined, sampleSeats: number) {
  const form = a?.state === "OPEN" ? p.seats - (a.seatsLeft ?? p.seats) : a?.state === "FULL" ? p.seats : (dom(date) * 7 + p.seats) % Math.round(p.seats * 0.7);
  return Math.min(p.seats, Math.max(0, form) + Math.round(sampleSeats / 2));
}
const sampleSeats = (list: B[], date: string, productId: string) => list.filter((b) => b.sample && b.tripDate === date && b.productId === productId && b.status !== "CANCELLED").reduce((n, b) => n + b.peopleCount, 0);

// ---------------- GET /calendar ----------------

export async function range(q: CalQuery): Promise<CalRange> {
  if (q.to < q.from || span(q.from, q.to) > 62) throw new ApiError(400, "invalid_range", "The range is not valid.");
  const today = todayKey();
  const { products: all } = await base();
  // Seats and the top border: active products in the category / product filters.
  const products = all.filter((p) => (!q.productId || p.id === q.productId) && (!q.categoryId || p.category === q.categoryId));
  const [avail, every, picked] = await Promise.all([availOf(products, q.from, q.to), allBookings(q.from, q.to, {}, products), allBookings(q.from, q.to, q, products)]);
  const shown = picked.filter((b) => q.statuses.includes(b.status))// The order of the day (owner 2026-12-30): by time, the next-day starts after, no time / time slots last.
    .sort((a, b) => key(a).localeCompare(key(b)));
  const one = q.productId ? products[0] : null;
  // Stops and raises "for the filtered scope" (contract).
  const forScope = (r: CalRule) =>
    r.scope === "ALL" ||
    (one ? (r.scope === "PRODUCT" && r.scopeId === one.id) || (r.scope === "CATEGORY" && r.scopeId === one.category) : false) ||
    (!one && q.categoryId ? r.scope === "CATEGORY" && r.scopeId === q.categoryId : false) ||
    (q.brandId ? r.scope === "BRAND" && r.scopeId === q.brandId : false);

  const days: CalDay[] = dayList(q.from, q.to).map((date) => {
    const own = shown.filter((b) => b.tripDate === date);
    const seats: ProductSeats[] = products.map((p) => {
      const taken = seatsOn(p, date, avail.get(`${p.id}|${date}`), sampleSeats(every, date, p.id));
      return { productId: p.id, productName: p.name, seatsTaken: taken, seatsLimit: p.seats, full: taken >= p.seats, open: !onDay("STOP", date, (r) => r.scope !== "OPTION" && hits(r, p)).length };
    });
    const open = seats.filter((s) => s.open);
    const ratio = (s: { seatsTaken: number; seatsLimit: number | null }) => (s.seatsLimit ? s.seatsTaken / s.seatsLimit : 0);
    const top = [...open].sort((a, b) => ratio(b) - ratio(a))[0];
    const raise = onDay("RAISE", date, forScope)[0];
    return {
      date,
      past: date < today,
      bookingCount: own.length,
      peopleCount: own.reduce((n, b) => n + b.peopleCount, 0),
      busiest: top && top.seatsTaken > 0 ? { productId: top.productId, productName: top.productName, seatsTaken: top.seatsTaken, seatsLimit: top.seatsLimit, ratio: round2(ratio(top)) } : null,
      fullProducts: open.filter((s) => s.full).length,
      stopped: onDay("STOP", date, forScope).length > 0,
      raise: raise?.priceChange ? { ruleId: raise.id, ...raise.priceChange } : null,
      rules: db()
        .filter((r) => r.from <= date && date <= r.to)
        .map((r) => ({ id: r.id, kind: r.kind, scope: r.scope, optionId: r.optionId ?? null, scopeName: r.scopeName })),
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      bookings: own.map(({ tripDate, brandId, ...b }) => b),
      products: seats.filter((s) => q.productId || own.some((b) => b.productId === s.productId)),
    };
  });
  await wait(120);
  return { from: q.from, to: q.to, today, currency: "EUR", days: clone(days) };
}

/** The product calendar (v3) days of one product, with the Module 5 stops and raises (not brand ones). */
export async function productCells(productId: string, from: string, to: string): Promise<ProductCell[]> {
  const { products } = await base();
  const p = products.find((x) => x.id === productId);
  if (!p) throw new ApiError(404, "product_not_found", "This product no longer exists.");
  const avail = await availOf([p], from, to);
  const every = await allBookings(from, to, {}, [p]);
  const noBrand = (r: CalRule) => r.scope !== "BRAND" && r.scope !== "OPTION" && hits(r, p);
  return dayList(from, to).map((date) => {
    const a = avail.get(`${p.id}|${date}`);
    const taken = seatsOn(p, date, a, sampleSeats(every, date, p.id));
    const raise = onDay("RAISE", date, noBrand)[0]?.priceChange ?? null;
    // Owner: product price → the global raise → the product's own day change (2 decimals, half up).
    const factor = a?.price != null && a.basePrice ? a.price / a.basePrice : 1;
    const price = p.basePrice == null ? null : round2(raisedBy(p.basePrice, raise) * factor);
    return { date, price, basePrice: p.basePrice, seatsTaken: taken, seatsLimit: p.seats, full: taken >= p.seats, active: !onDay("STOP", date, noBrand).length };
  });
}
