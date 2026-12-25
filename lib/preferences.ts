// Appearance preferences (Settings › General), saved to the account:
// GET / PUT /api/me/preferences (backend AppearancePreferences.java). The first
// value of each list is the default. A copy lives in the `aw_prefs` cookie so
// the <head> script can paint the right look before React (no flash).
// design/general/SPEC.md, SPEC-templates.md, SPEC-v3.md.

export const PREF_CHOICES = {
  theme: ["system", "light", "dark"],
  template: [
    "atlas",
    "claude",
    "supabase",
    "modern-minimal",
    "ocean-breeze",
    "sage-garden",
  ],
  shape: ["rounded", "soft", "medium", "smooth", "pill"],
  sidebar: ["inset", "flush", "floating", "lined"],
  font: [
    "geist",
    "dm-sans",
    "manrope",
    "poppins",
    "montserrat",
    "outfit",
    "figtree",
    "space-grotesk",
  ],
  textSize: ["md", "sm", "lg"],
  density: ["comfortable", "compact"],
} as const;

/** Old values that were renamed: a saved "sharp" shape is now "soft". */
const RENAMED: Partial<Record<PrefKey, Record<string, string>>> = { shape: { sharp: "soft" } };

/** The server's field set: 3 = templates, more choices, no icon choice, marker off by default;
 * 4 = menu on hover, sticky table headers, tooltips. */
export const PREF_VERSION = 4;

type Choices = typeof PREF_CHOICES;
export type PrefKey = keyof Choices;

/**
 * The menu items that can show a counter, in menu order. The ids are the menu
 * item ids (lib/nav.ts) and the keys of navCountModules (backend allow-list).
 */
export const NAV_COUNT_MODULES = [
  { id: "bookings", label: "Bookings", help: "New bookings." },
  { id: "action-log", label: "Action log", help: "Entries since you last opened it." },
] as const;
export type NavCountModule = (typeof NAV_COUNT_MODULES)[number]["id"];

function allNavCounts(on: boolean): Record<NavCountModule, boolean> {
  return Object.fromEntries(NAV_COUNT_MODULES.map((m) => [m.id, on])) as Record<NavCountModule, boolean>;
}

/** Saved per-item switches → one boolean per known item (missing or not a boolean = on). */
export function normalizeNavCountModules(value: unknown): Record<NavCountModule, boolean> {
  const source = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(NAV_COUNT_MODULES.map((m) => [m.id, source[m.id] !== false])) as Record<NavCountModule, boolean>;
}

/**
 * "Show counters in the sidebar" is an "all" switch over the items (owner):
 * what each item's switch shows = its own value, and every item is off while
 * showNavCounts is off (older saves). The master shows on (all on), mixed or off.
 */
export function navCountsShown(prefs: Preferences): Record<NavCountModule, boolean> {
  return prefs.showNavCounts ? prefs.navCountModules : allNavCounts(false);
}
export function navCountsState(prefs: Preferences): "on" | "mixed" | "off" {
  const on = Object.values(navCountsShown(prefs)).filter(Boolean).length;
  return on === 0 ? "off" : on === NAV_COUNT_MODULES.length ? "on" : "mixed";
}
/** The master: on = every item on; off = every item off (no counters). */
export const allNavCountsPatch = (on: boolean): Pick<Preferences, "showNavCounts" | "navCountModules"> => ({ showNavCounts: on, navCountModules: allNavCounts(on) });
/** One item's switch; the master stays on while at least one item is on. */
export function oneNavCountPatch(prefs: Preferences, id: NavCountModule, on: boolean): Pick<Preferences, "showNavCounts" | "navCountModules"> {
  const navCountModules = { ...navCountsShown(prefs), [id]: on };
  return { showNavCounts: Object.values(navCountModules).some(Boolean), navCountModules };
}

/** Does this menu item show its counter? (The master switch, then the item's own.) */
export const showsNavCount = (prefs: Preferences, id: string) =>
  prefs.showNavCounts && (prefs.navCountModules as Record<string, boolean>)[id] !== false;
