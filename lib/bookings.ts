// Module 4 · Bookings (design/bookings/v1, owner approved). Types and calls follow
// Backend's contract v1 (design/bookings/api-contract.md): /api/bookings/** for
// Owner + Manager, /api/fleet/trips for Fleet (read only).
// The new / edit page also reads the Products API (products, options, extras) and
// the product calendar (day prices, open / full / closed days), through the small
// adapter below (`bookingsApi.product`, `bookingsApi.month`, `bookingsApi.lists`).
// ONE switch: BOOKINGS_MOCK. While the backend builds the API, every call goes to
// the in-browser mock (lib/bookings-mock.ts, same shapes). When the API is ready:
// set BOOKINGS_MOCK = false and delete the mock file.

import { api, ApiError } from "./api";
import * as mock from "./bookings-mock";
import type { ApiCalendar } from "./product-calendar";
import { OPTION_PEOPLE_TYPES, PRODUCT_PATHS, perkName, TRAVELER, durationText, scheduleTimes, type DropoffMode, type OptionPrivacy, type ProductOptionItem, type Weekday, type GuideLanguage, type GuideType, type OptionGuide, type Product, type ProductOptions, type ProductPage } from "./products";

export const BOOKINGS_MOCK = false;

// ---------------- types (the contract's JSON) ----------------

export type BookingStatus = "NEW" | "CONFIRMED" | "ASSIGNED" | "DONE" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "DEPOSIT_PAID" | "FULLY_PAID";
export const BOOKING_STATUSES: BookingStatus[] = ["NEW", "CONFIRMED", "ASSIGNED", "DONE", "CANCELLED"];
export const PAYMENT_STATUSES: PaymentStatus[] = ["UNPAID", "DEPOSIT_PAID", "FULLY_PAID"];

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
  /** "HH:mm" */
  startTime: string;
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
};

export type PriceLine = { code: string; label: string; count: number; unitPrice: number; basePrice: number; amount: number };
export type ExtraLine = { id: string; name: string; type: string; pricing: "included" | "perPerson" | "perGroup"; quantity: number; amount: number };
export type BookingPrice = {
  people: PriceLine[];
  extras: ExtraLine[];
  total: number;
  depositDue: number;
  amountPaid: number;
  leftToPay: number;
  paymentRule: { depositType: "none" | "fixed" | "percent"; depositValue: number | null; allowFullPayment: boolean } | null;
  /** V35: the paid guide's price, once per booking (null = no paid guide). */
  guidePrice?: number | null;
};
/** The booking's copy of its option's guide and drop-off (V35; older bookings: null). */
export type BookingGuide = { type: GuideType | null; languages: GuideLanguage[]; otherLanguage: string | null; included: boolean; price: number | null };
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
  seatsThatDay: { taken: number; limit: number } | null;
  pickupAddress: string | null;
  flight: string | null;
  vehicleClass: Named | null;
  guide?: BookingGuide | null;
  dropoff?: BookingDropoff | null;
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
};

export type BookingCounts = { all: number; toCheck: number } & Record<BookingStatus, number>;
export type BookingPage = { items: BookingRow[]; page: number; size: number; totalItems: number; totalPages: number; counts: BookingCounts };
export type BookingSort = "-createdAt" | "createdAt" | "tripDate" | "-tripDate";

export type BookingQuery = {
  status?: BookingStatus | "";
  toCheck?: boolean;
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
  startTime: string;
  /** People per type code: {"adult": 2, "child": 1}. */
  people: Record<string, number>;
  extras: { id: string; quantity: number }[];
  pickupAddress: string | null;
  flight: string | null;
  customer: { fullName: string; phone: string; email: string | null };
  brandId: string | null;
  channelId: string | null;
  /** The option's guide when it is not included: true adds it (its price once per booking). Left out on edit = the stored copy stays. */
  guide?: boolean;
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
  seatsThatDay: { taken: number; limit: number } | null;
  seatsLeft: number | null;
  dayOpen: boolean;
  /** Allowed, show a warning: "brand_stopped" (Module 5). */
  warnings: string[];
};

/** Warning codes as plain sentences. */
export const WARNING_TEXT: Record<string, string> = {
  brand_stopped: "This brand is stopped that day (Calendar). You can still save a booking by hand.",
};
export const warningText = (code: string) => WARNING_TEXT[code] ?? code.replace(/_/g, " ");

/** GET /bookings/fleet?date= : the Assign dialog. Free = no trips that day; busy = 1+ (still allowed). */
export type FleetTrip = { bookingId: string; reference: string; startTime: string; productName: string };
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
  startTime: string;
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
  leftToPay: number;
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
  /** The days it runs (left out = every day). */
  weekdays?: Weekday[];
  /** People of this option: Travelers (one count) or its age types. Left out = the product's. */
  peopleTypes?: FormPeopleType[];
  privacy?: OptionPrivacy | null;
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
  if (x.people.mode === "travelers") return [{ code: TRAVELER, label: "Travelers", ages: "All ages", minCount: 0, maxCount: max, countsSeat: true }];
  return OPTION_PEOPLE_TYPES.filter((t) => x.people!.types.some((y) => y.code === t.code)).map((t) => {
    const y = x.people!.types.find((z) => z.code === t.code)!;
    // Infants count like the others here (the option's capacity is the rule).
    return { code: t.code, label: t.label, ages: ages(y.minAge, y.maxAge), minCount: 0, maxCount: max, countsSeat: true };
  });
}
const ages = (min: number, max: number) => (max >= 99 ? `${min}+` : `${min}–${max}`);
async function realProduct(id: string): Promise<FormProduct> {
  const [p, o] = await Promise.all([api<Product>(PRODUCT_PATHS.product(id)), api<ProductOptions>(PRODUCT_PATHS.options)]);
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
      startTimes: scheduleTimes(x.schedule, x.startTimes),
      prices: Object.fromEntries(x.prices.map((pr) => [pr.peopleType, pr.price])),
      minPeople: x.capacity?.minPeople ?? p.capacity.minPeople,
      maxPeople: x.capacity?.maxPeople ?? p.capacity.maxPeople,
      guide: x.guide ?? null,
      weekdays: x.schedule?.weekdays,
      privacy: x.privacy ?? null,
      peopleTypes: optionPeople(x, x.capacity?.maxPeople ?? p.capacity.maxPeople),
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
  payment: (id: string, paymentStatus: PaymentStatus): Promise<Booking> =>
    BOOKINGS_MOCK ? mock.payment(id, paymentStatus) : api<Booking>(BOOKING_PATHS.payment(id), { method: "PUT", body: { paymentStatus } }),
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
  const l = label.toLowerCase();
  if (n === 1) return `${n} ${l}`;
  if (l === "child") return `${n} children`;
  return `${n} ${l}s`;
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
