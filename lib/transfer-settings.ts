// Transfer form settings (design/transfer-form/SPEC.md §3, §5–6; api-contract.md (a) + (c)).
// One object: GET/PUT /api/config/transfer-settings (form-settings.view / .edit). The page keeps a
// "draft" (numbers as typed) and sends the full object back. EUR only (owner decision).

import { ApiError } from "./api";
import { noticeFromHours, noticeHours, noticeKey, noticeProblem, type NoticeUnit } from "@/lib/notice";
import { ruleBody, ruleDraft, ruleKey, ruleOf, ruleProblem, type PaymentRule, type RuleDraft } from "./payment-rule";

export const TRANSFER_PATH = "/config/transfer-settings";
export const TRANSFER_VERSION = 1;
export const QUOTE_PATH = (brand: string) => `/public/transfer/quote?brand=${encodeURIComponent(brand)}`;
/** Owner (§6.2): the step-1 trust line is an editable text (texts.trustLine, 0..200). */
export const TRUST_LINE_DEFAULT = "Fixed price · Free cancellation · Meet & greet · Licensed drivers";

export type TransferType = "airport" | "cityToCity" | "inCity" | "golf";
export const TYPES: { id: TransferType; name: string; help: string }[] = [
  { id: "airport", name: "Airport", help: "Airport ↔ hotel, riad or any place" },
  { id: "cityToCity", name: "City to city", help: "e.g. Marrakech → Essaouira" },
  { id: "inCity", name: "In the city", help: "Two places in the same city" },
  { id: "golf", name: "Golf", help: "Hotel ↔ golf course, with golf bags" },
];
export const ROUNDING_STEPS = [0.01, 0.5, 1, 5, 10] as const;

type Pin = { lat: number; lng: number };
/** `active` (backend 09761ee): off = kept but not offered on the form; missing/null = on. */
export type Airport = Pin & { id?: string; code: string; name: string; fee: number; active: boolean };
export type GolfCourse = Pin & { id?: string; name: string; active: boolean };
export type ServiceArea = Pin & { id?: string; name: string; radiusKm: number; active: boolean };
export type PriceRow = { vehicleClassId: string; baseFare: number; perKm: number; minimumFare: number; active: boolean };
export type Extra = { id?: string; name: string; price: number; maxQuantity: number; active: boolean };

export type TransferSettings = {
  version: number;
  general: {
    active: boolean;
    offMessage: string;
    types: Record<TransferType, boolean>;
    roundTrip: boolean;
    roundTripDiscountPercent: number;
    roundingStep: number;
  };
  window: { minNoticeHours: number; maxMonthsAhead: number; serviceHours: { from: string; to: string } };
  places: { airports: Airport[]; golfCourses: GolfCourse[]; serviceArea: ServiceArea[]; inCityMaxKm: number };
  prices: PriceRow[];
  night: { enabled: boolean; from: string; to: string; type: "percent" | "fixed"; value: number };
  extras: Extra[];
  /**
   * Owner (31 Dec, payment-per-form API): the transfer form's OWN online payment switch and deposit rule
   * (none / fixed / percent; "default" is refused now). `onlineEnabled` null = an older server without the key
   * (the switch is locked, nothing is sent).
   */
  rules: { flightRequiredForAirportPickup: boolean; freeCancellationHours: number | null; onlineEnabled: boolean | null; payment: PaymentRule };
  texts: { intro: string; infoBox: string; thankYou: string; termsLegalPageId: string | null; trustLine: string };
};

/** The contract's seed (V51): form off, RAK + CMN, a 40 km Marrakech area. */
export const TRANSFER_DEFAULTS: TransferSettings = {
  version: TRANSFER_VERSION,
  general: {
    active: false,
    offMessage: "Transfers are paused for now. Write to us on WhatsApp and we will help you.",
    types: { airport: true, cityToCity: true, inCity: true, golf: true },
    roundTrip: true,
    roundTripDiscountPercent: 0,
    roundingStep: 1,
  },
  window: { minNoticeHours: 6, maxMonthsAhead: 12, serviceHours: { from: "00:00", to: "23:59" } },
  places: {
    airports: [
      { code: "RAK", name: "Marrakech Menara", lat: 31.6069, lng: -8.0363, fee: 0, active: true },
      { code: "CMN", name: "Casablanca Mohammed V", lat: 33.3675, lng: -7.5898, fee: 0, active: true },
    ],
    golfCourses: [],
    serviceArea: [{ name: "Marrakech", lat: 31.63, lng: -8.0, radiusKm: 40, active: true }],
    inCityMaxKm: 25,
  },
  prices: [],
  night: { enabled: false, from: "22:00", to: "06:00", type: "percent", value: 20 },
  extras: [],
  rules: { flightRequiredForAirportPickup: true, freeCancellationHours: 24, onlineEnabled: false, payment: { depositType: "none", depositValue: null, allowFullPayment: true } },
  texts: { intro: "", infoBox: "", thankYou: "", termsLegalPageId: null, trustLine: TRUST_LINE_DEFAULT },
};