/** "auto" = the template's own colour; else a custom colour "#rrggbb" (lower case). */
export type Accent = "auto" | `#${string}`;
export type Preferences = {
  version: number;
  reduceMotion: boolean;
  /** A thin line on the left of the open page in the menu (off by default). */
  activeMarker: boolean;
  /** A folded menu opens while the mouse is on it (off by default). */
  menuOpenOnHover: boolean;
  /** Menu groups with sub-pages open while the mouse is on them (off by default). */
  subMenuOpenOnHover: boolean;
  /** Product page in tabs: one section at a time, the section menu switches them (off by default). */
  productTabs: boolean;
  /** Product options: opening one closes the others, closing one opens the next (on by default). */
  optionsAccordion: boolean;
  /** Table column titles stay on top while the table scrolls (on by default). */
  stickyHeaders: boolean;
  /** Small hints on icons and buttons (on by default). */
  showTooltips: boolean;
  /** Counters next to menu items, e.g. "+1" on Action log (on by default). */
  showNavCounts: boolean;
  /** Per menu item: show its counter (Show counters must be on too). Missing = on. */
  navCountModules: Record<NavCountModule, boolean>;
  accent: Accent;
  /** The owner's saved custom colours ("#rrggbb", newest last, at most 8); the circles in Settings › General. */
  customAccents: `#${string}`[];
} & { [K in PrefKey]: Choices[K][number] };

export const DEFAULT_PREFS: Preferences = {
  version: PREF_VERSION,
  theme: "system",
  template: "atlas",
  accent: "auto",
  customAccents: [],
  shape: "rounded",
  sidebar: "inset",
  font: "geist",
  textSize: "md",
  density: "comfortable",
  reduceMotion: false,
  activeMarker: false,
  menuOpenOnHover: false,
  subMenuOpenOnHover: false,
  productTabs: false,
  optionsAccordion: true,
  stickyHeaders: true,
  showTooltips: true,
  showNavCounts: true,
  navCountModules: allNavCounts(true),
};

/** Cookie mirror read by the <head> script (not HttpOnly on purpose). */
export const PREFS_COOKIE = "aw_prefs";
/** Other tabs of this browser apply a change at once. */
export const PREFS_CHANNEL = "aw_prefs";
/** Legacy per-browser theme (before preferences were saved to the account). */
export const LEGACY_THEME_KEY = "aw_theme";

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * A typed colour → "#rrggbb" (lower case), or null when it is not a hex code.
 * 3 or 6 hex digits; the "#" may be left out ("b4461f", "#B44" → "#bb4444").
 */
export function parseHex(input: string): `#${string}` | null {
  const m = HEX.exec(input.trim());
  if (!m) return null;
  const d = m[1].toLowerCase();
  return `#${d.length === 3 ? d.replace(/./g, (c) => c + c) : d}`;
}

/** At most this many saved custom colours (backend: customAccents, max 8). */
export const MAX_CUSTOM_ACCENTS = 8;

/** Saved colours → valid "#rrggbb" codes, no doubles, at most 8. */
export function normalizeCustomAccents(value: unknown): `#${string}`[] {
  if (!Array.isArray(value)) return [];
  const out: `#${string}`[] = [];
  for (const v of value) {
    const hex = typeof v === "string" ? parseHex(v) : null;
    if (hex && !out.includes(hex)) out.push(hex);
    if (out.length === MAX_CUSTOM_ACCENTS) break;
  }
  return out;
}

/** Saved accent → "auto" or "#rrggbb". The old preset names ("blue", "teal"…) become "auto". */
export function normalizeAccent(value: unknown): Accent {
  return (typeof value === "string" && parseHex(value)) || "auto";
}

/** Any input → a valid object: unknown or missing values become the default. */
export function normalizePrefs(raw: unknown): Preferences {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {
    version: PREF_VERSION,
    reduceMotion: source.reduceMotion === true,
    activeMarker: source.activeMarker === true,
    // A missing field is the default: two of these are on by default.
    menuOpenOnHover: source.menuOpenOnHover === true,
    subMenuOpenOnHover: source.subMenuOpenOnHover === true,
    productTabs: source.productTabs === true,
    optionsAccordion: source.optionsAccordion !== false,
    stickyHeaders: source.stickyHeaders !== false,
    showTooltips: source.showTooltips !== false,
    showNavCounts: source.showNavCounts !== false,
    navCountModules: normalizeNavCountModules(source.navCountModules),
    accent: normalizeAccent(source.accent),
    customAccents: normalizeCustomAccents(source.customAccents),
  };
  // A custom accent saved before the list existed is one of the saved colours too
  // (so the page's circles and the saved state agree: no false "not saved").
  const accent = out.accent as Accent;
  const list = out.customAccents as `#${string}`[];
  if (accent !== "auto" && !list.includes(accent)) out.customAccents = [...list.slice(0, MAX_CUSTOM_ACCENTS - 1), accent];
  for (const key of Object.keys(PREF_CHOICES) as PrefKey[]) {
    const allowed = PREF_CHOICES[key] as readonly string[];
    let value = source[key];
    if (typeof value === "string") value = RENAMED[key]?.[value] ?? value;
    out[key] = typeof value === "string" && allowed.includes(value) ? value : allowed[0];
  }
  return out as Preferences;
}

