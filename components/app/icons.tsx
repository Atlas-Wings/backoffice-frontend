"use client";

// App icons: Iconsax only (owner: always Bulk). `strong` = Bold (one flat shape); the
// sidebar's active item does NOT use it: it stays Bulk, in the accent colour (two shades).
// Every export keeps its name, so pages never change. Colour = the text
// colour, size = the parent's [&_svg]:size-… or a size-… class. The shadcn
// parts in components/ui keep Lucide inside.
import { useId, type ComponentType } from "react";
import * as Isx from "iconsax-react";
import { cn } from "@/lib/utils";

export type AppIconProps = {
  className?: string;
  /** Stronger look (filled), e.g. the active menu item. */
  strong?: boolean;
  /** Only for icons that stand alone (no text next to them). */
  "aria-label"?: string;
};
export type AppIcon = ComponentType<AppIconProps>;

type A11y = { className?: string; role?: string; "aria-label"?: string; "aria-hidden"?: boolean };
type IconsaxIcon = ComponentType<A11y & { variant?: "Bulk" | "Bold" | "Linear"; color?: string; size?: number | string }>;
type IconDef = { icon: IconsaxIcon; fixed?: "linear" };

/** Log out: a straight door (soft) and a full arrow, cut 1.25px apart. */
function DrawnLogout({ className, role, "aria-label": label, "aria-hidden": hidden }: A11y) {
  const gap = `aw-logout-gap-${useId().replace(/:/g, "")}`;
  const arrow =
    "M7.4 10.6h7.35V7.45c0-.67.8-1 1.28-.54l5.1 4.55c.31.29.31.79 0 1.08l-5.1 4.55c-.48.46-1.28.13-1.28-.54V13.4H7.4a1.4 1.4 0 0 1 0-2.8Z";
  return (
    // Optical centring: the door pulls the eye left (weight centre x 11.44 of 24), so the drawing sits 0.55 to the right.
    <svg viewBox="-0.55 0 24 24" width={24} height={24} fill="currentColor" role={role} aria-label={label} aria-hidden={hidden} className={className}>
      <mask id={gap} maskUnits="userSpaceOnUse" x="-1" y="0" width="26" height="24">
        <rect width="24" height="24" fill="white" />
        <path d={arrow} fill="black" stroke="black" strokeWidth="2.5" strokeLinejoin="round" />
      </mask>
      <rect opacity={0.4} x="2.75" y="2.75" width="12" height="18.5" rx="3" mask={`url(#${gap})`} />
      <path d={arrow} />
    </svg>
  );
}

const ICONS = {
  Dashboard: { icon: Isx.Element3 },
  General: { icon: Isx.Setting3 },
  Users: { icon: Isx.Profile2User },
  ActionLog: { icon: Isx.DocumentText },
  Trips: { icon: Isx.Car },
  Help: { icon: Isx.MessageQuestion },
  Settings: { icon: Isx.Setting2 },
  // Configuration (Owner): design/configuration/SPEC.md §1.
  Configuration: { icon: Isx.Layer },
  Categories: { icon: Isx.Category2 },
  Brands: { icon: Isx.Global },
  Channels: { icon: Isx.Hierarchy },
  FormSettings: { icon: Isx.ClipboardText },
  Account: { icon: Isx.Profile },
  Security: { icon: Isx.ShieldTick },
  Logout: { icon: DrawnLogout },
  Sidebar: { icon: Isx.SidebarLeft, fixed: "linear" },
  ChevronRight: { icon: Isx.ArrowRight2 },
  ChevronLeft: { icon: Isx.ArrowLeft2 },
  ChevronDown: { icon: Isx.ArrowDown2 },
  ArrowRight: { icon: Isx.ArrowRight, fixed: "linear" },
  Search: { icon: Isx.SearchNormal1 },
  UserAdd: { icon: Isx.UserAdd },
  Filter: { icon: Isx.Setting4 },
  Mail: { icon: Isx.Sms },
  Key: { icon: Isx.Key },
  Devices: { icon: Isx.Devices },
  ShieldOff: { icon: Isx.ShieldSlash },
  AccessDenied: { icon: Isx.ShieldCross },
  LoadError: { icon: Isx.CloudCross },
  Empty: { icon: Isx.Archive },
  Info: { icon: Isx.InfoCircle },
  Danger: { icon: Isx.Danger },
  Success: { icon: Isx.TickCircle },
  Eye: { icon: Isx.Eye },
  EyeOff: { icon: Isx.EyeSlash },
  Copy: { icon: Isx.Copy },
  Download: { icon: Isx.DocumentDownload },
  Sun: { icon: Isx.Sun1 },
  Moon: { icon: Isx.Moon },
  Monitor: { icon: Isx.Monitor },
  // Full-screen error pages and "Coming soon" (design/error-pages, design/coming-soon).
  NotFound: { icon: Isx.Signpost },
  NoAccess: { icon: Isx.Lock1 },
  Offline: { icon: Isx.WifiSquare },
  Maintenance: { icon: Isx.LampOn },
  Timer: { icon: Isx.Timer },
  Blocked: { icon: Isx.Forbidden2 },
  ComingSoon: { icon: Isx.BoxTime },
  Refresh: { icon: Isx.Refresh },
  Home: { icon: Isx.Home2 },
  Login: { icon: Isx.LoginCurve },
  // Products › Labels & destinations, Destinations tab (batch-5 §4): the permissions matrix row.
  Destinations: { icon: Isx.Location },
} satisfies Record<string, IconDef>;

