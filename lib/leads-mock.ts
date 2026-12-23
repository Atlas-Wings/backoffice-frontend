// Batch 21 · unfinished bookings in memory (LEADS_MOCK): the same shapes and rules as lib/leads.ts.

import { ApiError } from "./api";
import type { BookingLead, LeadPage, LeadQuery, LeadStatus } from "./leads";

const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(x: T): T => structuredClone(x);
const ago = (min: number) => new Date(Date.now() - min * 60e3).toISOString();
const day = (plus: number) => new Date(Date.now() + plus * 86400e3).toISOString().slice(0, 10);

const tile = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="160" height="160" fill="url(#g)"/></svg>`)}`;
const P = {
  ourika: { id: "p-ourika", name: "Ourika valley day trip", mainImageUrl: tile("#a1c4fd", "#c2e9fb") },
  rak: { id: "p-rak", name: "Private airport transfer — Marrakech Menara (RAK) to your hotel or riad", mainImageUrl: tile("#f6d365", "#fda085") },
  mer: { id: "p-mer", name: "3-day desert tour to Merzouga", mainImageUrl: tile("#e0c3fc", "#8ec5fc") },
  aga: { id: "p-aga", name: "Agafay desert sunset and dinner", mainImageUrl: tile("#d4fc79", "#96e6a1") },
};
const AW = { id: "b-aw", name: "Atlas Wings" };
const MT = { id: "b-mt", name: "Marrakech Transfers" };

type Seed = Partial<BookingLead> & Pick<BookingLead, "product">;
let DB: BookingLead[] | null = null;
let seq = 0;
function make(s: Seed): BookingLead {
  return {
    id: `lead-${++seq}`,
    createdAt: ago(seq * 47),
    updatedAt: ago(seq * 40),
    updatedBy: null,
    brand: AW,
    optionName: null,
    tripDate: day(3 + (seq % 9)),
    startTime: "09:00",
    peopleText: "2 adults",
    peopleCount: 2,
    summary: null,
    total: 40,
    currency: "EUR",
    name: null,
    email: null,
    phone: null,
    language: "en",
    lastStep: 2,
    status: "NEW",
    bookingId: null,
    ...s,
  };
}
function db(): BookingLead[] {
  if (DB) return DB;
  const SARA = { id: "u-sara", name: "Sara" };
  const base: Seed[] = [
    { product: P.ourika, optionName: "Guided group tour + lunch", peopleText: "2 adults, 1 child", peopleCount: 3, summary: "Child seat × 1 · pickup: Riad Yasmine", total: 75, name: "Camille Moreau", email: "camille.moreau@gmail.com", phone: "+33612345601", language: "fr", lastStep: 3, createdAt: ago(12) },
    { product: P.mer, optionName: "Shared camp · 3 days", peopleText: "4 adults", peopleCount: 4, total: 1240, name: "Liam O'Connor", email: "liam.oconnor@outlook.com", phone: null, lastStep: 3, createdAt: ago(55) },
    { product: P.rak, optionName: "Comfort · up to 3 people", startTime: "14:30", peopleText: "2 adults", total: 30, brand: MT, lastStep: 2, createdAt: ago(130) },
    { product: P.aga, optionName: "Sunset + dinner", peopleText: "2 adults", total: 150, name: "Yuki Tanaka", email: null, phone: "+819012340001", language: "ja", lastStep: 3, status: "CONTACTED", updatedBy: SARA, createdAt: ago(300) },
    { product: P.ourika, optionName: "Guided private tour + lunch", peopleText: "2 adults", total: 108, name: "Marta Kowalska-Wiśniewska, travelling with her parents", email: "marta.kowalska.wisniewska.family@protonmail.com", phone: "+48601234567", language: "pl", lastStep: 3, createdAt: ago(800) },
    { product: P.mer, optionName: "Private camp · 3 days", peopleText: "2 adults, 2 children", peopleCount: 4, total: 2080, lastStep: 2, status: "NOT_CONTACTING", updatedBy: SARA, createdAt: ago(1500) },
    { product: P.rak, optionName: "Luxury · up to 3 people", startTime: "21:40", peopleText: "3 adults", peopleCount: 3, total: 45, brand: MT, name: "Ahmed Benali", email: "a.benali@gmail.com", phone: "+212612345678", language: "ar", lastStep: 3, createdAt: ago(2100) },
  ];
  const more: Seed[] = Array.from({ length: 22 }, (_, i) => ({
    product: [P.ourika, P.aga, P.rak, P.mer][i % 4],
    optionName: ["Guided group tour + lunch", "Sunset + dinner", "Comfort · up to 3 people", "Shared camp · 3 days"][i % 4],
    total: [40, 150, 30, 620][i % 4] + i,
    lastStep: (i % 3 === 0 ? 2 : 3) as 2 | 3,
    name: i % 3 === 0 ? null : ["Emma Laurent", "Noah Martin", "Sofia Rossi", "Lucas Pereira", "Hannah Schmidt"][i % 5],
    email: i % 3 === 0 || i % 4 === 1 ? null : `client${i}@example.com`,
    phone: i % 3 === 0 || i % 5 === 2 ? null : `+4479112345${String(10 + i)}`,
    status: (i % 7 === 3 ? "CONTACTED" : "NEW") as LeadStatus,
    createdAt: ago(2400 + i * 300),
  }));
  DB = [...base, ...more].map(make);
  return DB;
}

const hasContact = (l: BookingLead) => Boolean(l.email || l.phone);
export async function list(q: LeadQuery): Promise<LeadPage> {
  await wait();
  const s = q.search?.trim().toLowerCase() ?? "";
  const pool = db()
    .filter((l) => l.status !== "CONVERTED")
    .filter((l) => !s || [l.name, l.email, l.phone, l.product.name].some((x) => x?.toLowerCase().includes(s)))
    .filter((l) => !q.contact || (q.contact === "yes" ? hasContact(l) : !hasContact(l)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const counts: Partial<Record<LeadStatus, number>> = { NEW: 0, CONTACTED: 0, NOT_CONTACTING: 0 };
  pool.forEach((l) => (counts[l.status] = (counts[l.status] ?? 0) + 1));
  const rows = q.status ? pool.filter((l) => l.status === q.status) : pool;
  const start = (q.page - 1) * q.size;
  return clone({ items: rows.slice(start, start + q.size), page: q.page - 1, size: q.size, totalItems: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / q.size)), counts });
}

const find = (id: string) => {
  const l = db().find((x) => x.id === id);
  if (!l) throw new ApiError(404, "lead_not_found", "This unfinished booking was deleted.");
  return l;
};
export async function setStatus(id: string, status: LeadStatus): Promise<BookingLead> {
  await wait(200);
  const l = find(id);
  l.status = status;
  l.updatedAt = new Date().toISOString();
  l.updatedBy = { id: "u-owner", name: "Owner" };
  return clone(l);
}
export async function remove(id: string): Promise<void> {
  await wait(180);
  find(id);
  DB = db().filter((x) => x.id !== id);
}
