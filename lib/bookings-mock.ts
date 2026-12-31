// TEMPORARY: the Bookings API in the browser, with the shapes and rules of Backend's
// contract v1 (design/bookings/api-contract.md), until the endpoints are live. Only
// lib/bookings.ts uses it (BOOKINGS_MOCK). The data lives in memory: it resets on a
// full reload. Dates are relative to today, so the list always looks current.

import { ApiError } from "./api";
import {
  timeSortKey,
  peopleText,
  type AvailabilityDay,
  type Assignment,
  type Booking,
  type BookingCounts,
  type BookingInput,
  type BookingLists,
  type BookingPage,
  type BookingPrice,
  type BookingQuery,
  type BookingRow,
  type BookingStatus,
  type CancelReason,
  type FleetMember,
  type FormOption,
  type FormProduct,
  type HistoryLine,
  type PaymentLink,
  type PaymentLinkAmount,
  type PaymentStatus,
  type SafetyKind,
  type SafetyLine,
  SAFETY_NAME,
  type BookingPayment,
  type PayMethod,
  MANUAL_METHODS,
  type Quote,
  type Trip,
} from "./bookings";
import type { GuideLanguage } from "./products";
import { addDays, todayKey } from "./config";
import { docsOf } from "./billing-mock";

// Own money text: this file loads while lib/bookings.ts is still loading (it imports the mock).
const eur = (n: number) => `€${n.toLocaleString("en", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const wait = (ms = 380) => new Promise((r) => setTimeout(r, ms));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = (status: number, code: string, message: string, reasons?: string[]) => new ApiError(status, code, message, reasons ? { reasons } : undefined);

// ---------------- time ----------------
const MIN = 60_000;
const ago = (minutes: number) => new Date(Date.now() - minutes * MIN).toISOString();
const T = () => todayKey();
const day = (offset: number) => addDays(T(), offset);
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+01:00`).toISOString();
const plusMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * MIN).toISOString();

// ---------------- catalogue ----------------
const tile = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="160" height="160" fill="url(#g)"/></svg>`
  )}`;
type ExtraDef = { id: string; name: string; type: "guide" | "meal" | "other"; pricing: "perPerson" | "perGroup"; price: number; perType?: Record<string, number> };
type ProductDef = FormProduct & { seatsPerDay: number; deposit: { depositType: "none" | "fixed" | "percent"; depositValue: number | null }; extraDefs: ExtraDef[] };

const ADULT = { code: "adult", label: "Adult", ages: "18–99", minCount: 0, maxCount: 12, countsSeat: true };
const CHILD = { code: "child", label: "Child", ages: "10–17", minCount: 0, maxCount: 8, countsSeat: true };
const INFANT = { code: "infant", label: "Infant", ages: "0–9", minCount: 0, maxCount: 4, countsSeat: false };
const ADULT_T = { ...ADULT, ages: "12–99" };
const CHILD_T = { ...CHILD, ages: "2–11" };

function extraSub(e: ExtraDef): string {
  if (e.pricing === "perGroup") return `per group · ${eur(e.price)}`;
  if (e.perType) return `per person · ${Object.entries(e.perType).map(([c, p]) => `${eur(p)} ${c}`).join(", ")}`;
  return `per person · ${eur(e.price)}`;
}
function def(d: Omit<ProductDef, "extras">): ProductDef {
  return { ...d, extras: d.extraDefs.map((e) => ({ id: e.id, name: e.name, pricing: e.pricing, sub: extraSub(e) })) };
}
const PRODUCTS: ProductDef[] = [
  def({
    id: "p-ourika",
    name: "Ourika valley day trip",
    imageUrl: tile("#a1c4fd", "#c2e9fb"),
    categoryPath: ["Tours", "Day trips"],
    pickup: true,
    pickupHint: "Hotels and riads in Marrakech. Medina riads: pickup at the nearest gate.",
    transfer: false,
    peopleTypes: [ADULT, CHILD, INFANT],
    options: [
      // Batch 19: Safety items per option (the owner's order; null = up to 20).
      { id: "o-ourika-group", name: "Guided group tour + lunch", sub: "8 h", startTimes: ["08:00", "09:30"], prices: { adult: 20, child: 10, infant: 0 }, guidesLive: true, guides: [
        { id: "g-local", active: true, name: null, type: "local", languages: ["en"], otherLanguage: null, included: false, price: 25, extra: null },
        { id: "g-salma", active: true, name: "Salma", type: "certified", languages: ["en", "fr", "es", "ar"], otherLanguage: null, included: false, price: 40, extra: null },
        { id: "g-youssef", active: true, name: "Youssef", type: "local", languages: ["fr", "ar"], otherLanguage: null, included: false, price: 55, extra: "Teaches you how to cook a tagine" },
      ], safety: [{ kind: "child_seat", name: "Child seat", price: 5, maxQuantity: 3 }, { kind: "booster", name: "Booster seat", price: 3, maxQuantity: 2 }] },
      { id: "o-ourika-private", name: "Guided private tour + lunch", sub: "8 h", startTimes: ["08:00", "09:30"], prices: { adult: 45, child: 30, infant: 0 }, safety: [{ kind: "booster", name: "Booster seat", price: 0, maxQuantity: null }, { kind: "child_seat", name: "Child seat", price: 5, maxQuantity: 3 }] },
    ],
    extraDefs: [
      { id: "x-lunch", name: "Lunch in the valley", type: "meal", pricing: "perPerson", price: 12, perType: { adult: 12, child: 8 } },
      { id: "x-guide", name: "Private guide", type: "guide", pricing: "perGroup", price: 30 },
      { id: "x-camel", name: "Camel ride", type: "other", pricing: "perPerson", price: 15 },
    ],
    minPeople: 1,
    maxPeople: 12,
    seatsPerDay: 30,
    deposit: { depositType: "fixed", depositValue: 20 },
  }),
  def({
    id: "p-rak",
    name: "Private airport transfer — Marrakech Menara (RAK) to your hotel or riad",
    imageUrl: tile("#f6d365", "#fda085"),
    categoryPath: ["Transport", "Airport transfer"],
    pickup: true,
    pickupHint: "The hotel or riad. The driver waits in the arrivals hall with a name sign.",
    transfer: true,
    peopleTypes: [ADULT_T, CHILD_T],
    options: [
      { id: "o-rak-comfort", name: "Comfort · up to 3 people", sub: "Toyota Corolla or similar", startTimes: ["06:00", "09:00", "12:00", "14:30", "18:00", "21:40"], prices: { adult: 12.5, child: 12.5 } },
      { id: "o-rak-luxury", name: "Luxury · up to 3 people", sub: "Mercedes E-Class", startTimes: ["06:00", "09:00", "12:00", "14:30", "18:00", "21:40"], prices: { adult: 15, child: 15 } },
      { id: "o-rak-van", name: "Van · up to 8 people", sub: "Mercedes Vito", startTimes: ["06:00", "09:00", "12:00", "14:30", "18:00", "21:40"], prices: { adult: 10, child: 10 } },
    ],
    extraDefs: [{ id: "x-seat", name: "Child seat", type: "other", pricing: "perGroup", price: 5 }],
    minPeople: 1,
    maxPeople: 8,
    seatsPerDay: 40,
    deposit: { depositType: "none", depositValue: null },
  }),
  def({
    id: "p-ess",
    name: "Marrakech to Essaouira — private transfer",
    imageUrl: tile("#84fab0", "#8fd3f4"),
    categoryPath: ["Transport", "Long-distance"],
    pickup: true,
    pickupHint: null,
    transfer: true,
    peopleTypes: [ADULT_T, CHILD_T],
    options: [
      { id: "o-ess-car", name: "Car · up to 3 people", sub: "3 h", startTimes: ["07:00", "10:00", "14:00"], prices: { adult: 30, child: 30 } },
      { id: "o-ess-van", name: "Van · up to 8 people", sub: "3 h", startTimes: ["07:00", "10:00", "14:00"], prices: { adult: 20, child: 20 } },
      // Owner 2026-12-30: a time slot past midnight.
      { id: "o-ess-night", name: "Night drive · time slot", sub: "18:00–03:00", startTimes: [], openHours: [{ from: "18:00", to: "03:00" }], prices: { adult: 25, child: 25 } },
    ],
    extraDefs: [{ id: "x-stop", name: "Stop at an argan co-op", type: "other", pricing: "perGroup", price: 10 }],
    minPeople: 1,
    maxPeople: 8,
    seatsPerDay: 24,
    deposit: { depositType: "none", depositValue: null },
  }),
  def({
    id: "p-mer",
    name: "3-day desert tour to Merzouga",
    imageUrl: tile("#fbc2eb", "#a6c1ee"),
    categoryPath: ["Tours", "Circuits"],
    pickup: true,
    pickupHint: null,
    transfer: false,
    peopleTypes: [ADULT, CHILD, INFANT],
    options: [
      { id: "o-mer-shared", name: "Shared camp · 3 days", sub: "2 nights", startTimes: ["07:00", "09:00"], prices: { adult: 360, child: 260, infant: 0 } },
      { id: "o-mer-private", name: "Private camp · 3 days", sub: "2 nights", startTimes: ["07:00"], prices: { adult: 520, child: 380, infant: 0 } },
      // By vehicle with min passengers (owner 2026-12-31): the van is offered from 8 people.
      { id: "o-mer-car", name: "Private 4×4 or van · 3 days", sub: "2 nights", startTimes: ["07:00"], prices: { adult: 0, child: 0, infant: 0 }, vehicleCharge: "VEHICLE", vehicles: [
        { vehicleClassId: "vc-comfort", name: "Comfort", maxPeople: 3, minPeople: null, price: 900 },
        { vehicleClassId: "vc-luxury", name: "Luxury", maxPeople: 6, minPeople: null, price: 1400 },
        { vehicleClassId: "vc-van", name: "Van", maxPeople: 16, minPeople: 8, price: 2100 },
      ] },
      // Owner 2026-12-30: an option with no time (the date only).
      { id: "o-mer-flex", name: "Flexible start · no time", sub: "3 days", startTimes: [], noTime: true, prices: { adult: 340, child: 240, infant: 0 } },
    ],
    extraDefs: [{ id: "x-quad", name: "Quad bike, 1 h", type: "other", pricing: "perPerson", price: 35 }],
    minPeople: 1,
    maxPeople: 10,
    seatsPerDay: 20,
    deposit: { depositType: "percent", depositValue: 30 },
  }),
  def({
    id: "p-aga",
    name: "Agafay desert sunset and dinner",
    imageUrl: tile("#d4fc79", "#96e6a1"),
    categoryPath: ["Tours", "Day trips"],
    pickup: true,
    pickupHint: null,
    transfer: false,
    peopleTypes: [ADULT, CHILD, INFANT],
    options: [
      { id: "o-aga-dinner", name: "Sunset + dinner", sub: "5 h", startTimes: ["15:00", "17:00"], prices: { adult: 75, child: 45, infant: 0 } },
      // Owner 2026-12-30: repeating starts 21:00–01:00: the ones after midnight are on the next day.
      { id: "o-aga-night", name: "Stars night", sub: "4 h", startTimes: ["21:00", "22:00", "23:00", "00:00", "01:00"], nextDayTimes: ["00:00", "01:00"], prices: { adult: 60, child: 40, infant: 0 } },
    ],
    extraDefs: [{ id: "x-camel2", name: "Camel ride at sunset", type: "other", pricing: "perPerson", price: 15 }],
    minPeople: 1,
    maxPeople: 12,
    seatsPerDay: 40,
    deposit: { depositType: "none", depositValue: null },
  }),
];
const productOf = (id: string) => {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) throw fail(404, "product_not_found", "This product no longer exists.");
  return p;
};