// ---------- limits (the backend checks the same) ----------

export const TF_LIMITS = {
  discount: [0, 50],
  minNoticeHours: [0, 720],
  maxMonthsAhead: [1, 24],
  inCityMaxKm: [1, 200],
  radiusKm: [1, 500],
  money: [0, 1000],
  fare: [0, 10000],
  percent: [0, 100],
  freeCancellationHours: [1, 168],
  maxQuantity: [1, 10],
  airports: 20,
  golfCourses: 50,
  serviceArea: 30,
  prices: 20,
  extras: 20,
  extraName: 40,
  placeName: 80,
  areaName: 60,
} as const;

// ---------- normalize ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (v: any, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: any, d = "") => (typeof v === "string" ? v : d);
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);

/** Any answer → complete settings. */
export function normalizeTransfer(raw: unknown): TransferSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const d = TRANSFER_DEFAULTS;
  const g = r.general ?? {};
  const w = r.window ?? {};
  const p = r.places ?? {};
  const n = r.night ?? {};
  const t = r.texts ?? {};
  const texts: TransferSettings["texts"] = { intro: str(t.intro), infoBox: str(t.infoBox), thankYou: str(t.thankYou), termsLegalPageId: t.termsLegalPageId ?? null, trustLine: str(t.trustLine, TRUST_LINE_DEFAULT) };
  return {
    version: TRANSFER_VERSION,
    general: {
      active: Boolean(g.active ?? d.general.active),
      offMessage: str(g.offMessage, d.general.offMessage),
      types: { ...d.general.types, ...(g.types ?? {}) },
      roundTrip: Boolean(g.roundTrip ?? d.general.roundTrip),
      roundTripDiscountPercent: num(g.roundTripDiscountPercent, 0),
      roundingStep: num(g.roundingStep, 1),
    },
    window: {
      minNoticeHours: num(w.minNoticeHours, d.window.minNoticeHours),
      maxMonthsAhead: num(w.maxMonthsAhead, d.window.maxMonthsAhead),
      serviceHours: { from: str(w.serviceHours?.from, "00:00"), to: str(w.serviceHours?.to, "23:59") },
    },
    places: {
      airports: arr(p.airports).map((a) => ({ id: a.id, code: str(a.code), name: str(a.name), lat: num(a.lat, 0), lng: num(a.lng, 0), fee: num(a.fee, 0), active: a.active !== false })),
      golfCourses: arr(p.golfCourses).map((a) => ({ id: a.id, name: str(a.name), lat: num(a.lat, 0), lng: num(a.lng, 0), active: a.active !== false })),
      serviceArea: arr(p.serviceArea).map((a) => ({ id: a.id, name: str(a.name), lat: num(a.lat, 0), lng: num(a.lng, 0), radiusKm: num(a.radiusKm, 40), active: a.active !== false })),
      inCityMaxKm: num(p.inCityMaxKm, d.places.inCityMaxKm),
    },
    prices: arr(r.prices).map((x) => ({ vehicleClassId: str(x.vehicleClassId), baseFare: num(x.baseFare, 0), perKm: num(x.perKm, 0), minimumFare: num(x.minimumFare, 0), active: x.active !== false })),
    night: { enabled: Boolean(n.enabled), from: str(n.from, "22:00"), to: str(n.to, "06:00"), type: n.type === "fixed" ? "fixed" : "percent", value: num(n.value, 0) },
    extras: arr(r.extras).map((x) => ({ id: x.id, name: str(x.name), price: num(x.price, 0), maxQuantity: num(x.maxQuantity, 1), active: x.active !== false })),
    rules: {
      flightRequiredForAirportPickup: r.rules?.flightRequiredForAirportPickup !== false,
      freeCancellationHours: r.rules && "freeCancellationHours" in r.rules ? (r.rules.freeCancellationHours ?? null) : 24,
      onlineEnabled: typeof r.rules?.onlineEnabled === "boolean" ? r.rules.onlineEnabled : null,
      payment: ruleOf(r.rules?.payment, "none"),
    },
    texts,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- the draft (what the controls hold: numbers as typed, rows with a local key) ----------

let seq = 0;
/** A local key for a row (its id when it has one). */
export const newKey = () => `new-${++seq}`;

export type DAirport = { key: string; id?: string; code: string; name: string; pin: string; fee: string; active: boolean };
export type DGolf = { key: string; id?: string; name: string; pin: string; active: boolean };
export type DArea = { key: string; id?: string; name: string; pin: string; radiusKm: string; active: boolean };
export type DPrice = { key: string; vehicleClassId: string; baseFare: string; perKm: string; minimumFare: string; active: boolean };
export type DExtra = { key: string; id?: string; name: string; price: string; maxQuantity: string; active: boolean };

/** Owner (30 Dec): the on/off, the off message and the texts are not edited on the Transfer form tab; a save sends back what the server holds. */
export type TransferDraft = {
  types: Record<TransferType, boolean>;
  roundTrip: boolean;
  discount: string;
  roundingStep: number;
  /** In the unit shown (hours or days); saved as hours. */
  minNoticeHours: string;
  minNoticeUnit: NoticeUnit;
  maxMonthsAhead: string;
  allDay: boolean;
  hoursFrom: string;
  hoursTo: string;
  airports: DAirport[];
  golfCourses: DGolf[];
  serviceArea: DArea[];
  inCityMaxKm: string;
  prices: DPrice[];
  nightOn: boolean;
  nightFrom: string;
  nightTo: string;
  nightType: "percent" | "fixed";
  nightValue: string;
  extras: DExtra[];
  /** Owner (26 Dec): the flight number is always optional for clients. Not edited here any more: the stored value is only carried back unchanged. */
  flightRequired: boolean;
  /** "" = no free cancellation. */
  freeCancel: string;
  /** Owner (31 Dec): the transfer form's own online payment switch (false Known = older server: locked, not sent). */
  payOnlineKnown: boolean;
  payOnline: boolean;
  /** Batch 11: the deposit rule (the transfer form's own since 31 Dec). */
  pay: RuleDraft;
  /** Max bags per vehicle class id (Vehicle classes API, 0..60, empty = no limit), as typed. */
  bags: Record<string, string>;
};
export type TKey = keyof TransferDraft;

const money = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
export const pinText = (p: Pin) => `${+p.lat.toFixed(6)}, ${+p.lng.toFixed(6)}`;
const ALL_DAY = (from: string, to: string) => from === "00:00" && to === "23:59";

export function toTransferDraft(s: TransferSettings, bags: Record<string, number | null> = {}): TransferDraft {
  const hours = s.window.serviceHours;
  return {
    types: { ...s.general.types },
    roundTrip: s.general.roundTrip,
    discount: String(s.general.roundTripDiscountPercent),
    roundingStep: s.general.roundingStep,
    minNoticeHours: noticeFromHours(s.window.minNoticeHours).value,
    minNoticeUnit: noticeFromHours(s.window.minNoticeHours).unit,
    maxMonthsAhead: String(s.window.maxMonthsAhead),
    allDay: ALL_DAY(hours.from, hours.to),
    hoursFrom: ALL_DAY(hours.from, hours.to) ? "06:00" : hours.from,
    hoursTo: ALL_DAY(hours.from, hours.to) ? "23:30" : hours.to,
    airports: s.places.airports.map((a, i) => ({ key: a.id ?? `airport-${i}`, id: a.id, code: a.code, name: a.name, pin: pinText(a), fee: money(a.fee), active: a.active })),
    golfCourses: s.places.golfCourses.map((a, i) => ({ key: a.id ?? `golf-${i}`, id: a.id, name: a.name, pin: pinText(a), active: a.active })),
    serviceArea: s.places.serviceArea.map((a, i) => ({ key: a.id ?? `area-${i}`, id: a.id, name: a.name, pin: pinText(a), radiusKm: String(a.radiusKm), active: a.active })),
    inCityMaxKm: String(s.places.inCityMaxKm),
    prices: s.prices.map((p) => ({ key: p.vehicleClassId, vehicleClassId: p.vehicleClassId, baseFare: money(p.baseFare), perKm: money(p.perKm), minimumFare: money(p.minimumFare), active: p.active })),
    nightOn: s.night.enabled,
    nightFrom: s.night.from,
    nightTo: s.night.to,
    nightType: s.night.type,
    nightValue: money(s.night.value),
    extras: s.extras.map((x, i) => ({ key: x.id ?? `extra-${i}`, id: x.id, name: x.name, price: money(x.price), maxQuantity: String(x.maxQuantity), active: x.active })),
    flightRequired: s.rules.flightRequiredForAirportPickup,
    freeCancel: s.rules.freeCancellationHours == null ? "" : String(s.rules.freeCancellationHours),
    payOnlineKnown: s.rules.onlineEnabled !== null,
    payOnline: s.rules.onlineEnabled ?? false,
    pay: ruleDraft(s.rules.payment),
    bags: Object.fromEntries(Object.entries(bags).map(([id, n]) => [id, n == null ? "" : String(n)])),
  };
}

/** "31.6069, -8.0363" (as copied from Google Maps) → a pin, or null. */
export function parsePin(text: string): Pin | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? { lat, lng } : null;
}
const MONEY_RE = /^\d{1,5}(\.\d{1,2})?$/;
export const moneyOf = (v: string) => (MONEY_RE.test(v.trim()) ? Number(v) : NaN);
export const wholeOf = (v: string) => (/^\d{1,4}$/.test(v.trim()) ? Number(v) : NaN);

