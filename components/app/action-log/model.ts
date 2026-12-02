// Action log: filters, URLs and text helpers shared by the server page and the
// client view (no server-only imports here).
import { casablancaDayStart, type AuditEntry } from "@/lib/audit";

export const PAGE_SIZE = 50;
export const TABLE_ID = "action-log";

export type AuditFilters = { userId: string; action: string; category: string; from: string; to: string; target: string };
export const NO_FILTERS: AuditFilters = { userId: "", action: "", category: "", from: "", to: "", target: "" };

/** A person the page knows (for names, the Who details and the person filters). */
export type Person = { id: string; name: string; email: string; role: string };

export function activeFilterCount(filters: AuditFilters): number {
  // From and To are one "Dates" filter.
  const { from, to, ...rest } = filters;
  return Object.values(rest).filter(Boolean).length + (from || to ? 1 : 0);
}

/** The page URL for these filters (page 1 is left out). */
export function pageUrl(filters: AuditFilters, page = 1): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) qs.set(key, value);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return s ? `/action-log?${s}` : "/action-log";
}

/** The backend query (GET /api/audit). Pages are 0-based there. Days are Casablanca days; "to" is included. */
export function auditQuery(filters: AuditFilters, page: number): string {
  const q = new URLSearchParams({ page: String(page - 1), size: String(PAGE_SIZE) });
  if (filters.userId) q.set("userId", filters.userId);
  if (filters.action) q.set("action", filters.action);
  if (filters.category) q.set("category", filters.category);
  if (filters.target) {
    q.set("targetType", "USER");
    q.set("targetId", filters.target);
  }
  const from = filters.from ? casablancaDayStart(filters.from) : null;
  const to = filters.to ? casablancaDayStart(filters.to, 1) : null;
  if (from) q.set("from", from);
  if (to) q.set("to", to);
  return q.toString();
}

const ZONE = "Africa/Casablanca";
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "numeric", month: "short", year: "numeric" });
const utcFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** "09:42:13" and "1 Dec 2026", Casablanca time. */
export function whenParts(at: string): { time: string; date: string; utc: string } {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return { time: at, date: "", utc: "" };
  return { time: timeFmt.format(d), date: dateFmt.format(d), utc: utcFmt.format(d) };
}

/** "SM" for "Sara Manager", "O" for "Owner". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Who the entry is about: a name, "Own account", or "—". */
export function targetName(entry: AuditEntry, names: Record<string, string>): string {
  if (!entry.targetId) return "—";
  if (entry.actor?.id && entry.targetId === entry.actor.id) return "Own account";
  if (entry.targetType === "USER") {
    const fromValues = (v: Record<string, unknown> | null) =>
      (typeof v?.displayName === "string" && v.displayName) || (typeof v?.email === "string" && v.email) || null;
    // A cancelled invite has no user any more: its name is in the old value.
    return names[entry.targetId] ?? fromValues(entry.newValue) ?? fromValues(entry.oldValue) ?? "Removed user";
  }
  return `${entry.targetType ?? "Item"} ${entry.targetId.slice(0, 8)}`;
}
