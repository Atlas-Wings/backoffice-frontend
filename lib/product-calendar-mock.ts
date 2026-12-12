// TEMPORARY: the product calendar API in the browser (lib/product-calendar.ts,
// CALENDAR_MOCK), until Backend's day overrides are live. Made-up seats (the real
// ones stay 0 until Module 4); the overrides live in memory and reset on a reload.

import { ApiError } from "./api";
import { applyChange, addDays, casablancaToday, dayList, fromApiChange, monthStart, SEATS_LIMIT_MAX, toApiChange, weekday, type ApiCalendar, type ApiDay, type ApiDaysChange, type DayOverride } from "./product-calendar";
import { get as getProduct } from "./products-mock";
import type { Product } from "./products";

const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
type Stored = { active: boolean | null; seatsLimit: number | null; priceChange: DayOverride["priceChange"] };
const OVERRIDES = new Map<string, Map<string, Stored>>();

/** The same examples as the design (this month: Saturdays +20%, two days −20%, a closed day…). */
function overridesOf(productId: string) {
  let map = OVERRIDES.get(productId);
  if (map) return map;
  map = new Map();
  const m0 = monthStart(casablancaToday());
  const at = (n: number) => addDays(m0, n);
  const set = (date: string, o: Partial<Stored>) => map!.set(date, { active: null, seatsLimit: null, priceChange: null, ...o });
  // The Saturdays of the 2nd and 3rd weeks + the next: +20%.
  for (let i = 7; i < 28; i++) if (weekday(at(i)) === 5) set(at(i), { priceChange: { type: "percent", value: 20 } });
  set(at(14), { priceChange: { type: "percent", value: -20 } });
  set(at(15), { priceChange: { type: "percent", value: -20 } });
  set(at(23), { priceChange: { type: "percent", value: 25 }, seatsLimit: 20 });
  set(at(24), { active: false });
  // In 7 months (summer): every Saturday +20%.
  const july = monthStart(addDays(m0, 7 * 31));
  for (let i = 0; i < 31; i++) if (weekday(addDays(july, i)) === 5 && addDays(july, i).slice(0, 7) === july.slice(0, 7)) set(addDays(july, i), { priceChange: { type: "percent", value: 20 } });
  set(addDays(monthStart(addDays(m0, 31)), 0), { active: false });
  OVERRIDES.set(productId, map);
  return map;
}

/** Seats taken: a fixed pattern by date (busier on weekends, in summer and soon). */
function seatsOf(date: string, limit: number, today: string) {
  const [y, m, d] = date.split("-").map(Number);
  const r = ((d * 37 + m * 53 + y) % 41) / 41;
  const weekend = weekday(date) >= 5 ? 0.25 : 0;
  const summer = m >= 6 && m <= 8 ? 0.35 : m === 4 || m === 10 ? 0.15 : 0;
  const ahead = Math.max(0, (y - Number(today.slice(0, 4))) * 12 + m - Number(today.slice(5, 7)));
  if ((d * 7 + m) % 9 === 0 && ahead <= 3) return limit;
  const ratio = Math.max(0, Math.min(0.97, r * 0.75 + weekend + summer - ahead * 0.04 + (ahead <= 1 ? 0.15 : 0)));
  return ratio < 0.1 ? 0 : Math.round(ratio * limit);
}

/** Seats per start time (about 45 / 30 / 25 % for three times). */
function split(total: number, n: number) {
  if (!n) return [];
  const w = n === 1 ? [1] : n === 2 ? [0.6, 0.4] : n === 3 ? [0.45, 0.3, 0.25] : Array.from({ length: n }, () => 1 / n);
  const out = w.map((x) => Math.floor(total * x));
  out[0] += total - out.reduce((a, b) => a + b, 0);
  return out;
}

function cheapestAdult(p: Product, change: Stored["priceChange"]) {
  const prices = p.options.flatMap((o) => o.prices.filter((x) => x.peopleType === "adult").map((x) => applyChange(x.price, change)));
  return prices.length ? Math.min(...prices) : null;
}

