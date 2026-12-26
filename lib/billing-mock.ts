// Batch 23 · billing in memory (BILLING_MOCK): the rules of lib/billing.ts on the mock bookings.
// Every booking has a Receipt (backfilled in creation order: the oldest gets R-<its year>-0001);
// some have an Invoice. Two counters per year (Casablanca), gap-free. Documents are snapshots.

import { ApiError } from "./api";
import type { Booking } from "./bookings";
import { billingBookings } from "./bookings-mock";
// Types only: a value import of ./billing would loop (bookings → bookings-mock → here → billing → bookings).
import type { BillingChange, BillingClient, BillingDoc, BillingDocEdit, BillingDocType, BillingDocument, BillingExchange, BillingLine, BillingPage, BillingQuery, BillingRow, BillingVersion, BookingBilling, ExchangeRate, TaxMode } from "./billing";

const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(x: T): T => structuredClone(x);
const yearOf = (iso: string) => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric" }).format(new Date(iso)));
const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date(iso));

type Snapshot = Omit<BillingDocument, "id" | "type" | "number" | "issuedAt" | "issuedBy" | "source">;
/** The current version after edits (design/billing-edit/contract.md): the snapshot stays the original. */
type Data = { number: string; client: BillingClient; currency: "EUR" | "MAD"; lines: { label: string; quantity: number; unitPrice: number; unitPriceEur: number | null; taxRate: number; taxMode: TaxMode }[]; tax: { rate: number; mode: TaxMode }; notes: string | null; exchange: BillingExchange | null };
type Doc = BillingDoc & { type: BillingDocType; bookingId: string; source: BillingDocument["source"]; snapshot: Snapshot; current?: { data: Data; version: number; at: string }; history?: BillingVersion[] };

const DOCS: Doc[] = [];
const counters = new Map<string, number>();
let seeded = false;

const r2 = (n: number) => Math.round(n * 100) / 100;
/** The backend's snapshot rules: TTC lines, the promo as `discount`, TVA 10% included, paid / due at issue time. */
function snap(b: Booking): Snapshot {
  const p = b.price;
  const line = (label: string, detail: string | null, quantity: number, total: number): BillingLine => ({ label, detail, quantity, unitPrice: r2(total / Math.max(1, quantity)), total: r2(total) });
  const lines: BillingLine[] = [
    ...p.people.filter((x) => x.count > 0).map((x) => ({ label: x.label, detail: b.optionName || null, quantity: x.count, unitPrice: x.unitPrice, total: x.amount })),
    ...p.extras.filter((x) => x.amount > 0).map((x) => line(x.name, x.pricing === "perPerson" ? "per person" : null, x.quantity, x.amount)),
    ...(p.safety ?? []).map((x) => ({ label: x.name, detail: null, quantity: x.quantity, unitPrice: x.unitPrice, total: x.amount })),
    ...(p.guidePrice ? [line("Guide", null, 1, p.guidePrice)] : []),
    ...(p.pickupPrice ? [line("Pickup", b.pickupZone?.zone ?? null, 1, p.pickupPrice)] : []),
    ...(p.dropoffPrice ? [line("Drop-off", null, 1, p.dropoffPrice)] : []),
  ];
  const discount = p.promo ? { code: p.promo.code, amount: r2(p.promo.discount) } : null;
  const total = p.total;
  const subtotal = r2(total + (discount?.amount ?? 0));
  // A price agreed by hand: one line with the agreed total (the lines would not add up).
  const shown = p.customTotal != null || Math.abs(lines.reduce((n, l) => n + l.total, 0) - subtotal) > 0.01 ? [line(b.product.name, b.optionName || null, 1, subtotal)] : lines;
  return {
    booking: { id: b.id, reference: b.reference, status: b.status },
    brand: b.brand ? { id: b.brand.id, name: b.brand.name } : null,
    issuer: null,
    customer: { name: b.customer.fullName, email: b.customer.email, phone: b.customer.phone || null, address: null, country: null },
    trip: {
      product: b.product.name,
      option: b.optionName || null,
      date: b.tripDate,
      startTime: b.startTime,
      people: b.people.filter((x) => x.count > 0).map((x) => ({ label: x.label, count: x.count })),
      pickup: b.pickupAddress ?? b.pickupZone?.zone ?? null,
      dropoff: b.dropoff?.address ?? b.dropoff?.place?.name ?? null,
    },
    lines: shown,
    currency: "EUR",
    subtotal,
    discount,
    taxRate: 10,
    tax: r2(total - total / 1.1),
    total,
    paid: p.amountPaid,
    due: r2(Math.max(0, total - p.amountPaid)),
    payments: [],
  };
}
function issue(type: BillingDocType, b: Booking, issuedAt: string, source: BillingDocument["source"] = "booking"): Doc {
  const year = yearOf(issuedAt);
  const key = `${type}-${year}`;
  const n = (counters.get(key) ?? 0) + 1;
  counters.set(key, n);
  const doc: Doc = { id: `doc-${type === "RECEIPT" ? "r" : "f"}-${year}-${n}`, number: `${type === "RECEIPT" ? "R" : "F"}-${year}-${String(n).padStart(4, "0")}`, issuedAt, type, bookingId: b.id, source, snapshot: snap(b) };
  DOCS.push(doc);
  return doc;
}

