import type { ReactNode } from "react";
import { IconNoAccess } from "@/components/app/icons";
import { NAV_COUNT_MODULES, type NavCountModule, type Preferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { sp } from "@/lib/px";

// Shared by the page (general-settings.tsx) and its loader (general-loader.tsx):
// texts, option lists, layout pieces and the size classes. Both use these, so
// the loader can not drift from the page (design/settings-general-loader/SPEC.md).

export const PAGE_TITLE = "General";
export const PAGE_DESCRIPTION = "How the back office looks for you. Saved to your account, on every device.";

type Template = Preferences["template"];

export const TEMPLATES: { id: Template; name: string }[] = [
  { id: "atlas", name: "Atlas" },
  { id: "claude", name: "Claude" },
  { id: "supabase", name: "Supabase" },
  { id: "modern-minimal", name: "Modern Minimal" },
  { id: "ocean-breeze", name: "Ocean Breeze" },
  { id: "sage-garden", name: "Sage Garden" },
];

export const templateName = (id: Template) => TEMPLATES.find((t) => t.id === id)?.name ?? "Atlas";

/** The accent circles (owner: only these two). */
export const AUTO_ACCENT_NAME = "Template";
/** The dashed "+" circle that adds a saved colour. */
export const CUSTOM_ACCENT_NAME = "Add";
/** Shown in the empty hex field. */
export const HEX_EXAMPLE = "#b4461f";

/**
 * A custom accent's two shades as applied (same rule as globals.css): light = at most
 * 62% lightness, dark = at least 70%. `hex` = the colour as typed (the circles show it).
 */
export const customShades = (hex: string) => ({
  hex,
  l: `oklch(from ${hex} min(l, 0.62) c h)`,
  d: `oklch(from ${hex} max(l, 0.7) c h)`,
});

export const MODES: { id: Preferences["theme"]; name: string }[] = [
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
  { id: "system", name: "System" },
];

/** --radius of each shape in px (Pill: panels as Rounded, controls fully round). */
export const SHAPES: { id: Preferences["shape"]; name: string; note: string; r: number; pill?: boolean; squircle?: boolean }[] = [
  { id: "soft", name: "Soft", note: "6px", r: 6 },
  { id: "medium", name: "Medium", note: "8px", r: 8 },
  { id: "rounded", name: "Rounded", note: "10px · today", r: 10 },
  { id: "smooth", name: "Smooth", note: "14px squircle", r: 14, squircle: true },
  { id: "pill", name: "Pill", note: "Round controls", r: 10, pill: true },
];

/** The shape card's own corner and its controls' corner. */
export const shapeCorners = (s: (typeof SHAPES)[number]) => ({
  card: sp(Math.round(s.r * 1.2)),
  control: s.pill ? "999px" : sp(Math.round(s.r * 0.8)),
});

export const SIDEBARS: { id: Preferences["sidebar"]; name: string; note: string }[] = [
  { id: "inset", name: "Inset", note: "Today" },
  { id: "flush", name: "Flush", note: "No gap, one line" },
  { id: "floating", name: "Floating", note: "Two cards" },
  { id: "lined", name: "Lined", note: "One line across" },
];

export const FONTS: { id: Preferences["font"]; name: string; family: string }[] = [
  { id: "geist", name: "Geist", family: "var(--font-geist-sans)" },
  { id: "dm-sans", name: "DM Sans", family: "var(--font-dm-sans)" },
  { id: "manrope", name: "Manrope", family: "var(--font-manrope)" },
  { id: "poppins", name: "Poppins", family: "var(--font-poppins)" },
  { id: "montserrat", name: "Montserrat", family: "var(--font-montserrat)" },
  { id: "outfit", name: "Outfit", family: "var(--font-outfit)" },
  { id: "figtree", name: "Figtree", family: "var(--font-figtree)" },
  { id: "space-grotesk", name: "Space Grotesk", family: "var(--font-space-grotesk)" },
];

export const TEXT_SIZES: { id: Preferences["textSize"]; label: string }[] = [
  { id: "sm", label: "Small" },
  { id: "md", label: "Default" },
  { id: "lg", label: "Large" },
];

export const DENSITIES: { id: Preferences["density"]; label: string }[] = [
  { id: "comfortable", label: "Comfortable" },
  { id: "compact", label: "Compact" },
];

/** Label and help of every setting. */
export const COPY = {
  mode: { label: "Mode", help: "Light, dark, or follow your device." },
  accent: {
    label: "Accent colour",
    help: (template: Template) => `Buttons, active item, badges, focus ring. “Template” uses ${templateName(template)}’s own colour; “+” saves a hex colour (8 at most).`,
  },
  template: { label: "Template", help: "A full colour theme. Shape, font and size stay yours." },
  shape: { label: "Shape", help: "Corners of the panel, cards, buttons, fields and menu items." },
  sidebar: { label: "Sidebar", help: "How the menu sits next to the page." },
  font: { label: "Font", help: "8 fonts. Each tile is written in its own font." },
  textSize: { label: "Text size", help: "Bigger or smaller text everywhere." },
  density: { label: "Density", help: "Height of rows in menus, lists and tables." },
};

/** Favicon section (owner only, first on the page). */
export const FAVICON_COPY = {
  section: "Favicon",
  label: "Workspace icon",
  help: "Shown in the browser tab and the sidebar, for everyone. PNG, SVG, ICO or WebP, up to 512 KB; square works best.",
  dropTitle: "Drag and drop your icon here",
  replaceTitle: "Drop a new icon here",
  replaceHint: "Drop or click to replace",
  pendingInfo: "New icon · not saved",
  overlayTitle: "Drop to set your workspace icon",
  dropTypes: "PNG, SVG, ICO or WebP · up to 512 KB",
};

/** The favicon preview row (owner): big, medium, small. */
export const PREVIEW_SIZES = [
  // px / pxPhone: the real tile sizes (size-24 = 96px, size-16 = 64px…), shown under each preview.
  { label: "Large", px: 96, pxPhone: 64, tile: "size-24 rounded-xl max-md:size-16", icon: "size-12 max-md:size-8" },
  { label: "Medium", px: 48, pxPhone: 40, tile: "size-12 rounded-lg max-md:size-10", icon: "size-7 max-md:size-6" },
  { label: "Small", px: 24, pxPhone: 24, tile: "size-6 rounded-[calc(var(--aw-px)*5)]", icon: "size-4" },
];

/** The Comfort switches, in page order. The marker row also shows a sample. */
export const SWITCHES: {
  key: "reduceMotion" | "activeMarker" | "menuOpenOnHover" | "subMenuOpenOnHover" | "productTabs" | "optionsAccordion" | "stickyHeaders" | "showTooltips" | "showNavCounts";
  label: string;
  help: string;
}[] = [
  { key: "reduceMotion", label: "Reduce motion", help: "No slides or fades. On by itself when your device asks for it." },
  { key: "activeMarker", label: "Active item marker", help: "A thin line on the left of the open page in the menu." },
  { key: "menuOpenOnHover", label: "Open folded menu on hover", help: "When the menu is folded to icons, it opens while your mouse is on it." },
  { key: "subMenuOpenOnHover", label: "Open sub-menus on hover", help: "Groups like Products open while your mouse is on them. A click keeps one open." },
  { key: "productTabs", label: "Product page in tabs", help: "Show one product section at a time; the menu on the right switches between them." },
  { key: "optionsAccordion", label: "One option open at a time", help: "In a product's options, opening one closes the others, and closing one opens the next." },
  { key: "stickyHeaders", label: "Sticky table headers", help: "Column titles stay on top while you scroll a table." },
  { key: "showTooltips", label: "Show tooltips", help: "Small hints when you point at icons and buttons." },
  { key: "showNavCounts", label: "Show counters in the sidebar", help: "Numbers next to menu items, such as new bookings. Pick the items below." },
];

/**
 * Under "Show counters in the sidebar" (an "all" switch): one indented row per
 * menu item that can show a counter, label on the left, its switch on the right
 * under the other switches (a small inset: nested). An older backend refuses the
 * field: then they are locked with a note.
 */
export function NavCountRows({
  values,
  saved,
  known,
  onChange,
}: {
  /** What each switch shows (navCountsShown). */
  values: Record<NavCountModule, boolean>;
  saved: Record<NavCountModule, boolean>;
  known: boolean;
  onChange: (id: NavCountModule, on: boolean) => void;
}) {
  return (
    <div className="ml-[calc(var(--aw-px)*6)] border-l border-border pl-4">
      <ul className={cn("flex flex-col gap-2.5", !known && "opacity-50")} aria-label="Counters per item">
        {NAV_COUNT_MODULES.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-5 pr-3 max-md:gap-2.5">
            <RowLabel label={m.label} help={m.help} changed={values[m.id] !== saved[m.id]} />
            <Switch aria-label={m.label} checked={values[m.id]} disabled={!known} onCheckedChange={(on) => onChange(m.id, on)} />
          </li>
        ))}
      </ul>
      {!known && <p className="mt-2 text-[calc(var(--aw-px)*11.5)] text-muted-foreground">Coming soon: needs a server update.</p>}
    </div>
  );
}

