// Batch 23 · Billing (design/batch-23/billing-contract.md, owner request 2026-12-23).
// Two documents per booking: a Receipt (made by itself when the booking is created, R-YYYY-NNNN) and an
// Invoice (only when the owner clicks "Create invoice", F-YYYY-NNNN, at most one). Documents are snapshots,
// never deleted; the owner can edit them (2026-12-26: number, client, currency, lines, TVA, notes; history kept). BILLING_MOCK follows BOOKINGS_MOCK (lib/billing-mock.ts: same shapes, in memory).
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

/**
 * A line of a document, in the document's currency. `tax.mode` INCLUDED (the default) = TTC prices; ADDED = HT.
 * The promo is `discount` on documents never edited; an edited one has it as a negative line. `unitPriceEur` =
 * the EUR price a MAD price comes from (design/billing-edit/contract.md).
 */
export type BillingLine = { label: string; detail?: string | null; quantity: number; unitPrice: number; total: number; unitPriceEur?: number | null };
export type BillingCurrency = "EUR" | "MAD";
/** INCLUDED = the prices already have the TVA in them (TTC); ADDED = the TVA comes on top (prices HT). */
export type TaxMode = "INCLUDED" | "ADDED";
/** AUTO = today's rate; RATE = a rate typed by the user; MANUAL = the MAD prices typed by the user. */
export type ExchangeMode = "AUTO" | "RATE" | "MANUAL";
/** MAD documents: the rate used (rateDate / source from the server; source "manual" when typed). */
export type BillingExchange = { mode: ExchangeMode; rate: number | null; rateDate: string | null; source: string | null; manual: boolean };
export type BillingClient = { name: string | null; company: string | null; address: string | null; taxId: string | null; email: string | null; phone: string | null };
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
  // ---- Edit (design/billing-edit/contract.md). Left out by older servers = never edited. ----
  version?: number;
  edited?: boolean;
  updatedAt?: string | null;
  /** What the editor shows and sends back in PUT (with `version`). Each line's `total` is its amount. */
  document?: BillingEditable;
  /** Worked out by the server. `amountInWords`: French words for the TTC total. */
  totals?: { ht: number; tva: number; ttc: number; paid: number; due: number; amountInWords: string | null; taxes?: { rate: number; base: number; amount: number }[] };
};
export type BillingEditable = {
  number: string;
  client: BillingClient;
  currency: BillingCurrency;
  lines: (BillingEditLine & { total: number })[];
  tax: { rate: number; mode: TaxMode };
  notes: string | null;
  /** MAD only (else null). */
  exchange: BillingExchange | null;
};
/**
 * `taxRate` / `taxMode` (owner 2026-12-26: TVA per line, rate and Included / Added on top; contract draft 3 to
 * confirm): the line's own TVA. Left out / null = the document's `tax` (which is also the default for new lines).
 * `unitPrice` is TTC when the line's mode is INCLUDED, HT when ADDED.
 */
export type BillingEditLine = { label: string; quantity: number; unitPrice: number; unitPriceEur: number | null; taxRate?: number | null; taxMode?: TaxMode | null };
/** One TVA rate's share of the totals: its HT base and its TVA (the API's totals.taxes = {rate, base, amount}). */
export type TaxGroup = { rate: number; ht: number; tva: number };

/** PUT /billing/documents/{id}: the whole editable document + the version read (409 version_conflict). */
export type BillingDocEdit = {
  number: string;
  client: BillingClient;
  currency: BillingCurrency;
  lines: BillingEditLine[];
  tax: { rate: number; mode: TaxMode };
  notes: string | null;
  /** null for EUR; MAD: AUTO (today's rate), RATE (+ rate typed), MANUAL (the MAD prices as typed). */
  exchange: { mode: ExchangeMode; rate?: number } | null;
  version: number;
};
/** GET /billing/documents/{id}/history → items, newest first. `before`/`after`: a value, or the whole list for `lines`. */
export type BillingChange = { field: string; before: unknown; after: unknown };
export type BillingVersion = { version: number; at: string; by: { id: string; name: string } | null; changes: BillingChange[] };
/** GET /billing/exchange-rate?from=EUR&to=MAD (503 rate_unavailable = none ever stored: type the rate). */
export type ExchangeRate = { rate: number; rateDate: string; source: string; fetchedAt?: string; stale: boolean; message: string | null; attribution: { text: string; url: string } | null };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/**
 * The totals with TVA per line (rate + mode). Per rate: INCLUDED lines: ttc = Σ amounts, ht = ttc × 100 / (100 + rate),
 * tva = ttc − ht; ADDED lines: ht = Σ amounts, tva = round(ht × rate / 100). A rate's row = both kinds added up.
 * `byRate`: one row per rate, lowest first; the document = the sums.
 */