/** Receipts for bookings that have none (in creation order); the first time, a few invoices too. */
function sync() {
  const all = [...billingBookings()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const has = new Set(DOCS.filter((d) => d.type === "RECEIPT").map((d) => d.bookingId));
  for (const b of all) if (!has.has(b.id)) issue("RECEIPT", b, b.createdAt, seeded ? "booking" : "backfill");
  if (seeded) return;
  seeded = true;
  // Invoices the owner made earlier: every 3rd paid booking, a day after it was created.
  const paid = all.filter((b) => b.price.amountPaid > 0);
  const now = Date.now();
  paid
    .filter((_, i) => i % 3 === 0)
    .map((b) => ({ b, at: new Date(Math.min(now - 60e3, new Date(b.createdAt).getTime() + 86400e3)).toISOString() }))
    .sort((x, y) => x.at.localeCompare(y.at))
    .forEach(({ b, at }) => issue("INVOICE", b, at));
}

const short = (d: Doc | undefined): BillingDoc | null => (d ? { id: d.id, type: d.type, number: d.number, issuedAt: d.issuedAt, issuedBy: d.type === "INVOICE" ? { id: "u-owner", name: "Owner" } : null } : null);
const docOf = (bookingId: string, type: BillingDocType) => DOCS.find((d) => d.bookingId === bookingId && d.type === type);

/** GET /bookings/{id} → billing (the mock bookings call it). */
export function docsOf(bookingId: string): BookingBilling {
  sync();
  return { receipt: short(docOf(bookingId, "RECEIPT")), invoice: short(docOf(bookingId, "INVOICE")) };
}

export async function list(q: BillingQuery): Promise<BillingPage> {
  await wait();
  sync();
  const s = q.search?.trim().toLowerCase() ?? "";
  const rows: (BillingRow & { at: string })[] = billingBookings().map((b) => ({
    at: b.createdAt,
    booking: { id: b.id, reference: b.reference, customerName: b.customer.fullName, product: b.product.name, tripDate: b.tripDate, status: b.status, total: b.price.total },
    receipt: short(docOf(b.id, "RECEIPT")),
    invoice: short(docOf(b.id, "INVOICE")),
  }));
  const pool = rows
    .filter((r) => !s || [r.booking.reference, r.booking.reference.replace("-", ""), r.booking.customerName, (r.booking.product as string), r.receipt?.number, r.invoice?.number].some((x) => x?.toLowerCase().includes(s)))
    .filter((r) => {
      // dateField issued (default): the receipt's day; invoice: the invoice's day (none = out); trip: the trip day.
      if (!q.from && !q.to) return true;
      const d = q.dateField === "trip" ? r.booking.tripDate : q.dateField === "invoice" ? (r.invoice ? dayOf(r.invoice.issuedAt) : null) : r.receipt ? dayOf(r.receipt.issuedAt) : dayOf(r.at);
      return d !== null && (!q.from || d >= q.from) && (!q.to || d <= q.to);
    })
    .sort((a, b) => b.at.localeCompare(a.at) || (b.receipt?.number ?? "").localeCompare(a.receipt?.number ?? ""));
  const counts = { all: pool.length, withInvoice: pool.filter((r) => r.invoice).length, withoutInvoice: pool.filter((r) => !r.invoice).length };
  const shown = q.invoice ? pool.filter((r) => (q.invoice === "yes" ? r.invoice : !r.invoice)) : pool;
  const start = (q.page - 1) * q.size;
  const items: BillingRow[] = shown.slice(start, start + q.size).map((r) => ({ booking: r.booking, receipt: r.receipt, invoice: r.invoice }));
  return clone({ items, page: q.page - 1, size: q.size, totalItems: shown.length, totalPages: Math.max(1, Math.ceil(shown.length / q.size)), counts });
}

export async function createInvoice(bookingId: string): Promise<BillingDoc> {
  await wait(400);
  sync();
  const b = billingBookings().find((x) => x.id === bookingId);
  if (!b) throw new ApiError(404, "booking_not_found", "This booking no longer exists.");
  const had = docOf(bookingId, "INVOICE");
  if (had) throw new ApiError(409, "invoice_exists", "This booking already has an invoice.", { code: "invoice_exists", message: "This booking already has an invoice.", reasons: [`number: ${had.number}`] });
  const d = issue("INVOICE", b, new Date().toISOString());
  return short(d)!;
}

/** GET /billing/documents/{id}: the current version (or the snapshot when never edited); the booking's status is today's. */
export async function document(id: string): Promise<BillingDocument> {
  await wait(260);
  sync();
  const d = DOCS.find((x) => x.id === id);
  if (!d) throw new ApiError(404, "document_not_found", "This document was not found.");
  return clone(viewOf(d));
}

function viewOf(d: Doc): BillingDocument {
  const now = billingBookings().find((b) => b.id === d.bookingId);
  const s = d.snapshot;
  const head = { id: d.id, type: d.type, number: d.number, issuedAt: d.issuedAt, issuedBy: d.type === "INVOICE" ? { id: "u-owner", name: "Owner" } : null, source: d.source };
  const booking = { ...s.booking, status: now ? now.status : null };
  if (!d.current) {
    // Never edited: `document` from what was issued (TVA included; the promo as a negative line).
    const lines = [
      ...s.lines.map((l) => ({ label: l.label, quantity: l.quantity, unitPrice: l.unitPrice, unitPriceEur: l.unitPrice, taxRate: s.taxRate ?? 0, taxMode: "INCLUDED" as const, total: l.total })),
      ...(s.discount ? [{ label: `Discount${s.discount.code ? ` ${s.discount.code}` : ""}`, quantity: 1, unitPrice: -s.discount.amount, unitPriceEur: -s.discount.amount, taxRate: s.taxRate ?? 0, taxMode: "INCLUDED" as const, total: -s.discount.amount }] : []),
    ];
    const ht = r2(s.total - (s.tax ?? 0));
    return {
      ...head,
      ...s,
      booking,
      version: 1,
      edited: false,
      updatedAt: null,
      document: { number: d.number, client: { name: s.customer.name, company: null, address: s.customer.address, taxId: null, email: s.customer.email, phone: s.customer.phone }, currency: s.currency, lines, tax: { rate: s.taxRate ?? 0, mode: "INCLUDED" }, notes: null, exchange: null },
      totals: { ht, tva: s.tax ?? 0, ttc: s.total, paid: s.paid, due: s.due, amountInWords: inWords(s.total, s.currency), taxes: [{ rate: s.taxRate ?? 0, base: ht, amount: s.tax ?? 0 }] },
    };
  }
  const c = d.current.data;
  // Each line's `total` is its TTC (the contract): HT × (1 + its rate) when the TVA is added on top.
  const amounts = c.lines.map((l) => r2(l.quantity * l.unitPrice));
  const t = totalsOf(c.lines.map((l, i) => ({ amount: amounts[i], rate: l.taxRate, mode: l.taxMode })));
  const lines = c.lines.map((l, i) => ({ ...l, total: l.taxMode === "ADDED" ? r2((amounts[i] * (100 + l.taxRate)) / 100) : amounts[i] }));
  const paid = r2(s.paid * (c.currency === "MAD" ? (c.exchange?.rate ?? 1) : 1));
  const due = r2(Math.max(0, t.ttc - paid));
  return {
    ...head,
    ...s,
    number: c.number,
    booking,
    customer: { name: c.client.name ?? "", email: c.client.email, phone: c.client.phone, address: c.client.address, country: s.customer.country },
    lines: lines.map((l) => ({ label: l.label, detail: null, quantity: l.quantity, unitPrice: l.unitPrice, total: l.total, unitPriceEur: l.unitPriceEur })),
    currency: c.currency,
    subtotal: t.ttc,
    discount: null,
    // Several rates: the old single field is null (draft 3).
    taxRate: new Set(c.lines.map((l) => l.taxRate)).size > 1 ? null : (c.lines[0]?.taxRate ?? c.tax.rate),
    tax: t.tva,
    total: t.ttc,
    paid,
    due,
    version: d.current.version,
    edited: true,
    updatedAt: d.current.at,
    document: { ...c, lines },
    totals: { ht: t.ht, tva: t.tva, ttc: t.ttc, paid, due, amountInWords: inWords(t.ttc, c.currency), taxes: t.byRate.map((g) => ({ rate: g.rate, base: g.ht, amount: g.tva })) },
  };
}

// ---------------- a small PDF made in the browser (mock only) ----------------
const ascii = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, "\\$&");
const money = (n: number) => `EUR ${n.toFixed(2)}`;
function pdfBlob(lines: { text: string; size?: number; gap?: number }[]): Blob {
  let y = 790;
  const ops = lines.map((l) => {
    y -= l.gap ?? 18;
    return `BT /F1 ${l.size ?? 11} Tf 56 ${y} Td (${ascii(l.text)}) Tj ET`;
  });
  const content = ops.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const at: number[] = [];
  objs.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([out], { type: "application/pdf" });
}