const BRANDS = [
  { id: "b-aw", name: "Atlas Wings" },
  { id: "b-mt", name: "Marrakech Transfers" },
  { id: "b-mg", name: "Matrix Go" },
];
const CHANNELS = [
  { id: "ch-web", name: "Website form" },
  { id: "ch-phone", name: "Phone" },
  { id: "ch-email", name: "Email" },
  { id: "ch-person", name: "In person" },
  { id: "ch-wa", name: "WhatsApp" },
  { id: "ch-gyg", name: "GetYourGuide" },
];
const CATEGORIES = [
  { id: "c-transport", name: "Transport" },
  { id: "c-tours", name: "Tours" },
];
const CLASSES = [
  { id: "vc-comfort", name: "Comfort" },
  { id: "vc-luxury", name: "Luxury" },
  { id: "vc-van", name: "Van" },
];
const FLEET = [
  { id: "f-rachid", name: "Rachid M.", fleetType: "DRIVER" as const, phone: "+212661234567" },
  { id: "f-youssef", name: "Youssef A.", fleetType: "DRIVER" as const, phone: "+212662345678" },
  { id: "f-karim", name: "Karim B.", fleetType: "DRIVER" as const, phone: "+212663456789" },
  { id: "f-car3", name: "Car 3 · Hyundai H1", fleetType: "CAR" as const, phone: "+212664567890" },
];
const fleetOf = (id: string) => {
  const f = FLEET.find((x) => x.id === id);
  if (!f) throw fail(400, "invalid_assignment", "Choose an active driver or car.");
  return f;
};
/** The signed-in fleet user in the mock "My trips". */
const ME_FLEET = "f-rachid";
const ME = { id: "u-owner", name: "Owner" };
const SARA = { id: "u-sara", name: "Sara" };

// ---------------- days: open / full / closed, day price, seats ----------------
const dom = (date: string) => Number(date.slice(8, 10));
function dayState(date: string): AvailabilityDay["state"] {
  if (date < T()) return "PAST";
  const n = dom(date);
  if (n === 24 || n === 25) return "CLOSED";
  if (n === 11 || n === 19) return "FULL";
  return "OPEN";
}
/** Day price factor: Saturdays and the 12th up, the 15th–16th down (a demo rule). */
function dayFactor(date: string): number {
  const n = dom(date);
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (n === 15 || n === 16) return 0.85;
  if (dow === 6 || n % 6 === 0) return 1.2;
  return 1;
}
const dayPrice = (base: number, date: string) => Math.round(base * dayFactor(date) * 100) / 100;
/** Seats taken by other (pretend) bookings, so the calendar looks lived-in. */
function baseline(p: ProductDef, date: string): number {
  if (dayState(date) === "FULL") return p.seatsPerDay;
  if (p.id === "p-ourika" && date === day(5)) return 23;
  return (dom(date) * 7 + p.seatsPerDay) % Math.round(p.seatsPerDay * 0.7);
}
function seatsTaken(p: ProductDef, date: string, skip?: string): number {
  return baseline(p, date) + db().filter((b) => b.product.id === p.id && b.tripDate === date && b.status !== "CANCELLED" && b.id !== skip).reduce((s, b) => s + b.seats, 0);
}

// ---------------- price (the contract's rules) ----------------
function priceFor(p: ProductDef, optionId: string, date: string, people: Record<string, number>, extras: { id: string; quantity: number }[], safety: { kind: SafetyKind; quantity: number }[] = []): { price: BookingPrice; seats: number; count: number } {
  const o = p.options.find((x) => x.id === optionId);
  if (!o) throw fail(400, "invalid_booking", "Choose an option of this product.", ["optionId"]);
  const lines = p.peopleTypes.map((t) => {
    const basePrice = o.prices[t.code] ?? 0;
    const unitPrice = dayPrice(basePrice, date);
    const count = people[t.code] ?? 0;
    return { code: t.code, label: t.label, count, unitPrice, basePrice, amount: unitPrice * count };
  });
  const count = lines.reduce((s, l) => s + l.count, 0);
  const seats = p.peopleTypes.reduce((s, t) => s + (t.countsSeat ? (people[t.code] ?? 0) : 0), 0);
  const extraLines = extras.map((x) => {
    const e = p.extraDefs.find((d) => d.id === x.id);
    if (!e) throw fail(400, "invalid_booking", "An extra is not on this product.", ["extras"]);
    const quantity = e.pricing === "perPerson" ? 1 : x.quantity;
    const amount = e.pricing === "perGroup" ? e.price * quantity : e.perType ? lines.reduce((s, l) => s + (e.perType?.[l.code] ?? 0) * l.count, 0) : e.price * count;
    return { id: e.id, name: e.name, type: e.type, pricing: e.pricing, quantity, amount };
  });
  // Batch 19: unit × quantity, only the option's active items, within their limit (the back office's reasons).
  const reasons: string[] = [];
  const safetyLines: SafetyLine[] = [];
  safety.forEach((x, i) => {
    const s = o.safety?.find((d) => d.kind === x.kind);
    if (!s) return reasons.push(`safety[${i}].kind: not offered on this option`);
    const max = s.maxQuantity ?? 20;
    if (!(Number.isInteger(x.quantity) && x.quantity >= 1 && x.quantity <= max)) return reasons.push(`safety[${i}].quantity: 1 to ${max}`);
    safetyLines.push({ kind: s.kind, name: SAFETY_NAME[s.kind], quantity: x.quantity, unitPrice: s.price, amount: Math.round(s.price * x.quantity * 100) / 100 });
  });
  if (reasons.length) throw fail(400, "invalid_booking", "Some information is not valid. Please check and try again.", reasons);
  const total = Math.round((lines.reduce((s, l) => s + l.amount, 0) + extraLines.reduce((s, e) => s + e.amount, 0) + safetyLines.reduce((s, e) => s + e.amount, 0)) * 100) / 100;
  const dep = p.deposit;
  const depositDue = dep.depositType === "fixed" ? Math.min(total, dep.depositValue ?? 0) : dep.depositType === "percent" ? Math.round(total * (dep.depositValue ?? 0)) / 100 : 0;
  return {
    price: { people: lines.filter((l) => l.count > 0), extras: extraLines, safety: safetyLines, total, depositDue, amountPaid: 0, leftToPay: total, paymentRule: { ...dep, allowFullPayment: true } },
    seats,
    count,
  };
}
function problemsOf(p: ProductDef, input: BookingInput, seats: number, count: number, skip?: string, dateChanged = true): { problems: string[]; left: number | null; open: boolean } {
  const problems: string[] = [];
  const state = dayState(input.tripDate);
  const open = state === "OPEN";
  if (dateChanged && !open) problems.push(state === "PAST" ? "The date is in the past." : state === "FULL" ? "This day is full." : "This day is closed.");
  const o = p.options.find((x) => x.id === input.optionId);
  if (o && input.startTime && !o.startTimes.includes(input.startTime)) problems.push("Choose one of the option's start times.");
  if (count < 1) problems.push("Add at least one person.");
  if (seats > p.maxPeople) problems.push(`At most ${p.maxPeople} people per booking.`);
  if (count > 0 && seats < p.minPeople) problems.push(`At least ${p.minPeople} people per booking.`);
  for (const t of p.peopleTypes) {
    const n = input.people[t.code] ?? 0;
    if (n > t.maxCount) problems.push(`At most ${t.maxCount} ${t.label.toLowerCase()}${t.maxCount === 1 ? "" : "s"}.`);
  }
  const left = state === "PAST" ? null : Math.max(0, p.seatsPerDay - seatsTaken(p, input.tripDate, skip));
  if (left !== null && seats > left && (open || !dateChanged)) problems.push(`${left} ${left === 1 ? "seat" : "seats"} left on ${input.tripDate}`);
  return { problems, left, open };
}

