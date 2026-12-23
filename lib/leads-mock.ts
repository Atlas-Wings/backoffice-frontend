// Batch 21 · unfinished bookings in memory (LEADS_MOCK): the FINAL SHAPES and rules of lib/leads.ts
// (newest updated first, CONVERTED left out, counts ignore the status filter, bulk delete 1..200).

import { ApiError } from "./api";
import type { BookingLead, LeadPage, LeadQuery, LeadStatus } from "./leads";

const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(x: T): T => structuredClone(x);
const ago = (min: number) => new Date(Date.now() - min * 60e3).toISOString();
const day = (plus: number) => new Date(Date.now() + plus * 86400e3).toISOString().slice(0, 10);

const P = {
  ourika: { id: "p-ourika", name: "Ourika valley day trip" },
  rak: { id: "p-rak", name: "Private airport transfer — Marrakech Menara (RAK) to your hotel or riad" },
  mer: { id: "p-mer", name: "3-day desert tour to Merzouga" },
  aga: { id: "p-aga", name: "Agafay desert sunset and dinner" },
};
const adults = (n: number) => ({ code: "adult", label: "Adult", count: n });
const children = (n: number) => ({ code: "child", label: "Child", count: n });

type Seed = Partial<BookingLead> & Pick<BookingLead, "product">;
let DB: BookingLead[] | null = null;
let seq = 0;
function make(s: Seed): BookingLead {
  const n = ++seq;
  const people = s.people ?? [adults(2)];
  return {
    id: `lead-${n}`,
    createdAt: s.createdAt ?? ago(n * 47),
    updatedAt: s.updatedAt ?? s.createdAt ?? ago(n * 40),
    updatedBy: null,
    optionId: null,
    optionName: null,
    date: day(3 + (n % 9)),
    time: "09:00",
    people,
    peopleCount: people.reduce((a, p) => a + p.count, 0),
    choices: null,
    estimatedTotal: 40,
    currency: "EUR",
    fullName: null,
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
    { product: P.ourika, optionName: "Guided group tour + lunch", people: [adults(2), children(1)], choices: { safety: [{ kind: "child_seat", quantity: 1 }], pickup: "address" }, estimatedTotal: 75, fullName: "Camille Moreau", email: "camille.moreau@gmail.com", phone: "+33612345601", language: "fr", lastStep: 3, createdAt: ago(12) },
    { product: P.mer, optionName: "Shared camp · 3 days", people: [adults(4)], estimatedTotal: 1240, fullName: "Liam O'Connor", email: "liam.oconnor@outlook.com", lastStep: 3, createdAt: ago(55) },
    { product: P.rak, optionName: "Comfort · up to 3 people", time: "14:30", estimatedTotal: 30, lastStep: 2, createdAt: ago(130) },
    { product: P.aga, optionName: "Sunset + dinner", estimatedTotal: 150, fullName: "Yuki Tanaka", phone: "+819012340001", language: "ja", lastStep: 3, status: "CONTACTED", updatedBy: SARA, createdAt: ago(300) },
    { product: P.ourika, optionName: "Guided private tour + lunch", estimatedTotal: 108, fullName: "Marta Kowalska-Wiśniewska, travelling with her parents", email: "marta.kowalska.wisniewska.family@protonmail.com", phone: "+48601234567", language: "pl", lastStep: 3, choices: { pickup: "later" }, createdAt: ago(800) },
    { product: P.mer, optionName: "Private camp · 3 days", people: [adults(2), children(2)], estimatedTotal: 2080, lastStep: 2, status: "NOT_CONTACTING", updatedBy: SARA, createdAt: ago(1500) },
    { product: P.rak, optionName: "Luxury · up to 3 people", time: "21:40", people: [adults(3)], estimatedTotal: 45, fullName: "Ahmed Benali", email: "a.benali@gmail.com", phone: "+212612345678", language: "ar", lastStep: 3, createdAt: ago(2100) },
  ];
  const more: Seed[] = Array.from({ length: 22 }, (_, i) => ({
    product: [P.ourika, P.aga, P.rak, P.mer][i % 4],
    optionName: ["Guided group tour + lunch", "Sunset + dinner", "Comfort · up to 3 people", "Shared camp · 3 days"][i % 4],
    estimatedTotal: [40, 150, 30, 620][i % 4] + i,
    lastStep: (i % 3 === 0 ? 2 : 3) as 2 | 3,
    fullName: i % 3 === 0 ? null : ["Emma Laurent", "Noah Martin", "Sofia Rossi", "Lucas Pereira", "Hannah Schmidt"][i % 5],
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
    .filter((l) => !s || [l.fullName, l.email, l.phone, l.product.name].some((x) => x?.toLowerCase().includes(s)))
    .filter((l) => !q.contact || (q.contact === "yes" ? hasContact(l) : !hasContact(l)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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
export async function removeMany(ids: string[]): Promise<number> {
  await wait(250);
  if (ids.length < 1 || ids.length > 200) throw new ApiError(400, "invalid_request", "Choose 1 to 200 rows.");
  const before = db().length;
  DB = db().filter((x) => !ids.includes(x.id));
  return before - DB.length;
}
