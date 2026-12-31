// Module 4 · Bookings (design/bookings/v1, owner approved). Types and calls follow
// Backend's contract v1 (design/bookings/api-contract.md): /api/bookings/** for
// Owner + Manager, /api/fleet/trips for Fleet (read only).
// The new / edit page also reads the Products API (products, options, extras) and
// the product calendar (day prices, open / full / closed days), through the small
// adapter below (`bookingsApi.product`, `bookingsApi.month`, `bookingsApi.lists`).
// ONE switch: BOOKINGS_MOCK. While the backend builds the API, every call goes to
// the in-browser mock (lib/bookings-mock.ts, same shapes). When the API is ready:
// set BOOKINGS_MOCK = false and delete the mock file.

import type { BookingBilling } from "./billing";
import { api, ApiError } from "./api";
import * as mock from "./bookings-mock";
import type { ApiCalendar } from "./product-calendar";
import { OPTION_PEOPLE_TYPES, PRODUCT_PATHS, perkName, TRAVELER, durationText, type DropoffMode, type OptionPrivacy, type ProductOptionItem, type Weekday, type GuideLanguage, type GuideType, type OptionGuide, type OptionGuideItem, optionGuides, type Product, type ProductOptions, type ProductPage } from "./products";

export const BOOKINGS_MOCK = false;

// ---------------- types (the contract's JSON) ----------------

/** Batch 11: AWAITING_PAYMENT = made on a form, the customer is paying online (seats held; cancelled if not paid in time). */
export type BookingStatus = "NEW" | "AWAITING_PAYMENT" | "CONFIRMED" | "ASSIGNED" | "DONE" | "CANCELLED";
/** batch-8: PARTIALLY_PAID = paid something that is neither 0, the deposit nor the total (derived from amountPaid). */
export type PaymentStatus = "UNPAID" | "DEPOSIT_PAID" | "PARTIALLY_PAID" | "FULLY_PAID";
export const BOOKING_STATUSES: BookingStatus[] = ["NEW", "AWAITING_PAYMENT", "CONFIRMED", "ASSIGNED", "DONE", "CANCELLED"];
export const PAYMENT_STATUSES: PaymentStatus[] = ["UNPAID", "DEPOSIT_PAID", "PARTIALLY_PAID", "FULLY_PAID"];

export type Named = { id: string; name: string };
export type FleetType = "DRIVER" | "CAR";
/** A fleet user on a booking (row, details). */
export type Assignee = { id: string; name: string; fleetType: FleetType | null };
export type PeopleCount = { code: string; label: string; count: number };

/** A list row (GET /bookings). */
export type BookingRow = {
  id: string;
  /** "AW-7K3P9" */
  reference: string;
  createdAt: string;
  product: { id: string; name: string; mainImageUrl: string | null };
  optionName: string;
  /** "YYYY-MM-DD", Africa/Casablanca */
  tripDate: string;
  /** "HH:mm"; null = a time-slot option (mode "open") or an option with no time (mode "none"). */
  startTime: string | null;
  /** Owner 2026-12-30 (Backend 7927b10): the times below; see timeText. */
  startsNextDay?: boolean;
  scheduleMode?: ScheduleKind | null;
  scheduleWindows?: TimeWindow[] | null;
  customerName: string;
  customerPhone: string;
  peopleCount: number;
  people: PeopleCount[];
  assignedTo: Assignee | null;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  total: number;
  currency: "EUR";
  /** false = nobody opened it yet (amber dot + tint). */
  seen: boolean;
  /** Trip day + 1 passed: read only. */
  locked: boolean;
  /** Still NEW after the trip date: not locked, someone must check it. */
  toCheck: boolean;
  /** Several guides: the booking's guide copy (for the export; left out by a server without it = empty cells). */
  guide?: BookingGuide | null;
  /** Batch 16b: how the latest payment was made (null = nothing paid; older servers: left out). */
  paymentMethod?: PayMethod | null;
  /** The latest payment's card ("visa") and last 4 digits (cards and wallets), else null. */
  paymentCardBrand?: string | null;
  paymentLast4?: string | null;
  /** Who entered the latest payment by hand (null online). */
  paymentRecordedBy?: { id: string; name: string } | null;
  /** Batch 17: the promo code used (null = none; older servers: left out). */
  promoCode?: string | null;
  /** The client chose pickup "Decide later" (then no address or zone yet): contact them on WhatsApp. */
  pickupLater?: boolean;
};
/**
 * Batch 17 (FINAL API): `price.promo`, the promo as it was when booked (a later change to the code never
 * changes it). `discount` = the € taken off; `price.total` is after it, `price.totalBeforePromo` before.
 * `promoCodeId` = the code's id (null when it was deleted).
 */
export type BookingPromo = { code: string; type: "percent" | "fixed"; value: number; discount: number; promoCodeId: string | null };