// ---------------- the bookings ----------------
// Transfer bookings (Backend 4de479d / c7c870f): the transfer copy with its two points, km, minutes and the road
// (OpenStreetMap, encoded polyline precision 5). Real OSRM roads, thinned for the mock.
const ROAD_AIRPORT_RIAD = "yl{_Epz`p@BCb@a@hC_AzAg@hCeA@eApAqD?i@MWYeBjAcD~C_Cl@kBlCo@`CuA@]HaF@aBKmAO}AIwAAiAFO|FsBfCgA^a@LOg@{@_AoBa@aAMc@ES?GCECECCKQSe@{AkEa@eAwDkJgCaF_B{CQ]cCsEs@sAoVie@eDkG_@u@mAwByC{FuH_OyE{IcDoGe@}@g@y@]m@Wg@]q@cEyHuDaHsD_H_AeB_CaEaAsAMc@AIDc@n@oB~DaGXSPGLQBUGSMMOAm@CoEoBgFuCgAw@qAuAe@s@oB^kAP}DRaCCiABoAJoE`AaCz@{@[i@aA?_@G{@@_A?g@GWOKSEQ@K@aAl@i@Z[R}@l@kBhC_@p@MTK^[d@}@|@cA|@oBfAo@RiAReBTqBn@eCr@}B`@u@FsBs@gB{@CA";
const ROAD_MRK_ESSAOUIRA = "apa`Etl{o@OhGkJrRIf@aJbR{HnQyB|McCnWuEje@aF`Um@zDeHh`@cJtQoDjD\\jC}CdMkMjk@qFzT}ExSkEvPk@fDwMlk@oMpu@gLlr@sTntAWnCkL`v@gMhv@oHrh@yM`_AqJfq@oHjh@kCfRoNhcAqIbl@gFz`@f@ha@aBtg@gAnc@Hjx@lC`S`Rp_@pCxNqBbRuPds@oZtvBeIv`@{Nra@yS~k@_DjBq@kDpD[dQxIpc@jVj_@rYfYl[nX~_@|V`W~XpLn^rIrg@jLtVtGfWdNzQxRzQp`@nMdk@~VhmAnS~{BfS|{@b[jw@dw@flBr_@|d@nGvG^nHtAdIdUnYjHpAzDbG~TbdBbIhm@nM~aAp_@vwD~Op_BhJ`_AdAdNh@nc@rCvmD{JbnB{JjlBoBpp@eBnjEv@pjAzB`nBfUptBvFfg@nRnaBh\\ffC~Jz^dShh@nOp`@xRpf@`Md[bXbq@dIrSdExJtBvHhCtMfFx]rEl\\kD|UrCrQXpDxDtRdCfSsB~YgD`m@~H|cAqDr_A_Ed]aM|aA{RnoB_RzyAkVxrEkN`iCyZhmDki@jaEk[jxFgC~g@oAn[cFzZmCfb@}Dj}@sH~cB_HzkAyKhjBkGn_AgF`iAoCtl@_Evv@mC|j@kHh{AwFds@sE`Y|AtWfNvbB|JnmAbGpv@`ExsAeD~h@wJp|@iH`q@JvSbFnXxMn\\rVbe@vKx\\fKd[lRtc@rTxk@t^vu@ld@f_A|Qtf@vHneBnCz{@vGzf@lRjf@fT|h@xJbWfGr\\nAn`AhDdhAoDfm@bFlYr\\|v@jDn{AhIzd@~SfWvTbk@xTn`AbNnm@lFpU^tYoCtMyVzgAoa@znA}K~b@gCh_@hAvb@yOjmAqBx_@_Ipf@\\z\\pGdRfSfj@jZdoA\\pMbD|OjFrd@bBpc@dAnX|Alb@_Dve@{C|^mAh\\yC`ZbAv[AtB`B|Z`KxYpX|n@nDzX`CpVjNvYj@|TfCl^xFtd@nH~_@jOhv@|Ljm@fSdaA~L~i@xPfi@fXzz@^dBfDzJ`LhYhL`ZpPzu@p@hS_CzZoU`a@eClGGjI|BrGre@xk@XxIgCzIcEfFeElCoLjDsDbGgGtTEdB~DpUmAnF_TvHwUtGqNzDsGYwBL_Pn\\rEhJoClKY\\";
const RAK = { kind: "airport", label: "Marrakech Menara (RAK)", code: "RAK", lat: 31.602852, lng: -8.037691 };
const tr = (to: { label: string; lat: number; lng: number }, extra: Record<string, unknown>) => ({ type: "airport", tripType: "oneWay", leg: "outbound", linkedBookingId: null, from: RAK, to: { kind: "address", ...to }, km: 7.8, minutes: 12, routeSource: "osrm", ...extra });

type Seed = {
  ref: string;
  created: string;
  trip: number;
  time: string;
  product: string;
  option: string;
  people: Record<string, number>;
  extras?: { id: string; quantity: number }[];
  /** The client chose pickup "Decide later". */
  pickupLater?: boolean;
  /** Batch 20: a price agreed by hand. */
  custom?: { total: number; deposit: number | null; by: { id: string; name: string } };
  /** Batch 19: safety items chosen. */
  safety?: { kind: SafetyKind; quantity: number }[];
  name: string;
  phone: string;
  email: string;
  fleet?: string;
  status: BookingStatus;
  pay: PaymentStatus;
  channel: string;
  brand: string;
  manual?: { id: string; name: string };
  pickup?: string;
  flight?: string;
  vclass?: string;
  /** A transfer booking: its `transfer` copy (from / to points, road). */
  tr?: Record<string, unknown>;
  note?: string;
  /** Batch 17: a promo used on the form (taken off the total). */
  promo?: { code: string; type: "percent" | "fixed"; value: number };
  /** The customer's note from the booking form (formDetails.note). */
  customerNote?: string;
  seen?: boolean;
  history?: HistoryLine[];
};
const line = (at: string, action: string, actor: { id: string; name: string } | null, old: Record<string, unknown> | null = null, nw: Record<string, unknown> | null = null, system = false): HistoryLine => ({ at, action, actor, system, old, new: nw });

function cardText(b: Booking): string {
  const when = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${b.tripDate}T12:00:00Z`)).replace(",", "");
  return [
    `${b.reference} · ${when} ${b.startTime}`,
    `${b.product.name} – ${b.optionName}`,
    peopleText(b.people),
    b.pickupLater ? "Pickup: decide later" : b.pickupAddress && `Pickup: ${b.pickupAddress}`,
    b.flight && `Flight: ${b.flight}`,
    `Customer: ${b.customer.fullName} · ${b.customer.phone}`,
    b.customer.email && `Email: ${b.customer.email}`,
    `Total ${eur(b.price.total)} · Paid ${eur(b.price.amountPaid)} · Left to pay ${eur(b.price.leftToPay ?? 0)}`,
    b.assignedTo && `Driver or car: ${b.assignedTo.name}`,
    typeof b.formDetails?.note === "string" && `Customer note: ${b.formDetails.note}`,
    b.internalNote && `Note: ${b.internalNote}`,
  ]
    .filter(Boolean)
    .join("\n");
}
/** batch-8: the status comes from the amount (0, the deposit, the total, anything else = partly paid). */
function paidAmount(b: Booking, amount: number) {
  const a = Math.max(0, Math.min(b.price.total, Math.round(amount * 100) / 100));
  b.price.amountPaid = a;
  b.price.leftToPay = Math.round((b.price.total - a) * 100) / 100;
  b.paymentStatus = a <= 0 ? "UNPAID" : a >= b.price.total ? "FULLY_PAID" : a === b.price.depositDue ? "DEPOSIT_PAID" : "PARTIALLY_PAID";
}
export async function paymentAmount(id: string, amount: number, method?: PayMethod): Promise<Booking> {
  await wait(250);
  const b = find(id);
  writable(b);
  if (b.status === "CANCELLED") throw fail(400, "booking_cancelled", "The payment of a cancelled booking can't be changed.");
  needMethod(b, Math.min(b.price.total, amount), method);
  const before = { paymentStatus: b.paymentStatus, amountPaid: b.price.amountPaid };
  paidAmount(b, amount);
  payBy(b, before.amountPaid, method);
  log(b, "BOOKING_PAYMENT_CHANGED", before, { paymentStatus: b.paymentStatus, amountPaid: b.price.amountPaid });
  return out(b);
}

// Batch 16b: how the seeded bookings were paid (newest first), a mix of online and by hand.
const PAID_WITH: Record<string, (b: Booking) => BookingPayment[]> = {
  "AW-T6P1C": (b) => [pay(b, "manual", b.price.amountPaid, "CASH", { by: SARA, minutes: 30 })],
  "AW-Z8K2D": (b) => [pay(b, "manual", b.price.amountPaid, "PAYPAL", { by: ME, minutes: 40 })],
  "AW-C5R9Z": (b) => [pay(b, "manual", 20, "CASH", { by: SARA, refund: true, minutes: 300 }), pay(b, "stripe", b.price.amountPaid + 20, "GOOGLE_PAY", { brand: "visa", last4: "4242", minutes: 15 })],
  "AW-B8N4K": (b) => [pay(b, "stripe", b.price.amountPaid, "CARD", { brand: "visa", last4: "4242", minutes: 25 })],
  "AW-H4W7N": (b) => [pay(b, "stripe", b.price.amountPaid, "APPLE_PAY", { brand: "amex", last4: "0005", minutes: 35 })],
  "AW-2M8QX": (b) => [pay(b, "stripe", b.price.amountPaid, "APPLE_PAY", { brand: "mastercard", last4: "4444", minutes: 20 })],
};
function pay(b: Booking, provider: "stripe" | "manual", amount: number, method: PayMethod, o: { by?: { id: string; name: string }; brand?: string; last4?: string; refund?: boolean; minutes: number }): BookingPayment {
  return {
    id: `pay-${b.reference}-${o.minutes}`,
    provider,
    kind: o.refund ? "refund" : "payment",
    amount: Math.round(amount * 100) / 100,
    currency: "EUR",
    createdAt: plusMin(b.createdAt, o.minutes),
    dashboardUrl: provider === "stripe" ? `https://dashboard.stripe.com/test/payments/pi_${b.reference.slice(3)}` : null,
    method,
    cardBrand: o.brand ?? null,
    last4: o.last4 ?? null,
    recordedBy: provider === "manual" ? (o.by ?? ME) : null,
  };
}
function seedPayments(b: Booking, s: { ref: string }): BookingPayment[] {
  return PAID_WITH[s.ref]?.(b) ?? [];
}
/** Batch 16b (as the server): more paid = a manual payment row (method required); less = a refund row. */
function payBy(b: Booking, before: number, method: PayMethod | undefined) {
  if (method && !MANUAL_METHODS.includes(method)) throw fail(400, "invalid_payment", "The payment is not valid", [`method: one of ${MANUAL_METHODS.join(", ")}`]);
  const diff = Math.round((b.price.amountPaid - before) * 100) / 100;
  if (diff === 0) return;
  const how = method ?? (b.payments ?? []).find((p) => p.provider === "manual" && p.kind === "payment")?.method ?? "CASH";
  const row: BookingPayment = { ...pay(b, "manual", Math.abs(diff), how, { by: ME, refund: diff < 0, minutes: 0 }), id: `pay-${Date.now()}`, createdAt: new Date().toISOString() };
  b.payments = [row, ...(b.payments ?? [])];
}
function needMethod(b: Booking, next: number, method: PayMethod | undefined) {
  if (next > b.price.amountPaid && !method) throw fail(400, "invalid_payment", "The payment is not valid", [`method: required (one of ${MANUAL_METHODS.join(", ")})`]);
}

