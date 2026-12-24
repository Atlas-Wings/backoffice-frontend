// The whole menu in ONE config: categories → items → sub-items, each with the
// roles that may see it. Later modules (Configuration, Products, Bookings,
// Calendar) only add entries here. Hidden = not usable; the backend still
// refuses (403) whatever the menu shows.
import {
  IconAccount,
  IconActionLog,
  IconBrands,
  IconCategories,
  IconChannels,
  IconConfiguration,
  IconDashboard,
  IconFormSettings,
  IconGeneral,
  IconHelp,
  IconLogout,
  IconSecurity,
  IconSettings,
  IconTrips,
  IconUsers,
  type AppIcon,
} from "@/components/app/icons";
import { IconBookings, IconCalendar, IconLabels, IconProducts, IconVehicleClasses } from "@/components/app/products/icons";
import { IconLegal } from "@/components/app/legal/icons";
import { IconEmailTemplates } from "@/components/app/email-templates/icons";
import { IconIntegrations } from "@/components/app/integrations/icons";
import { IconPromo } from "@/components/app/promo/icons";
import { IconBilling } from "@/components/app/billing/icons";
import type { Role } from "./auth-types";
import { can, canAny, type PagePerm } from "./permissions";

const OFFICE: Role[] = ["OWNER", "MANAGER"];
const OWNER: Role[] = ["OWNER"];
const EVERYONE: Role[] = ["OWNER", "MANAGER", "FLEET"];

export type NavLeaf = {
  id: string;
  label: string;
  href: string;
  icon?: AppIcon;
  roles?: Role[];
  /** Other pages that belong to this entry (e.g. a user's page belongs to "All users"). */
  match?: RegExp[];
  /** Breadcrumb shows only the parent ("Workspace › Users") on this sub-item's own page. */
  isDefault?: boolean;
  /** Permissions: shown only with "<perm>.view" (lib/permissions.ts; a list = any of them); its URL shows "No access" without it. */
  perm?: PagePerm;
  /** One action key instead (e.g. "products.edit"): shown only with it. */
  permKey?: string;
};

export type NavItem = {
  id: string;
  label: string;
  icon: AppIcon;
  roles?: Role[];
  /** A page, an action (log out), or a parent of sub-items. */
  href?: string;
  action?: "logout";
  match?: RegExp[];
  children?: NavLeaf[];
  /** Permissions: shown only with "<perm>.view" (a list = any of them). */
  perm?: PagePerm;
  /** One action key instead (e.g. "products.edit"): shown only with it. */
  permKey?: string;
};

export type NavCategory = {
  id: string;
  label?: string;
  roles?: Role[];
  /** "bottom": pinned to the bottom of the sidebar (help, settings, log out). */
  placement?: "main" | "bottom";
  items: NavItem[];
};

