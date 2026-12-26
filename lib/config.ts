// Module 2 · Configuration (design/configuration/SPEC.md): categories, brands,
// channels. Owner only: the backend answers 403 to everyone else.
// API: /api/config/** (backoffice-backend becbdc4). Every path and field name is here.

// ---------------- categories ----------------
/** CFG-07 (to confirm): free text on the server; these are the 3 forms we offer. */
export const BOOKING_FORMS = [
  { value: "transfer", label: "Transfer form", line: "From A to B: pickup, drop-off, flight number." },
  { value: "circuit", label: "Circuit form", line: "Several days: start date, number of days, hotels." },
  { value: "day-trip", label: "Day trip form", line: "One day: date, pickup place, number of people." },
] as const;
export type BookingForm = (typeof BOOKING_FORMS)[number]["value"];
export const formLabel = (key?: string | null) => BOOKING_FORMS.find((x) => x.value === key)?.label ?? (key || "—");

type By = { id?: string; displayName?: string | null } | null;

/**
 * A category, or a sub-category (parentId set; one level only). The list
 * answer is the top-level categories in order, each with its children.
 * visible = shown on the booking forms: its own switch AND its parent's.
 */
export type Category = {
  id: string;
  parentId?: string | null;
  name: string;
  description?: string | null;
  displayOrder: number;
  active: boolean;
  visible?: boolean;
  /** Own form; batch-9: null on a sub-category = "Same as main category". */
  bookingFormKey?: string | null;
  /** batch-9: own key ?? the parent's (from the server). */
  effectiveBookingFormKey?: string | null;
  children?: Category[];
  /** 0 until Module 3. */
  productCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: By;
};

// ---------------- brands ----------------
export type Brand = {
  id: string;
  /** The Brand ID: "brand_" + 8 letters/digits, made by the server. It never changes. */
  publicId: string;
  name: string;
  /** "https://host". */
  websiteUrl: string;
  /**
   * Always set: "/api/config/brands/{id}/logo?v=…". The server fetches the website's logo live (only
   * uploads are stored); ?v= changes after Fetch again, a new website or upload. 404 = no logo.
   */
  logoUrl?: string | null;
  /** Where the logo comes from: an upload wins over the website. */
  logoSource?: "upload" | "website";
  active: boolean;
  /** 0 until Module 4. */
  requestCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: By;
};
/** "https://www.site.com" → "www.site.com". */
export const siteOf = (b: Pick<Brand, "websiteUrl">) => b.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
/** Logo upload: PNG, JPEG, WebP, ICO or SVG, 512 KB at most (checked again by the server). */
export const LOGO_MAX_BYTES = 512 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/x-icon", "image/vnd.microsoft.icon", "image/svg+xml"];
/**
 * Read a website before saving (the sheet): its logo and name (POST {websiteUrl}; 404 logo_not_found,
 * 502 website_unreachable, 400 invalid_website / website_not_allowed). Nothing is saved: after the
 * save the server shows the website's logo live, unless the brand has an upload.
 */
export const LOGO_PREVIEW_PATH = "/config/brands/logo-preview";
export type LogoPreview = { contentType?: string; bytes?: number; dataUrl: string; sourceUrl?: string | null; detectedName?: string | null };

// ---------------- channels ----------------
export type Channel = {
  id: string;
  name: string;
  /** a-z, 0-9 and -, 24 at most. Used in tracking links. */
  code: string;
  active: boolean;
  /** Direct and SEO: locked. */
  builtIn: boolean;
  requestCount30d: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: By;
};
export const CHANNEL_CODE = /^[a-z0-9-]{1,24}$/;
/** "My Channel 2" → "my-channel-2". */
export const codeFromName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);