function paid(b: Booking, s: PaymentStatus) {
  b.paymentStatus = s;
  b.price.amountPaid = s === "FULLY_PAID" ? b.price.total : s === "DEPOSIT_PAID" ? b.price.depositDue || Math.min(20, b.price.total) : 0;
  b.price.leftToPay = Math.round((b.price.total - b.price.amountPaid) * 100) / 100;
}

function build(s: Seed): Booking {
  const p = productOf(s.product);
  const o = p.options.find((x) => x.id === s.option)!;
  const tripDate = day(s.trip);
  const { price, seats, count } = priceFor(p, s.option, tripDate, s.people, s.extras ?? [], s.safety ?? []);
  const fleet = s.fleet ? fleetOf(s.fleet) : null;
  const ended = tripDate < T();
  const locked = ended && s.status !== "NEW";
  const history: HistoryLine[] = s.history ?? [];
  if (!s.history) {
    history.push(line(s.created, "BOOKING_CREATED", s.manual ?? null, null, { source: s.manual ? "MANUAL" : "FORM" }));
    if (s.status !== "NEW" && !(s.status === "CANCELLED" && !s.manual)) history.unshift(line(plusMin(s.created, 9), "BOOKING_CONFIRMED", SARA, { status: "NEW" }, { status: "CONFIRMED" }));
    if (fleet) history.unshift(line(plusMin(s.created, 11), "BOOKING_ASSIGNED", SARA, { assignedTo: null }, { assignedTo: fleet.name }));
    if (s.status === "CANCELLED") history.unshift(line(plusMin(s.created, 60), "BOOKING_CANCELLED", SARA, { status: "NEW" }, { status: "CANCELLED", reason: "customer_request" }));
    if (s.status === "DONE" && ended) {
      const wasPaid = s.pay === "FULLY_PAID" && s.ref !== "AW-2M8QX";
      history.unshift(line(at(addDays(tripDate, 1), "00:05"), "BOOKING_LOCKED", null, { status: "ASSIGNED", ...(wasPaid ? {} : { paymentStatus: "UNPAID" }) }, { status: "DONE", ...(wasPaid ? {} : { paymentStatus: "FULLY_PAID" }) }, true));
    }
  }
  const b: Booking = {
    id: `bk-${s.ref.slice(3).toLowerCase()}`,
    reference: s.ref,
    createdAt: s.created,
    product: { id: p.id, name: p.name, mainImageUrl: p.imageUrl, categoryPath: p.categoryPath, pickupAvailable: p.pickup },
    optionId: o.id,
    optionName: o.name,
    tripDate,
    ...timeOf(o, s.time),
    peopleCount: count,
    people: p.peopleTypes.map((t) => ({ code: t.code, label: t.label, count: s.people[t.code] ?? 0 })).filter((x) => x.count > 0),
    assignedTo: fleet ? { id: fleet.id, name: fleet.name, fleetType: fleet.fleetType } : null,
    status: s.status,
    paymentStatus: "UNPAID",
    currency: "EUR",
    seen: s.seen ?? true,
    locked,
    toCheck: ended && s.status === "NEW",
    source: s.manual ? "MANUAL" : "FORM",
    createdBy: s.manual ?? null,
    brand: BRANDS.find((x) => x.id === s.brand) ?? null,
    channel: CHANNELS.find((c) => c.id === s.channel) ?? null,
    seats,
    seatsThatDay: null,
    pickupAddress: s.pickupLater ? null : (s.pickup ?? (p.pickup ? "Riad Yasmine, 12 Derb Sidi Bouloukat, Medina" : null)),
    pickupLater: Boolean(s.pickupLater),
    flight: s.flight ?? null,
    vehicleClass: CLASSES.find((c) => c.name === s.vclass) ?? null,
    transfer: s.tr ?? null,
    ...(s.tr ? { dropoff: { mode: "other" as const, place: null, address: String((s.tr.to as { label?: string }).label ?? "") } } : {}),
    customer: { fullName: s.name, phone: s.phone, email: s.email },
    price,
    paidBySystem: locked && s.ref === "AW-2M8QX",
    internalNote: s.note ?? null,
    formDetails: s.manual ? null : s.customerNote ? { note: s.customerNote } : {},
    cancel: s.status === "CANCELLED" ? { reason: "customer_request", note: null, at: plusMin(s.created, 60), by: SARA } : null,
    assignedAt: fleet ? plusMin(s.created, 11) : null,
    lockedAt: locked ? at(addDays(tripDate, 1), "00:05") : null,
    updatedAt: s.created,
    updatedBy: s.manual ?? null,
    cardText: "",
    history,
    warnings: [],
  };
  if (s.promo) {
    // The promo comes off the whole total (contract rule 2); the deposit follows the new total.
    const before = b.price.total;
    const discount = Math.round((s.promo.type === "percent" ? (before * s.promo.value) / 100 : Math.min(before, s.promo.value)) * 100) / 100;
    b.price.total = Math.round((before - discount) * 100) / 100;
    if (b.price.depositDue) b.price.depositDue = Math.round(((b.price.depositDue * b.price.total) / before) * 100) / 100;
    b.price.promo = { ...s.promo, discount, promoCodeId: "promo-1" };
    b.price.totalBeforePromo = before;
  }
  b.price.computedTotal = b.price.total;
  if (s.custom) {
    b.price.customTotal = s.custom.total;
    b.price.customDeposit = s.custom.deposit;
    b.price.customPriceSetBy = s.custom.by;
    b.price.customPriceSetAt = plusMin(s.created, 5);
    b.price.total = s.custom.total;
    b.price.depositDue = s.custom.deposit ?? b.price.depositDue;
    b.history.unshift(line(plusMin(s.created, 5), "BOOKING_PRICE_SET", s.custom.by, { total: b.price.computedTotal }, { total: s.custom.total, deposit: s.custom.deposit, computedTotal: b.price.computedTotal }));
  }
  paid(b, s.pay);
  b.payments = seedPayments(b, s);
  b.cardText = cardText(b);
  return b;
}

const NAMES = [
  ["Chloé Dubois", "+33612345678", "chloe.d@orange.fr"],
  ["Tom Baker", "+447700900123", "tom.baker@gmail.com"],
  ["Marta Nowak", "+48601234567", "marta.nowak@wp.pl"],
  ["Pieter de Vries", "+31612345678", "pieter@ziggo.nl"],
  ["Laura Bianchi", "+393331234567", "laura.b@gmail.com"],
  ["Kenji Sato", "+819012345678", "k.sato@yahoo.co.jp"],
  ["Sara Lindqvist", "+46701234567", "sara.l@telia.se"],
  ["Diego Fernández", "+34612345679", "diego.f@gmail.com"],
];