export type PriceLine = { code: string; label: string; count: number; unitPrice: number; basePrice: number; amount: number };
export type ExtraLine = { id: string; name: string; type: string; pricing: "included" | "perPerson" | "perGroup"; quantity: number; amount: number };
/** Batch 19 (design/batch-19/safety-section-contract.md, FINAL SHAPES): the option's Safety items. */
export type SafetyKind = "booster" | "child_seat";
export const SAFETY_NAME: Record<SafetyKind, string> = { booster: "Booster seat", child_seat: "Child seat" };
/** A safety line of a booking: unit price × quantity (no day price change). */
export type SafetyLine = { kind: SafetyKind; name: string; quantity: number; unitPrice: number; amount: number };
/** An option's active safety item (in the owner's order); `maxQuantity` null = up to 20. */
export type FormSafety = { kind: SafetyKind; name: string; price: number; maxQuantity: number | null };
export type BookingPrice = {
  people: PriceLine[];
  extras: ExtraLine[];
  total: number;
  depositDue: number;
  amountPaid: number;
  /** null on a cancelled booking (batch-8). */
  leftToPay: number | null;
  paymentRule: { depositType: "none" | "fixed" | "percent"; depositValue: number | null; allowFullPayment: boolean } | null;
  /** V35: the paid guide's price, once per booking (null = no paid guide). */
  guidePrice?: number | null;
  /** The pickup zone's price (part of the total); null without a pickup zone. */
  pickupPrice?: number | null;
  /** Batch 13 (dropoff-radius-contract §4): the drop-off ring's price (part of the total); null without one. */
  dropoffPrice?: number | null;
  /** Batch 19: Booster seat / Child seat lines (left out or empty = none). */
  safety?: SafetyLine[];
  /** Batch 17: the promo code used on the form (null or left out = none). */
  promo?: BookingPromo | null;
  /** Batch 17: the total before the promo (with a promo). */
  totalBeforePromo?: number | null;
  /**
   * Batch 20 (design/batch-20/custom-price-contract.md): a price agreed by hand. `computedTotal` = the
   * lines' total (reference); `customTotal` = what the client pays (then `total` = it); `customDeposit`
   * null = the normal deposit rule on the custom total.
   */
  computedTotal?: number;
  customTotal?: number | null;
  customDeposit?: number | null;
  customPriceSetBy?: { id: string; name: string } | null;
  customPriceSetAt?: string | null;
};
/** A booking's pickup or drop-off zone (a copy): the point, its address or place (`zone`), the ring and its price. */
export type BookingZone = { mode: "radius" | "places"; lat: number | null; lng: number | null; placeId: string | null; zone: string | null; ringKm: number | null; price: number | null };
/** "up to 10 km" (a ring) or the place's name. */
export const zoneText = (z: BookingZone) => (z.ringKm != null ? `up to ${Number.isInteger(z.ringKm) ? z.ringKm : z.ringKm.toFixed(1)} km` : (z.zone ?? "zone"));
/** The booking's copy of its option's guide and drop-off (V35; older bookings: null). */
export type BookingGuide = {
  /** Several guides (design/multiple-guides): the guide picked; an older booking: null (shown by its type). */
  id?: string | null;
  name?: string | null;
  type: GuideType | null;
  languages: GuideLanguage[];
  otherLanguage: string | null;
  included: boolean;
  price: number | null;
  extra?: string | null;
};
export type BookingDropoff = { mode: DropoffMode; place: { name: string; lat: number; lng: number } | null; address: string | null };
export type HistoryLine = {
  at: string;
  /** BOOKING_CREATED, BOOKING_UPDATED, BOOKING_CONFIRMED, BOOKING_ASSIGNED… */
  action: string;
  actor: { id: string; name: string } | null;
  /** Done by the lock job. */
  system: boolean;
  old: Record<string, unknown> | null;
  new: Record<string, unknown> | null;
};

export type CancelReason = "customer_request" | "no_show" | "weather" | "vehicle_problem" | "duplicate" | "other";

/** GET /bookings/{id} (also marks it seen). */
// The real API leaves the row's customerName / customerPhone / total out of the details
// (they are in customer and price): the details never read them.
export type Booking = Omit<BookingRow, "product" | "customerName" | "customerPhone" | "total"> & {
  source: "FORM" | "MANUAL";
  createdBy: { id: string; name: string } | null;
  brand: Named | null;
  channel: Named | null;
  product: { id: string; name: string; mainImageUrl: string | null; categoryPath: string[]; pickupAvailable: boolean };
  optionId: string;
  /** Update 2 (V38): the option's privacy when booked (null = not set). */
  optionPrivacy?: OptionPrivacy | null;
  seats: number;
  /** `limit` null = no limit that day (unlimited seats, e.g. the Transfer product). */
  seatsThatDay: { taken: number; limit: number | null } | null;
  pickupAddress: string | null;
  flight: string | null;
  vehicleClass: Named | null;
  guide?: BookingGuide | null;
  dropoff?: BookingDropoff | null;
  /** The zones when booked (null = none); batch 13 adds the drop-off one (dropoff-radius-contract §4). */
  pickupZone?: BookingZone | null;
  dropoffZone?: BookingZone | null;
  customer: { fullName: string; phone: string; email: string | null };
  price: BookingPrice;
  paidBySystem: boolean;
  internalNote: string | null;
  cancel: { reason: CancelReason; note: string | null; at: string; by: { id: string; name: string } | null } | null;
  assignedAt: string | null;
  lockedAt: string | null;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
  /** "Copy the booking details". */
  cardText: string;
  /** Newest first. */
  history: HistoryLine[];
  /** Allowed, but worth a look, e.g. "brand_stopped" (Module 5 stopped this brand that day). */
  warnings: string[];
  /** Batch 11: online payments and refunds (Stripe), newest first. Older servers: left out. */
  payments?: BookingPayment[];
  /** Batch 11 §7: the open payment link (one at a time), or null. */
  paymentLink?: PaymentLink | null;
  /** A transfer request (transfer.atlaswings.ma): its trip can't be edited in v1 (409 transfer_booking_edit). */
  transfer?: Record<string, unknown> | null;
  /** What the booking form sent that has no column (FORM bookings; absent for manual ones). Batch 16: `note` = the customer's note (max 500). */
  formDetails?: ({ note?: string | null } & Record<string, unknown>) | null;
  /** Batch 23: the booking's Receipt and Invoice (older servers: left out). */
  billing?: BookingBilling | null;
};

/** Batch 11 (api-contract §5): one online payment or refund. `dashboardUrl` = the payment in the Stripe dashboard. */
/**
 * Batch 16b: `provider` "manual" = set by hand in the back office (`recordedBy` = who). `method` = how it was paid
 * (null = an older online payment: a card); `cardBrand` / `last4` for cards and wallets.
 */
export type BookingPayment = {
  id: string;
  provider: "stripe" | "manual";
  kind: "payment" | "refund";
  amount: number;
  currency: "EUR";
  createdAt: string;
  dashboardUrl: string | null;
  method?: PayMethod | null;
  cardBrand?: string | null;
  last4?: string | null;
  recordedBy?: { id: string; name: string } | null;
};