const NAV: NavCategory[] = [
  {
    id: "overview",
    label: "Overview",
    roles: OFFICE,
    items: [{ id: "dashboard", label: "Dashboard", icon: IconDashboard, href: "/dashboard", perm: "dashboard" }],
  },
  {
    id: "trips",
    label: "Trips",
    roles: ["FLEET"],
    items: [{ id: "my-trips", label: "My trips", icon: IconTrips, href: "/trips" }],
  },
  {
    // The daily work (owner), in this order: Calendar, Bookings, Products.
    id: "workspace",
    label: "Workspace",
    roles: OFFICE,
    items: [
      // Owner order: Calendar, Bookings, Billing, Products, Promo codes.
      { id: "calendar", label: "Calendar", icon: IconCalendar, href: "/calendar", perm: "calendar" },
      // New booking, a booking's page and its edit page stay under Bookings.
      { id: "bookings", label: "Bookings", icon: IconBookings, href: "/bookings", match: [/^\/bookings\/[^/]+(\/edit)?$/], perm: "bookings" },
      // Batch 23: the receipts and invoices, one row per booking (bookings.view).
      { id: "billing", label: "Billing", icon: IconBilling, href: "/billing", perm: "bookings" },
      {
        // Module 3 (owner): one item with a chevron. "All products" holds the list, a
        // product's page (/products/new, /products/{id}) and its calendar.
        // Each sub-page shows with its own permission (Categories, Vehicle classes: none by default).
        id: "products",
        label: "Products",
        icon: IconProducts,
        children: [
          {
            id: "products-all",
            label: "All products",
            icon: IconProducts,
            href: "/products",
            isDefault: true,
            perm: "products",
            match: [/^\/products\/(?!categories$|vehicle-classes$|labels$|promo-codes$)[^/]+(\/calendar)?$/, /^\/products\/transfer\/[^/]+$/],
          },
          { id: "products-categories", label: "Categories", icon: IconCategories, href: "/products/categories", perm: "categories" },
          { id: "products-vehicle-classes", label: "Vehicle classes", icon: IconVehicleClasses, href: "/products/vehicle-classes", perm: "vehicle-classes" },
          { id: "products-labels", label: "Labels & destinations", icon: IconLabels, href: "/products/labels", perm: ["labels", "destinations"] },
        ],
      },
      // Batch 17: owner + managers who can edit products (the contract). Its own item
      // right under Products (owner); the page stays at /products/promo-codes.
      { id: "promo-codes", label: "Promo codes", icon: IconPromo, href: "/products/promo-codes", roles: OFFICE, perm: "products", permKey: "products.edit" },
    ],
  },
  {
    // Owner: all. Managers: only the pages the owner gave them (permissions).
    id: "management",
    label: "Management",
    roles: OFFICE,
    items: [
      {
        id: "users",
        label: "Users",
        icon: IconUsers,
        // A plain link (owner): invitations are in the Users table now.
        href: "/users",
        // The invite form, a user's own page and their permissions page.
        match: [/^\/users\/invite$/, /^\/users\/(?!invitations$)[^/]+$/, /^\/users\/[^/]+\/permissions$/],
        perm: "users",
      },
      { id: "action-log", label: "Action log", icon: IconActionLog, href: "/action-log", perm: "action-log" },
      {
        // Module 2: ONE item with a chevron, like Settings (owner). Each sub-page
        // with its permission. Closed by default. Breadcrumbs:
        // "Management › Configuration › Brands".
        id: "configuration",
        label: "Configuration",
        icon: IconConfiguration,
        children: [
          { id: "config-brands", label: "Brands", icon: IconBrands, href: "/configuration/brands", perm: "brands" },
          { id: "config-channels", label: "Channels", icon: IconChannels, href: "/configuration/channels", perm: "channels" },
          // Legal pages (design/legal-pages): the list, a new page and a page's editor.
          { id: "config-legal", label: "Legal pages", icon: IconLegal, href: "/configuration/legal-pages", perm: "legal", match: [/^\/configuration\/legal-pages\/[^/]+$/] },
          { id: "config-form-settings", label: "Form settings", icon: IconFormSettings, href: "/configuration/form-settings", perm: "form-settings" },
          // Email templates (batch 22): every email the system sends. The owner only (like Integrations).
          { id: "config-email-templates", label: "Email templates", icon: IconEmailTemplates, href: "/configuration/email-templates", roles: OWNER, match: [/^\/configuration\/email-templates\/[^/]+$/] },
        ],
      },
    ],
  },
  {
    id: "bottom",
    placement: "bottom",
    roles: EVERYONE,
    items: [
      { id: "help", label: "Help", icon: IconHelp, href: "/help" },
      {
        id: "settings",
        label: "Settings",
        icon: IconSettings,
        children: [
          // General first: the theme now, more preferences later (owner).
          // General: the owner only (permissions LOGIC). Account and Security: everyone.
          { id: "settings-general", label: "General", href: "/settings/general", icon: IconGeneral, roles: OWNER },
          { id: "settings-account", label: "Account", href: "/settings/account", icon: IconAccount },
          { id: "settings-security", label: "Security", href: "/settings/security", icon: IconSecurity },
          // Integrations (batch 14): the outside services' keys. The owner only.
          { id: "settings-integrations", label: "Integrations", href: "/settings/integrations", icon: IconIntegrations, roles: OWNER },
        ],
      },
      { id: "logout", label: "Log out", icon: IconLogout, action: "logout" },
    ],
  },
];

const allowed = (roles: Role[] | undefined, role: string) => !roles || roles.includes(role as Role);

/**
 * The menu one user sees: their role, and (with `permissions`) only the pages they
 * can view. Empty parents and empty categories never show. Left out: the whole
 * role menu (breadcrumbs, "where is this page").
 */