function seed(): Booking[] {
  const list: Seed[] = [
    {
      ref: "AW-7K3P9", created: ago(2), trip: 5, time: "08:00", product: "p-ourika", option: "o-ourika-group", people: { adult: 2, child: 1 }, extras: [{ id: "x-guide", quantity: 1 }], safety: [{ kind: "child_seat", quantity: 1 }],
      name: "Emma Laurent", phone: "+33612489031", email: "emma.laurent@gmail.com", status: "NEW", pay: "UNPAID", channel: "ch-web", brand: "b-aw", seen: false,
      note: "Asks for a child seat (4 years old).",
      promo: { code: "SUMMER10", type: "percent", value: 10 },
      customerNote: "Hello! We are coming with our daughter (4 years old), could you please bring a child seat? Our riad is at the end of a small street in the Medina, the driver can call us when he arrives at Bab Doukkala and my husband will walk out to meet him. Also, is it possible to stop at the argan cooperative on the way? Thank you very much, we are very excited!",
      history: [
        line(ago(1), "BOOKING_UPDATED", SARA, { people: "2 adults", total: 48 }, { people: "2 adults, 1 child", total: 70 }),
        line(ago(2), "BOOKING_CREATED", null, null, { source: "FORM" }),
      ],
    },
    // Owner 2026-12-30: a next-day start, no time, a time slot past midnight.
    { ref: "AW-N1GHT", created: ago(4), trip: 2, time: "01:00", product: "p-aga", option: "o-aga-night", people: { adult: 2 }, name: "Léa Fontaine", phone: "+33612345678", email: "lea.fontaine@gmail.com", status: "NEW", pay: "UNPAID", channel: "ch-web", brand: "b-aw", seen: false },
    // Min passengers (owner 2026-12-31): a van booking (van from 8 people); lowering it to 7 keeps the van, with a warning.
    { ref: "AW-VAN09", created: ago(5), trip: 6, time: "07:00", product: "p-mer", option: "o-mer-car", people: { adult: 9 }, name: "Groupe Martin", phone: "+33612345679", email: "groupe.martin@gmail.com", status: "CONFIRMED", pay: "UNPAID", channel: "ch-phone", brand: "b-aw", manual: ME, vclass: "Van" },
    { ref: "AW-N0T1M", created: ago(7), trip: 3, time: "", product: "p-mer", option: "o-mer-flex", people: { adult: 2 }, name: "Marco Rossi", phone: "+393331234567", email: "marco.rossi@gmail.com", status: "CONFIRMED", pay: "DEPOSIT_PAID", channel: "ch-phone", brand: "b-aw" },
    { ref: "AW-SL0TS", created: ago(9), trip: 2, time: "", product: "p-ess", option: "o-ess-night", people: { adult: 3 }, name: "Nadia Benali", phone: "+212612345678", email: "nadia.benali@gmail.com", status: "CONFIRMED", pay: "UNPAID", channel: "ch-web", brand: "b-mt" },
    { ref: "AW-Q4T7R", created: ago(18), trip: 1, time: "14:30", product: "p-rak", option: "o-rak-comfort", people: { adult: 2 }, name: "James Whitfield", phone: "+447700900412", email: "j.whitfield@outlook.com", status: "NEW", pay: "UNPAID", channel: "ch-web", brand: "b-mt", seen: false, pickup: "Marrakech Menara (RAK)", flight: "AT 811 · lands 14:05", vclass: "Comfort", tr: tr({ label: "Riad Dar Anika, 112 Derb Sidi Bouloukat, Riad Zitoun el Kedim, Medina", lat: 31.630304, lng: -7.993517 }, { geometry: ROAD_AIRPORT_RIAD }) },
    { ref: "AW-9XB2L", created: ago(62), trip: 6, time: "09:00", product: "p-mer", option: "o-mer-shared", people: { adult: 2, child: 2 }, name: "Familie Becker", phone: "+491512345678", email: "becker.family@web.de", status: "NEW", pay: "UNPAID", channel: "ch-gyg", brand: "b-aw", seen: false, pickupLater: true },
    { ref: "AW-M3H8D", created: ago(185), trip: 2, time: "17:00", product: "p-aga", option: "o-aga-dinner", people: { adult: 4 }, name: "Sofia Rossi", phone: "+393331234567", email: "sofia.rossi@libero.it", status: "NEW", pay: "UNPAID", channel: "ch-web", brand: "b-aw", seen: false },
    { ref: "AW-T6P1C", created: ago(60 * 22), trip: 1, time: "08:00", product: "p-ourika", option: "o-ourika-private", people: { adult: 2 }, name: "Noah Martin", phone: "+14155550182", email: "noah.m@gmail.com", fleet: "f-rachid", status: "ASSIGNED", pay: "DEPOSIT_PAID", channel: "ch-phone", brand: "b-aw", manual: SARA, custom: { total: 90, deposit: 30, by: SARA }, pickup: "Riad Yasmine, Medina · Bab Doukkala gate" },
    { ref: "AW-B8N4K", created: ago(60 * 26), trip: 0, time: "21:40", product: "p-rak", option: "o-rak-luxury", people: { adult: 3 }, name: "Aisha Al-Mansouri", phone: "+971501234567", email: "aisha.am@icloud.com", fleet: "f-rachid", status: "ASSIGNED", pay: "FULLY_PAID", channel: "ch-web", brand: "b-mt", pickup: "Marrakech Menara (RAK)", flight: "EK 751 · lands 21:10", vclass: "Luxury", tr: tr({ label: "Royal Mansour Marrakech, Rue Abou Abbas El Sebti", lat: 31.6198, lng: -7.9998 }, {}) },
    { ref: "AW-J2F6V", created: ago(60 * 48), trip: 3, time: "07:00", product: "p-ess", option: "o-ess-van", people: { adult: 6, child: 1 }, name: "Lucas Pereira", phone: "+351912345678", email: "lucas.p@sapo.pt", status: "CONFIRMED", pay: "UNPAID", channel: "ch-wa", brand: "b-aw", manual: ME, vclass: "Van", pickup: "Hotel Mövenpick Mansour Eddahbi, Avenue de France, Hivernage, Marrakech", tr: { type: "cityToCity", tripType: "roundTrip", leg: "outbound", linkedBookingId: null, from: { kind: "address", label: "Hotel Mövenpick Mansour Eddahbi, Avenue de France, Hivernage, Marrakech", lat: 31.634094, lng: -8.009867 }, to: { kind: "address", label: "Villa Maroc, 10 Rue Abdellah Ben Yassine, Essaouira", lat: 31.510937, lng: -9.769319 }, km: 181.5, minutes: 157, routeSource: "osrm", geometry: ROAD_MRK_ESSAOUIRA } },
    { ref: "AW-C5R9Z", created: ago(60 * 72), trip: 4, time: "08:00", product: "p-ourika", option: "o-ourika-group", people: { adult: 2, infant: 1 }, name: "Hannah Schmidt", phone: "+491707654321", email: "h.schmidt@gmx.de", fleet: "f-karim", status: "ASSIGNED", pay: "FULLY_PAID", channel: "ch-web", brand: "b-aw" },
    { ref: "AW-H4W7N", created: ago(60 * 80), trip: 5, time: "14:30", product: "p-rak", option: "o-rak-comfort", people: { adult: 2 }, name: "Oliver Smith", phone: "+447911555123", email: "oliver.s@gmail.com", fleet: "f-youssef", status: "ASSIGNED", pay: "FULLY_PAID", channel: "ch-web", brand: "b-mt", pickup: "Marrakech Menara (RAK)", flight: "BA 2668 · lands 14:00", tr: tr({ label: "Hotel Es Saadi, Avenue El Qadissia, Hivernage", lat: 31.6248, lng: -8.0098 }, { geometry: null, routeSource: "estimate" }) },
    { ref: "AW-Z8K2D", created: ago(60 * 90), trip: 5, time: "07:00", product: "p-mer", option: "o-mer-private", people: { adult: 2 }, name: "Ana Costa", phone: "+351913456789", email: "ana.costa@gmail.com", fleet: "f-karim", status: "ASSIGNED", pay: "DEPOSIT_PAID", channel: "ch-email", brand: "b-aw", manual: ME },
    { ref: "AW-2M8QX", created: ago(60 * 24 * 6), trip: -2, time: "08:00", product: "p-ourika", option: "o-ourika-group", people: { adult: 3 }, name: "Olivia Brown", phone: "+447911123456", email: "olivia.b@gmail.com", fleet: "f-rachid", status: "DONE", pay: "FULLY_PAID", channel: "ch-web", brand: "b-aw" },
    { ref: "AW-L7D3S", created: ago(60 * 24 * 7), trip: -3, time: "15:00", product: "p-aga", option: "o-aga-dinner", people: { adult: 2 }, name: "Mateo García", phone: "+34612345678", email: "mateo.g@gmail.com", status: "CANCELLED", pay: "UNPAID", channel: "ch-web", brand: "b-aw" },
    { ref: "AW-P6V3E", created: ago(60 * 24 * 4), trip: -1, time: "09:30", product: "p-ourika", option: "o-ourika-group", people: { adult: 2 }, name: "Jonas Weber", phone: "+4915112345678", email: "jonas.w@gmx.de", status: "NEW", pay: "UNPAID", channel: "ch-web", brand: "b-aw", pickupLater: true },
  ];
  // Older trips (done and locked), and a few more ahead, so the pages and tabs are real.
  const ALPH = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  // i * 7 repeats every 32, so the next round shifts the letters (no two bookings with the same reference / id).
  const refOf = (i: number) => `AW-${[0, 1, 2, 3, 4].map((k) => ALPH[(i * 7 + k * 13 + k * k * 5 + Math.floor(i / ALPH.length) * (k + 1)) % ALPH.length]).join("")}`;
  const kinds: [string, string, Record<string, number>][] = [
    ["p-ourika", "o-ourika-group", { adult: 2 }],
    ["p-rak", "o-rak-comfort", { adult: 2 }],
    ["p-aga", "o-aga-dinner", { adult: 2, child: 1 }],
    ["p-ess", "o-ess-car", { adult: 3 }],
    ["p-ourika", "o-ourika-private", { adult: 4 }],
  ];
  for (let i = 0; i < 40; i++) {
    const [prod, option, people] = kinds[i % kinds.length];
    const [name, phone, email] = NAMES[i % NAMES.length];
    const past = i < 30;
    list.push({
      ref: refOf(i + 1),
      created: ago(60 * 24 * (past ? 10 + i * 2 : 4 + (i - 30))),
      trip: past ? -4 - i * 2 : 7 + (i - 30) * 2,
      time: PRODUCTS.find((p) => p.id === prod)!.options.find((o) => o.id === option)!.startTimes[0],
      product: prod,
      option,
      people,
      name,
      phone,
      email,
      fleet: past || i % 3 === 0 ? FLEET[i % 3].id : undefined,
      status: past ? (i % 9 === 4 ? "CANCELLED" : "DONE") : i % 3 === 0 ? "ASSIGNED" : "CONFIRMED",
      pay: past ? (i % 9 === 4 ? "UNPAID" : "FULLY_PAID") : i % 2 ? "DEPOSIT_PAID" : "UNPAID",
      channel: CHANNELS[i % CHANNELS.length].id,
      brand: i % 4 === 1 ? "b-mt" : "b-aw",
    });
  }
  return list.map(build);
}

