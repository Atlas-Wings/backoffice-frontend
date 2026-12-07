import type { ReactNode } from "react";
import { IconNoAccess } from "@/components/app/icons";
import type { Preferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";

// Shared by the page (general-settings.tsx) and its loader (general-loader.tsx):
// texts, option lists, layout pieces and the size classes. Both use these, so
// the loader can not drift from the page (design/settings-general-loader/SPEC.md).

export const PAGE_TITLE = "General";
export const PAGE_DESCRIPTION = "How the back office looks for you. Saved to your account, on every device.";

type Template = Preferences["template"];
type Accent = Exclude<Preferences["accent"], "auto">;

export const TEMPLATES: { id: Template; name: string }[] = [
  { id: "atlas", name: "Atlas" },
  { id: "claude", name: "Claude" },
  { id: "supabase", name: "Supabase" },
  { id: "modern-minimal", name: "Modern Minimal" },
  { id: "violet-bloom", name: "Violet Bloom" },
  { id: "ocean-breeze", name: "Ocean Breeze" },
  { id: "sunset-horizon", name: "Sunset Horizon" },
  { id: "nature", name: "Nature" },
  { id: "mocha-mousse", name: "Mocha Mousse" },
  { id: "solar-dusk", name: "Solar Dusk" },
  { id: "sage-garden", name: "Sage Garden" },
];

export const templateName = (id: Template) => TEMPLATES.find((t) => t.id === id)?.name ?? "Atlas";

/** The first accent swatch: the template's own colour. */
export const AUTO_ACCENT_NAME = "Template";

/** Same values as globals.css (light colour + text, dark colour + text). */
export const ACCENTS: { id: Accent; name: string; l: string; lf: string; d: string; df: string }[] = [
  { id: "graphite", name: "Graphite", l: "#18181b", lf: "#ffffff", d: "#fafafa", df: "#0a0a0a" },
  { id: "blue", name: "Atlas blue", l: "#2563eb", lf: "#ffffff", d: "#4f8cff", df: "#06122b" },
  { id: "teal", name: "Teal", l: "#0f766e", lf: "#ffffff", d: "#2dd4bf", df: "#042f2c" },
  { id: "green", name: "Green", l: "#15803d", lf: "#ffffff", d: "#4ade80", df: "#052e16" },
  { id: "saffron", name: "Saffron", l: "#b45309", lf: "#ffffff", d: "#fbbf24", df: "#291703" },
  { id: "terracotta", name: "Terracotta", l: "#c2410c", lf: "#ffffff", d: "#fb7a45", df: "#2a0d02" },
  { id: "rose", name: "Rose", l: "#e11d48", lf: "#ffffff", d: "#fb7190", df: "#2b0510" },
  { id: "violet", name: "Violet", l: "#7c3aed", lf: "#ffffff", d: "#a78bfa", df: "#1a0b3a" },
  { id: "sky", name: "Sky", l: "#0369a1", lf: "#ffffff", d: "#38bdf8", df: "#082f49" },
  { id: "indigo", name: "Indigo", l: "#4f46e5", lf: "#ffffff", d: "#818cf8", df: "#1e1b4b" },
  { id: "cyan", name: "Cyan", l: "#0e7490", lf: "#ffffff", d: "#22d3ee", df: "#083344" },
  { id: "emerald", name: "Emerald", l: "#047857", lf: "#ffffff", d: "#34d399", df: "#022c22" },
  { id: "lime", name: "Lime", l: "#4d7c0f", lf: "#ffffff", d: "#a3e635", df: "#1a2e05" },
  { id: "sand", name: "Sand", l: "#8a5a2b", lf: "#ffffff", d: "#d6a56a", df: "#2a1806" },
  { id: "pink", name: "Pink", l: "#be185d", lf: "#ffffff", d: "#f472b6", df: "#3b0720" },
  { id: "slate", name: "Slate", l: "#475569", lf: "#ffffff", d: "#94a3b8", df: "#0f172a" },
  { id: "amber", name: "Amber", l: "#a16207", lf: "#ffffff", d: "#facc15", df: "#2a2002" },
  { id: "coral", name: "Coral", l: "#c2364a", lf: "#ffffff", d: "#ff8a7a", df: "#33100b" },
  { id: "mint", name: "Mint", l: "#0b7a68", lf: "#ffffff", d: "#6ee7c7", df: "#05302a" },
  { id: "plum", name: "Plum", l: "#86198f", lf: "#ffffff", d: "#e879f9", df: "#3b0a3f" },
  { id: "olive", name: "Olive", l: "#5c6b1f", lf: "#ffffff", d: "#b8c46a", df: "#1f240a" },
];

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
  card: `${Math.round(s.r * 1.2)}px`,
  control: s.pill ? "999px" : `${Math.round(s.r * 0.8)}px`,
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
    help: (template: Template) => `Buttons, active item, badges, focus ring. “Template” uses ${templateName(template)}’s own colour.`,
  },
  template: { label: "Template", help: "A full colour theme. Shape, font and size stay yours." },
  shape: { label: "Shape", help: "Corners of the panel, cards, buttons, fields and menu items." },
  sidebar: { label: "Sidebar", help: "How the menu sits next to the page." },
  font: { label: "Font", help: "8 fonts. Each tile is written in its own font." },
  textSize: { label: "Text size", help: "Bigger or smaller text everywhere." },
  density: { label: "Density", help: "Height of rows in menus, lists and tables." },
};