/** Batch 16b: how a payment was made. Online (Stripe): all but CASH; by hand: MANUAL_METHODS. */
export type PayMethod = "CARD" | "GOOGLE_PAY" | "APPLE_PAY" | "LINK" | "PAYPAL" | "OTHER" | "CASH";
export const PAY_METHOD: Record<PayMethod, string> = { CARD: "Card", GOOGLE_PAY: "Google Pay", APPLE_PAY: "Apple Pay", LINK: "Link", PAYPAL: "PayPal", OTHER: "Other", CASH: "Cash" };
/** The methods staff can choose when they set the amount paid by hand (the server's order). */
export const MANUAL_METHODS: PayMethod[] = ["CARD", "GOOGLE_PAY", "APPLE_PAY", "PAYPAL", "CASH"];
const CARD_BRANDS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay", cartes_bancaires: "Cartes Bancaires" };
export const cardBrandName = (b: string) => CARD_BRANDS[b.toLowerCase()] ?? b.charAt(0).toUpperCase() + b.slice(1);
/** "Card · Visa •••• 4242", "Google Pay · Visa •••• 4242", "Apple Pay", "Cash". No method = "Card" (older online payments). */
export function methodText(p: Pick<BookingPayment, "method" | "cardBrand" | "last4">) {
  const card = [p.cardBrand ? cardBrandName(p.cardBrand) : null, p.last4 ? `•••• ${p.last4}` : null].filter(Boolean).join(" ");
  return `${PAY_METHOD[p.method ?? "CARD"] ?? p.method}${card ? ` · ${card}` : ""}`;
}
/**
 * Batch 11 §7 (api-contract.md "Add-on: payment links", as built): a Stripe Checkout link made by staff for a
 * booking (24 h; a new one cancels the open one). POST/DELETE /bookings/{id}/payment-link,
 * POST /bookings/{id}/payment-link/send-email. `choice`: deposit (deposit due − paid), balance (total − paid), amount.
 */
export type PaymentLink = { url: string; amount: number; currency: "EUR"; choice: "deposit" | "balance" | "amount"; expiresAt: string };
/** The POST body's amount: "deposit", "balance" or a number (0.01..left, 2 decimals). */
export type PaymentLinkAmount = "deposit" | "balance" | number;

/** Paid online, minus refunds (not below 0). */
export const paidOnline = (list: BookingPayment[] | undefined) => Math.max(0, (list ?? []).reduce((n, p) => n + (p.kind === "refund" ? -p.amount : p.amount), 0));

/** The normal list never has DONE (DONE = 0); `archived` = the DONE bookings with the same other filters (an older server may not send it). */
export type BookingCounts = { all: number; toCheck: number; archived?: number } & Record<BookingStatus, number>;
export type BookingPage = { items: BookingRow[]; page: number; size: number; totalItems: number; totalPages: number; counts: BookingCounts };
export type BookingSort = "-createdAt" | "createdAt" | "tripDate" | "-tripDate";

export type BookingQuery = {
  status?: BookingStatus | "";
  toCheck?: boolean;
  /** The archive: only DONE bookings, same filters (no status then). The normal list never has DONE. */
  archived?: boolean;
  search?: string;
  from?: string;
  to?: string;
  productId?: string;
  paymentStatus?: PaymentStatus | "";
  /** A fleet user id, or "none" = not assigned. */
  assignedTo?: string;
  categoryId?: string;
  brandId?: string;
  channelId?: string;
  /** Batch 17: only the bookings that used this promo code ("See its bookings"). */
  promoCode?: string;
  /** Only the bookings whose pickup is still to decide (the page also filters the page it gets until the server does). */
  pickupLater?: boolean;
  /** 0 = the first page. */
  page?: number;
  size?: number;
  sort?: BookingSort;
};

/** POST /bookings, PUT /bookings/{id}, POST /bookings/quote. */
export type BookingInput = {
  productId: string;
  optionId: string;
  tripDate: string;
  /** null for an option with open hours (batch-6 §4: no start time). */
  startTime: string | null;
  /** batch-6 §2: the vehicle picked for a "By vehicle" option. */
  vehicleClassId?: string | null;
  /** People per type code: {"adult": 2, "child": 1}. */
  people: Record<string, number>;
  extras: { id: string; quantity: number }[];
  /**
   * Batch 20: a price agreed by hand (needs bookings.edit). Edit: left out = keep; {total: null} = back to the
   * computed price. 400 "customPrice.total: …" / "customPrice.deposit: 0 to 250.00".
   */
  customPrice?: { total: number | null; deposit: number | null };
  /** Batch 19: the option's safety items chosen (left out = none). 400 "safety[0].kind: not offered on this option" / "safety[0].quantity: 1 to 3". */
  safety?: { kind: SafetyKind; quantity: number }[];
  pickupAddress: string | null;
  /** Batch 13: the drop-off point, required when the option's drop-off is by radius; left out on an edit = it stays. */
  dropoff?: { lat: number; lng: number; address?: string | null };
  flight: string | null;
  customer: { fullName: string; phone: string; email: string | null };
  brandId: string | null;
  channelId: string | null;
  /** The option's guide when it is not included: true adds it (its price once per booking). Left out on edit = the stored copy stays. */
  guide?: boolean;
  /** Several guides (API.md): the guide picked (an active one) and its ONE language. Left out on edit = the stored copy stays. */
  guideId?: string;
  guideLanguages?: GuideLanguage[];
  /** Create only: CONFIRMED (default, owner) or NEW. Ignored on PUT. */
  status?: "NEW" | "CONFIRMED";
  internalNote: string | null;
};

/** The live Summary and the "Not enough seats" banner. */
export type Quote = {
  ok: boolean;
  /** The same reasons a save would give ("2 seats left on 2026-12-12"). */
  problems: string[];
  /** null when the input has errors (the real API, today). */
  price: BookingPrice | null;
  seats: number;
  /** `limit` null = no limit that day (unlimited seats, e.g. the Transfer product). */
  seatsThatDay: { taken: number; limit: number | null } | null;
  seatsLeft: number | null;
  dayOpen: boolean;
  /** Allowed, show a warning: "brand_stopped" (Module 5). */
  warnings: string[];
};