let DB: Booking[] = [];
function db(): Booking[] {
  if (!DB.length) DB = seed();
  return DB;
}
function find(id: string): Booking {
  const b = db().find((x) => x.id === id || x.reference === id);
  if (!b) throw fail(404, "booking_not_found", "This booking no longer exists.");
  return b;
}
function out(b: Booking): Booking {
  const p = productOf(b.product.id);
  const o = clone(b);
  o.seatsThatDay = { taken: seatsTaken(p, b.tripDate), limit: p.seatsPerDay };
  o.cardText = cardText(b);
  o.billing = docsOf(b.id);
  return o;
}
/** Batch 23: the bookings for the billing mock (lib/billing-mock.ts). */
export const billingBookings = () => db();
/** Owner 2026-12-30 (Backend 7927b10): the booking's time fields from its option (no time / time slot / next day). */
function timeOf(o: FormOption, time: string | null) {
  if (o.noTime) return { startTime: null, startsNextDay: false, scheduleMode: "none" as const, scheduleWindows: null };
  if (o.openHours) return { startTime: null, startsNextDay: false, scheduleMode: "open" as const, scheduleWindows: o.openHours };
  return { startTime: time, startsNextDay: Boolean(time && o.nextDayTimes?.includes(time)), scheduleMode: "repeating" as const, scheduleWindows: null };
}
const toRow = (b: Booking): BookingRow => ({
  id: b.id,
  reference: b.reference,
  createdAt: b.createdAt,
  product: { id: b.product.id, name: b.product.name, mainImageUrl: b.product.mainImageUrl },
  optionName: b.optionName,
  tripDate: b.tripDate,
  startTime: b.startTime,
  startsNextDay: b.startsNextDay,
  scheduleMode: b.scheduleMode,
  scheduleWindows: b.scheduleWindows,
  customerName: b.customer.fullName,
  customerPhone: b.customer.phone,
  peopleCount: b.peopleCount,
  people: b.people,
  assignedTo: b.assignedTo,
  status: b.status,
  paymentStatus: b.paymentStatus,
  total: b.price.total,
  currency: "EUR",
  seen: b.seen,
  locked: b.locked,
  toCheck: b.toCheck,
  paymentMethod: latestMethod(b),
  ...latestDetail(b),
  promoCode: b.price.promo?.code ?? null,
  pickupLater: Boolean(b.pickupLater),
});
/** The latest payment's card and who entered it (the list row's tooltip). */
function latestDetail(b: Booking) {
  const p = b.price.amountPaid > 0 ? (b.payments ?? []).find((x) => x.kind === "payment") : undefined;
  return { paymentCardBrand: p?.cardBrand ?? null, paymentLast4: p?.last4 ?? null, paymentRecordedBy: p?.recordedBy ?? null };
}
/** Batch 16b: the latest payment's method (not refunds); paid without a row = cash; nothing paid = null. */
function latestMethod(b: Booking): PayMethod | null {
  if (b.price.amountPaid <= 0) return null;
  const p = (b.payments ?? []).find((x) => x.kind === "payment");
  return p ? (p.method ?? (p.provider === "manual" ? "CASH" : "CARD")) : "CASH";
}
function log(b: Booking, action: string, old: Record<string, unknown> | null, nw: Record<string, unknown> | null) {
  b.history.unshift(line(new Date().toISOString(), action, ME, old, nw));
  b.updatedAt = new Date().toISOString();
  b.updatedBy = ME;
}
function writable(b: Booking) {
  if (b.locked) throw fail(409, "booking_locked", "This booking is locked after the trip. It can't be changed.");
}
const wrongStatus = () => fail(409, "invalid_status", "This can't be done in the booking's status.");

// ---------------- the calls ----------------
export async function list(q: BookingQuery): Promise<BookingPage> {
  await wait();
  const s = (q.search ?? "").trim().toLowerCase();
  const digits = s.replace(/\D/g, "");
  const base = db().filter((b) => {
    if (s) {
      const hay = `${b.reference} ${b.reference.replace("-", "")} ${b.customer.fullName} ${b.customer.email ?? ""}`.toLowerCase();
      const phoneHit = digits.length >= 4 && b.customer.phone.replace(/\D/g, "").includes(digits);
      if (!hay.includes(s) && !phoneHit) return false;
    }
    if (q.from && b.tripDate < q.from) return false;
    if (q.to && b.tripDate > q.to) return false;
    if (q.productId && b.product.id !== q.productId) return false;
    if (q.paymentStatus && b.paymentStatus !== q.paymentStatus) return false;
    if (q.assignedTo === "none" ? b.assignedTo : q.assignedTo && b.assignedTo?.id !== q.assignedTo) return false;
    if (q.categoryId && b.product.categoryPath[0] !== CATEGORIES.find((c) => c.id === q.categoryId)?.name) return false;
    if (q.brandId && b.brand?.id !== q.brandId) return false;
    if (q.channelId && b.channel?.id !== q.channelId) return false;
    if (q.promoCode && b.price.promo?.code !== q.promoCode.toUpperCase()) return false;
    if (q.pickupLater && !b.pickupLater) return false;
    return true;
  });
  // The contract: the normal list never has DONE (counts.DONE = 0, counts.archived = the DONE ones);
  // archived=true has only DONE (no status filter then; all = DONE = archived).
  const done = base.filter((b) => b.status === "DONE");
  const live = q.archived ? done : base.filter((b) => b.status !== "DONE");
  const counts: BookingCounts = { all: live.length, toCheck: 0, archived: done.length, NEW: 0, AWAITING_PAYMENT: 0, CONFIRMED: 0, ASSIGNED: 0, DONE: 0, CANCELLED: 0 };
  for (const b of live) {
    counts[b.status] += 1;
    if (b.toCheck && !q.archived) counts.toCheck += 1;
  }
  const dir = q.sort === "createdAt" || q.sort === "tripDate" ? 1 : -1;
  const key = q.sort === "tripDate" || q.sort === "-tripDate" ? (b: Booking) => `${b.tripDate} ${timeSortKey(b)}` : (b: Booking) => b.createdAt;
  const shown = (q.archived ? live : live.filter((b) => (!q.status || b.status === q.status) && (!q.toCheck || b.toCheck))).sort((a, b) => dir * key(a).localeCompare(key(b)));
  const size = Math.min(100, Math.max(1, q.size ?? 25));
  const page = Math.max(0, q.page ?? 0);
  return { items: shown.slice(page * size, (page + 1) * size).map((b) => clone(toRow(b))), page, size, totalItems: shown.length, totalPages: Math.max(1, Math.ceil(shown.length / size)), counts };
}

export async function get(id: string): Promise<Booking> {
  await wait(300);
  const b = find(id);
  b.seen = true;
  return out(b);
}

/**
 * Several guides (API.md): guideId = that active guide (its one language); guide:false = none (unless one is
 * included); left out on an edit of the same option = the stored copy; left out on a new booking = the first
 * included guide, else none. undefined = keep the stored copy.
 */
function guideFor(p: ProductDef, input: BookingInput, old: Booking | null): { copy: NonNullable<Booking["guide"]>; price: number | null } | null | undefined {
  const o = p.options.find((x) => x.id === input.optionId);
  const list = (o?.guides ?? []).filter((g) => g.active !== false && g.id);
  const asCopy = (g: (typeof list)[number], langs?: GuideLanguage[]) => ({ copy: { id: g.id ?? null, name: g.name, type: g.type, languages: langs ?? g.languages, otherLanguage: g.otherLanguage, included: g.included, price: g.price, extra: g.extra }, price: g.included ? null : g.price });
  const incl = list.find((g) => g.included);
  if (input.guideId) {
    const g = list.find((x) => x.id === input.guideId);
    if (!g) throw fail(400, "invalid_booking", "Some information is not valid. Please check and try again.", ["guideId: not one of this option's active guides"]);
    if ((input.guideLanguages?.length ?? 0) > 1) throw fail(400, "invalid_booking", "Some information is not valid. Please check and try again.", ["guideLanguages: choose 1 language"]);
    return asCopy(g, input.guideLanguages?.length ? input.guideLanguages : undefined);
  }
  if (input.guide === false) return incl ? asCopy(incl) : null;
  if (old && old.optionId === input.optionId && input.guide === undefined) return undefined;
  return incl ? asCopy(incl) : null;
}