/** The Comfort switches, in page order. The marker row also shows a sample. */
export const SWITCHES: {
  key: "reduceMotion" | "activeMarker" | "menuOpenOnHover" | "stickyHeaders" | "showTooltips" | "showNavCounts";
  label: string;
  help: string;
}[] = [
  { key: "reduceMotion", label: "Reduce motion", help: "No slides or fades. On by itself when your device asks for it." },
  { key: "activeMarker", label: "Active item marker", help: "A thin line on the left of the open page in the menu." },
  { key: "menuOpenOnHover", label: "Open menu on hover", help: "When the menu is folded, it opens while your mouse is on it." },
  { key: "stickyHeaders", label: "Sticky table headers", help: "Column titles stay on top while you scroll a table." },
  { key: "showTooltips", label: "Show tooltips", help: "Small hints when you point at icons and buttons." },
  { key: "showNavCounts", label: "Show counters in the sidebar", help: "Shows numbers such as +1 next to Action log." },
];

// ---------- size classes (page + loader) ----------

/**
 * Owner: a 1px line (the normal divider colour) between the setting rows of a
 * section, with the same space above and below each line. No boxes.
 */
export const ROWS = "divide-y divide-border [&>*]:py-4";

/** Mode + Accent on one row (wide screens), then Template. */
export const COLOUR_TOP = "grid gap-x-10 gap-y-5 min-[1100px]:grid-cols-[auto_minmax(0,1fr)]";
/** Text: Font and Text size on the left, the preview on the right. */
export const TEXT_GRID = "grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(180px,20%)] md:gap-6";
export const TEXT_LEFT = cn("@container flex min-w-0 flex-col", ROWS, "[&>*:first-child]:pt-0 [&>*:last-child]:pb-0");
export const TEXT_SIZE_ROW = "flex items-center justify-between gap-5 max-md:flex-wrap max-md:gap-2.5";

export const GRID = {
  tiles: "grid w-full gap-2 max-md:gap-1.5",
  mode: "grid-cols-[repeat(3,minmax(0,140px))] max-md:grid-cols-3",
  shape: "grid-cols-[repeat(5,minmax(0,150px))] max-md:grid-cols-3",
  sidebar: "grid-cols-[repeat(4,minmax(0,150px))] max-md:grid-cols-3",
  font: "grid-cols-8 @max-[860px]:grid-cols-4 @max-[440px]:grid-cols-2",
  template: "grid w-full grid-cols-[repeat(auto-fill,128px)] gap-2 max-md:grid-cols-3 max-md:gap-1.5",
  accent:
    "grid w-full grid-cols-[repeat(auto-fill,60px)] gap-x-0.5 gap-y-1 max-md:grid-cols-[repeat(auto-fill,minmax(56px,1fr))] max-md:w-full",
};