/**
 * `held`: the server's settings read just before the save. Its on/off (the Forms table's value), off message and
 * texts go back unchanged: the server needs every key (a missing general.active would save off), and the form may
 * have been turned on or off in the Forms tab while this tab was open.
 */
export function toTransferBody(d: TransferDraft, held: TransferSettings) {
  const pin = (t: string) => parsePin(t) ?? { lat: 0, lng: 0 };
  const texts = held.texts;
  return {
    version: TRANSFER_VERSION,
    general: { active: held.general.active, offMessage: held.general.offMessage, types: d.types, roundTrip: d.roundTrip, roundTripDiscountPercent: Number(d.discount), roundingStep: d.roundingStep },
    window: {
      minNoticeHours: noticeHours(d.minNoticeHours, d.minNoticeUnit),
      maxMonthsAhead: Number(d.maxMonthsAhead),
      serviceHours: d.allDay ? { from: "00:00", to: "23:59" } : { from: d.hoursFrom, to: d.hoursTo },
    },
    places: {
      airports: d.airports.map((a) => ({ ...(a.id ? { id: a.id } : {}), code: a.code.trim().toUpperCase(), name: a.name.trim(), ...pin(a.pin), fee: moneyOf(a.fee), active: a.active })),
      golfCourses: d.golfCourses.map((a) => ({ ...(a.id ? { id: a.id } : {}), name: a.name.trim(), ...pin(a.pin), active: a.active })),
      serviceArea: d.serviceArea.map((a) => ({ ...(a.id ? { id: a.id } : {}), name: a.name.trim(), ...pin(a.pin), radiusKm: Number(a.radiusKm), active: a.active })),
      inCityMaxKm: Number(d.inCityMaxKm),
    },
    prices: d.prices.map((p) => ({ vehicleClassId: p.vehicleClassId, baseFare: moneyOf(p.baseFare), perKm: moneyOf(p.perKm), minimumFare: moneyOf(p.minimumFare), active: p.active })),
    night: { enabled: d.nightOn, from: d.nightFrom, to: d.nightTo, type: d.nightType, value: moneyOf(d.nightValue) },
    extras: d.extras.map((x) => ({ ...(x.id ? { id: x.id } : {}), name: x.name.trim(), price: moneyOf(x.price), maxQuantity: Number(x.maxQuantity), active: x.active })),
    rules: { flightRequiredForAirportPickup: d.flightRequired, freeCancellationHours: d.freeCancel.trim() ? Number(d.freeCancel) : null, ...(d.payOnlineKnown ? { onlineEnabled: d.payOnline } : {}), payment: ruleBody(d.pay) },
    texts,
  };
}

