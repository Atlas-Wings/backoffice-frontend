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
import { IconBookings, IconCalendar, IconProducts, IconVehicleClasses } from "@/components/app/products/icons";
import type { Role } from "./auth-types";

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
    items: [{ id: "dashboard", label: "Dashboard", icon: IconDashboard, href: "/dashboard" }],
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
      // Owner order: Calendar, Bookings, Products.
      { id: "calendar", label: "Calendar", icon: IconCalendar, href: "/calendar" },
      // New booking, a booking's page and its edit page stay under Bookings.
      { id: "bookings", label: "Bookings", icon: IconBookings, href: "/bookings", match: [/^\/bookings\/[^/]+(\/edit)?$/] },
      {
        // Module 3 (owner): one item with a chevron. "All products" holds the list, a
        // product's page (/products/new, /products/{id}) and its calendar.
        // Categories and Vehicle classes: Owner only for now (Managers: owner deciding).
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
            match: [/^\/products\/(?!categories$|vehicle-classes$)[^/]+(\/calendar)?$/],
          },
          { id: "products-categories", label: "Categories", icon: IconCategories, href: "/products/categories", roles: OWNER },
          { id: "products-vehicle-classes", label: "Vehicle classes", icon: IconVehicleClasses, href: "/products/vehicle-classes", roles: OWNER },
        ],
      },
    ],
  },
  {
    // The Owner only (owner decision): Managers and Fleet never see Users,
    // Action log or Configuration. The pages guard themselves too (Frontend 3).
    id: "management",
    label: "Management",
    roles: OWNER,
    items: [
      {
        id: "users",
        label: "Users",
        icon: IconUsers,
        // A plain link (owner): invitations are in the Users table now.
        href: "/users",
        // The invite form and a user's own page.
        match: [/^\/users\/invite$/, /^\/users\/(?!invitations$)[^/]+$/],
      },
      { id: "action-log", label: "Action log", icon: IconActionLog, href: "/action-log" },
      {
        // Module 2: ONE item with a chevron, like Settings (owner). The Owner
        // only; Managers never see it. Closed by default. Breadcrumbs:
        // "Management › Configuration › Brands".
        id: "configuration",
        label: "Configuration",
        icon: IconConfiguration,
        roles: OWNER,
        children: [
          { id: "config-brands", label: "Brands", icon: IconBrands, href: "/configuration/brands" },
          { id: "config-channels", label: "Channels", icon: IconChannels, href: "/configuration/channels" },
          { id: "config-form-settings", label: "Form settings", icon: IconFormSettings, href: "/configuration/form-settings" },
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
          { id: "settings-general", label: "General", href: "/settings/general", icon: IconGeneral },
          { id: "settings-account", label: "Account", href: "/settings/account", icon: IconAccount },
          { id: "settings-security", label: "Security", href: "/settings/security", icon: IconSecurity },
        ],
      },
      { id: "logout", label: "Log out", icon: IconLogout, action: "logout" },
    ],
  },
];

const allowed = (roles: Role[] | undefined, role: string) => !roles || roles.includes(role as Role);

/** The menu one role sees. Empty parents and empty categories never show. */
export function navFor(role: string): NavCategory[] {
  return NAV.filter((category) => allowed(category.roles, role))
    .map((category) => ({
      ...category,
      items: category.items
        .filter((item) => allowed(item.roles, role))
        .map((item) => (item.children ? { ...item, children: item.children.filter((c) => allowed(c.roles, role)) } : item))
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
  if (pathname === "/bookings/new") return "New booking";
  if (/^\/bookings\/[^/]+\/edit$/.test(pathname)) return "Edit";
  if (/^\/bookings\/[^/]+$/.test(pathname)) return "Booking";
  if (/^\/products\/[^/]+\/calendar$/.test(pathname)) return "Calendar";
  if (/^\/products\/(?!categories$|vehicle-classes$)[^/]+$/.test(pathname)) return "Product";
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