// Owner: cards inside a card. The preview and the name each sit in an inner card,
// 5px in from the tile's edges and 5px apart, with a concentric corner (outer
// radius − 5px).
export const TILE = "relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-muted/50 text-left";
export const INNER =
  "mx-[5px] mb-[5px] mt-auto flex min-w-0 items-start gap-1.5 rounded-[max(0px,calc(var(--radius)-5px))] border bg-card px-2 py-1.5 max-md:px-1.5 max-md:py-1";
/** Narrow tiles (Font, 8 equal columns): the radio sits above the name. */
export const INNER_NARROW = "flex-col gap-1 px-1";
/** The preview slot of a tile. Owner: no box (a clear 1px border keeps the content in place). */
export const TILE_PREVIEW = "m-[5px] mb-0 grid min-h-[64px] place-items-center border border-transparent p-1.5 max-md:min-h-12 max-md:p-1";
export const TILE_NAME = "leading-tight font-medium";
export const TILE_NAME_SIZE = { narrow: "h-[14px] text-[11px] leading-[14px] whitespace-nowrap", wide: "truncate text-[12.5px]" };
export const TILE_NOTE = "truncate text-[11px] max-md:hidden";
/** The mini app in Mode and Sidebar tiles. */
export const MINI_BOX = "aspect-[16/10] w-full max-w-[132px]";
export const TEMPLATE_PREVIEW = "h-[52px] rounded-[max(0px,calc(var(--radius)-5px))] max-md:h-11";
export const TEMPLATE_NAME = "truncate text-[12px] leading-tight font-[550]";
export const TEMPLATE_CHIP = "rounded-sm px-1 text-[10px] max-lg:hidden";
export const SWATCH = "flex flex-col items-center gap-1 rounded-md py-1 max-md:min-h-11";
export const SWATCH_DOT = "size-[26px] rounded-full";
export const SWATCH_NAME = "text-[10px] whitespace-nowrap";
export const SEGMENTED = "inline-flex gap-0.5 rounded-(--radius-control) border p-0.5 max-md:flex max-md:w-full";
export const SEGMENT = "h-[26px] rounded-[calc(var(--radius-control)-2px)] px-2.5 text-[13px] max-md:h-10 max-md:flex-1";
export const MARKER_SAMPLE = "inline-flex h-[26px] items-center rounded-(--radius-control) px-2.5 text-xs font-medium max-md:hidden";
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

export function RowLabel({ label, help }: { label: string; help?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] font-medium">{label}</div>
      {help && <div className="text-[11.5px] text-muted-foreground">{help}</div>}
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
  keepInline,
  below,
  children,
}: {
  label: string;
  help?: string;
  /** The switch rows stay on one line on phones. */
  keepInline?: boolean;
  below?: ReactNode;
  children?: ReactNode;
}) {
  const line = (
    <div className={cn("flex items-center justify-between gap-5 max-md:gap-2.5", !keepInline && "max-md:flex-wrap")}>
      <RowLabel label={label} help={help} />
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
export const TEXT_BONE = cn(BONE, "rounded-[3px] text-transparent select-none");

/** The right side of a read-only row: value + note (phone: each on its own line). */
export const VALUE_SIDE = "flex min-w-0 items-center justify-end gap-2 max-md:flex-wrap max-md:justify-start";
/** A value: one line cut with "…" (desktop), up to 2 lines (phone). */
export const VALUE =
  "max-w-[360px] text-[13px] font-medium max-md:line-clamp-2 max-md:max-w-full max-md:basis-full max-md:whitespace-normal max-md:[overflow-wrap:anywhere]";
export const LOCK_NOTE = "inline-flex items-center gap-[5px] text-[11.5px] text-muted-foreground max-md:basis-full";
export const CHIP = "inline-flex h-[22px] items-center rounded-[min(var(--radius-control),6px)] border bg-muted px-2 text-xs whitespace-nowrap";
/** A short line under a row: ✓ done, or an error in red. */
export const NOTE_LINE = "flex items-start gap-[7px] text-[12.5px] [&_svg]:mt-px [&_svg]:size-3.5";
/** The tinted panel that opens under a row (two-factor setup, codes). */
export const PANEL = "flex flex-col gap-3.5 rounded-[calc(var(--radius)*1.1)] bg-muted/70 p-4";

/** Label + help on top, the tiles under it. */
export function Picker({ label, help, children }: { label: string; help: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <RowLabel label={label} help={help} />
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