/** A blob URL of the document's PDF (its snapshot, not today's booking). */
export function pdfUrl(doc: BillingDoc): string {
  const d = DOCS.find((x) => x.id === doc.id);
  if (!d) throw new ApiError(404, "document_not_found", "This document was not found.");
  const s = d.snapshot;
  const blob = pdfBlob([
    { text: "Atlas Wings", size: 18, gap: 0 },
    { text: "Company details: coming later", size: 9 },
    { text: `${d.type === "RECEIPT" ? "Receipt" : "Invoice"} ${d.number}`, size: 15, gap: 40 },
    { text: `Issued ${dayOf(d.issuedAt)}` },
    { text: `Booking ${s.booking.reference}`, gap: 30 },
    { text: `Customer: ${s.customer.name}` },
    { text: `Trip: ${s.trip.product}${s.trip.option ? ` - ${s.trip.option}` : ""}` },
    { text: `Date: ${s.trip.date}` },
    ...s.lines.map((l) => ({ text: `${l.quantity} x ${l.label}: ${money(l.total)}` })),
    ...(s.discount ? [{ text: `Discount${s.discount.code ? ` ${s.discount.code}` : ""}: -${money(s.discount.amount)}` }] : []),
    { text: `Total: ${money(s.total)}`, gap: 30 },
    { text: `Paid: ${money(s.paid)}` },
    { text: `Left to pay: ${money(s.due)}` },
    { text: "Mock document (no backend).", size: 8, gap: 40 },
  ]);
  return URL.createObjectURL(blob);
}