/** batch-8: "Paid €60 of €150 · €90 left" ("Paid €150 of €150" when nothing is left). */
export const paidText = (p: Pick<BookingPrice, "amountPaid" | "total" | "leftToPay">) => `Paid ${eur(p.amountPaid)} of ${eur(p.total)}${(p.leftToPay ?? 0) > 0 ? ` · ${eur(p.leftToPay ?? 0)} left` : ""}`;

// ---------------- a booking's time (owner 2026-12-30, Backend 7927b10): the ONE place these texts are made ----------------
/** How the option gives its time: fixed / repeating start times, "open" = a time slot (windows), "none" = the date only. */
export type ScheduleKind = "fixed" | "repeating" | "open" | "none";
/** A window "18:00"–"03:00": `to` before `from` ends the next day; "00:00" = until midnight (same day). */
export type TimeWindow = { from: string; to: string };
/** The time fields of a booking (list row, details, driver trip, calendar booking). Old bookings: mode null. */
export type BookingTime = { startTime: string | null; startsNextDay?: boolean | null; scheduleMode?: ScheduleKind | null; scheduleWindows?: TimeWindow[] | null };
/** True when the window ends after midnight ("18:00–03:00"); "…–00:00" ends at midnight, the same day. */
export const endsNextDay = (w: TimeWindow) => w.to !== "00:00" && w.to <= w.from;
/** "18:00–03:00 (next day)" / "09:00–17:00" / "20:00–00:00". */
export const windowText = (w: TimeWindow) => `${w.from}–${w.to}${endsNextDay(w) ? " (next day)" : ""}`;
/** Time-slot windows as text: "Time slot 18:00–03:00 (next day)" (several: "Time slot 09:00–12:00, 14:00–18:00"). */
export const openHoursText = (windows: TimeWindow[] | null | undefined) => (windows?.length ? `Time slot ${windows.map(windowText).join(", ")}` : "Time slot");
/** "01:00 (next day)" / "09:30". */
export const startText = (time: string, nextDay?: boolean | null) => (nextDay ? `${time} (next day)` : time);
const asTime = (b: BookingTime | string | null | undefined): BookingTime => (b == null || typeof b === "string" ? { startTime: b ?? null } : b);
/**
 * A booking's time, as shown everywhere (tables, details, cards, exports, tooltips): "09:30"; "01:00 (next day)";
 * a time slot: "Time slot 18:00–03:00 (next day)"; mode "none": "No time" (only the date matters). Old bookings
 * (mode null) without a start time: "Time slot", as before. A plain start time string is accepted too.
 */
export function timeText(b: BookingTime | string | null | undefined): string {
  const t = asTime(b);
  if (t.startTime) return startText(t.startTime, t.startsNextDay);
  if (t.scheduleMode === "none") return "No time";
  if (t.scheduleMode === "open") return openHoursText(t.scheduleWindows);
  return "Time slot";
}
/**
 * The table's Trip cell (owner 2026-12-30): fits without "…": "01:00 next day"; a time slot without the word:
 * "18:00–03:00+1" (several: the first, then "+N"); "No time". The full text (timeText) goes in the tooltip.
 */
export function timeCompact(b: BookingTime | string | null | undefined): string {
  const t = asTime(b);
  if (t.startTime) return t.startsNextDay ? `${t.startTime} next day` : t.startTime;
  if (t.scheduleMode === "none") return "No time";
  const ws = t.scheduleMode === "open" ? (t.scheduleWindows ?? []) : [];
  if (!ws.length) return "Time slot";
  // No space before "+1": with tabular digits it fits the cell exactly (every window has the same width).
  const first = `${ws[0].from}–${ws[0].to}${endsNextDay(ws[0]) ? "+1" : ""}`;
  return ws.length > 1 ? `${first} +${ws.length - 1}` : first;
}
/**
 * The short form for tight cells (calendar chips): "09:30", "01:00 +1", a time slot by its hours "18:00–03:00 +1"
 * (several: "09:00–12:00, 14:00–18:00"; the cell cuts it with …), "No time". Old bookings without hours: "Slot".
 * The full text (timeText) goes in the tooltip.
 */
export function timeShort(b: BookingTime | string | null | undefined): string {
  const t = asTime(b);
  if (t.startTime) return t.startsNextDay ? `${t.startTime} +1` : t.startTime;
  if (t.scheduleMode === "none") return "No time";
  const ws = t.scheduleMode === "open" ? (t.scheduleWindows ?? []) : [];
  return ws.length ? ws.map((w) => `${w.from}–${w.to}${endsNextDay(w) ? " +1" : ""}`).join(", ") : "Slot";
}
/** "No time" or a time slot: no start time to place it on a time line. */
export const noStartTime = (b: BookingTime) => !b.startTime;
/**
 * Sort key in a day (owner 2026-12-30, the same as the server's sort=tripDate, Backend d240adf): the bookings
 * without a time first ("No time" and old bookings without a time, then the time slots by their first start),
 * then the start times by the clock, the next-day starts last (after the evening).
 */
export const timeSortKey = (b: BookingTime) =>
  b.startTime ? `2${b.startsNextDay ? 1 : 0}${b.startTime}` : b.scheduleMode === "open" ? `1${b.scheduleWindows?.[0]?.from ?? ""}` : "0";

/** Warning codes as plain sentences. */
export const WARNING_TEXT: Record<string, string> = {
  brand_stopped: "This brand is stopped that day (Calendar). You can still save a booking by hand.",
  vehicle_too_small: "The chosen vehicle takes fewer people than this booking. You can still save it by hand.",
  vehicle_under_minimum: "The booking keeps its vehicle, though it is now under that vehicle's min passengers.",
};
export const warningText = (code: string) => WARNING_TEXT[code] ?? code.replace(/_/g, " ");

/** GET /bookings/fleet?date= : the Assign dialog. Free = no trips that day; busy = 1+ (still allowed). */
export type FleetTrip = { bookingId: string; reference: string; startTime: string | null; productName: string };
export type FleetMember = { id: string; name: string; fleetType: FleetType | null; phone: string | null; trips: FleetTrip[] };

/** PUT /bookings/{id}/assignment. WhatsApp = links the user opens (no API). */
export type Assignment = {
  booking: Booking;
  busy: boolean;
  busyTrips: FleetTrip[];
  whatsappUrl: string | null;
  previous: { id: string; name: string; phone: string | null; whatsappUrl: string | null } | null;
};