export function navFor(role: string, permissions?: string[] | null): NavCategory[] {
  const shown = (entry: { roles?: Role[]; perm?: PagePerm; permKey?: string }) =>
    allowed(entry.roles, role) &&
    (permissions === undefined || ((!entry.perm || canAny({ role, permissions }, entry.perm)) && (!entry.permKey || can({ role, permissions }, entry.permKey))));
  return NAV.filter((category) => allowed(category.roles, role))
    .map((category) => ({
      ...category,
      items: category.items
        .filter(shown)
        .map((item) => (item.children ? { ...item, children: item.children.filter(shown) } : item))
        .filter((item) => !item.children || item.children.length > 0),
    }))
    .filter((category) => category.items.length > 0);
}

function matches(pathname: string, entry: { href?: string; match?: RegExp[] }): boolean {
  if (entry.href === pathname) return true;
  return Boolean(entry.match?.some((re) => re.test(pathname)));
}

export type ActivePlace = { category: NavCategory; item: NavItem; leaf?: NavLeaf } | null;

/** Where this page sits in the menu (exact page first, then "belongs to" pages). */
export function activePlace(pathname: string, role: string): ActivePlace {
  const menu = navFor(role);
  for (const exact of [true, false]) {
    for (const category of menu) {
      for (const item of category.items) {
        for (const leaf of item.children ?? []) {
          if (exact ? leaf.href === pathname : matches(pathname, leaf)) return { category, item, leaf };
        }
        if (!item.children && (exact ? item.href === pathname : matches(pathname, item))) return { category, item };
      }
    }
  }
  return null;
}

/** Pages that are not menu entries themselves, for breadcrumbs. */
function extraCrumb(pathname: string): string | null {
  if (pathname === "/users/invite") return "Invite";
  if (pathname === "/products/new") return "New product";
  if (pathname === "/products/new-transfer") return "New transfer";
  if (/^\/products\/transfer\/[^/]+$/.test(pathname)) return "Transfer";
  if (pathname === "/bookings/new") return "New booking";
  if (pathname === "/bookings/unfinished") return "Unfinished bookings";
  if (pathname === "/configuration/legal-pages/new") return "New legal page";
  if (/^\/configuration\/legal-pages\/[^/]+$/.test(pathname)) return "Legal page";
  if (/^\/configuration\/email-templates\/[^/]+$/.test(pathname)) return "Email template";
  if (/^\/bookings\/[^/]+\/edit$/.test(pathname)) return "Edit";
  if (/^\/bookings\/[^/]+$/.test(pathname)) return "Booking";
  if (/^\/products\/[^/]+\/calendar$/.test(pathname)) return "Calendar";
  if (/^\/products\/(?!categories$|vehicle-classes$|labels$|promo-codes$)[^/]+$/.test(pathname)) return "Product";
  if (/^\/users\/[^/]+\/permissions$/.test(pathname)) return "Permissions";
  if (/^\/users\/(?!invitations$)[^/]+$/.test(pathname)) return "User";
  return null;
}

export type Crumb = { label: string; href?: string };

/**
 * "Workspace › Users › User" or "Settings › General" (links where they lead somewhere).
 * `tail`: the page's own last crumbs (e.g. a product's name), in place of the fixed word.
 */
export function breadcrumbs(pathname: string, role: string, tail?: Crumb[] | null): Crumb[] {
  const place = activePlace(pathname, role);
  if (!place) return [{ label: extraCrumb(pathname) ?? "Page" }];
  const crumbs: Crumb[] = [];
  if (place.category.label) crumbs.push({ label: place.category.label });
  if (place.leaf) {
    crumbs.push({ label: place.item.label, href: place.item.children?.[0]?.href });
    if (!place.leaf.isDefault) crumbs.push({ label: place.leaf.label, href: place.leaf.href });
  } else {
    crumbs.push({ label: place.item.label, href: place.item.href });
  }
  const extra = extraCrumb(pathname);
  if (tail?.length) crumbs.push(...tail);
  else if (extra) crumbs.push({ label: extra });
  // The last crumb is the current page: no link.
  crumbs[crumbs.length - 1] = { label: crumbs[crumbs.length - 1].label };
  return crumbs;
}

/** Cookie with the one sub-list the user left open (its id, or "none"). */
export const NAV_OPEN_COOKIE = "aw_nav_open";
export const NAV_NONE = "none";