// ---------- size classes (page + loader) ----------

/**
 * Owner: a 1px line (the normal divider colour) between the setting rows of a
 * section, with the same space above and below each line. No boxes.
 */
export const ROWS = "divide-y divide-border [&>*]:py-4";

/** Mode + Accent on one row (wide screens), then Template. */
export const COLOUR_TOP = "grid gap-x-10 gap-y-5 min-[1100px]:grid-cols-[auto_minmax(0,1fr)]";
/** Text: Font and Text size on the left, the preview on the right. */
export const TEXT_GRID = "grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(calc(var(--aw-px)*180),20%)] md:gap-6";
export const TEXT_LEFT = cn("@container flex min-w-0 flex-col", ROWS, "[&>*:first-child]:pt-0 [&>*:last-child]:pb-0");
export const TEXT_SIZE_ROW = "flex items-center justify-between gap-5 max-md:flex-wrap max-md:gap-2.5";

export const GRID = {
  tiles: "grid w-full gap-2 max-md:gap-1.5",
  mode: "grid-cols-[repeat(3,minmax(0,calc(var(--aw-px)*140)))] max-md:grid-cols-3",
  shape: "grid-cols-[repeat(5,minmax(0,calc(var(--aw-px)*150)))] max-md:grid-cols-3",
  sidebar: "grid-cols-[repeat(4,minmax(0,calc(var(--aw-px)*150)))] max-md:grid-cols-3",
  font: "grid-cols-8 @max-[860px]:grid-cols-4 @max-[440px]:grid-cols-2",
  template: "grid w-full grid-cols-[repeat(auto-fill,calc(var(--aw-px)*128))] gap-2 max-md:grid-cols-3 max-md:gap-1.5",
  accent:
    "grid w-full grid-cols-[repeat(auto-fill,calc(var(--aw-px)*60))] gap-x-0.5 gap-y-1 max-md:grid-cols-[repeat(auto-fill,minmax(calc(var(--aw-px)*56),1fr))] max-md:w-full",
};