// ---------- changes ----------

/** Field paths that differ from the saved draft: "discount", "airports.<key>.fee", "airports.<key>" (added / removed). */
export function transferChanges(d: TransferDraft, saved: TransferDraft): Set<string> {
  const out = new Set<string>();
  for (const k of Object.keys(d) as TKey[]) {
    const a = d[k];
    const b = saved[k];
    if (Array.isArray(a) && Array.isArray(b)) {
      const rows = a as { key: string }[];
      const old = b as { key: string }[];
      for (const r of rows) {
        const o = old.find((x) => x.key === r.key);
        if (!o) out.add(`${k}.${r.key}`);
        else for (const f of Object.keys(r)) if (JSON.stringify((r as Record<string, unknown>)[f]) !== JSON.stringify((o as Record<string, unknown>)[f])) out.add(`${k}.${r.key}.${f}`);
      }
      for (const o of old) if (!rows.some((r) => r.key === o.key)) out.add(`${k}.${o.key}`);
    } else if (k === "pay") {
      if (ruleKey(d.pay) !== ruleKey(saved.pay)) out.add(k);
    } else if (k === "bags" || k === "types") {
      const x = a as Record<string, unknown>;
      const y = b as Record<string, unknown>;
      for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) if ((x[id] ?? "") !== (y[id] ?? "")) out.add(`${k}.${id}`);
    } else if (JSON.stringify(a) !== JSON.stringify(b)) out.add(k);
  }
  // Minimum notice: the same number of hours is no change (24 hours = 1 day).
  out.delete("minNoticeUnit");
  out.delete("minNoticeHours");
  if (noticeKey(d.minNoticeHours, d.minNoticeUnit) !== noticeKey(saved.minNoticeHours, saved.minNoticeUnit)) out.add("minNoticeHours");
  // Service hours: the times only count while "Set hours" is picked.
  if (d.allDay && saved.allDay) {
    out.delete("hoursFrom");
    out.delete("hoursTo");
  }
  return out;
}