export async function quote(input: BookingInput, bookingId?: string): Promise<Quote> {
  await wait(160);
  const p = productOf(input.productId);
  const { price, seats, count } = priceFor(p, input.optionId, input.tripDate, input.people, input.extras, input.safety ?? []);
  const old = bookingId ? find(bookingId) : null;
  const { problems, left, open } = problemsOf(p, input, seats, count, bookingId, !old || old.tripDate !== input.tripDate);
  // Edit: prices stay as when booked unless the date, option or people change (contract).
  if (old && old.tripDate === input.tripDate && old.optionId === input.optionId && samePeople(old, input)) {
    price.people = old.price.people;
    if (sameExtras(old, input)) price.extras = old.price.extras;
    price.total = Math.round((price.people.reduce((s, l) => s + l.amount, 0) + price.extras.reduce((s, e) => s + e.amount, 0) + (price.safety ?? []).reduce((s, e) => s + e.amount, 0)) * 100) / 100;
    price.leftToPay = price.total;
  }
  // Several guides: the picked guide's price once per booking (an included one adds nothing).
  const gd = guideFor(p, input, old);
  const gPrice = gd === undefined ? (old?.price.guidePrice ?? null) : (gd?.price ?? null);
  if (gPrice != null) {
    price.guidePrice = gPrice;
    price.total = Math.round((price.total + gPrice) * 100) / 100;
    price.leftToPay = price.total;
  }
  // Batch 17: staff edits keep the promo (percent re-applied, fixed the same €), as the server.
  const promo = old?.price.promo;
  if (promo) {
    const before = price.total;
    const discount = Math.round((promo.type === "percent" ? (before * promo.value) / 100 : Math.min(before, promo.discount)) * 100) / 100;
    price.total = Math.round((before - discount) * 100) / 100;
    price.leftToPay = price.total;
    price.promo = { ...promo, discount };
    price.totalBeforePromo = before;
  }
  // Batch 20: the price agreed by hand wins over the lines (and the promo); the lines stay for reference.
  const cp = input.customPrice === undefined ? (old?.price.customTotal != null ? { total: old.price.customTotal, deposit: old.price.customDeposit ?? null } : undefined) : input.customPrice;
  price.computedTotal = price.total;
  if (cp && cp.total != null) {
    const reasons: string[] = [];
    if (!(cp.total > 0 && Math.round(cp.total * 100) === cp.total * 100 && cp.total <= 1_000_000)) reasons.push("customPrice.total: more than 0, 2 decimals at most");
    else if (old && cp.total < old.price.amountPaid) reasons.push(`customPrice.total: at least the ${old.price.amountPaid.toFixed(2)} EUR already paid`);
    if (cp.deposit != null && !(cp.deposit >= 0 && cp.deposit <= cp.total)) reasons.push(`customPrice.deposit: 0 to ${cp.total.toFixed(2)}`);
    if (reasons.length) throw fail(400, "invalid_booking", "Some information is not valid. Please check and try again.", reasons);
    const ratio = price.total > 0 ? price.depositDue / price.total : 0;
    price.customTotal = cp.total;
    price.customDeposit = cp.deposit;
    price.total = cp.total;
    price.depositDue = cp.deposit ?? Math.round(cp.total * ratio * 100) / 100;
    price.leftToPay = price.total;
    price.customPriceSetBy = old?.price.customTotal === cp.total && old.price.customPriceSetBy ? old.price.customPriceSetBy : ME;
    price.customPriceSetAt = old?.price.customTotal === cp.total && old.price.customPriceSetAt ? old.price.customPriceSetAt : new Date().toISOString();
  } else {
    price.customTotal = null;
    price.customDeposit = null;
    price.customPriceSetBy = null;
    price.customPriceSetAt = null;
  }
  return { ok: problems.length === 0, problems, price, seats, seatsThatDay: { taken: seatsTaken(p, input.tripDate, bookingId), limit: p.seatsPerDay }, seatsLeft: left, dayOpen: open, warnings: [] };
}
const samePeople = (b: Booking, i: BookingInput) => b.people.every((p) => (i.people[p.code] ?? 0) === p.count) && Object.entries(i.people).every(([c, n]) => n === (b.people.find((p) => p.code === c)?.count ?? 0));
const sameExtras = (b: Booking, i: BookingInput) =>
  JSON.stringify(b.price.extras.map((e) => [e.id, e.quantity]).sort()) === JSON.stringify(i.extras.map((e) => [e.id, productOf(b.product.id).extraDefs.find((d) => d.id === e.id)?.pricing === "perPerson" ? 1 : e.quantity]).sort());

export async function save(id: string | null, input: BookingInput): Promise<Booking> {
  await wait(500);
  const old = id ? find(id) : null;
  if (old) writable(old);
  const p = productOf(input.productId);
  const reasons: string[] = [];
  if (!input.customer.fullName || input.customer.fullName.trim().length < 2) reasons.push("customer.fullName");
  if (!/^\+\d{6,15}$/.test(input.customer.phone.replace(/[\s()-]/g, ""))) reasons.push("customer.phone");
  if (reasons.length) throw fail(400, "invalid_booking", "Some information is not valid. Please check and try again.", reasons);
  const q = await quote(input, id ?? undefined);
  const seatProblem = q.problems.find((x) => /seats? left/.test(x));
  if (seatProblem) throw fail(409, "not_enough_seats", `Not enough seats: ${seatProblem}.`, [seatProblem]);
  if (q.problems.length) throw fail(400, "invalid_booking", q.problems.join(" "), q.problems);
  const qp = q.price as BookingPrice;
  const o = p.options.find((x) => x.id === input.optionId)!;
  const peopleNow = p.peopleTypes.map((t) => ({ code: t.code, label: t.label, count: input.people[t.code] ?? 0 })).filter((x) => x.count > 0);
  const patch = {
    product: { id: p.id, name: p.name, mainImageUrl: p.imageUrl, categoryPath: p.categoryPath, pickupAvailable: p.pickup },
    optionId: o.id,
    optionName: o.name,
    tripDate: input.tripDate,
    ...timeOf(o, input.startTime ?? null),
    peopleCount: peopleNow.reduce((s, x) => s + x.count, 0),
    people: peopleNow,
    seats: q.seats,
    pickupAddress: p.pickup ? input.pickupAddress : null,
    // A staff edit that sets an address clears "Decide later" (as the server).
    pickupLater: p.pickup && !input.pickupAddress ? Boolean(old?.pickupLater) : false,
    flight: input.flight,
    customer: { fullName: input.customer.fullName.trim(), phone: input.customer.phone.replace(/[\s()-]/g, ""), email: input.customer.email },
    brand: BRANDS.find((x) => x.id === input.brandId) ?? null,
    channel: CHANNELS.find((c) => c.id === input.channelId) ?? null,
    internalNote: input.internalNote,
    ...(() => {
      const gd = guideFor(p, input, old);
      return gd === undefined ? {} : { guide: gd?.copy ?? null };
    })(),
  };
  if (old) {
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const diff = (k: string, a: unknown, b: unknown) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        before[k] = a;
        after[k] = b;
      }
    };
    diff("tripDate", old.tripDate, patch.tripDate);
    diff("startTime", old.startTime, patch.startTime);
    diff("option", old.optionName, patch.optionName);
    diff("people", peopleText(old.people), peopleText(patch.people));
    diff("pickupAddress", old.pickupAddress, patch.pickupAddress);
    diff("customer", old.customer.fullName, patch.customer.fullName);
    diff("phone", old.customer.phone, patch.customer.phone);
    diff("internalNote", old.internalNote, patch.internalNote);
    diff("total", old.price.total, qp.total);
    // Batch 20: the price set or cleared by hand has its own history line.
    const was = old.price.customTotal ?? null;
    const now = qp.customTotal ?? null;
    if (now != null && now !== was) log(old, "BOOKING_PRICE_SET", { total: was ?? old.price.total }, { total: now, deposit: qp.customDeposit ?? null, computedTotal: qp.computedTotal });
    if (now == null && was != null) log(old, "BOOKING_PRICE_CLEARED", { total: was }, { total: qp.total });
    Object.assign(old, patch);
    old.price = { ...qp, amountPaid: old.price.amountPaid, leftToPay: Math.max(0, qp.total - old.price.amountPaid) };
    if (old.paymentStatus === "FULLY_PAID") paid(old, "FULLY_PAID");
    log(old, "BOOKING_UPDATED", before, after);
    return out(old);
  }
  const ALPH = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let ref = "";
  do ref = `AW-${Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("")}`;
  while (db().some((b) => b.reference === ref));
  const made: Booking = {
    ...patch,
    id: `bk-${ref.slice(3).toLowerCase()}`,
    reference: ref,
    createdAt: new Date().toISOString(),
    assignedTo: null,
    status: input.status ?? "CONFIRMED",
    paymentStatus: "UNPAID",
    currency: "EUR",
    seen: true,
    locked: false,
    toCheck: false,
    source: "MANUAL",
    createdBy: ME,
    seatsThatDay: null,
    vehicleClass: null,
    price: qp,
    paidBySystem: false,
    cancel: null,
    assignedAt: null,
    lockedAt: null,
    updatedAt: new Date().toISOString(),
    updatedBy: ME,
    cardText: "",
    history: [],
    warnings: [],
  };
  log(made, "BOOKING_CREATED", null, { source: "MANUAL", status: made.status });
  if (qp.customTotal != null) log(made, "BOOKING_PRICE_SET", { total: qp.computedTotal }, { total: qp.customTotal, deposit: qp.customDeposit ?? null, computedTotal: qp.computedTotal });
  DB.unshift(made);
  // Owner 2026-12-31 (Backend b53f94e): the create answer says whether the client email went out.
  return { ...out(made), customerEmail: made.customer.email?.trim() ? "queued" : "no_address" } as Booking;
}