// Owner: cards inside a card. The preview and the name each sit in an inner card,
// 5px in from the tile's edges and 5px apart, with a concentric corner (outer
// radius − 5px).
export const TILE = "relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-muted/50 text-left";
export const INNER =
  "mx-[calc(var(--aw-px)*5)] mb-[calc(var(--aw-px)*5)] mt-auto flex min-w-0 items-start gap-1.5 rounded-[max(0px,calc(var(--radius)-calc(var(--aw-px)*5)))] border bg-card px-2 py-1.5 max-md:px-1.5 max-md:py-1";
/** Narrow tiles (Font, 8 equal columns): the radio sits above the name. */
export const INNER_NARROW = "flex-col gap-1 px-1";
/** The preview slot of a tile. Owner: no box (a clear 1px border keeps the content in place). */
export const TILE_PREVIEW = "m-[calc(var(--aw-px)*5)] mb-0 grid min-h-[calc(var(--aw-px)*64)] place-items-center border border-transparent p-1.5 max-md:min-h-12 max-md:p-1";
export const TILE_NAME = "leading-tight font-medium";
export const TILE_NAME_SIZE = { narrow: "h-[calc(var(--aw-px)*14)] text-[calc(var(--aw-px)*11)] leading-[calc(var(--aw-px)*14)] whitespace-nowrap", wide: "truncate text-[calc(var(--aw-px)*12.5)]" };
export const TILE_NOTE = "truncate text-[calc(var(--aw-px)*11)] max-md:hidden";
/** The mini app in Mode and Sidebar tiles. */
export const MINI_BOX = "aspect-[16/10] w-full max-w-[calc(var(--aw-px)*132)]";
export const TEMPLATE_PREVIEW = "h-[calc(var(--aw-px)*52)] rounded-[max(0px,calc(var(--radius)-calc(var(--aw-px)*5)))] max-md:h-11";
export const TEMPLATE_NAME = "truncate text-[calc(var(--aw-px)*12)] leading-tight font-[550]";
export const TEMPLATE_CHIP = "rounded-sm px-1 text-[calc(var(--aw-px)*10)] max-lg:hidden";
/** The favicon row: the square drop box, then the preview (or a short note). */
/** Desktop: the box and the previews on one bottom line, wide gaps. Phones: the previews wrap under the box. */
export const FAVICON_ROW = "flex items-end gap-10 max-md:flex-wrap max-md:gap-4";
/** The square drop box (owner: big, about twice the 96px preview; phone: 156px, the previews still beside it). */
export const DROP_BOX =
  "flex aspect-square w-[calc(var(--aw-px)*200)] max-md:w-[calc(var(--aw-px)*156)] max-md:gap-1.5 max-md:p-3 shrink-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-[calc(var(--radius)*1.1)] border border-dashed bg-muted/30 p-5 text-center transition-colors hover:border-foreground/30 disabled:cursor-wait";