// ---------- problems (plain A1 English), by path ----------

/** `active`: the saved on/off (the Forms table): an open form needs a type and a car class with fares. */
export function transferProblems(d: TransferDraft, offered: (classId: string) => boolean, active: boolean): Record<string, string> {
  const p: Record<string, string> = {};
  const whole = (path: string, v: string, [lo, hi]: readonly [number, number], unit: string) => {
    const n = wholeOf(v);
    if (!(n >= lo && n <= hi)) p[path] = `Enter a whole number from ${lo} to ${hi}${unit ? ` ${unit}` : ""}.`;
  };
  const cash = (path: string, v: string, max: number = TF_LIMITS.money[1]) => {
    const n = moneyOf(v);
    if (!(n >= 0 && n <= max)) p[path] = `Enter an amount from 0 to ${max} euros, 2 decimals at most.`;
  };
  whole("discount", d.discount, TF_LIMITS.discount, "%");
  const notice = noticeProblem(d.minNoticeHours, d.minNoticeUnit);
  if (notice) p.minNoticeHours = notice;
  whole("maxMonthsAhead", d.maxMonthsAhead, TF_LIMITS.maxMonthsAhead, "months");
  if (!d.allDay && d.hoursFrom >= d.hoursTo) p.hoursTo = "The last time must be after the first time.";
  whole("inCityMaxKm", d.inCityMaxKm, TF_LIMITS.inCityMaxKm, "km");

  const codes = new Map<string, number>();
  d.airports.forEach((a) => codes.set(a.code.trim().toUpperCase(), (codes.get(a.code.trim().toUpperCase()) ?? 0) + 1));
  for (const a of d.airports) {
    const at = `airports.${a.key}`;
    if (!a.name.trim() || a.name.trim().length > TF_LIMITS.placeName) p[`${at}.name`] = `Enter a name of 1 to ${TF_LIMITS.placeName} characters.`;
    if (!/^[A-Z]{3}$/.test(a.code.trim().toUpperCase())) p[`${at}.code`] = "The code is 3 capital letters, like RAK.";
    else if ((codes.get(a.code.trim().toUpperCase()) ?? 0) > 1) p[`${at}.code`] = "Two airports use this code.";
    if (!parsePin(a.pin)) p[`${at}.pin`] = "Paste the pin from Google Maps, like 31.6069, -8.0363.";
    cash(`${at}.fee`, a.fee);
  }
  for (const a of d.golfCourses) {
    const at = `golfCourses.${a.key}`;
    if (!a.name.trim() || a.name.trim().length > TF_LIMITS.placeName) p[`${at}.name`] = `Enter a name of 1 to ${TF_LIMITS.placeName} characters.`;
    if (!parsePin(a.pin)) p[`${at}.pin`] = "Paste the pin from Google Maps, like 31.6069, -8.0363.";
  }
  if (d.serviceArea.length === 0) p.serviceArea = "Add at least 1 city or region.";
  else if (active && !d.serviceArea.some((a) => a.active)) p.serviceArea = "Turn on at least 1 city or region, or turn the form off in the Forms tab.";
  for (const a of d.serviceArea) {
    const at = `serviceArea.${a.key}`;
    if (!a.name.trim() || a.name.trim().length > TF_LIMITS.areaName) p[`${at}.name`] = `Enter a name of 1 to ${TF_LIMITS.areaName} characters.`;
    if (!parsePin(a.pin)) p[`${at}.pin`] = "Paste the pin from Google Maps, like 31.6300, -8.0000.";
    whole(`${at}.radiusKm`, a.radiusKm, TF_LIMITS.radiusKm, "km");
  }
  for (const r of d.prices) {
    if (!r.active && !r.baseFare && !r.perKm && !r.minimumFare) continue;
    const at = `prices.${r.key}`;
    cash(`${at}.baseFare`, r.baseFare, TF_LIMITS.fare[1]);
    cash(`${at}.perKm`, r.perKm);
    cash(`${at}.minimumFare`, r.minimumFare, TF_LIMITS.fare[1]);
  }
  for (const [id, v] of Object.entries(d.bags)) {
    if (v.trim() && !(wholeOf(v) >= 0 && wholeOf(v) <= 60)) p[`bags.${id}`] = "Max bags: a whole number from 0 to 60, or empty.";
  }
  if (d.nightOn) {
    if (d.nightType === "percent") whole("nightValue", d.nightValue, TF_LIMITS.percent, "%");
    else cash("nightValue", d.nightValue);
    if (d.nightFrom === d.nightTo) p.nightTo = "The start and end of the night must differ.";
  }
  for (const x of d.extras) {
    const at = `extras.${x.key}`;
    if (!x.name.trim() || x.name.trim().length > TF_LIMITS.extraName) p[`${at}.name`] = `Enter a name of 1 to ${TF_LIMITS.extraName} characters.`;
    cash(`${at}.price`, x.price);
    whole(`${at}.maxQuantity`, x.maxQuantity, TF_LIMITS.maxQuantity, "");
  }
  const pay = d.pay.type === "default" && d.payOnlineKnown ? "Pick No deposit, Amount or Percent." : ruleProblem(d.pay);
  if (pay) p.pay = pay;
  if (d.freeCancel.trim()) whole("freeCancel", d.freeCancel, TF_LIMITS.freeCancellationHours, "hours, or leave it empty");
  if (active) {
    if (!Object.values(d.types).some(Boolean)) p.types = "Turn on at least 1 transfer type, or turn the form off in the Forms tab.";
    if (!d.prices.some((r) => r.active && offered(r.vehicleClassId))) p.prices = "Turn on at least 1 car class with fares, or turn the form off in the Forms tab.";
  }
  return p;
}