/** The PUT body: the full object (the server keeps the icon set fixed, so it is left out). */
export function toRequest(prefs: Preferences, withCustomAccents = true, withSubMenuHover = true, withNavCountModules = true, withProductTabs = true, withOptionsAccordion = true): Record<string, unknown> {
  const body: Record<string, unknown> = { ...prefs, version: PREF_VERSION };
  // A backend without one of these fields refuses unknown keys: then it is left out.
  if (!withCustomAccents) delete body.customAccents;
  if (!withSubMenuHover) delete body.subMenuOpenOnHover;
  if (!withNavCountModules) delete body.navCountModules;
  if (!withProductTabs) delete body.productTabs;
  if (!withOptionsAccordion) delete body.optionsAccordion;
  return body;
}

/** Does this backend know "Open sub-menus on hover"? (It sends subMenuOpenOnHover back.) */
export const knowsSubMenuHover = (raw: unknown) =>
  Boolean(raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).subMenuOpenOnHover === "boolean");

/** Does this backend know "Product page in tabs"? (It sends productTabs back.) */
export const knowsProductTabs = (raw: unknown) =>
  Boolean(raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).productTabs === "boolean");

/** Does this backend know "One option open at a time"? (It sends optionsAccordion back.) */
export const knowsOptionsAccordion = (raw: unknown) =>
  Boolean(raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).optionsAccordion === "boolean");

/** Does this backend know the per-item counters? (It sends navCountModules back, an object.) */
export const knowsNavCountModules = (raw: unknown) => {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>).navCountModules : undefined;
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
};

/** Does this backend know the saved colours? (It sends customAccents back.) */
export const knowsCustomAccents = (raw: unknown) =>
  Boolean(raw && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).customAccents));

/**
 * Puts the preferences on <html>: the "dark" class (+ color-scheme for native
 * parts) and one data-* attribute per setting; globals.css does the rest. The
 * same code exists as text in APPLY_JS for the scripts that run before React.
 * Template "atlas" and accent "auto" need no CSS, so they leave their attribute
 * off. A custom accent is data-accent="custom" plus the colour in the inline
 * --aw-accent variable (globals.css makes the light and dark shades from it).
 * The switches (marker, menu hover, sticky headers, tooltips, menu counters) are always
 * "on" or "off" (CSS and components read them).
 */
export function applyPrefs(prefs: Preferences) {
  const html = document.documentElement;
  const dark =
    prefs.theme === "dark" || (prefs.theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  html.classList.toggle("dark", dark);
  html.style.colorScheme = dark ? "dark" : "light";
  const attrs: Record<string, string | null> = {
    "data-theme-choice": prefs.theme,
    "data-template": prefs.template === "atlas" ? null : prefs.template,
    "data-accent": prefs.accent === "auto" ? null : "custom",
    "data-shape": prefs.shape,
    "data-font": prefs.font,
    "data-text-size": prefs.textSize,
    "data-density": prefs.density,
    "data-reduce-motion": prefs.reduceMotion ? "true" : null,
    "data-marker": prefs.activeMarker ? "on" : "off",
    "data-menu-hover": prefs.menuOpenOnHover ? "on" : "off",
    "data-sticky-headers": prefs.stickyHeaders ? "on" : "off",
    "data-tooltips": prefs.showTooltips ? "on" : "off",
    "data-nav-counts": prefs.showNavCounts ? "on" : "off",
  };
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null) html.removeAttribute(name);
    else html.setAttribute(name, value);
  }
  if (prefs.accent === "auto") html.style.removeProperty("--aw-accent");
  else html.style.setProperty("--aw-accent", prefs.accent);
}