export const HELP_LINE = "text-[calc(var(--aw-px)*11.5)] text-muted-foreground";
export const SWATCH = "flex flex-col items-center gap-1 rounded-md py-1 max-md:min-h-11";
/** The swatch: the shape setting's control corner (Pill = a circle), like the other controls. */
export const SWATCH_DOT = "size-[calc(var(--aw-px)*26)] rounded-(--radius-control)";
export const SWATCH_NAME = "text-[calc(var(--aw-px)*10)] whitespace-nowrap";
/** The colour preview inside the custom colour's hex field. */
export const SWATCH_MINI = "block size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.14)]";
export const SEGMENTED = "inline-flex gap-0.5 rounded-(--radius-control) border p-0.5 max-md:flex max-md:w-full";
export const SEGMENT = "h-[calc(var(--aw-px)*26)] rounded-[calc(var(--radius-control)-calc(var(--aw-px)*2))] px-2.5 text-[calc(var(--aw-px)*13)] max-md:h-10 max-md:flex-1";
export const MARKER_SAMPLE = "inline-flex h-[calc(var(--aw-px)*26)] items-center rounded-(--radius-control) px-2.5 text-xs font-medium max-md:hidden";
export const PREVIEW_BOX = "flex h-full w-full flex-col rounded-lg bg-muted/50 p-3";

// ---------- layout pieces ----------

/** Owner: no cards. The title, then a thin line to the right edge; the rows under it. */
export function Section({
  id,
  title,
  aside,
  below,
  children,
}: {
  id?: string;
  title: string;
  /** After the line (the page's "Saved" note). */
  aside?: ReactNode;
  /** Under the title row (the page's error line). */
  below?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id && `${id}-title`} className="mb-[calc(var(--aw-section-gap)*0.8)]">
      <div className="flex items-center gap-3">
        <h2 id={id && `${id}-title`} className="text-sm font-semibold whitespace-nowrap">
          {title}
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
        {aside}
      </div>
      {below}
      <div className={cn("mt-1", ROWS)}>{children}</div>
    </section>
  );
}

