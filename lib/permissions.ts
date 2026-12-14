// Permissions (design/permissions/LOGIC.md, api-contract.md). Shared by the server
// (lib/auth.ts, pages) and the browser (useCan). A key is "page.action".
// OWNER: every key. MANAGER: the keys in /api/auth/me. FLEET: none ("My trips" only).

/** The page ids (catalogue order = sidebar order). */
export const PERMISSION_PAGES = [
  "dashboard",
  "calendar",
  "bookings",
  "products",
  "categories",
  "vehicle-classes",
  "labels",
  "destinations",
  "users",
  "action-log",
  "brands",
  "channels",
  "form-settings",
  "legal",
] as const;
export type PermissionPage = (typeof PERMISSION_PAGES)[number];

/** What managers could do before this module (and what a new manager gets). Only used when an older backend sends no list. */
export const MANAGER_DEFAULTS: string[] = [
  "dashboard.view",
  "calendar.view",
  "calendar.stop",
  "calendar.price",
  "calendar.rules.remove",
  "bookings.view",
  "bookings.create",
  "bookings.edit",
  "bookings.cancel",
  "bookings.assign",
  "bookings.export",
  "products.view",
  "products.create",
  "products.edit",
  "products.toggle",
  "products.delete",
];

export type PermissionHolder = { role: string; permissions?: string[] | null };

/** May this user do it? `key` = "bookings.cancel", or a page id for its view ("bookings"). */
export function can(user: PermissionHolder | null | undefined, key: string): boolean {
  if (!user) return false;
  if (user.role === "OWNER") return true;
  if (user.role !== "MANAGER") return false;
  const k = key.includes(".") ? key : `${key}.view`;
  return (user.permissions ?? MANAGER_DEFAULTS).includes(k);
}

/** A page that needs one of several views (e.g. Labels & destinations: labels OR destinations). */
export type PagePerm = PermissionPage | readonly PermissionPage[];
export const canAny = (user: PermissionHolder | null | undefined, perm: PagePerm) =>
  typeof perm === "string" ? can(user, perm) : perm.some((p) => can(user, p));

/** Where each page lives (the first page a user can open = their start page). */
const PAGE_HREF: Record<PermissionPage, string> = {
  dashboard: "/dashboard",
  calendar: "/calendar",
  bookings: "/bookings",
  products: "/products",
  categories: "/products/categories",
  "vehicle-classes": "/products/vehicle-classes",
  labels: "/products/labels",
  destinations: "/products/labels?tab=destinations",
  users: "/users",
  "action-log": "/action-log",
  brands: "/configuration/brands",
  channels: "/configuration/channels",
  "form-settings": "/configuration/form-settings",
  legal: "/configuration/legal-pages",
};

/** The start page: the dashboard, or the first page they can open; with none, Settings › Account (always open). */
export function startPage(user: PermissionHolder): string {
  if (user.role === "FLEET") return "/trips";
  const page = PERMISSION_PAGES.find((p) => can(user, p));
  return page ? PAGE_HREF[page] : "/settings/account";
}

// ---------------- the catalogue (GET /api/permissions/catalogue) ----------------
export type PermissionAction = { key: string; label: string };
export type PermissionPageDef = { id: string; label: string; actions: PermissionAction[] };
export type PermissionGroup = { label: string; pages: PermissionPageDef[] };
export type PermissionCatalogue = { groups: PermissionGroup[]; total: number; managerDefaults: string[] };

// ---------------- the matrix: fixed columns, true labels ----------------
/** The fixed action columns of the permissions matrix, in this order on every row. */
export type PermissionColumn = "view" | "create" | "edit" | "onoff" | "delete";
export const PERMISSION_COLUMNS: { id: PermissionColumn; label: string }[] = [
  { id: "view", label: "View" },
  { id: "create", label: "Create" },
  { id: "edit", label: "Edit" },
  { id: "onoff", label: "Turn on/off" },
  { id: "delete", label: "Delete" },
];
/**
 * Labels that say what the app really does (owner, audit 2026-12-11; the backend
 * keys stay): these only activate / deactivate, they never delete.
 * categories.delete and channels.delete: the backend has no delete for them, and
 * their on/off is checked against ".edit" today (backend follow-up).
 */
const LABEL_FIX: Record<string, string> = {
  "categories.delete": "Turn on/off",
  "channels.delete": "Turn on/off",
  "brands.disable": "Turn on/off",
  "users.toggle": "Turn on/off",
};
export const actionLabel = (a: PermissionAction) => LABEL_FIX[a.key] ?? a.label;

/** Which fixed column an action goes in; null = "Other actions". */
export function columnOf(a: PermissionAction): PermissionColumn | null {
  if (LABEL_FIX[a.key] === "Turn on/off") return "onoff";
  const action = a.key.slice(a.key.indexOf(".") + 1);
  if (action === "view") return "view";
  if (action === "create" || action === "invite") return "create";
  if (action === "edit") return "edit";
  if (action === "toggle" || action === "disable") return "onoff";
  if (action === "delete") return "delete";
  return null;
}

/** Tick or untick many pages at once (Select all, a section). */
export function setPages(set: ReadonlySet<string>, pages: PermissionPageDef[], on: boolean): Set<string> {
  let next = new Set(set);
  for (const p of pages) next = setPage(next, p, on);
  return next;
}

/** The page's view key (always its first action). */
export const viewKey = (page: PermissionPageDef) => page.actions[0]?.key ?? `${page.id}.view`;

/**
 * The rules of a tick (LOGIC.md): ticking any action also ticks View; unticking
 * View unticks the whole page. Returns the new set.
 */
export function toggleKey(set: ReadonlySet<string>, page: PermissionPageDef, key: string, on: boolean): Set<string> {
  const next = new Set(set);
  const view = viewKey(page);
  if (on) {
    next.add(key);
    next.add(view);
  } else if (key === view) {
    for (const a of page.actions) next.delete(a.key);
  } else next.delete(key);
  return next;
}

/** All / None for one page. */
export function setPage(set: ReadonlySet<string>, page: PermissionPageDef, on: boolean): Set<string> {
  const next = new Set(set);
  for (const a of page.actions) {
    if (on) next.add(a.key);
    else next.delete(a.key);
  }
  return next;
}

/** In catalogue order (what the server sends back too). */
export function ordered(cat: PermissionCatalogue, set: ReadonlySet<string>): string[] {
  return cat.groups.flatMap((g) => g.pages.flatMap((p) => p.actions.map((a) => a.key))).filter((k) => set.has(k));
}