export function docTotals(lines: { amount: number; rate: number; mode: TaxMode }[]) {
  const groups = new Map<number, { inc: number; add: number }>();
  for (const l of lines) {
    const g = groups.get(l.rate) ?? { inc: 0, add: 0 };
    if (l.mode === "ADDED") g.add = r2(g.add + r2(l.amount));
    else g.inc = r2(g.inc + r2(l.amount));
    groups.set(l.rate, g);
  }
  const byRate: TaxGroup[] = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, g]) => {
      const rt = Math.max(0, rate);
      const htInc = r2((g.inc * 100) / (100 + rt));
      const ht = r2(htInc + g.add);
      return { rate, ht, tva: r2(g.inc - htInc + r2((g.add * rt) / 100)) };
    });
  const ht = r2(byRate.reduce((n, g) => n + g.ht, 0));
  const tva = r2(byRate.reduce((n, g) => n + g.tva, 0));
  return { ht, tva, ttc: r2(ht + tva), byRate };
}
export const roundMoney = r2;

export const productName = (r: BillingRow) => (typeof r.booking.product === "string" ? r.booking.product : r.booking.product.name);

export type InvoiceFilter = "" | "yes" | "no";
/** Which day `from`/`to` look at: the document's issue day (default) or the trip day. */
/** issued = the receipt's issue day; invoice = the invoice's issue day (API: dateField=invoiceIssued; no invoice = left out); trip = the trip day. */
export type DateField = "issued" | "invoice" | "trip";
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
    // The API's names (Backend 094176f): issued (default), invoiceIssued, trip.
    if ((q.from || q.to) && q.dateField && q.dateField !== "issued") p.set("dateField", q.dateField === "invoice" ? "invoiceIssued" : q.dateField);
    if (q.invoice) p.set("hasInvoice", q.invoice === "yes" ? "true" : "false");
    return `/billing?${p}`;
  },
  /** The PDF: inline (view) or ?download=1 (attachment, filename = number.pdf). Same-origin /api proxy. */
  pdf: (id: string, download?: boolean) => `/api/billing/documents/${enc(id)}/pdf${download ? "?download=1" : ""}`,
  createInvoice: (bookingId: string) => `/bookings/${enc(bookingId)}/invoice`,
  document: (id: string) => `/billing/documents/${enc(id)}`,
  history: (id: string) => `/billing/documents/${enc(id)}/history`,
  rate: "/billing/exchange-rate?from=EUR&to=MAD",
};

export const billingApi = {
  /** One document's snapshot (404 document_not_found). */
  document: (id: string): Promise<BillingDocument> => (BILLING_MOCK ? mock.document(id) : api<BillingDocument>(BILLING_PATHS.document(id))),
  list: (q: BillingQuery): Promise<BillingPage> => (BILLING_MOCK ? mock.list(q) : api<BillingPage>(BILLING_PATHS.list(q))),
  /** Owner only. 400 invalid_document {reasons: ["number: already used…", "lines[0].quantity: …"]}; 409 version_conflict. */
  update: (id: string, body: BillingDocEdit): Promise<BillingDocument> => (BILLING_MOCK ? mock.update(id, body) : api<BillingDocument>(BILLING_PATHS.document(id), { method: "PUT", body })),
  history: async (id: string): Promise<BillingVersion[]> => (BILLING_MOCK ? mock.history(id) : (await api<{ items: BillingVersion[] }>(BILLING_PATHS.history(id))).items),
  /** Today's EUR → MAD rate (cached daily by the server; `stale` + `message` when old; show `attribution`). */
  rate: (): Promise<ExchangeRate> => (BILLING_MOCK ? mock.rate() : api<ExchangeRate>(BILLING_PATHS.rate)),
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