/** GET /fleet/trips (Fleet: mine only, read only). */
export type Trip = {
  id: string;
  reference: string;
  tripDate: string;
  /** null = a time-slot option or no time (see timeText). */
  startTime: string | null;
  startsNextDay?: boolean;
  scheduleMode?: ScheduleKind | null;
  scheduleWindows?: TimeWindow[] | null;
  status: BookingStatus;
  productName: string;
  optionName: string;
  people: PeopleCount[];
  peopleCount: number;
  pickupAddress: string | null;
  flight: string | null;
  vehicleClass: string | Named | null;
  internalNote: string | null;
  customer: { fullName: string; phone: string };
  /** null on a cancelled booking (batch-8). */
  leftToPay: number | null;
  currency: "EUR";
};

export const CANCEL_REASONS: { value: CancelReason; label: string }[] = [
  { value: "customer_request", label: "The customer asked" },
  { value: "no_show", label: "No-show" },
  { value: "weather", label: "Weather or road closed" },
  { value: "vehicle_problem", label: "Vehicle problem" },
  { value: "duplicate", label: "Duplicate booking" },
  { value: "other", label: "Other (write a note)" },
];
export const cancelReasonLabel = (r: string) => CANCEL_REASONS.find((c) => c.value === r)?.label.replace(" (write a note)", "") ?? r;

// ----- prev / next on the phone booking page: the list it was opened from (this tab only) -----
export type BookingNav = { ids: string[]; query: BookingQuery; totalPages: number };
const NAV_KEY = "aw.bookings.nav";
export function saveBookingNav(nav: BookingNav) {
  try {
    sessionStorage.setItem(NAV_KEY, JSON.stringify(nav));
  } catch {
    // Private mode: no prev / next.
  }
}
export function readBookingNav(): BookingNav | null {
  try {
    const raw = sessionStorage.getItem(NAV_KEY);
    return raw ? (JSON.parse(raw) as BookingNav) : null;
  } catch {
    return null;
  }
}

// ----- the new / edit page (adapter over Products + the product calendar) -----
export type FormPeopleType = { code: string; label: string; ages: string; minCount: number; maxCount: number; countsSeat: boolean };
/** min/max people and the guide are the option's (V33). */
export type FormOption = {
  id: string;
  name: string;
  sub: string;
  /** The generated start times (design/option-schedule-people-info). */
  startTimes: string[];
  prices: Record<string, number>;
  minPeople?: number;
  maxPeople?: number;
  guide?: OptionGuide | null;
  /** Several guides: the ACTIVE ones, in order (an older server's single guide = one, without id). */
  guides?: OptionGuideItem[];
  /** The server knows several guides (it sent `guides`): pick by guideId; else the old guide checkbox. */
  guidesLive?: boolean;
  /** The days it runs (left out = every day). */
  weekdays?: Weekday[];
  /** People of this option: Travelers (one count) or its age types. Left out = the product's. */
  peopleTypes?: FormPeopleType[];
  privacy?: OptionPrivacy | null;
  /** batch-6 §2: "By vehicle" rows (a price per vehicle). */
  vehicles?: { vehicleClassId: string; name: string; maxPeople: number; /** Min passengers (owner 2026-12-31): offered from this many people; null = no minimum. */ minPeople?: number | null; price: number }[];
  /** By vehicle = a whole-vehicle price; By seat (batch 13) = "SEAT": the price shown is the cheapest seat (the quote prices the ranges). */
  vehicleCharge?: "VEHICLE" | "SEAT";
  /** batch-6 §4: open hours (no start time). */
  openHours?: { from: string; to: string }[];
  /** Owner 2026-12-30: an option with no time (mode "none"): the booking has a date only. */
  noTime?: boolean;
  /** The start times that are on the day after the trip date (a repeating window past midnight), e.g. ["00:00", "01:00"]. */
  nextDayTimes?: string[];
  /** Batch 13: the option's drop-off zone by radius (the booking asks for a drop-off point inside a ring). */
  dropoffRadius?: { center: { lat: number; lng: number; label?: string | null }; rings: { radiusKm: number; price: number | null }[] };
  /** batch-6 §1: the product perks this option offers (left out = every perk). */
  perkIds?: string[];
  /** Batch 19: its active safety items, in order (left out = none). */
  safety?: FormSafety[];
};
/** The people counted for a booking of this option (its own; older data: the product's). */
export const peopleOf = (p: FormProduct, optionId: string | null | undefined): FormPeopleType[] => p.options.find((o) => o.id === optionId)?.peopleTypes ?? p.peopleTypes;
export const PRIVACY_LABEL: Record<OptionPrivacy, string> = { private: "Private", shared: "Shared (not private)", both: "Private or shared (customer's choice)" };
export type FormExtra = { id: string; name: string; sub: string; pricing: "included" | "perPerson" | "perGroup" };
export type FormProductRow = { id: string; name: string; imageUrl: string | null; categoryPath: string[] };
export type FormProduct = FormProductRow & {
  pickup: boolean;
  pickupHint: string | null;
  /** Transport: the Flight field. */
  transfer: boolean;
  peopleTypes: FormPeopleType[];
  options: FormOption[];
  extras: FormExtra[];
  minPeople: number;
  maxPeople: number;
};
/** One day of the small calendar. */
export type AvailabilityDay = {
  date: string;
  state: "OPEN" | "FULL" | "CLOSED" | "PAST";
  /** The day price (Adult of the cheapest option) and the product price. */
  price: number | null;
  basePrice: number | null;
  /** null = unlimited (Update 3). */
  seatsLeft: number | null;
};
/** The lists of the filters and the new / edit page. A list the user can't read (403) is empty. */
/** A brand for the filters: logoUrl from /config/brands (Owner only; Managers get no list). */
export type BrandItem = Named & { logoUrl?: string | null };
export type BookingLists = { products: FormProductRow[]; categories: Named[]; brands: BrandItem[]; channels: Named[]; vehicleClasses: Named[]; fleet: FleetMember[] };