export async function confirm(id: string): Promise<Booking> {
  await wait();
  const b = find(id);
  writable(b);
  if (b.status !== "NEW") throw wrongStatus();
  b.status = "CONFIRMED";
  b.toCheck = false;
  log(b, "BOOKING_CONFIRMED", { status: "NEW" }, { status: "CONFIRMED" });
  return out(b);
}

export async function done(id: string): Promise<Booking> {
  await wait();
  const b = find(id);
  writable(b);
  if (b.status !== "CONFIRMED" && b.status !== "ASSIGNED") throw wrongStatus();
  if (b.tripDate > T()) throw fail(409, "invalid_status", "A booking can be marked as done on or after the trip date.");
  log(b, "BOOKING_DONE", { status: b.status }, { status: "DONE" });
  b.status = "DONE";
  return out(b);
}

export async function cancel(id: string, reason: CancelReason, note: string | null): Promise<Booking> {
  await wait();
  const b = find(id);
  writable(b);
  if (b.status === "DONE" || b.status === "CANCELLED") throw wrongStatus();
  if (reason === "other" && !note?.trim()) throw fail(400, "invalid_booking", "Write a note for the reason Other.", ["note"]);
  log(b, "BOOKING_CANCELLED", { status: b.status }, { status: "CANCELLED", reason, ...(note ? { note } : {}) });
  b.status = "CANCELLED";
  b.toCheck = false;
  b.cancel = { reason, note, at: new Date().toISOString(), by: ME };
  return out(b);
}

export async function payment(id: string, s: PaymentStatus, method?: PayMethod): Promise<Booking> {
  await wait(250);
  const b = find(id);
  writable(b);
  if (b.status === "CANCELLED") throw fail(400, "booking_cancelled", "The payment of a cancelled booking can't be changed.");
  needMethod(b, s === "FULLY_PAID" ? b.price.total : s === "DEPOSIT_PAID" ? b.price.depositDue || Math.min(20, b.price.total) : 0, method);
  log(b, "BOOKING_PAYMENT_CHANGED", { paymentStatus: b.paymentStatus }, { paymentStatus: s });
  const before = b.price.amountPaid;
  paid(b, s);
  payBy(b, before, method);
  return out(b);
}

// Batch 11 §7: the payment link (in memory; the url is a fake Stripe one).
export async function createPaymentLink(id: string, asked: PaymentLinkAmount): Promise<PaymentLink> {
  await wait();
  const b = find(id);
  if (b.status === "CANCELLED") throw fail(400, "booking_cancelled", "This booking is cancelled.");
  const left = Math.round((b.price.total - b.price.amountPaid) * 100) / 100;
  if (left <= 0) throw fail(400, "nothing_to_pay", "Nothing is left to pay.");
  const amount = asked === "deposit" ? Math.round((b.price.depositDue - b.price.amountPaid) * 100) / 100 : asked === "balance" ? left : asked;
  if (asked === "deposit" && amount <= 0) throw fail(400, "invalid_payment_link", "Check the amount.", ["amount: the deposit is already paid"]);
  if (!(amount >= 0.01 && amount <= left)) throw fail(400, "invalid_payment_link", "Check the amount.", [`amount: 0.01 to ${left} EUR, 2 decimals at most`]);
  const now = new Date();
  const link: PaymentLink = { url: `https://checkout.stripe.com/c/pay/cs_test_${id.replace(/\W/g, "")}${now.getTime().toString(36)}`, amount, currency: "EUR", choice: typeof asked === "number" ? "amount" : asked, expiresAt: new Date(now.getTime() + (23 * 60 + 59) * 60e3).toISOString() };
  b.paymentLink = link;
  return structuredClone(link);
}
export async function cancelPaymentLink(id: string): Promise<void> {
  await wait();
  const b = find(id);
  if (!b.paymentLink) throw fail(404, "payment_link_not_found", "There is no open payment link.");
  b.paymentLink = null;
}
export async function emailPaymentLink(id: string): Promise<{ sentTo: string }> {
  await wait();
  const b = find(id);
  if (!b.paymentLink) throw fail(404, "payment_link_not_found", "There is no open payment link.");
  if (!b.customer.email) throw fail(400, "no_email", "This booking has no email.");
  return { sentTo: b.customer.email };
}

export async function fleet(date: string): Promise<FleetMember[]> {
  await wait(300);
  return FLEET.map((f) => ({
    ...f,
    trips: db()
      .filter((b) => b.assignedTo?.id === f.id && b.tripDate === date && b.status !== "CANCELLED")
      .sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""))
      .map((b) => ({ bookingId: b.id, reference: b.reference, startTime: b.startTime, productName: b.product.name })),
  }));
}

const wa = (phone: string | null, text: string) => (phone ? `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null);
export async function assign(id: string, userId: string, vehicleClassId: string | null): Promise<Assignment> {
  await wait();
  const b = find(id);
  writable(b);
  if (b.status !== "NEW" && b.status !== "CONFIRMED" && b.status !== "ASSIGNED") throw wrongStatus();
  const f = fleetOf(userId);
  const before = b.assignedTo ? FLEET.find((x) => x.id === b.assignedTo?.id) ?? null : null;
  const busyTrips = (await fleet(b.tripDate)).find((x) => x.id === f.id)?.trips.filter((t) => t.bookingId !== b.id) ?? [];
  log(b, "BOOKING_ASSIGNED", { assignedTo: before?.name ?? null, status: b.status }, { assignedTo: f.name, status: "ASSIGNED" });
  b.assignedTo = { id: f.id, name: f.name, fleetType: f.fleetType };
  b.assignedAt = new Date().toISOString();
  b.status = "ASSIGNED";
  if (vehicleClassId !== null) b.vehicleClass = CLASSES.find((c) => c.id === vehicleClassId) ?? null;
  const o = out(b);
  return {
    booking: o,
    busy: busyTrips.length > 0,
    busyTrips,
    whatsappUrl: wa(f.phone, o.cardText),
    previous:
      before && before.id !== f.id
        ? { id: before.id, name: before.name, phone: before.phone, whatsappUrl: wa(before.phone, `${b.reference} · ${b.tripDate} ${b.startTime}: this trip is no longer yours. Thank you.`) }
        : null,
  };
}

export async function unassign(id: string): Promise<Booking> {
  await wait();
  const b = find(id);
  writable(b);
  if (b.status !== "ASSIGNED") throw wrongStatus();
  log(b, "BOOKING_UNASSIGNED", { assignedTo: b.assignedTo?.name, status: "ASSIGNED" }, { assignedTo: null, status: "CONFIRMED" });
  b.assignedTo = null;
  b.assignedAt = null;
  b.status = "CONFIRMED";
  return out(b);
}

export async function trips(when: "next" | "past"): Promise<Trip[]> {
  await wait();
  const today = T();
  return db()
    .filter((b) => b.assignedTo?.id === ME_FLEET && (when === "next" ? b.tripDate >= today && b.status === "ASSIGNED" : b.tripDate < today && (b.status === "ASSIGNED" || b.status === "DONE")))
    .sort((a, b) => (when === "next" ? 1 : -1) * `${a.tripDate} ${timeSortKey(a)}`.localeCompare(`${b.tripDate} ${timeSortKey(b)}`))
    .slice(0, 100)
    .map((b) => ({
      id: b.id,
      reference: b.reference,
      tripDate: b.tripDate,
      startTime: b.startTime,
      startsNextDay: b.startsNextDay,
      scheduleMode: b.scheduleMode,
      scheduleWindows: b.scheduleWindows,
      status: b.status,
      productName: b.product.name,
      optionName: b.optionName,
      people: b.people,
      peopleCount: b.peopleCount,
      pickupAddress: b.pickupAddress,
      flight: b.flight,
      vehicleClass: b.vehicleClass?.name ?? null,
      internalNote: b.internalNote,
      customer: { fullName: b.customer.fullName, phone: b.customer.phone },
      leftToPay: b.price.leftToPay,
      currency: "EUR",
    }));
}

export async function lists(): Promise<BookingLists> {
  await wait(300);
  return clone({
    products: PRODUCTS.map(({ id, name, imageUrl, categoryPath }) => ({ id, name, imageUrl, categoryPath })),
    categories: CATEGORIES,
    brands: BRANDS,
    channels: CHANNELS,
    vehicleClasses: CLASSES,
    fleet: FLEET.map((f) => ({ ...f, trips: [] })),
  });
}

export async function product(id: string): Promise<FormProduct> {
  await wait(250);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the mock's own fields stay out
  const { seatsPerDay, deposit, extraDefs, ...form } = productOf(id);
  return clone(form);
}

export async function month(productId: string, m: string): Promise<AvailabilityDay[]> {
  await wait(250);
  const p = productOf(productId);
  const [y, mm] = m.split("-").map(Number);
  const days = new Date(Date.UTC(y, mm, 0)).getUTCDate();
  const base = Math.min(...p.options.map((o) => o.prices.adult ?? Infinity));
  return Array.from({ length: days }, (_, i) => {
    const date = `${m}-${String(i + 1).padStart(2, "0")}`;
    const state = dayState(date);
    return { date, state, price: dayPrice(base, date), basePrice: base, seatsLeft: state === "OPEN" ? Math.max(0, p.seatsPerDay - seatsTaken(p, date)) : 0 };
  });
}