export type IconId = keyof typeof ICONS;

function make(id: IconId): AppIcon {
  function AwIcon({ className, strong, "aria-label": label }: AppIconProps) {
    const def: IconDef = ICONS[id];
    const C = def.icon;
    return (
      <C
        className={cn("shrink-0", className)}
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        size={24}
        variant={def.fixed ? "Linear" : strong ? "Bold" : "Bulk"}
        color="currentColor"
      />
    );
  }
  AwIcon.displayName = `Icon${id}`;
  return AwIcon;
}

/** The logo (user card): MainComponent Bold. */
export function IconBrand({ className, "aria-label": label }: AppIconProps) {
  return (
    <Isx.MainComponent
      variant="Bold"
      color="currentColor"
      size={24}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("shrink-0", className)}
    />
  );
}

// Menu
export const IconDashboard = make("Dashboard");
export const IconGeneral = make("General");
export const IconUsers = make("Users");
export const IconActionLog = make("ActionLog");
export const IconDestinations = make("Destinations");
export const IconTrips = make("Trips");
export const IconHelp = make("Help");
export const IconSettings = make("Settings");
export const IconConfiguration = make("Configuration");
export const IconCategories = make("Categories");
export const IconBrands = make("Brands");
export const IconChannels = make("Channels");
export const IconFormSettings = make("FormSettings");
export const IconLogout = make("Logout");
export const IconAccount = make("Account");
export const IconSecurity = make("Security");
export const IconSidebar = make("Sidebar");
// Arrows
export const IconChevronRight = make("ChevronRight");
export const IconChevronLeft = make("ChevronLeft");
export const IconChevronDown = make("ChevronDown");
export const IconArrowRight = make("ArrowRight");
// Actions and states
export const IconSearch = make("Search");
export const IconUserAdd = make("UserAdd");
export const IconFilter = make("Filter");
export const IconMail = make("Mail");
export const IconKey = make("Key");
export const IconDevices = make("Devices");
export const IconShieldOff = make("ShieldOff");
export const IconAccessDenied = make("AccessDenied");
export const IconLoadError = make("LoadError");
export const IconEmpty = make("Empty");
export const IconInfo = make("Info");
export const IconDanger = make("Danger");
export const IconSuccess = make("Success");
export const IconEye = make("Eye");
export const IconEyeOff = make("EyeOff");
export const IconCopy = make("Copy");
export const IconDownload = make("Download");
// Theme
export const IconSun = make("Sun");
export const IconMoon = make("Moon");
export const IconMonitor = make("Monitor");

// Error pages / Coming soon
export const IconNotFound = make("NotFound");
export const IconNoAccess = make("NoAccess");
export const IconOffline = make("Offline");
export const IconMaintenance = make("Maintenance");
export const IconBlocked = make("Blocked");
export const IconTimer = make("Timer");
export const IconComingSoon = make("ComingSoon");
export const IconRefresh = make("Refresh");
export const IconHome = make("Home");
export const IconLogin = make("Login");