// ---------------- paths ----------------
const enc = encodeURIComponent;
export const BOOKING_PATHS = {
  list: "/bookings",
  item: (id: string) => `/bookings/${enc(id)}`,
  quote: (bookingId?: string) => `/bookings/quote${bookingId ? `?bookingId=${enc(bookingId)}` : ""}`,
  action: (id: string, a: "confirm" | "cancel" | "done") => `/bookings/${enc(id)}/${a}`,
  assignment: (id: string) => `/bookings/${enc(id)}/assignment`,
  payment: (id: string) => `/bookings/${enc(id)}/payment`,
  paymentLink: (id: string) => `/bookings/${enc(id)}/payment-link`,
  paymentLinkEmail: (id: string) => `/bookings/${enc(id)}/payment-link/send-email`,
  fleet: (date: string) => `/bookings/fleet?date=${enc(date)}`,
  trips: (when: "next" | "past") => `/fleet/trips?when=${when}`,
  trip: (id: string) => `/fleet/trips/${enc(id)}`,
};

function query(q: BookingQuery): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "" && v !== null && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** The same booking as a full input (PUT is always the full booking). */
export function inputFrom(b: Booking, patch: Partial<BookingInput> = {}): BookingInput {
  return {
    productId: b.product.id,
    optionId: b.optionId,
    tripDate: b.tripDate,
    startTime: b.startTime,
    people: Object.fromEntries(b.people.map((p) => [p.code, p.count])),
    extras: b.price.extras.map((e) => ({ id: e.id, quantity: e.quantity })),
    safety: (b.price.safety ?? []).map((s) => ({ kind: s.kind, quantity: s.quantity })),
    pickupAddress: b.pickupAddress,
    flight: b.flight,
    customer: { fullName: b.customer.fullName, phone: b.customer.phone, email: b.customer.email },
    brandId: b.brand?.id ?? null,
    channelId: b.channel?.id ?? null,
    internalNote: b.internalNote,
    ...patch,
  };
}

// ---------------- the Products adapter (real API) ----------------
/** An option's own people (design/option-schedule-people-info); undefined = older data (the product's). */
function optionPeople(x: ProductOptionItem, max: number): FormPeopleType[] | undefined {
  if (!x.people) return undefined;
  if (x.people.mode === "travelers" || x.people.mode === "byVehicle" || x.people.mode === "bySeat") return [{ code: TRAVELER, label: "Travelers", ages: "All ages", minCount: 0, maxCount: max, countsSeat: true }];
  return OPTION_PEOPLE_TYPES.filter((t) => x.people!.types.some((y) => y.code === t.code)).map((t) => {
    const y = x.people!.types.find((z) => z.code === t.code)!;
    // Infants count like the others here (the option's capacity is the rule).
    return { code: t.code, label: t.label, ages: ages(y.minAge, y.maxAge), minCount: 0, maxCount: max, countsSeat: true };
  });
}
const ages = (min: number, max: number) => (max >= 99 ? `${min}+` : `${min}–${max}`);
type OptionTimesInput = { mode: string; times: string[]; windows: TimeWindow[]; everyMinutes: number | null };
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/**
 * An option's start times for the booking editor (owner 2026-12-30): in the order of the evening (the times after
 * midnight of a window like 18:00–03:00 come last), and which of them are on the next day. Mode "none" / "open":
 * none. The server's own list (options[].startTimes, same order) is used when it has one.
 */
export function optionTimes(s: OptionTimesInput | null | undefined, server: string[] = []): { startTimes: string[]; nextDayTimes?: string[] } {
  if (s && (s.mode === "none" || s.mode === "open")) return { startTimes: [] };
  if (!s || s.mode === "fixed") return { startTimes: s ? [...s.times].sort() : server.length ? server : [] };
  const same: number[] = [];
  const next: number[] = [];
  for (const w of s.windows) {
    if (!s.everyMinutes) continue;
    const a = mins(w.from);
    // "…–00:00" = until midnight (no start at 24:00); "18:00–03:00" = past midnight.
    const b = w.to === "00:00" ? 24 * 60 - 1 : mins(w.to) <= a ? mins(w.to) + 24 * 60 : mins(w.to);
    for (let m = a; m <= b; m += s.everyMinutes) (m >= 24 * 60 ? next : same).push(m >= 24 * 60 ? m - 24 * 60 : m);
  }
  const uniq = (xs: number[]) => [...new Set(xs)].sort((x, y) => x - y).map(hhmm);
  const sameDay = uniq(same.filter((m) => m < 24 * 60));
  const nextDay = uniq(next).filter((t) => !sameDay.includes(t));
  const startTimes = server.length ? server : [...sameDay, ...nextDay];
  return nextDay.length ? { startTimes, nextDayTimes: nextDay } : { startTimes };
}