function build(p: Product, date: string, today: string): ApiDay {
  const o = overridesOf(p.id).get(date) ?? null;
  const times = [...new Set(p.options.flatMap((x) => x.startTimes))].sort();
  // The mock treats unlimited (null) as 999.
  const limit = o?.seatsLimit ?? p.capacity.seatsPerDay ?? 999;
  const active = o?.active ?? true;
  const seats = active ? Math.min(limit, seatsOf(date, limit, today)) : 0;
  const s = split(seats, times.length);
  const b = s.map((x) => (x > 0 ? Math.max(1, Math.round(x / 3.4)) : 0));
  const bookings = b.reduce((n, x) => n + x, 0);
  return {
    date,
    active,
    seatsLimit: limit,
    seatsTaken: seats,
    bookings,
    full: seats >= limit,
    past: date < today,
    price: cheapestAdult(p, o?.priceChange ?? null),
    basePrice: cheapestAdult(p, null),
    custom: !!o,
    startTimes: times.map((time, i) => ({ time, seats: s[i], bookings: b[i] })),
    override: o ? { active: o.active ?? true, seatsLimit: o.seatsLimit, priceChange: o.priceChange ? toApiChange(o.priceChange) : null } : null,
  };
}

export async function range(id: string, from: string, to: string): Promise<ApiCalendar> {
  const p = await getProduct(id);
  await wait();
  const today = casablancaToday();
  if (to < from) throw new ApiError(400, "invalid_range", "The range is not valid.");
  return { productId: id, from, to, today, currency: "EUR", seatsPerDay: p.capacity.seatsPerDay, basePrice: cheapestAdult(p, null), productActive: p.active, days: dayList(from, to).map((d) => build(p, d, today)) };
}

export async function change(id: string, body: ApiDaysChange): Promise<{ days: ApiDay[] }> {
  const p = await getProduct(id);
  await wait(400);
  const today = casablancaToday();
  if (!body.dates.length) throw new ApiError(400, "invalid_days", "Pick at least one day.");
  const bad = (reason: string) => new ApiError(400, "invalid_day_change", "Some information is not valid.", { reasons: [reason] });
  const past = body.dates.find((d) => d < today);
  if (past) throw bad(`dates: ${past} is in the past`);
  if (body.seatsLimit != null && (body.seatsLimit < 1 || body.seatsLimit > SEATS_LIMIT_MAX)) throw bad(`seatsLimit: 1 to ${SEATS_LIMIT_MAX}`);
  const lowest = Math.min(...p.options.flatMap((o) => o.prices.map((x) => x.price)));
  if (body.price?.direction === "lower" && body.price.type === "amount" && body.price.value > lowest) throw bad(`price.value: a price can't go below 0 (the lowest price is ${lowest} EUR)`);
  const priceChange = body.price ? fromApiChange(body.price) : undefined;
  const map = overridesOf(id);
  for (const date of body.dates) {
    const o: Stored = { ...(map.get(date) ?? { active: null, seatsLimit: null, priceChange: null }) };
    if (body.active !== undefined) o.active = body.active ? null : false;
    if (body.seatsLimit !== undefined) o.seatsLimit = body.seatsLimit === p.capacity.seatsPerDay ? null : body.seatsLimit;
    if (priceChange) o.priceChange = priceChange;
    if (o.active == null && o.seatsLimit == null && o.priceChange == null) map.delete(date);
    else map.set(date, o);
  }
  return { days: [...new Set(body.dates)].sort().map((d) => build(p, d, today)) };
}

export async function reset(id: string, dates: string[]): Promise<{ days: ApiDay[] }> {
  const p = await getProduct(id);
  await wait(300);
  const today = casablancaToday();
  const past = dates.find((d) => d < today);
  if (past) throw new ApiError(400, "invalid_day_change", "Some information is not valid.", { reasons: [`dates: ${past} is in the past`] });
  const map = overridesOf(id);
  dates.forEach((d) => map.delete(d));
  return { days: [...new Set(dates)].sort().map((d) => build(p, d, today)) };
}