// ---------------- edit (design/billing-edit/contract.md): versions + history; the original stays ----------------

const RATE = 10.8537;
const todayKey = () => dayOf(new Date().toISOString());
/** GET /billing/exchange-rate (mock: today's ExchangeRate-API rate, cached). */
export async function rate(): Promise<ExchangeRate> {
  await wait(160);
  return { rate: RATE, rateDate: todayKey(), source: "open.er-api.com", fetchedAt: new Date().toISOString(), stale: false, message: null, attribution: { text: "Rates By Exchange Rate API", url: "https://www.exchangerate-api.com" } };
}

export async function history(id: string): Promise<BillingVersion[]> {
  await wait(200);
  const d = DOCS.find((x) => x.id === id);
  if (!d) throw new ApiError(404, "document_not_found", "This document was not found.");
  return clone(d.history ?? []);
}

function totalsOf(lines: { amount: number; rate: number; mode: TaxMode }[]) {
  const groups = new Map<number, { inc: number; add: number }>();
  for (const l of lines) {
    const g = groups.get(l.rate) ?? { inc: 0, add: 0 };
    if (l.mode === "ADDED") g.add = r2(g.add + r2(l.amount));
    else g.inc = r2(g.inc + r2(l.amount));
    groups.set(l.rate, g);
  }
  const byRate = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, g]) => {
      const htInc = r2((g.inc * 100) / (100 + rate));
      return { rate, ht: r2(htInc + g.add), tva: r2(g.inc - htInc + r2((g.add * rate) / 100)) };
    });
  const ht = r2(byRate.reduce((n, g) => n + g.ht, 0));
  const tva = r2(byRate.reduce((n, g) => n + g.tva, 0));
  return { ht, tva, ttc: r2(ht + tva), byRate };
}