/** `changed`: a tiny dot after the title (owner): this setting has a change not saved yet. */
export function RowLabel({ label, help, changed }: { label: string; help?: string; changed?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[calc(var(--aw-px)*13)] font-medium">
        {label}
        {changed && <span role="img" aria-label="Not saved" className="size-[calc(var(--aw-px)*5)] shrink-0 rounded-full bg-amber-500" />}
      </div>
      {help && <div className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{help}</div>}
    </div>
  );
}

/**
 * Label + help on the left, control on the right (phone: control below, full width).
 * `below`: full-width content under the row (a note, a panel); the line stays above it.
 */
export function Row({
  label,
  help,
  changed,
  keepInline,
  below,
  children,
}: {
  label: string;
  help?: string;
  /** A change not saved yet: the tiny dot after the title. */
  changed?: boolean;
  /** The switch rows stay on one line on phones. */
  keepInline?: boolean;
  below?: ReactNode;
  children?: ReactNode;
}) {
  const line = (
    <div className={cn("flex items-center justify-between gap-5 max-md:gap-2.5", !keepInline && "max-md:flex-wrap")}>
      <RowLabel label={label} help={help} changed={changed} />
      {children != null && children !== false && (
        <div className={cn("flex-none", !keepInline && "max-md:w-full")}>{children}</div>
      )}
    </div>
  );
  if (!below) return line;
  return (
    <div>
      {line}
      <div className="mt-2.5">{below}</div>
    </div>
  );
}

// ---------- shared by Settings › Account and Security ----------

/** One bone: the foreground at low strength, soft pulse; no pulse with Reduce motion (device or app). */
export const BONE =
  "animate-pulse bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)] motion-reduce:animate-none [[data-reduce-motion=true]_&]:animate-none";
/** A text bone: the real words, invisible, on a bone (exactly their size). */
export const TEXT_BONE = cn(BONE, "rounded-[calc(var(--aw-px)*3)] text-transparent select-none");

/** The right side of a read-only row: value + note (phone: each on its own line). */
export const VALUE_SIDE = "flex min-w-0 items-center justify-end gap-2 max-md:flex-wrap max-md:justify-start";
/** A value: one line cut with "…" (desktop), up to 2 lines (phone). */
export const VALUE =
  "max-w-[calc(var(--aw-px)*360)] text-[calc(var(--aw-px)*13)] font-medium max-md:line-clamp-2 max-md:max-w-full max-md:basis-full max-md:whitespace-normal max-md:[overflow-wrap:anywhere]";
export const LOCK_NOTE = "inline-flex items-center gap-[calc(var(--aw-px)*5)] text-[calc(var(--aw-px)*11.5)] text-muted-foreground max-md:basis-full";
export const CHIP = "inline-flex h-[calc(var(--aw-px)*22)] items-center rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted px-2 text-xs whitespace-nowrap";
/** A short line under a row: ✓ done, or an error in red. */
export const NOTE_LINE = "flex items-start gap-[calc(var(--aw-px)*7)] text-[calc(var(--aw-px)*12.5)] [&_svg]:mt-px [&_svg]:size-3.5";
/** The tinted panel that opens under a row (two-factor setup, codes). */
export const PANEL = "flex flex-col gap-3.5 rounded-[calc(var(--radius)*1.1)] bg-muted/70 p-4";

/** Label + help on top, the tiles under it. */
export function Picker({ label, help, changed, children }: { label: string; help: string; changed?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <RowLabel label={label} help={help} changed={changed} />
      {children}
    </div>
  );
}

/** Why a value can not be changed here: a small lock and the reason. */
export function LockNote({ text }: { text: string }) {
  return (
    <span className={LOCK_NOTE}>
      <IconNoAccess className="size-3" />
      {text}
    </span>
  );
}