async function realProduct(id: string): Promise<FormProduct> {
  const [p, o, classes] = await Promise.all([api<Product>(PRODUCT_PATHS.product(id)), api<ProductOptions>(PRODUCT_PATHS.options), api<{ id: string; name: string; capacity?: number | null; minCapacity?: number | null }[]>(PRODUCT_PATHS.classes).catch(() => [] as { id: string; name: string; capacity?: number | null; minCapacity?: number | null }[])]);
  const def = (code: string) => o.peopleTypes.find((t) => t.code === code);
  const peopleTypes: FormPeopleType[] = p.peopleTypes
    .filter((t) => t.enabled)
    .map((t) => ({
      code: t.code,
      label: t.label ?? def(t.code)?.label ?? t.code,
      ages: ages(t.minAge, t.maxAge),
      minCount: t.minCount ?? 0,
      maxCount: t.maxCount ?? p.capacity.maxPeople,
      countsSeat: !(t.infant ?? def(t.code)?.infant) || o.infantsCountTowardMax,
    }));
  return {
    id: p.id,
    name: p.name,
    imageUrl: p.images.find((i) => i.main)?.url ?? p.images[0]?.url ?? null,
    categoryPath: p.categoryPath.map((c) => c.name),
    pickup: p.pickup.available,
    pickupHint: p.pickup.note,
    transfer: p.categoryPath[0]?.name === "Transport",
    peopleTypes,
    options: p.options.map((x) => ({
      id: x.id ?? x.name,
      name: x.name,
      // The same words as the product page (days + hours).
      sub: durationText(x.durationMinutes) ?? "",
      ...optionTimes(x.schedule as OptionTimesInput | null | undefined, x.startTimes),
      prices: Object.fromEntries(x.prices.map((pr) => [pr.peopleType, pr.price])),
      minPeople: x.capacity?.minPeople ?? p.capacity.minPeople,
      maxPeople: x.capacity?.maxPeople ?? p.capacity.maxPeople,
      guide: x.guide ?? null,
      guides: optionGuides(x).filter((g) => g.active !== false),
      guidesLive: Array.isArray(x.guides),
      weekdays: x.schedule?.weekdays,
      privacy: x.privacy ?? null,
      peopleTypes: optionPeople(x, x.capacity?.maxPeople ?? p.capacity.maxPeople),
      // By vehicle: a whole-vehicle price. By seat (batch 13): the card's cheapest seat price (the server's
      // options[].prices row of that class), shown as a price per seat; the quote prices the ranges.
      vehicles:
        x.people?.mode === "byVehicle" || x.people?.mode === "bySeat"
          ? (x.people.vehicles ?? [])
              .map((v) => {
                const c = classes.find((k) => k.id === v.vehicleClassId);
                const seat = x.people?.mode === "bySeat";
                const cheapest = seat ? (x.prices.find((pr) => pr.peopleType === v.vehicleClassId)?.price ?? Math.min(...(v.seatRanges ?? []).map((sr) => sr.price))) : (v.price ?? 0);
                return { vehicleClassId: v.vehicleClassId, price: Number.isFinite(cheapest) ? cheapest : 0, name: c?.name ?? "Vehicle", maxPeople: c?.capacity ?? v.maxPeople ?? 0, minPeople: c?.minCapacity ?? v.minCapacity ?? null }; // owner: the class capacity (and min passengers) are the limits
              })
              .sort((a, b) => a.price - b.price)
          : undefined,
      vehicleCharge: x.people?.mode === "bySeat" ? "SEAT" : x.people?.mode === "byVehicle" ? "VEHICLE" : undefined,
      openHours: x.schedule?.mode === "open" ? x.schedule.windows : undefined,
      noTime: (x.schedule?.mode as string | undefined) === "none" || undefined,
      dropoffRadius: x.dropoff?.mode === "radius" && x.dropoff.center ? { center: x.dropoff.center, rings: x.dropoff.rings ?? [] } : undefined,
      perkIds: x.perkIds,
      // Batch 19: options[i].safety (all of them, inactive too): the active ones, in position order.
      safety: ((x as { safety?: { kind: SafetyKind; active: boolean; price: number; maxQuantity: number | null; position: number }[] }).safety ?? [])
        .filter((s) => s.active && SAFETY_NAME[s.kind])
        .sort((a, b) => a.position - b.position)
        .map((s) => ({ kind: s.kind, name: SAFETY_NAME[s.kind], price: s.price, maxQuantity: s.maxQuantity })),
    })),
    // design/perks: the catalog name; Included = no price (shown as included, nothing to add).
    extras: p.extras.map((e) => ({
      id: e.id ?? perkName(e),
      name: perkName(e),
      pricing: e.pricing,
      sub: e.pricing === "included" ? "Included" : e.pricing === "perGroup" ? `per group · ${eur(e.price ?? 0)}` : `per person · ${eur(e.price ?? 0)}`,
    })),
    minPeople: p.capacity.minPeople,
    maxPeople: p.capacity.maxPeople,
  };
}
async function realMonth(productId: string, month: string, optionId?: string | null): Promise<AvailabilityDay[]> {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Seats are per option (V34): the chosen option's days.
  const c = await api<ApiCalendar>(`/products/${enc(productId)}/calendar?from=${month}-01&to=${month}-${String(last).padStart(2, "0")}${optionId ? `&optionId=${enc(optionId)}` : ""}`);
  return c.days.map((d) => ({
    date: d.date,
    state: d.past ? "PAST" : !d.active || !c.productActive ? "CLOSED" : d.full ? "FULL" : "OPEN",
    price: d.price,
    basePrice: d.basePrice,
    // Unlimited (null): no daily seat check (Update 3).
    seatsLeft: d.seatsLimit == null ? null : Math.max(0, d.seatsLimit - d.seatsTaken),
  }));
}
const orEmpty = async <T,>(p: Promise<T>, empty: T): Promise<T> => {
  try {
    return await p;
  } catch (err) {
    // A Manager can't read /config: that list is empty (the field is optional).
    if (err instanceof ApiError && err.status === 403) return empty;
    throw err;
  }
};
const listOf = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : ((data as { items?: T[] })?.items ?? []));
async function realLists(today: string): Promise<BookingLists> {
  const [products, options, brands, channels, classes, fleet] = await Promise.all([
    api<ProductPage>(PRODUCT_PATHS.list),
    api<ProductOptions>(PRODUCT_PATHS.options),
    orEmpty(api<unknown>("/config/brands"), []),
    orEmpty(api<unknown>("/config/channels"), []),
    orEmpty(api<unknown>("/config/vehicle-classes"), []),
    api<FleetMember[]>(BOOKING_PATHS.fleet(today)),
  ]);
  const named = (list: unknown) => listOf<{ id: string; name: string; active?: boolean }>(list).filter((x) => x.active !== false).map(({ id, name }) => ({ id, name }));
  return {
    products: products.items.map((p) => ({ id: p.id, name: p.name, imageUrl: p.mainImageUrl, categoryPath: p.categoryPath })),
    // Main categories (the filter includes their sub-categories).
    categories: options.categories.map(({ id, name }) => ({ id, name })),
    brands: listOf<{ id: string; name: string; active?: boolean; logoUrl?: string | null }>(brands).filter((x) => x.active !== false).map(({ id, name, logoUrl }) => ({ id, name, logoUrl })),
    channels: named(channels),
    vehicleClasses: named(classes),
    fleet,
  };
}