// French words for an amount (the PDF's "arrêté à la somme de …"): whole units + centimes.
const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const TENS = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
function under100(n: number): string {
  if (n <= 16) return UNITS[n];
  if (n < 20) return `dix-${UNITS[n - 10]}`;
  const t = Math.floor(n / 10);
  let u = n % 10;
  if (t === 7 || t === 9) u += 10;
  const head = TENS[t];
  if (u === 0) return t === 8 ? "quatre-vingts" : head;
  if ((u === 1 || u === 11) && t < 8) return `${head} et ${UNITS[u]}`;
  return `${head}-${under100(u)}`;
}
function under1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const head = h === 0 ? "" : h === 1 ? "cent" : `${UNITS[h]} cent${r === 0 ? "s" : ""}`;
  return [head, r ? under100(r) : ""].filter(Boolean).join(" ");
}
function words(n: number): string {
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const m = Math.floor(n / 1_000_000);
  const k = Math.floor((n % 1_000_000) / 1000);
  const r = n % 1000;
  if (m) parts.push(`${m === 1 ? "un" : under1000(m)} million${m > 1 ? "s" : ""}`);
  if (k) parts.push(k === 1 ? "mille" : `${under1000(k)} mille`);
  if (r) parts.push(under1000(r));
  return parts.join(" ");
}
function inWords(amount: number, currency: "EUR" | "MAD"): string {
  const whole = Math.floor(Math.abs(amount));
  const cents = Math.round((Math.abs(amount) - whole) * 100);
  const unit = currency === "MAD" ? (whole > 1 ? "dirhams" : "dirham") : whole > 1 ? "euros" : "euro";
  const text = `${words(whole)} ${unit}${cents ? ` et ${words(cents)} centime${cents > 1 ? "s" : ""}` : ""}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** PUT /billing/documents/{id}: the contract's checks; a new version + one history row (nothing changed: same version). */
export async function update(id: string, body: BillingDocEdit): Promise<BillingDocument> {
  await wait(420);
  const d = DOCS.find((x) => x.id === id);
  if (!d) throw new ApiError(404, "document_not_found", "This document was not found.");
  const current = viewOf(d);
  if (body.version !== current.version) throw new ApiError(409, "version_conflict", "Someone saved this document first. Read it again.");
  const reasons: string[] = [];
  const number = body.number.trim();
  if (!/^[A-Za-z0-9\-/.]{1,20}$/.test(number)) reasons.push("number: 1 to 20 characters: letters, digits, - / .");
  else if (DOCS.some((x) => x.id !== id && x.type === d.type && (x.current?.data.number ?? x.number).toUpperCase() === number.toUpperCase())) reasons.push(`number: already used by another ${d.type === "INVOICE" ? "invoice" : "receipt"}`);
  if (body.client.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.client.email)) reasons.push("client.email: a valid email");
  if (body.lines.length < 1 || body.lines.length > 50) reasons.push("lines: 1 to 50");
  body.lines.forEach((l, i) => {
    if (!l.label.trim() || l.label.length > 200) reasons.push(`lines[${i}].label: 1 to 200 characters`);
    if (!(l.quantity > 0 && l.quantity <= 9999) || Math.round(l.quantity * 100) !== l.quantity * 100) reasons.push(`lines[${i}].quantity: more than 0, at most 9999, 2 decimals`);
    if (!(l.unitPrice >= -1_000_000 && l.unitPrice <= 1_000_000)) reasons.push(`lines[${i}].unitPrice: -1 000 000 to 1 000 000`);
    if (l.taxRate != null && !(l.taxRate >= 0 && l.taxRate <= 100)) reasons.push(`lines[${i}].taxRate: 0 to 100, 2 decimals at most`);
  });
  if (!(body.tax.rate >= 0 && body.tax.rate <= 100)) reasons.push("tax.rate: 0 to 100, 2 decimals at most");
  if (body.currency === "MAD" && !body.exchange) reasons.push("exchange: required for MAD");
  if (body.exchange?.mode === "RATE" && !((body.exchange.rate ?? 0) > 0)) reasons.push("exchange.rate: more than 0");
  if ((body.notes ?? "").length > 1000) reasons.push("notes: 1000 characters at most");
  if (reasons.length) throw new ApiError(400, "invalid_document", "Some information is not valid.", { reasons });

  const today = todayKey();
  let exchange: BillingExchange | null = null;
  let lines = body.lines.map((l) => ({ label: l.label.trim(), quantity: l.quantity, unitPrice: r2(l.unitPrice), unitPriceEur: l.unitPriceEur, taxRate: l.taxRate ?? body.tax.rate, taxMode: l.taxMode ?? body.tax.mode }));
  if (body.currency === "MAD" && body.exchange) {
    const mode = body.exchange.mode;
    if (mode === "MANUAL") {
      const eur = lines.reduce((n, l) => n + (l.unitPriceEur ?? 0) * l.quantity, 0);
      const madTotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
      exchange = { mode, rate: eur > 0 ? Math.round((madTotal / eur) * 10000) / 10000 : null, rateDate: today, source: "manual", manual: true };
    } else {
      const rt = mode === "RATE" ? body.exchange.rate! : RATE;
      lines = lines.map((l) => (l.unitPriceEur != null ? { ...l, unitPrice: r2(l.unitPriceEur * rt) } : l));
      exchange = mode === "RATE" ? { mode, rate: rt, rateDate: today, source: "manual", manual: true } : { mode, rate: rt, rateDate: today, source: "open.er-api.com", manual: false };
    }
  }
  const trim = (v: string | null) => (v && v.trim() ? v.trim() : null);
  const data: Data = {
    number,
    client: { name: trim(body.client.name), company: trim(body.client.company), address: trim(body.client.address), taxId: trim(body.client.taxId), email: trim(body.client.email), phone: trim(body.client.phone) },
    currency: body.currency,
    lines,
    tax: body.tax,
    notes: trim(body.notes),
    exchange,
  };
  // What changed (the contract's field names); the whole lines list when one line changed.
  const doc0 = current.document!;
  const was: Data = d.current?.data ?? { ...doc0, lines: doc0.lines.map((l) => ({ label: l.label, quantity: l.quantity, unitPrice: l.unitPrice, unitPriceEur: l.unitPriceEur, taxRate: l.taxRate ?? doc0.tax.rate, taxMode: l.taxMode ?? doc0.tax.mode })) };
  const changes: BillingChange[] = [];
  const add = (field: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) changes.push({ field, before: a ?? null, after: b ?? null });
  };
  add("number", was.number, data.number);
  for (const k of ["name", "company", "address", "taxId", "email", "phone"] as const) add(`client.${k}`, was.client[k], data.client[k]);
  add("currency", was.currency, data.currency);
  add("lines", was.lines, data.lines);
  add("tax.rate", was.tax.rate, data.tax.rate);
  add("tax.mode", was.tax.mode, data.tax.mode);
  add("notes", was.notes, data.notes);
  add("exchange.rate", was.exchange?.rate ?? null, data.exchange?.rate ?? null);
  add("exchange.mode", was.exchange?.mode ?? null, data.exchange?.mode ?? null);
  if (!changes.length) return clone(current);
  const version = (current.version ?? 1) + 1;
  d.current = { data, version, at: new Date().toISOString() };
  d.history = [{ version, at: new Date().toISOString(), by: { id: "u-owner", name: "Owner" }, changes }, ...(d.history ?? [])];
  return clone(viewOf(d));
}
