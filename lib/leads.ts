// Batch 21 · Unfinished bookings (design/batch-21/unfinished-bookings-contract.md, owner approved 2026-12-23).
// A "lead" = a client who chose a trip on the booking form (step 2) but did not send the request. The owner
// decides who to contact. LEADS_MOCK follows BOOKINGS_MOCK (lib/leads-mock.ts: same shapes, in memory).
// The shapes below follow the contract; Backend sends the final ones (then check the fields marked "guess").

import { api } from "./api";
import { BOOKINGS_MOCK } from "./bookings";
import * as mock from "./leads-mock";

export const LEADS_MOCK = BOOKINGS_MOCK;

/** CONVERTED = the request was sent (left out of the list by default). */
export type LeadStatus = "NEW" | "CONTACTED" | "NOT_CONTACTING" | "CONVERTED";
export const LEAD_STATUSES: Exclude<LeadStatus, "CONVERTED">[] = ["NEW", "CONTACTED", "NOT_CONTACTING"];
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = { NEW: "New", CONTACTED: "Contacted", NOT_CONTACTING: "Not contacting", CONVERTED: "Booked" };

export type BookingLead = {
  id: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: { id: string; name: string } | null;
  brand: { id: string; name: string } | null;
  product: { id: string; name: string; mainImageUrl: string | null };
  optionName: string | null;
  tripDate: string | null;
  /** null = open hours, or not chosen. */
  startTime: string | null;
  /** "2 adults, 1 child" (guess: the server's people text). */
  peopleText: string | null;
  peopleCount: number;
  /** Extras / safety / pickup choice, one short line (guess). */
  summary: string | null;
  /** Estimated total when they left (€). */
  total: number | null;
  currency: "EUR";
  name: string | null;
  email: string | null;
  /** E.164, like +212612345678. */
  phone: string | null;
  /** "en", "fr"… */
  language: string | null;
  /** 2 = trip chosen, 3 = filling their details. */
  lastStep: 2 | 3;
  status: LeadStatus;
  bookingId: string | null;
};

export type LeadContact = "" | "yes" | "no";
/** `page`: 1 = the first page (the API counts from 0). Default (no status) = every status but CONVERTED. */
export type LeadQuery = { status?: LeadStatus | ""; search?: string; contact?: LeadContact; page: number; size: number };
/** counts: per status for the same search / contact filter (guess; NEW feeds the Bookings button's badge). */
export type LeadPage = { items: BookingLead[]; page: number; size: number; totalItems: number; totalPages: number; counts?: Partial<Record<LeadStatus, number>> };

export const LEAD_PAGE_SIZE = 25;
const enc = encodeURIComponent;
export const LEAD_PATHS = {
  list: (q: LeadQuery) => {
    const p = new URLSearchParams({ page: String(q.page - 1), size: String(q.size) });
    if (q.status) p.set("status", q.status);
    if (q.search?.trim()) p.set("search", q.search.trim());
    if (q.contact) p.set("hasContact", q.contact === "yes" ? "true" : "false");
    return `/bookings/leads?${p}`;
  },
  one: (id: string) => `/bookings/leads/${enc(id)}`,
};

export const leadsApi = {
  list: (q: LeadQuery): Promise<LeadPage> => (LEADS_MOCK ? mock.list(q) : api<LeadPage>(LEAD_PATHS.list(q))),
  /** The NEW count for the Bookings page's button badge. */
  newCount: async (): Promise<number> => (await leadsApi.list({ status: "NEW", page: 1, size: 1 })).totalItems,
  setStatus: (id: string, status: Exclude<LeadStatus, "CONVERTED">): Promise<BookingLead> =>
    LEADS_MOCK ? mock.setStatus(id, status) : api<BookingLead>(LEAD_PATHS.one(id), { method: "PATCH", body: { status } }),
  remove: (id: string): Promise<void> => (LEADS_MOCK ? mock.remove(id) : api<void>(LEAD_PATHS.one(id), { method: "DELETE" })),
  /** Bulk delete: one call per row until Backend names its bulk endpoint. */
  removeMany: async (ids: string[]): Promise<void> => {
    await Promise.all(ids.map((id) => leadsApi.remove(id)));
  },
};
