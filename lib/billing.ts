// Batch 23 · Billing (design/batch-23/billing-contract.md, owner request 2026-12-23).
// Two documents per booking: a Receipt (made by itself when the booking is created, R-YYYY-NNNN) and an
// Invoice (only when the owner clicks "Create invoice", F-YYYY-NNNN, at most one). Documents are snapshots:
// never changed, never deleted. BILLING_MOCK follows BOOKINGS_MOCK (lib/billing-mock.ts: same shapes, in memory).
// Shapes: the contract's first draft; the Backend's final shapes replace them when they come.

import { api } from "./api";
import { BOOKINGS_MOCK, type BookingStatus } from "./bookings";
import * as mock from "./billing-mock";

export const BILLING_MOCK = BOOKINGS_MOCK;

export type BillingDocType = "RECEIPT" | "INVOICE";
/** A document's short form (in the list and on the booking). */
export type BillingDoc = { id: string; number: string; issuedAt: string };
/** GET /bookings/{id} → billing (older servers: left out). */
export type BookingBilling = { receipt: BillingDoc | null; invoice: BillingDoc | null };

/** One row per booking. */
export type BillingRow = {
  booking: { id: string; reference: string; customerName: string; product: { id: string; name: string }; date: string; status: BookingStatus; total: number };
  receipt: BillingDoc | null;
  invoice: BillingDoc | null;
};

export type InvoiceFilter = "" | "yes" | "no";
/** `page`: 1 = the first page (the API counts from 0). `from`/`to`: days ("2026-12-01"). */
export type BillingQuery = { search?: string; from?: string; to?: string; invoice?: InvoiceFilter; page: number; size: number };
export type BillingPage = { items: BillingRow[]; page: number; size: number; totalItems: number; totalPages: number; counts?: Record<string, number> };

export const BILLING_PAGE_SIZE = 25;
const enc = encodeURIComponent;
export const BILLING_PATHS = {
  list: (q: BillingQuery) => {
    const p = new URLSearchParams({ page: String(q.page - 1), size: String(q.size) });
    if (q.search?.trim()) p.set("search", q.search.trim());
    if (q.from) p.set("from", q.from);
    if (q.to) p.set("to", q.to);
    // "Has an invoice" filter. TODO(final shapes): the contract's `type=`; hasInvoice until the Backend says.
    if (q.invoice) p.set("hasInvoice", q.invoice === "yes" ? "true" : "false");
    return `/billing?${p}`;
  },
  /** The PDF: inline (view) or ?download=1 (attachment, filename = number.pdf). Same-origin /api proxy. */
  pdf: (id: string, download?: boolean) => `/api/billing/documents/${enc(id)}/pdf${download ? "?download=1" : ""}`,
  createInvoice: (bookingId: string) => `/bookings/${enc(bookingId)}/invoice`,
};

export const billingApi = {
  list: (q: BillingQuery): Promise<BillingPage> => (BILLING_MOCK ? mock.list(q) : api<BillingPage>(BILLING_PATHS.list(q))),
  /** 201 the invoice; 409 invoice_exists when it has one already. */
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

const issuedFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" });
/** "23 Dec 2026" (Casablanca, like the number's year). */
export const issuedText = (iso: string) => issuedFmt.format(new Date(iso));

/** Error codes of this module (shown as is). */
export const BILLING_ERRORS: Record<string, string> = {
  invoice_exists: "This booking already has an invoice.",
};