// ---------- server reasons ----------

const SECTION_PATHS: Record<string, string> = {
  "general.types": "types",
  "general.roundTripDiscountPercent": "discount",
  "window.minNoticeHours": "minNoticeHours",
  "window.maxMonthsAhead": "maxMonthsAhead",
  "window.serviceHours": "hoursTo",
  "places.inCityMaxKm": "inCityMaxKm",
  "places.serviceArea": "serviceArea",
  "night.value": "nightValue",
  "night.to": "nightTo",
  "rules.freeCancellationHours": "freeCancel",
  "rules.onlineEnabled": "payOnline",
  "rules.payment": "pay",
  "rules.payment.depositType": "pay",
  "rules.payment.depositValue": "pay",
  "rules.payment.allowFullPayment": "pay",
  prices: "prices",
};
const LIST_FIELDS: Record<string, keyof TransferDraft> = {
  "places.airports": "airports",
  "places.golfCourses": "golfCourses",
  "places.serviceArea": "serviceArea",
  prices: "prices",
  extras: "extras",
};
const FIELD_ALIAS: Record<string, string> = { lat: "pin", lng: "pin" };

/** 400 invalid_transfer_settings {reasons: ["prices[1].perKm: 0 to 1000 EUR…"]} → { "prices.<key>.perKm": "0 to 1000 EUR…." }. */
export function transferServerReasons(err: unknown, d: TransferDraft): { fields: Record<string, string>; other: string[] } {
  const reasons = err instanceof ApiError ? (err.data?.reasons as unknown) : null;
  const fields: Record<string, string> = {};
  const other: string[] = [];
  if (!Array.isArray(reasons)) return { fields, other };
  const nice = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([^.])$/, "$1.");
  for (const r of reasons) {
    if (typeof r !== "string") continue;
    const at = r.indexOf(": ");
    const path = at > 0 ? r.slice(0, at) : "";
    const text = nice(at > 0 ? r.slice(at + 2) : r);
    const list = path.match(/^([a-zA-Z.]+)\[(\d+)\](?:\.(\w+))?/);
    if (list && LIST_FIELDS[list[1]]) {
      const rows = d[LIST_FIELDS[list[1]]] as { key: string }[];
      const row = rows[Number(list[2])];
      if (row) {
        fields[`${LIST_FIELDS[list[1]]}.${row.key}${list[3] ? `.${FIELD_ALIAS[list[3]] ?? list[3]}` : ""}`] = text;
        continue;
      }
    }
    // Turning the form on (backend 6db8335, "general.active: …"): each reason goes to its own section.
    if (path === "general.active" && /service area/i.test(text)) {
      fields.serviceArea = text;
      continue;
    }
    if (path === "general.active" && /\btype\b/i.test(text)) {
      fields.types = text;
      continue;
    }
    if (path === "general.active" && /price/i.test(text)) {
      fields.prices = text;
      continue;
    }
    const key = SECTION_PATHS[path];
    if (key) fields[key] = text;
    else other.push(r);
  }
  return { fields, other };
}