/**
 * The login pages paint with the last accent used in this browser (owner): saved here each time the app loads or
 * saves the user's look. "auto" = the app's neutral accent. Nothing saved: the workspace look's accent.
 */
export const LOGIN_ACCENT_KEY = "aw-login-accent";
export function rememberAccent(accent: Accent) {
  try {
    localStorage.setItem(LOGIN_ACCENT_KEY, accent);
  } catch {
    // No storage: the login pages use the workspace accent.
  }
}
/** Before paint on the login pages: the saved accent → --aw-login-accent on <html> (auth-card.css reads it). */
export const LOGIN_ACCENT_JS = `try{var a=localStorage.getItem(${JSON.stringify(LOGIN_ACCENT_KEY)}),s=document.documentElement.style;if(a&&/^#[0-9a-f]{6}$/i.test(a))s.setProperty("--aw-login-accent",a);else if(a==="auto")s.setProperty("--aw-login-accent","#262626");}catch(e){}`;

export function writePrefsCookie(prefs: Preferences) {
  document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(JSON.stringify(prefs))}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

// ---- The same logic as plain text, for inline scripts (run before paint) ----

const APPLY_JS = `function(p){var e=document.documentElement,d=p.theme==="dark"||(p.theme!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";var a={"data-theme-choice":p.theme,"data-template":p.template==="atlas"?null:p.template,"data-accent":p.accent==="auto"?null:"custom","data-shape":p.shape,"data-font":p.font,"data-text-size":p.textSize,"data-density":p.density,"data-reduce-motion":p.reduceMotion?"true":null,"data-marker":p.activeMarker?"on":"off","data-menu-hover":p.menuOpenOnHover?"on":"off","data-sticky-headers":p.stickyHeaders?"on":"off","data-tooltips":p.showTooltips?"on":"off","data-nav-counts":p.showNavCounts?"on":"off"};for(var k in a){if(a[k]===null)e.removeAttribute(k);else e.setAttribute(k,a[k]);}if(p.accent==="auto")e.style.removeProperty("--aw-accent");else e.style.setProperty("--aw-accent",p.accent);}`;

const NORMALIZE_JS = `function(r){var c=${JSON.stringify(PREF_CHOICES)},n=${JSON.stringify(RENAMED)},o={version:${PREF_VERSION},reduceMotion:!!(r&&r.reduceMotion===true),activeMarker:!!(r&&r.activeMarker===true),menuOpenOnHover:!!(r&&r.menuOpenOnHover===true),subMenuOpenOnHover:!!(r&&r.subMenuOpenOnHover===true),productTabs:!!(r&&r.productTabs===true),optionsAccordion:!(r&&r.optionsAccordion===false),stickyHeaders:!(r&&r.stickyHeaders===false),showTooltips:!(r&&r.showTooltips===false),showNavCounts:!(r&&r.showNavCounts===false)};for(var k in c){var v=r&&r[k];if(n[k]&&n[k][v])v=n[k][v];o[k]=c[k].indexOf(v)>=0?v:c[k][0];}var h=r&&typeof r.accent==="string"?/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(r.accent.trim()):null,d=h?h[1].toLowerCase():"";o.accent=h?"#"+(d.length===3?d.replace(/./g,function(x){return x+x;}):d):"auto";return o;}`;

/**
 * <head> of every page (login too): the cookie copy, else the old per-browser
 * theme, else the defaults. Every value is checked against the allow-lists.
 */
export const PREFS_SCRIPT = `(function(){try{var a=${APPLY_JS},n=${NORMALIZE_JS},r=null,m=document.cookie.match(/(?:^|; )${PREFS_COOKIE}=([^;]*)/);if(m){try{r=JSON.parse(decodeURIComponent(m[1]));}catch(x){}}if(!r){var t=null;try{t=localStorage.getItem("${LEGACY_THEME_KEY}");}catch(x){}r={theme:t==="light"||t==="dark"?t:"system"};}a(n(r));}catch(x){}})();`;

/**
 * First child of the app layout: re-applies the account's values (server
 * truth) before the menu paints, when the cookie is missing or stale (a new
 * device, or a change made on another one). Values are normalized first, so
 * only allow-listed words reach the script.
 */
export function prefsFixScript(prefs: Preferences): string {
  return `(function(){try{(${APPLY_JS})(${JSON.stringify(normalizePrefs(prefs))});}catch(x){}})();`;
}