// ---------------- calls (mock or real) ----------------
export const bookingsApi = {
  list: (q: BookingQuery): Promise<BookingPage> => (BOOKINGS_MOCK ? mock.list(q) : api<BookingPage>(`${BOOKING_PATHS.list}${query(q)}`)),
  get: (id: string): Promise<Booking> => (BOOKINGS_MOCK ? mock.get(id) : api<Booking>(BOOKING_PATHS.item(id))),
  quote: (body: BookingInput, bookingId?: string): Promise<Quote> => (BOOKINGS_MOCK ? mock.quote(body, bookingId) : api<Quote>(BOOKING_PATHS.quote(bookingId), { method: "POST", body })),
  save: (id: string | null, body: BookingInput): Promise<Booking> =>
    BOOKINGS_MOCK ? mock.save(id, body) : api<Booking>(id ? BOOKING_PATHS.item(id) : BOOKING_PATHS.list, { method: id ? "PUT" : "POST", body }),
  confirm: (id: string): Promise<Booking> => (BOOKINGS_MOCK ? mock.confirm(id) : api<Booking>(BOOKING_PATHS.action(id, "confirm"), { method: "POST" })),
  done: (id: string): Promise<Booking> => (BOOKINGS_MOCK ? mock.done(id) : api<Booking>(BOOKING_PATHS.action(id, "done"), { method: "POST" })),
  cancel: (id: string, reason: CancelReason, note: string | null): Promise<Booking> =>
    BOOKINGS_MOCK ? mock.cancel(id, reason, note) : api<Booking>(BOOKING_PATHS.action(id, "cancel"), { method: "POST", body: { reason, note } }),
  /** batch-8 "Other amount…": the amount paid (0..total); the server derives the status. */
  /** Batch 16b: `method` is required when the amount paid goes up (400 invalid_payment "method: required …"). */
  paymentAmount: (id: string, amountPaid: number, method?: PayMethod): Promise<Booking> =>
    BOOKINGS_MOCK ? mock.paymentAmount(id, amountPaid, method) : api<Booking>(BOOKING_PATHS.payment(id), { method: "PUT", body: { amountPaid, ...(method ? { method } : {}) } }),
  payment: (id: string, paymentStatus: PaymentStatus, method?: PayMethod): Promise<Booking> =>
    BOOKINGS_MOCK ? mock.payment(id, paymentStatus, method) : api<Booking>(BOOKING_PATHS.payment(id), { method: "PUT", body: { paymentStatus, ...(method ? { method } : {}) } }),
  /** Batch 11 §7: a new payment link (the open one is cancelled). */
  createPaymentLink: (id: string, amount: PaymentLinkAmount): Promise<PaymentLink> =>
    BOOKINGS_MOCK ? mock.createPaymentLink(id, amount) : api<PaymentLink>(BOOKING_PATHS.paymentLink(id), { method: "POST", body: { amount } }),
  cancelPaymentLink: async (id: string): Promise<void> => {
    if (BOOKINGS_MOCK) return mock.cancelPaymentLink(id);
    await api(BOOKING_PATHS.paymentLink(id), { method: "DELETE" });
  },
  /** Sends the open link to the client's email (Resend). The answer: the address it went to. */
  emailPaymentLink: (id: string): Promise<{ sentTo: string }> => (BOOKINGS_MOCK ? mock.emailPaymentLink(id) : api<{ sentTo: string }>(BOOKING_PATHS.paymentLinkEmail(id), { method: "POST" })),
  fleet: (date: string): Promise<FleetMember[]> => (BOOKINGS_MOCK ? mock.fleet(date) : api<FleetMember[]>(BOOKING_PATHS.fleet(date))),
  assign: (id: string, userId: string, vehicleClassId: string | null): Promise<Assignment> =>
    BOOKINGS_MOCK ? mock.assign(id, userId, vehicleClassId) : api<Assignment>(BOOKING_PATHS.assignment(id), { method: "PUT", body: { userId, vehicleClassId } }),
  unassign: (id: string): Promise<Booking> => (BOOKINGS_MOCK ? mock.unassign(id) : api<Booking>(BOOKING_PATHS.assignment(id), { method: "DELETE" })),
  /** Fleet: only my own trips. */
  trips: (when: "next" | "past"): Promise<Trip[]> => (BOOKINGS_MOCK ? mock.trips(when) : api<Trip[]>(BOOKING_PATHS.trips(when))),
  // The new / edit page and the filters.
  lists: (today: string): Promise<BookingLists> => (BOOKINGS_MOCK ? mock.lists() : realLists(today)),
  product: (id: string): Promise<FormProduct> => (BOOKINGS_MOCK ? mock.product(id) : realProduct(id)),
  month: (productId: string, month: string, optionId?: string | null): Promise<AvailabilityDay[]> => (BOOKINGS_MOCK ? mock.month(productId, month) : realMonth(productId, month, optionId)),
};

// ---------------- shared helpers (pure) ----------------

/** "€1,240" (no cents when whole). */
export const eur = (n: number) => `€${n.toLocaleString("en", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

const plural = (label: string, n: number) => {
  // "Travelers (Comfort)" (a by-vehicle line, batch-6): the word changes, the vehicle in brackets stays as it is.
  const m = /^(.*?)(\s*\(.*\))?$/.exec(label);
  const word = (m?.[1] ?? label).toLowerCase();
  const tail = m?.[2] ?? "";
  if (n === 1) return `${n} ${word.endsWith("travelers") ? word.slice(0, -1) : word}${tail}`;
  if (word === "child") return `${n} children${tail}`;
  return `${n} ${word.endsWith("s") ? word : `${word}s`}${tail}`;
};
/** "2 adults, 1 child" (types with 0 are left out). */
export const peopleText = (people: { label: string; count: number }[]) =>
  people
    .filter((p) => p.count > 0)
    .map((p) => plural(p.label, p.count))
    .join(", ") || "No people";
/** Short, for phone cards: "2 A · 1 C". */
export const peopleShort = (people: { label: string; count: number }[]) =>
  people
    .filter((p) => p.count > 0)
    .map((p) => `${p.count} ${p.label[0].toUpperCase()}`)
    .join(" · ");
