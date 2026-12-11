// Users page: filters, URLs and status helpers (server and browser).
import type { UserSummary } from "@/lib/users";

export const PAGE_SIZE = 20;
export const TABLE_ID = "users";

/** The 4 statuses (backend names). "Invite expired" = INVITE_EXPIRED, or an INVITED row past its expiry. */
export type UiStatus = "ACTIVE" | "INVITED" | "INVITE_EXPIRED" | "DISABLED";
export const STATUSES: UiStatus[] = ["ACTIVE", "INVITED", "INVITE_EXPIRED", "DISABLED"];
export const INVITE_STATUSES: UiStatus[] = ["INVITED", "INVITE_EXPIRED"];
/** Tab "Enabled": everyone but the disabled ones. Tab "Disabled": only them (?tab=disabled). */
export type UserTab = "users" | "disabled";
export const LIST_STATUSES: UiStatus[] = ["ACTIVE", "INVITED", "INVITE_EXPIRED"];

export function uiStatus(u: Pick<UserSummary, "status" | "inviteExpiresAt">, now = Date.now()): UiStatus {
  if (u.status === "INVITE_EXPIRED") return "INVITE_EXPIRED";
  if (u.status === "INVITED") {
    const at = u.inviteExpiresAt ? Date.parse(u.inviteExpiresAt) : NaN;
    return !Number.isNaN(at) && at < now ? "INVITE_EXPIRED" : "INVITED";
  }
  if (u.status === "DISABLED") return "DISABLED";
  return "ACTIVE";
}
export const isInvite = (s: UiStatus) => s === "INVITED" || s === "INVITE_EXPIRED";

/** Sortable columns and their backend names. Default: Name A→Z (owner). */
export const SORTABLE = ["name", "role", "status", "last", "joined"] as const;
export type SortKey = (typeof SORTABLE)[number];
export type Sort = { key: SortKey; dir: "asc" | "desc" };
export const DEFAULT_SORT: Sort = { key: "name", dir: "asc" };
const SORT_FIELD: Record<SortKey, string> = { name: "name", role: "role", status: "status", last: "lastLogin", joined: "joined" };

export type UserFilters = { tab: UserTab; q: string; role: string; status: UiStatus[]; sort: Sort };
export const NO_FILTERS: UserFilters = { tab: "users", q: "", role: "", status: [], sort: DEFAULT_SORT };

export function activeFilterCount(f: UserFilters): number {
  return (f.q ? 1 : 0) + (f.role ? 1 : 0) + (f.status.length ? 1 : 0);
}

/** ?q=&role=&status=INVITED&status=INVITE_EXPIRED&sort=name&dir=asc&page=2 → filters. */
export function readFilters(params: Record<string, string | string[] | undefined>): UserFilters {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : Array.isArray(v) ? (v[0] ?? "").trim() : "");
  const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(",") : []).map((x) => x.trim().toUpperCase());
  const key = one(params.sort) as SortKey;
  return {
    tab: one(params.tab) === "disabled" ? "disabled" : "users",
    q: one(params.q),
    role: one(params.role).toUpperCase(),
    status: LIST_STATUSES.filter((s) => many(params.status).includes(s)),
    sort: SORTABLE.includes(key) ? { key, dir: one(params.dir) === "desc" ? "desc" : "asc" } : DEFAULT_SORT,
  };
}

/** The page URL (page 1, the default sort and empty filters are left out). */
export function pageUrl(f: UserFilters, page = 1): string {
  const qs = new URLSearchParams();
  if (f.tab === "disabled") qs.set("tab", "disabled");
  if (f.q) qs.set("q", f.q);
  if (f.role) qs.set("role", f.role);
  for (const s of f.status) qs.append("status", s);
  if (f.sort.key !== DEFAULT_SORT.key || f.sort.dir !== DEFAULT_SORT.dir) {
    qs.set("sort", f.sort.key);
    qs.set("dir", f.sort.dir);
  }
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return s ? `/users?${s}` : "/users";
}

/** GET /api/users query: pages are 0-based; status is multi-value; sort + dir. */
export function usersQuery(f: UserFilters, page: number): string {
  const q = new URLSearchParams({ page: String(page - 1), size: String(PAGE_SIZE), sort: SORT_FIELD[f.sort.key], dir: f.sort.dir });
  if (f.q) q.set("q", f.q);
  if (f.role) q.set("role", f.role);
  // The tab picks the statuses; the Status filter narrows the "Users" tab only.
  const statuses = f.tab === "disabled" ? (["DISABLED"] as UiStatus[]) : f.status.length ? f.status : LIST_STATUSES;
  for (const s of statuses) q.append("status", s);
  return q.toString();
}

/** Status counts for the Status filter (same search and role, not the status filter). */
export type StatusCounts = Partial<Record<UiStatus, number>>;
