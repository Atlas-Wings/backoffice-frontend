// Batch 23 · Billing (design/batch-23/billing-contract.md, owner request 2026-12-23).
// Two documents per booking: a Receipt (made by itself when the booking is created, R-YYYY-NNNN) and an
// Invoice (only when the owner clicks "Create invoice", F-YYYY-NNNN, at most one). Documents are snapshots:
// never changed, never deleted. BILLING_MOCK follows BOOKINGS_MOCK (lib/billing-mock.ts: same shapes, in memory).
// Shapes: the contract's FINAL (Backend V74).

import { api } from "./api";
import { BOOKINGS_MOCK, type BookingStatus } from "./bookings";
import * as mock from "./billing-mock";

export const BILLING_MOCK = BOOKINGS_MOCK;

export type BillingDocType = "RECEIPT" | "INVOICE";
/** A document's short form. POST …/invoice and GET /bookings/{id} add type and issuedBy. PDFs: same-origin, private, no-store. */
export type BillingDoc = { id: string; number: string; issuedAt: string; type?: BillingDocType; issuedBy?: { id: string; name: string } | null };
/** GET /bookings/{id} → billing (older servers: left out). */
export type BookingBilling = { receipt: BillingDoc | null; invoice: BillingDoc | null };

/** One row per booking. */
export type BillingRow = {
  /** `product`: its name, or {id, name}. `tripDate`: "2026-12-28". */
  booking: { id: string; reference: string; customerName: string; product: string | { id: string; name: string }; tripDate: string; status: BookingStatus; total: number };
  receipt: BillingDoc | null;
  invoice: BillingDoc | null;
};

/** A line of a document (TTC: tax included). The promo is not a line: it is `discount`. */
export type BillingLine = { label: string; detail: string | null; quantity: number; unitPrice: number; total: number };
export type BillingCurrency = "EUR" | "MAD";
/**
 * GET /api/billing/documents/{id} (Backend 600f954): the stored snapshot, read only. Nulls = not known or
 * not stored (issuer: null today; customer address / country: null today; payments: empty today).
 * `booking.status` = the booking's status now (null = the booking is gone). `total` = subtotal − discount;
 * `tax` = the TVA included in it; `paid` / `due` = at issue time.
 */
export type BillingDocument = {
  id: string;
  type: BillingDocType;
  number: string;
  issuedAt: string;
  issuedBy: { id: string; name: string } | null;
  source: "booking" | "backfill";
  booking: { id: string; reference: string; status: BookingStatus | null };
  brand: { id: string; name: string } | null;
  issuer: { name: string; address?: string | null; legalIds?: { label: string; value: string }[] | null } | null;
  customer: { name: string; email: string | null; phone: string | null; address: string | null; country: string | null };
  trip: { product: string; option: string | null; date: string; startTime: string | null; people: { label: string; count: number }[]; pickup: string | null; dropoff: string | null };
  lines: BillingLine[];
  currency: BillingCurrency;
  subtotal: number;
  discount: { code: string | null; amount: number } | null;
  taxRate: number | null;
  tax: number | null;
  total: number;
  paid: number;
  due: number;
  payments: { at: string; method: string | null; amount: number }[];
};

export const productName = (r: BillingRow) => (typeof r.booking.product === "string" ? r.booking.product : r.booking.product.name);

export type InvoiceFilter = "" | "yes" | "no";
/** Which day `from`/`to` look at: the document's issue day (default) or the trip day. */
export type DateField = "issued" | "trip";
/** `page`: 1 = the first page (the API counts from 0). `from`/`to`: days ("2026-12-01"). */
export type BillingQuery = { search?: string; from?: string; to?: string; dateField?: DateField; invoice?: InvoiceFilter; page: number; size: number };
export type BillingPage = { items: BillingRow[]; page: number; size: number; totalItems: number; totalPages: number; counts?: { all: number; withInvoice: number; withoutInvoice: number } };

export const BILLING_PAGE_SIZE = 25;
const enc = encodeURIComponent;
export const BILLING_PATHS = {
  list: (q: BillingQuery) => {
    const p = new URLSearchParams({ page: String(q.page - 1), size: String(q.size) });
    if (q.search?.trim()) p.set("search", q.search.trim());
    if (q.from) p.set("from", q.from);
    if (q.to) p.set("to", q.to);
    if ((q.from || q.to) && q.dateField === "trip") p.set("dateField", "trip");
    if (q.invoice) p.set("hasInvoice", q.invoice === "yes" ? "true" : "false");
    return `/billing?${p}`;
  },
  /** The PDF: inline (view) or ?download=1 (attachment, filename = number.pdf). Same-origin /api proxy. */
  pdf: (id: string, download?: boolean) => `/api/billing/documents/${enc(id)}/pdf${download ? "?download=1" : ""}`,
  createInvoice: (bookingId: string) => `/bookings/${enc(bookingId)}/invoice`,
  document: (id: string) => `/billing/documents/${enc(id)}`,
};

export const billingApi = {
  /** One document's snapshot (404 document_not_found). */
  document: (id: string): Promise<BillingDocument> => (BILLING_MOCK ? mock.document(id) : api<BillingDocument>(BILLING_PATHS.document(id))),
  list: (q: BillingQuery): Promise<BillingPage> => (BILLING_MOCK ? mock.list(q) : api<BillingPage>(BILLING_PATHS.list(q))),
  /** 201 the invoice (owner only); 409 invoice_exists {number} when it has one already; 404 booking_not_found. */
  createInvoice: (bookingId: string): Promise<BillingDoc> => (BILLING_MOCK ? mock.createInvoice(bookingId) : api<BillingDoc>(BILLING_PATHS.createInvoice(bookingId), { method: "POST" })),
};

/**
 * View (a new tab) or download a document's PDF. Real: the API's URL. Mock: a small PDF made in the browser.
 * Synchronous, so the new tab is not blocked as a pop-up.
 */
export function openPdf(doc: BillingDoc, download?: boolean) {
  const url = BILLING_MOCK ? mock.pdfUrl(doc) : BILLING_PATHS.pdf(doc.id, download);
  if (!download) {
    window.open(url, "_blank", "noopener");
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = `${doc.number}.pdf`;
  document.body.append(a);
  a.click();
  a.remove();
}

/** "€1,240.00" / "MAD 1,240.00" (always 2 decimals on documents). */
export const docMoney = (n: number, currency: BillingCurrency = "EUR") =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const issuedFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" });
/** "23 Dec 2026" (Casablanca, like the number's year). */
export const issuedText = (iso: string) => issuedFmt.format(new Date(iso));

/** Error codes of this module (shown as is). */
export const BILLING_ERRORS = {
  /** 409 invoice_exists: the existing number comes in `reasons` ("number: F-2026-0001"; `number` also read). */
  invoiceExists: (data?: Record<string, unknown>) => {
    const reasons = Array.isArray(data?.reasons) ? (data.reasons as unknown[]) : [];
    const fromReasons = reasons.map((r) => (typeof r === "string" ? /^number:\s*(\S+)/.exec(r)?.[1] : undefined)).find(Boolean);
    const number = fromReasons ?? (typeof data?.number === "string" ? data.number : undefined);
    return number ? `This booking already has an invoice: ${number}.` : "This booking already has an invoice.";
  },
};