// ---------- the price (the contract's formula, for "Try a price") ----------

export const roundTo = (n: number, step: number) => Math.round(Math.round(n / step) * step * 100) / 100;
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** The night window may cross midnight (22:00 → 06:00). */
export function inNight(time: string, from: string, to: string) {
  const m = minutesOf(time);
  const a = minutesOf(from);
  const b = minutesOf(to);
  return a <= b ? m >= a && m < b : m >= a || m < b;
}
/** Straight-line km between 2 pins × 1.3 (the server's estimate without Google). */
export function estimateKm(a: Pin, b: Pin) {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10;
}

export type LegPrice = { fare: number; distanceFare: number; night: number; airportFee: number; total: number };
/** One leg with the draft's fares (the same steps as the server). */
export function legPrice(d: TransferDraft, row: DPrice, km: number, time: string, airportFee: number): LegPrice {
  const step = d.roundingStep;
  const distanceFare = moneyOf(row.baseFare) + km * moneyOf(row.perKm);
  const fare = Math.max(moneyOf(row.minimumFare), distanceFare);
  const isNight = d.nightOn && inNight(time, d.nightFrom, d.nightTo);
  const night = isNight ? (d.nightType === "percent" ? (fare * moneyOf(d.nightValue)) / 100 : moneyOf(d.nightValue)) : 0;
  return { fare, distanceFare, night, airportFee, total: roundTo(fare + night + airportFee, step) };
}

/** "€26.20" / "€44". */
export const eur = (n: number) => `€${Number.isInteger(Math.round(n * 100) / 100) ? Math.round(n) : n.toFixed(2)}`;

/** Quote answer (contract (c)), only the parts the box uses. */
export type QuoteAnswer = {
  route: { outbound: { km: number; minutes: number; source: "google" | "estimate" } };
  vehicles: { vehicleClassId: string; price: { outbound: { base: number; night: number; airportFee: number; total: number }; total: number } }[];
};
