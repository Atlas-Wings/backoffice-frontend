// Batch 23 · billing in memory (BILLING_MOCK): the rules of lib/billing.ts on the mock bookings.
// Every booking has a Receipt (backfilled in creation order: the oldest gets R-<its year>-0001);
// some have an Invoice. Two counters per year (Casablanca), gap-free. Documents are snapshots.

import { ApiError } from "./api";
import type { Booking } from "./bookings";
import { billingBookings } from "./bookings-mock";
// Types only: a value import of ./billing would loop (bookings → bookings-mock → here → billing → bookings).
import type { BillingDoc, BillingDocType, BillingDocument, BillingLine, BillingPage, BillingQuery, BillingRow, BookingBilling } from "./billing";

const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(x: T): T => structuredClone(x);
const yearOf = (iso: string) => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric" }).format(new Date(iso)));
const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date(iso));

type Snapshot = Omit<BillingDocument, "id" | "type" | "number" | "issuedAt" | "issuedBy" | "source">;
type Doc = BillingDoc & { type: BillingDocType; bookingId: string; source: BillingDocument["source"]; snapshot: Snapshot };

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
      // dateField issued (default): the receipt's day; trip: the trip day.
      const d = q.dateField === "trip" ? r.booking.tripDate : r.receipt ? dayOf(r.receipt.issuedAt) : dayOf(r.at);
      return (!q.from || d >= q.from) && (!q.to || d <= q.to);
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

/** GET /billing/documents/{id}: the snapshot; the booking's status is today's (null when it is gone). */
export async function document(id: string): Promise<BillingDocument> {
  await wait(260);
  sync();
  const d = DOCS.find((x) => x.id === id);
  if (!d) throw new ApiError(404, "document_not_found", "This document was not found.");
  const now = billingBookings().find((b) => b.id === d.bookingId);
  return clone({
    id: d.id,
    type: d.type,
    number: d.number,
    issuedAt: d.issuedAt,
    issuedBy: d.type === "INVOICE" ? { id: "u-owner", name: "Owner" } : null,
    source: d.source,
    ...d.snapshot,
    booking: { ...d.snapshot.booking, status: now ? now.status : null },
  });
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