/** GET /config/channels/stats: every channel, with totals and a zero-filled series. */
// Backend d60f7ec (design/channels/visits-contract.md): visits from the brand websites, requests = sent from
// both forms, bookings (new) = those requests that became a booking (confirmed, assigned or done).
// `bookings` may be missing until that server is live: read it as 0.
export type StatPoint = { start: string; visits: number; requests: number; bookings?: number };
export type ChannelLine = { channelId: string; visits: number; requests: number; bookings?: number; series: StatPoint[] };
/** Bookings ÷ visits as "2.1%"; "–" when there are no visits, or fewer visits than bookings (older days have no visits yet). */
export function bookedRate(visits: number, bookings: number): string {
  if (!(visits > 0) || bookings > visits) return "–";
  return `${((bookings / visits) * 100).toFixed(1)}%`;
}
export type ChannelStats = { from: string; to: string; bucket: "day" | "week"; channels: ChannelLine[] };

/** GET /config/brands/stats?year=: requests per quarter for each brand (all 0 until Module 4). */
export type BrandQuarter = { start: string; quarter: number; requests: number };
export type BrandStatsLine = { brandId: string; requests: number; series: BrandQuarter[] };
export type BrandStats = { year: number; from?: string; to?: string; bucket?: "quarter"; brands: BrandStatsLine[] };
export const brandStatsPath = (year: number) => `/config/brands/stats?year=${year}`;

/** GET /config/tracking-link: the channel's link for one brand (the website home page). Nothing is saved. */
export type TrackingLink = { url: string };
/** How long the website remembers the channel (SPEC §6, CFG-15). */
export const CHANNEL_MEMORY_DAYS = 30;

// ---------------- paths ----------------
export const CONFIG_PATHS = {
  categories: "/config/categories",
  brands: "/config/brands",
  channels: "/config/channels",
} as const;
export type ConfigKind = keyof typeof CONFIG_PATHS;
export const itemPath = (kind: ConfigKind, id: string) => `${CONFIG_PATHS[kind]}/${encodeURIComponent(id)}`;
/** POST …/{id}/activate or …/{id}/deactivate. */
export const activePath = (kind: ConfigKind, id: string, on: boolean) => `${itemPath(kind, id)}/${on ? "activate" : "deactivate"}`;
/** PUT {ids: [every category, first one first]}. */
export const CATEGORY_ORDER_PATH = `${CONFIG_PATHS.categories}/order`;
export const categoryParentPath = (id: string) => `${CONFIG_PATHS.categories}/${encodeURIComponent(id)}/parent`;
/** PUT {parentId (null = top level), index (0 = first; left out = last)}: the item and everything inside it move. */
export const categoryMovePath = (id: string) => `${CONFIG_PATHS.categories}/${encodeURIComponent(id)}/move`;
export const logoPath = (id: string) => `${itemPath("brands", id)}/logo`;
/** POST: read the website again and save the new logo (and the name, if it was only the domain) at once. */
export const brandRefetchPath = (id: string) => `${itemPath("brands", id)}/refetch`;
export const statsPath = (from: string, to: string) => `${CONFIG_PATHS.channels}/stats?from=${from}&to=${to}`;
export const trackingLinkPath = (brandId: string, channelId: string) => `/config/tracking-link?${new URLSearchParams({ brandId, channelId })}`;

/** The action log, filtered on this item. */
export const actionLogUrl = (id: string) => `/action-log?target=${encodeURIComponent(id)}`;

/** The list endpoints answer a plain array (or a page). */
export function toList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const d = data as { items?: T[]; content?: T[] } | null;
  return d?.items ?? d?.content ?? [];
}

// ---------------- brand tile ----------------
export function brandInitials(name: string): string {
  return name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
}
const TILE_COLOURS = ["#18181b", "#c2410c", "#b45309", "#0f766e", "#4f46e5", "#be123c", "#0369a1", "#15803d"];
/** A steady colour per brand (from its id). */
export function brandColour(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TILE_COLOURS[h % TILE_COLOURS.length];
}

