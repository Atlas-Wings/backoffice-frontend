// Batch 21 · Unfinished bookings (design/batch-21/unfinished-bookings-contract.md, owner approved 2026-12-23).
// A "lead" = a client who chose a trip on the booking form (step 2) but did not send the request. The owner
// decides who to contact. LEADS_MOCK follows BOOKINGS_MOCK (lib/leads-mock.ts: same shapes, in memory).
// Shapes: the contract's FINAL SHAPES (Backend V71).

import { api } from "./api";
import { BOOKINGS_MOCK } from "./bookings";
import * as mock from "./leads-mock";

export const LEADS_MOCK = BOOKINGS_MOCK;

/** CONVERTED = the request was sent (left out of the list by default). */
export type LeadStatus = "NEW" | "CONTACTED" | "NOT_CONTACTING" | "CONVERTED";
export const LEAD_STATUSES: Exclude<LeadStatus, "CONVERTED">[] = ["NEW", "CONTACTED", "NOT_CONTACTING"];
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = { NEW: "New", CONTACTED: "Contacted", NOT_CONTACTING: "Not contacting", CONVERTED: "Booked" };

/** One lead (FINAL SHAPES, Backend V71). */
export type BookingLead = {
  id: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: { id: string; name: string } | null;
  product: { id: string; name: string };
  optionId: string | null;
  optionName: string | null;
  /** The trip day ("2026-12-28") or null. */
  date: string | null;
  /** "09:00", or null = open hours / not chosen. */
  time: string | null;
  people: { code: string; label: string; count: number }[];
  peopleCount: number;
  /** What they picked besides tickets (each part may be left out). */
  choices: { extras?: { id?: string; name?: string; quantity: number }[] | null; safety?: { kind: string; quantity: number }[] | null; pickup?: "zone" | "address" | "later" | null } | null;
  /** Estimated total when they left (€). */
  estimatedTotal: number | null;
  currency: "EUR";
  fullName: string | null;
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
/** counts: per open status, ignoring the status filter (NEW feeds the Bookings button's badge). */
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
  bulkDelete: "/bookings/leads/delete",
};

export const leadsApi = {
  list: (q: LeadQuery): Promise<LeadPage> => (LEADS_MOCK ? mock.list(q) : api<LeadPage>(LEAD_PATHS.list(q))),
  /** The NEW count for the Bookings page's button badge (counts.NEW). */
  newCount: async (): Promise<number> => {
    const p = await leadsApi.list({ page: 1, size: 1 });
    return p.counts?.NEW ?? 0;
  },
  setStatus: (id: string, status: Exclude<LeadStatus, "CONVERTED">): Promise<BookingLead> =>
    LEADS_MOCK ? mock.setStatus(id, status) : api<BookingLead>(LEAD_PATHS.one(id), { method: "PATCH", body: { status } }),
  remove: (id: string): Promise<void> => (LEADS_MOCK ? mock.remove(id) : api<void>(LEAD_PATHS.one(id), { method: "DELETE" })),
  /** Bulk delete: POST /bookings/leads/delete {ids} (1..200 a call) → {deleted}. */
  removeMany: async (ids: string[]): Promise<number> => {
    if (LEADS_MOCK) return mock.removeMany(ids);
    let deleted = 0;
    for (let i = 0; i < ids.length; i += 200) deleted += (await api<{ deleted: number }>(LEAD_PATHS.bulkDelete, { method: "POST", body: { ids: ids.slice(i, i + 200) } })).deleted;
    return deleted;
  },
};

/** "2 adults, 1 child" from the lead's people. */
const PLURAL: Record<string, string> = { child: "children", person: "people", infant: "infants", adult: "adults" };
const plural = (label: string, n: number) => {
  const w = label.toLowerCase();
  return n === 1 || /s$/.test(w) ? w : (PLURAL[w] ?? `${w}s`);
};
export const leadPeople = (l: Pick<BookingLead, "people" | "peopleCount">) =>
  l.people.length ? l.people.filter((p) => p.count > 0).map((p) => `${p.count} ${plural(p.label, p.count)}`).join(", ") : l.peopleCount ? `${l.peopleCount} ${l.peopleCount === 1 ? "person" : "people"}` : "";