// ---------------- date ranges (Channels, SPEC §6a) ----------------
export type RangeKey = "7d" | "30d" | "tq" | "lq" | "ty" | "custom";
export type DateRange = { key: RangeKey; from: string; to: string };
export const RANGE_PRESETS: { key: Exclude<RangeKey, "custom">; label: string }[] = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "tq", label: "This quarter" },
  { key: "lq", label: "Last quarter" },
  { key: "ty", label: "This year" },
];
export const DEFAULT_RANGE = "30d" as const;
/** The server's limit, both days included. Up to 90 days: one point per day. */
export const RANGE_MAX_DAYS = 366;
export const DAILY_MAX_DAYS = 90;
const ZONE = "Africa/Casablanca";
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });
/** Today in Casablanca, "YYYY-MM-DD". */
export const todayKey = (now = new Date()) => dayKey.format(now);
const toDate = (k: string) => new Date(`${k}T00:00:00Z`);
const toKey = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (k: string, n: number) => toKey(new Date(toDate(k).getTime() + n * 86_400_000));
export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1;
export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toDate(v).getTime()) && toKey(toDate(v)) === v;

function quarter(k: string, back: number) {
  const d = toDate(k);
  let q = Math.floor(d.getUTCMonth() / 3) - back;
  let y = d.getUTCFullYear();
  if (q < 0) {
    q += 4;
    y -= 1;
  }
  const from = toKey(new Date(Date.UTC(y, q * 3, 1)));
  const to = toKey(new Date(Date.UTC(y, q * 3 + 3, 0)));
  return { from, to };
}

/** A preset's days (never in the future). */
export function presetRange(key: Exclude<RangeKey, "custom">, today = todayKey()): DateRange {
  if (key === "7d") return { key, from: addDays(today, -6), to: today };
  if (key === "30d") return { key, from: addDays(today, -29), to: today };
  if (key === "tq") return { key, from: quarter(today, 0).from, to: today };
  if (key === "lq") return { key, ...quarter(today, 1) };
  return { key, from: `${today.slice(0, 4)}-01-01`, to: today };
}
/** The months a quarter preset covers ("Oct – Dec 2026"). */
export function presetMonths(key: "tq" | "lq" | "ty", today = todayKey()): string {
  const m = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
  const r = key === "ty" ? { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` } : quarter(today, key === "tq" ? 0 : 1);
  return `${m.format(toDate(r.from))} – ${m.format(toDate(r.to))} ${r.to.slice(0, 4)}`;
}
/** Why a custom range is not allowed, or null. */
export function rangeProblem(from: string, to: string, today = todayKey()): string | null {
  if (!isDay(from) || !isDay(to)) return "Pick a start and an end day.";
  if (to < from) return "The end day is before the start day.";
  if (to > today) return "Future days have no visits yet.";
  if (daysBetween(from, to) > RANGE_MAX_DAYS) return `Pick ${RANGE_MAX_DAYS} days at most.`;
  return null;
}
/** ?range=7d|30d|tq|lq|ty or ?from=&to= → the range (bad values → the default). */
export function readRange(params: Record<string, string | string[] | undefined>, today = todayKey()): DateRange {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const from = one(params.from);
  const to = one(params.to);
  if (from && to && !rangeProblem(from, to, today)) return { key: "custom", from, to };
  const key = one(params.range) as RangeKey;
  return presetRange(RANGE_PRESETS.some((p) => p.key === key) ? (key as Exclude<RangeKey, "custom">) : DEFAULT_RANGE, today);
}
/** The URL part for a range (the default is left out). */
export function rangeQuery(r: DateRange): string {
  if (r.key === "custom") return `from=${r.from}&to=${r.to}`;
  return r.key === DEFAULT_RANGE ? "" : `range=${r.key}`;
}
const shortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const shortDay = (k: string) => shortFmt.format(toDate(k));
export const longDay = (k: string) => longFmt.format(toDate(k));
/** "Last 30 days", or "1 Oct – 15 Nov 2026" for a custom range. */
export function rangeLabel(r: DateRange): string {
  return RANGE_PRESETS.find((p) => p.key === r.key)?.label ?? `${r.from.slice(0, 4) === r.to.slice(0, 4) ? shortDay(r.from) : longDay(r.from)} – ${longDay(r.to)}`;
}
export const toDay = toDate;
