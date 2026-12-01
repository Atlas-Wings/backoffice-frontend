"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { IconDanger, IconSuccess } from "@/components/app/icons";
import { usePrefs, type PrefSection } from "@/components/app/preferences-provider";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Preferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";

// Settings › General (design/general/SPEC.md + SPEC-templates.md + SPEC-v3.md,
// with the owner's changes: no Icons section, no cards (a line after each
// section title), Mode + Accent on one row, the marker in Comfort, Text in one
// row with a preview). Every choice applies at once and saves itself.

type Template = Preferences["template"];
type Accent = Exclude<Preferences["accent"], "auto">;

const TEMPLATES: { id: Template; name: string }[] = [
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

/** Same values as globals.css (light colour + text, dark colour + text). */
const ACCENTS: { id: Accent; name: string; l: string; lf: string; d: string; df: string }[] = [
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

/** --radius of each shape in px (Pill: panels as Rounded, controls fully round). */
const SHAPES: { id: Preferences["shape"]; name: string; note: string; r: number; pill?: boolean; squircle?: boolean }[] = [
  { id: "soft", name: "Soft", note: "6px", r: 6 },
  { id: "medium", name: "Medium", note: "8px", r: 8 },
  { id: "rounded", name: "Rounded", note: "10px · today", r: 10 },
  { id: "smooth", name: "Smooth", note: "14px squircle", r: 14, squircle: true },
  { id: "pill", name: "Pill", note: "Round controls", r: 10, pill: true },
];

const SIDEBARS: { id: Preferences["sidebar"]; name: string; note: string }[] = [
  { id: "inset", name: "Inset", note: "Today" },
  { id: "flush", name: "Flush", note: "No gap, one line" },
  { id: "floating", name: "Floating", note: "Two cards" },
  { id: "lined", name: "Lined", note: "One line across" },
];

const FONTS: { id: Preferences["font"]; name: string; family: string }[] = [
  { id: "geist", name: "Geist", family: "var(--font-geist-sans)" },
  { id: "dm-sans", name: "DM Sans", family: "var(--font-dm-sans)" },
  { id: "manrope", name: "Manrope", family: "var(--font-manrope)" },
  { id: "poppins", name: "Poppins", family: "var(--font-poppins)" },
  { id: "montserrat", name: "Montserrat", family: "var(--font-montserrat)" },
  { id: "outfit", name: "Outfit", family: "var(--font-outfit)" },
  { id: "figtree", name: "Figtree", family: "var(--font-figtree)" },
  { id: "space-grotesk", name: "Space Grotesk", family: "var(--font-space-grotesk)" },
];

export function GeneralSettings() {
  const { prefs, setPref, setPrefs, status } = usePrefs();
  const shape = SHAPES.find((s) => s.id === prefs.shape) ?? SHAPES[2];
  const accent = ACCENTS.find((a) => a.id === prefs.accent) ?? null;
  const templateName = TEMPLATES.find((t) => t.id === prefs.template)?.name ?? "Atlas";
  const mini = { template: prefs.template, accent, r: shape.r };

  return (
    <div className="pb-4">
      <Section id="colour" title="Theme & colour" status={status}>
        {/* Owner: Mode and Accent colour on one row, then Template. */}
        <div className="grid gap-x-10 gap-y-5 min-[1100px]:grid-cols-[auto_minmax(0,1fr)]">
          <Picker label="Mode" help="Light, dark, or follow your device.">
            <Tiles
              label="Mode"
              grid="grid-cols-[repeat(3,minmax(0,140px))] max-md:grid-cols-3"
              value={prefs.theme}
              onChange={(v) => setPref("theme", v)}
              options={[
                { id: "light", name: "Light", preview: <ModeSkeleton mode="light" template={prefs.template} /> },
                { id: "dark", name: "Dark", preview: <ModeSkeleton mode="dark" template={prefs.template} /> },
                { id: "system", name: "System", preview: <ModeSkeleton mode="system" template={prefs.template} /> },
              ]}
            />
          </Picker>
          <Picker
            label="Accent colour"
            help={`Buttons, active item, badges, focus ring. “Template” uses ${templateName}’s own colour.`}
          >
            <Swatches value={prefs.accent} template={prefs.template} onChange={(v) => setPref("accent", v)} />
          </Picker>
        </div>
        <Picker label="Template" help="A full colour theme. Shape, font and size stay yours.">
          <TemplateTiles value={prefs.template} onChange={(v) => setPrefs({ template: v, accent: "auto" })} />
        </Picker>
      </Section>

      <Section id="layout" title="Layout" status={status}>
        <Picker label="Shape" help="Corners of the panel, cards, buttons, fields and menu items.">
          <Tiles
            label="Shape"
            grid="grid-cols-[repeat(5,minmax(0,150px))] max-md:grid-cols-3"
            value={prefs.shape}
            onChange={(v) => setPref("shape", v)}
            options={SHAPES.map((s) => ({ id: s.id, name: s.name, note: s.note, preview: <ShapePreview shape={s} /> }))}
          />
        </Picker>
        <Picker label="Sidebar" help="How the menu sits next to the page.">
          <Tiles
            label="Sidebar"
            grid="grid-cols-[repeat(4,minmax(0,150px))] max-md:grid-cols-3"
            value={prefs.sidebar}
            onChange={(v) => setPref("sidebar", v)}
            options={SIDEBARS.map((s) => ({
              id: s.id,
              name: s.name,
              note: s.note,
              preview: <Mini mode="current" sidebar={s.id} big {...mini} />,
            }))}
          />
        </Picker>
      </Section>

      <Section id="text" title="Text" status={status}>
        {/* Owner: Font (fixed-size tiles, as many per row as fit) and Text size on the
            left; the preview always on the right, as tall as both rows. */}
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(180px,20%)] md:gap-6">
          <div className={cn("@container flex min-w-0 flex-col", ROWS, "[&>*:first-child]:pt-0 [&>*:last-child]:pb-0")}>
            <Picker label="Font" help="8 fonts. Each tile is written in its own font.">
              <Tiles
                label="Font"
                grid="grid-cols-8 @max-[860px]:grid-cols-4 @max-[440px]:grid-cols-2"
                narrow
                value={prefs.font}
                onChange={(v) => setPref("font", v)}
                options={FONTS.map((f) => ({
                  id: f.id,
                  name: f.name,
                  font: f.family,
                  preview: (
                    <span className="flex w-full flex-col items-start" style={{ fontFamily: f.family }}>
                      <span className="text-[22px] leading-[1.1] font-semibold tracking-[-0.02em]">Aa</span>
                      <span className="max-w-full truncate text-[11px] text-muted-foreground">Agadir 09:40</span>
                    </span>
                  ),
                }))}
              />
            </Picker>
            <div className="flex items-center justify-between gap-5 max-md:flex-wrap max-md:gap-2.5">
              <RowLabel label="Text size" help="Bigger or smaller text everywhere." />
              <Segmented
                label="Text size"
                value={prefs.textSize}
                onChange={(v) => setPref("textSize", v)}
                options={[
                  { id: "sm", label: "Small" },
                  { id: "md", label: "Default" },
                  { id: "lg", label: "Large" },
                ]}
              />
            </div>
          </div>
          <TextPreview />
        </div>
      </Section>

      <Section id="comfort" title="Comfort" status={status}>
        <Row label="Density" help="Height of rows in menus, lists and tables.">
          <Segmented
            label="Density"
            value={prefs.density}
            onChange={(v) => setPref("density", v)}
            options={[
              { id: "comfortable", label: "Comfortable" },
              { id: "compact", label: "Compact" },
            ]}
          />
        </Row>
        <Row label="Reduce motion" help="No slides or fades. On by itself when your device asks for it." keepInline>
          <Switch aria-label="Reduce motion" checked={prefs.reduceMotion} onCheckedChange={(v) => setPref("reduceMotion", v)} />
        </Row>
        <Row label="Active item marker" help="A thin line on the left of the open page in the menu." keepInline>
          <span className="flex items-center gap-3">
            <MarkerSample on={prefs.activeMarker} />
            <Switch aria-label="Active item marker" checked={prefs.activeMarker} onCheckedChange={(v) => setPref("activeMarker", v)} />
          </span>
        </Row>
        <Row label="Open menu on hover" help="When the menu is folded, it opens while your mouse is on it." keepInline>
          <Switch aria-label="Open menu on hover" checked={prefs.menuOpenOnHover} onCheckedChange={(v) => setPref("menuOpenOnHover", v)} />
        </Row>
        <Row label="Sticky table headers" help="Column titles stay on top while you scroll a table." keepInline>
          <Switch aria-label="Sticky table headers" checked={prefs.stickyHeaders} onCheckedChange={(v) => setPref("stickyHeaders", v)} />
        </Row>
        <Row label="Show tooltips" help="Small hints when you point at icons and buttons." keepInline>
          <Switch aria-label="Show tooltips" checked={prefs.showTooltips} onCheckedChange={(v) => setPref("showTooltips", v)} />
        </Row>
      </Section>
    </div>
  );
}

/** Page header action (owner: top right, next to the title): reset everything, after a confirm. */
export function ResetPreferences() {
  const { reset } = usePrefs();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground max-sm:hidden">
        <IconSuccess className="size-3.5" />
        Changes save by themselves
      </span>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Reset to defaults
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Reset all appearance settings?"
        description="Template, mode, colour, shape, sidebar, text and comfort go back to the defaults."
        confirmLabel="Reset"
        pendingLabel="Resetting…"
        onConfirm={async () => reset()}
      />
    </div>
  );
}

// ---------- layout pieces ----------

function Section({
  id,
  title,
  status,
  children,
}: {
  id: PrefSection;
  title: string;
  status: ReturnType<typeof usePrefs>["status"];
  children: ReactNode;
}) {
  const mine = status?.section === id ? status.state : null;
  return (
    <section aria-labelledby={`${id}-title`} className="mb-[calc(var(--aw-section-gap)*0.8)]">
      {/* Owner: no cards. The title, then a thin line to the right edge. */}
      <div className="flex items-center gap-3">
        <h2 id={`${id}-title`} className="text-sm font-semibold whitespace-nowrap">
          {title}
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
        {/* "Saved" fades in for 2s after a successful save, at the end of the line. Success green
            (not the accent), readable in light and dark on every template. */}
        <span
          aria-live="polite"
          className={cn(
            "inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-[#15803d] transition-opacity duration-200 dark:text-[#4ade80]",
            mine === "saved" ? "opacity-100" : "hidden opacity-0"
          )}
        >
          {mine === "saved" && (
            <>
              <IconSuccess className="size-3.5" />
              Saved
            </>
          )}
        </span>
      </div>
      {mine === "error" && (
        <p role="alert" className="mt-1 inline-flex items-center gap-1.5 text-xs text-destructive">
          <IconDanger className="size-4" />
          Could not save. Try again.
        </p>
      )}
      <div className={cn("mt-1", ROWS)}>{children}</div>
    </section>
  );
}

/**
 * Owner: a 1px line (the normal divider colour) between the setting rows of a
 * section, with the same space above and below each line. No boxes.
 */
const ROWS = "divide-y divide-border [&>*]:py-4";

function RowLabel({ label, help }: { label: string; help: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] font-medium">{label}</div>
      <div className="text-[11.5px] text-muted-foreground">{help}</div>
    </div>
  );
}

/** Label + help on the left, control on the right (phone: control below, full width). */
function Row({
  label,
  help,
  keepInline,
  children,
}: {
  label: string;
  help: string;
  /** The switch rows stay on one line on phones. */
  keepInline?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-5 max-md:gap-2.5", !keepInline && "max-md:flex-wrap")}>
      <RowLabel label={label} help={help} />
      <div className={cn("flex-none", !keepInline && "max-md:w-full")}>{children}</div>
    </div>
  );
}

/** Label + help on top, the tiles under it. */
function Picker({ label, help, className, children }: { label: string; help: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2.5", className)}>
      <RowLabel label={label} help={help} />
      {children}
    </div>
  );
}

// ---------- controls ----------

/** Arrow keys move (and select) inside a radio group; only the selected one is in the Tab order. */
function useArrowKeys<T extends string>(ids: readonly T[], value: T, onChange: (v: T) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = (ids.indexOf(value) + step + ids.length) % ids.length;
    onChange(ids[index]);
    refs.current[index]?.focus();
  };
  return { refs, onKeyDown };
}

/** Radio dot (the tile's selection state, inside its inner card). */
function Radio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-3.5 flex-none place-items-center rounded-full border-[1.5px] border-foreground/30 bg-background",
        on && "border-primary bg-primary"
      )}
    >
      {on && <i className="size-[5px] rounded-full bg-primary-foreground" />}
    </span>
  );
}

// Owner: cards inside a card. The preview and the name each sit in an inner card,
// 5px in from the tile's edges and 5px apart, with a concentric corner (outer
// radius − 5px).
const TILE =
  "relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-muted/50 text-left outline-none transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_var(--ring)]";
const TILE_ON = "border-primary shadow-[0_0_0_1px_var(--primary),0_0_0_4px_var(--ring)] hover:border-primary";
const INNER =
  "mx-[5px] mb-[5px] mt-auto flex min-w-0 items-start gap-1.5 rounded-[max(0px,calc(var(--radius)-5px))] border bg-card px-2 py-1.5 transition-colors max-md:px-1.5 max-md:py-1";
const INNER_ON = "border-primary/35 bg-[color-mix(in_oklab,var(--primary)_7%,var(--card))]";

type TileOption<T extends string> = { id: T; name: string; note?: string; font?: string; preview: ReactNode };

function Tiles<T extends string>({
  label,
  grid,
  narrow,
  value,
  onChange,
  options,
}: {
  label: string;
  grid: string;
  /** Narrow tiles (Font, 8 equal columns): the radio sits above the name. */
  narrow?: boolean;
  value: T;
  onChange: (v: T) => void;
  options: TileOption<T>[];
}) {
  const keys = useArrowKeys(
    options.map((o) => o.id),
    value,
    onChange
  );
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={keys.onKeyDown} className={cn("grid w-full gap-2 max-md:gap-1.5", grid)}>
      {options.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              keys.refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.id)}
            className={cn(TILE, "gap-[5px]", on && TILE_ON)}
          >
            {/* Previews are pictures: the tile is named by its label below. Owner: no box around the
                preview (a clear 1px border keeps the content exactly where it was). */}
            <span aria-hidden className="m-[5px] mb-0 grid min-h-[64px] place-items-center border border-transparent p-1.5 max-md:min-h-12 max-md:p-1">
              {o.preview}
            </span>
            <span className={cn(INNER, narrow && "flex-col gap-1 px-1", on && INNER_ON)}>
              <span className="mt-px max-md:hidden">
                <Radio on={on} />
              </span>
              <span className="flex min-w-0 flex-col gap-px">
                <span
                  className={cn("leading-tight font-medium", narrow ? "h-[14px] text-[11px] leading-[14px] whitespace-nowrap" : "truncate text-[12.5px]")}
                  style={o.font ? { fontFamily: o.font } : undefined}
                >
                  {o.name}
                </span>
                {o.note && <span className="truncate text-[11px] text-muted-foreground max-md:hidden">{o.note}</span>}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: ReactNode }[];
}) {
  const keys = useArrowKeys(
    options.map((o) => o.id),
    value,
    onChange
  );
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={keys.onKeyDown}
      data-aw-control
      className="inline-flex gap-0.5 rounded-(--radius-control) border bg-muted/50 p-0.5 max-md:flex max-md:w-full"
    >
      {options.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              keys.refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.id)}
            className={cn(
              "h-[26px] rounded-[calc(var(--radius-control)-2px)] px-2.5 text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring max-md:h-10 max-md:flex-1",
              on && "bg-background font-medium text-foreground shadow-xs ring-1 ring-border dark:bg-accent"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------- theme & colour ----------

function TemplateTiles({ value, onChange }: { value: Template; onChange: (v: Template) => void }) {
  const keys = useArrowKeys(
    TEMPLATES.map((t) => t.id),
    value,
    onChange
  );
  return (
    <div
      role="radiogroup"
      aria-label="Template"
      onKeyDown={keys.onKeyDown}
      className="grid w-full grid-cols-[repeat(auto-fill,128px)] gap-2 max-md:grid-cols-3 max-md:gap-1.5"
    >
      {TEMPLATES.map((t, i) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              keys.refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(TILE, "gap-[5px] pt-[5px]", on && TILE_ON)}
          >
            <span className="flex flex-col px-[5px]">
              <TemplatePreview id={t.id} />
            </span>
            {/* No radio here: the names are long and the ring shows the choice. */}
            <span className={cn(INNER, "items-center py-1", on && INNER_ON)}>
              <span className="truncate text-[12px] leading-tight font-[550]">{t.name}</span>
              {t.id === "atlas" && <span className="rounded-sm bg-muted px-1 text-[10px] text-muted-foreground max-lg:hidden">Default</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A tiny app in the template's own colours, in the current light/dark mode. */
function TemplatePreview({ id }: { id: Template }) {
  return (
    <>
      {(["light", "dark"] as const).map((mode) => (
        <span
          key={mode}
          aria-hidden
          data-template={id}
          data-mode={mode}
          className={cn(
            "h-[52px] overflow-hidden rounded-[max(0px,calc(var(--radius)-5px))] border border-(--border) bg-(--background) max-md:h-11",
            mode === "light" ? "flex dark:hidden" : "hidden dark:flex"
          )}
        >
          <span className="flex w-[26%] flex-col gap-1 border-r border-(--border) bg-(--sidebar) p-1">
            <i className="h-1 rounded-full bg-(--primary)" />
            <i className="h-[3px] w-3/4 rounded-full bg-(--foreground) opacity-25" />
            <i className="h-[3px] w-3/4 rounded-full bg-(--foreground) opacity-25" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col justify-between p-1.5">
            <span className="flex flex-col gap-[3px] rounded-[3px] border border-(--border) bg-(--card) p-1">
              <i className="h-[3px] w-[70%] rounded-full bg-(--foreground) opacity-80" />
              <i className="h-[3px] w-[45%] rounded-full bg-(--muted-foreground) opacity-60" />
            </span>
            <span className="flex items-center gap-[3px]">
              <i className="mr-0.5 h-[7px] w-4 rounded-[2px] bg-(--primary)" />
              {[1, 2, 3, 4].map((n) => (
                <i key={n} className="size-[5px] rounded-full" style={{ background: `var(--chart-${n})` }} />
              ))}
            </span>
          </span>
        </span>
      ))}
    </>
  );
}

function Swatches({
  value,
  template,
  onChange,
}: {
  value: Preferences["accent"];
  template: Template;
  onChange: (v: Preferences["accent"]) => void;
}) {
  const ids = ["auto", ...ACCENTS.map((a) => a.id)] as Preferences["accent"][];
  const keys = useArrowKeys(ids, value, onChange);
  const swatch = (id: Preferences["accent"], i: number, name: string, dot: ReactNode) => {
    const on = id === value;
    return (
      <button
        key={id}
        ref={(el) => {
          keys.refs.current[i] = el;
        }}
        type="button"
        role="radio"
        aria-checked={on}
        tabIndex={on ? 0 : -1}
        onClick={() => onChange(id)}
        className="flex flex-col items-center gap-1 rounded-md py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring max-md:min-h-11"
      >
        <span className={cn("grid size-[26px] place-items-center rounded-full", on && "shadow-[0_0_0_2px_var(--card),0_0_0_3.5px_var(--primary)]")}>
          {dot}
        </span>
        <span className={cn("text-[10px] whitespace-nowrap text-muted-foreground", on && "font-medium text-foreground")}>{name}</span>
      </button>
    );
  };
  return (
    <div
      role="radiogroup"
      aria-label="Accent colour"
      onKeyDown={keys.onKeyDown}
      className="grid w-full grid-cols-[repeat(auto-fill,60px)] gap-x-0.5 gap-y-1 max-md:grid-cols-[repeat(auto-fill,minmax(56px,1fr))] max-md:w-full"
    >
      {/* "Template": the template's own colour (light and dark halves). */}
      {swatch(
        "auto",
        0,
        "Template",
        <span className="relative grid size-full place-items-center overflow-hidden rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.12)]">
          {(["light", "dark"] as const).map((mode) => (
            <span
              key={mode}
              data-template={template}
              data-mode={mode}
              className={cn(
                "absolute inset-0 place-items-center rounded-full bg-(--primary) text-(--primary-foreground)",
                mode === "light" ? "grid dark:hidden" : "hidden dark:grid"
              )}
            >
              {value === "auto" && <Check className="size-3" strokeWidth={3} aria-hidden />}
            </span>
          ))}
        </span>
      )}
      {ACCENTS.map((a, i) =>
        swatch(
          a.id,
          i + 1,
          a.name,
          <span
            className="grid size-full place-items-center rounded-full bg-(--sw) text-(--sw-fg) shadow-[inset_0_0_0_1px_rgba(0,0,0,.12)] dark:bg-(--sw-d) dark:text-(--sw-df)"
            style={{ "--sw": a.l, "--sw-fg": a.lf, "--sw-d": a.d, "--sw-df": a.df } as CSSProperties}
          >
            {a.id === value && <Check className="size-3" strokeWidth={3} aria-hidden />}
          </span>
        )
      )}
    </div>
  );
}

// ---------- layout previews ----------

/** A card with a field, a button and a chip, at that shape's corners (real size). */
function ShapePreview({ shape }: { shape: (typeof SHAPES)[number] }) {
  const ctl = shape.pill ? "999px" : `${Math.round(shape.r * 0.8)}px`;
  const squircle: CSSProperties = shape.squircle ? ({ cornerShape: "squircle" } as CSSProperties) : {};
  return (
    <span
      className="flex w-full max-w-[136px] flex-col gap-1.5 border bg-background p-2 shadow-[0_4px_10px_-6px_rgba(0,0,0,.2)] max-md:gap-1 max-md:p-1"
      style={{ borderRadius: `${Math.round(shape.r * 1.2)}px`, ...squircle }}
    >
      <span
        className="flex h-[22px] items-center overflow-hidden border bg-background px-2 text-[10.5px] whitespace-nowrap text-muted-foreground max-md:h-[18px] max-md:px-1 max-md:text-[9px]"
        style={{ borderRadius: ctl, ...squircle }}
      >
        Pickup time
      </span>
      <span className="flex items-center gap-1">
        <span
          className="inline-flex h-5 items-center bg-primary px-2 text-[10.5px] font-semibold text-primary-foreground max-md:h-4 max-md:px-1.5 max-md:text-[9px]"
          style={{ borderRadius: ctl, ...squircle }}
        >
          Save
        </span>
        <span className="inline-flex h-4 items-center rounded-full border border-primary/35 bg-brand-soft px-1.5 text-[9.5px] max-md:hidden">
          Confirmed
        </span>
      </span>
    </span>
  );
}

type MiniProps = {
  mode: "light" | "dark" | "system" | "current";
  sidebar: Preferences["sidebar"];
  template: Template;
  accent: (typeof ACCENTS)[number] | null;
  r: number;
  big?: boolean;
};

/** A tiny app (menu + page) in the current template: light, dark, system (split) and the 6 sidebar styles. */
function Mini({ mode, ...rest }: MiniProps) {
  if (mode === "system") {
    return (
      <span className="relative block aspect-[16/10] w-full max-w-[132px]">
        <span className="absolute inset-0 flex justify-center">
          <MiniApp dark={false} {...rest} />
        </span>
        <span className="absolute inset-0 flex justify-center [clip-path:inset(0_0_0_50%)]">
          <MiniApp dark {...rest} />
        </span>
      </span>
    );
  }
  if (mode === "current") {
    return (
      <>
        <span className="contents dark:hidden">
          <MiniApp dark={false} {...rest} />
        </span>
        <span className="hidden dark:contents">
          <MiniApp dark {...rest} />
        </span>
      </>
    );
  }
  return <MiniApp dark={mode === "dark"} {...rest} />;
}

function MiniApp({ dark, sidebar, template, accent, r, big }: Omit<MiniProps, "mode"> & { dark: boolean }) {
  // Colours come from the template block on this span (templates.css / globals.css).
  const acc = accent ? (dark ? accent.d : accent.l) : "var(--primary)";
  // Lined is square in the real app, so its preview has sharp corners everywhere.
  const square = sidebar === "lined";
  const R = (n: number) => (square ? "0px" : `${Math.max(0, (n * r) / 10)}px`);
  const line = "1px solid var(--border)";
  const bar = "color-mix(in oklab, var(--foreground) 22%, transparent)";
  const wrapBg: Record<Preferences["sidebar"], string> = {
    inset: "var(--sidebar)",
    flush: "var(--background)",
    floating: "var(--background)",
    lined: "var(--background)",
  };
  const panelCard: CSSProperties = { background: "var(--background)", border: line, borderRadius: R(7) };
  const sb: CSSProperties = {
    inset: { background: "var(--sidebar)" },
    flush: { background: "var(--sidebar)", borderRight: line },
    floating: { ...panelCard, borderRadius: R(6), margin: "4px 0 4px 4px" },
    lined: { background: "var(--sidebar)", borderRight: line },
  }[sidebar];
  const panel: CSSProperties = {
    inset: { ...panelCard, margin: "4px 4px 4px 0" },
    flush: { background: "var(--background)" },
    // Floating: only the menu is a card; the page sits on the page background, no border.
    floating: { margin: 4 },
    lined: { background: "var(--background)", padding: 0 },
  }[sidebar];
  return (
    <span
      data-template={template}
      data-mode={dark ? "dark" : "light"}
      className={cn("flex aspect-[16/10] w-full max-w-[132px] overflow-hidden shadow-[0_0_0_1px_rgba(0,0,0,.08),0_4px_10px_-6px_rgba(0,0,0,.25)]", !square && "rounded-md")}
      style={{ background: wrapBg[sidebar] }}
    >
      <span className="flex w-[34%] flex-col gap-1 px-[5px] py-1.5" style={sb}>
        {sidebar === "lined" ? (
          <span className="-mx-[5px] -mt-1.5 mb-[3px] flex h-[13px] items-center gap-1 px-[5px]" style={{ borderBottom: line }}>
            <i className="block size-[6px] rounded-[1.5px]" style={{ background: "var(--foreground)" }} />
            <i className="block h-[3px] w-[55%] rounded-sm" style={{ background: bar }} />
          </span>
        ) : (
          <span className="mb-[3px] block h-3" style={{ borderRadius: R(4), background: "var(--background)", border: line }} />
        )}
        <span className="flex h-2 items-center px-1" style={{ borderRadius: R(3), background: `color-mix(in oklab, ${acc} ${dark ? 22 : 13}%, transparent)` }}>
          <i className="block h-[3px] w-[70%] rounded-sm" style={{ background: acc }} />
        </span>
        {[0, 1, 2].map((k) => (
          <span key={k} className="flex h-2 items-center px-1">
            <i className="block h-[3px] w-[70%] rounded-sm" style={{ background: bar }} />
          </span>
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-2" style={panel}>
        {sidebar === "lined" ? (
          <span className="flex h-[13px] flex-none items-center px-1.5" style={{ borderBottom: line }}>
            <i className="block h-[3px] w-[40%] rounded-sm" style={{ background: "var(--foreground)" }} />
          </span>
        ) : (
          <span className="block h-[5px] w-[45%] rounded-sm" style={{ background: "var(--foreground)" }} />
        )}
        <span className={cn("grid max-h-[34px] flex-1 grid-cols-2 gap-[5px]", sidebar === "lined" && "mx-1.5")}>
          {[0, 1].map((k) => (
            <span key={k} className="block min-h-[18px]" style={{ border: line, background: "var(--muted)", borderRadius: R(5) }} />
          ))}
        </span>
        {big && (
          <span className={cn("mt-auto block h-[9px] w-[34%] flex-none", sidebar === "lined" && "mb-1.5 ml-1.5")} style={{ background: acc, borderRadius: R(3) }} />
        )}
      </span>
    </span>
  );
}

/**
 * Mode tiles (owner): a loading-style skeleton of the app in that mode's own colours, with a soft
 * pulse (like shadcn Skeleton). Reduce motion stops the pulse (globals.css stops all animation).
 */
function ModeSkeleton({ mode, template }: { mode: "light" | "dark" | "system"; template: Template }) {
  if (mode === "system") {
    return (
      <span className="relative block aspect-[16/10] w-full max-w-[132px]">
        <span className="absolute inset-0 flex justify-center">
          <SkeletonApp dark={false} template={template} />
        </span>
        <span className="absolute inset-0 flex justify-center [clip-path:inset(0_0_0_50%)]">
          <SkeletonApp dark template={template} />
        </span>
      </span>
    );
  }
  return <SkeletonApp dark={mode === "dark"} template={template} />;
}

function SkeletonApp({ dark, template }: { dark: boolean; template: Template }) {
  // One skeleton bone: the template's foreground at low strength, pulsing.
  const bone =
    "block animate-pulse rounded-[3px] bg-[color-mix(in_oklab,var(--foreground)_13%,transparent)] motion-reduce:animate-none";
  return (
    <span
      data-template={template}
      data-mode={dark ? "dark" : "light"}
      className="flex aspect-[16/10] w-full max-w-[132px] gap-[5px] overflow-hidden rounded-md bg-(--sidebar) p-[5px] shadow-[0_0_0_1px_rgba(0,0,0,.08),0_4px_10px_-6px_rgba(0,0,0,.25)]"
    >
      <span className="flex w-[28%] flex-col gap-[5px] pt-0.5">
        <i className={cn(bone, "h-2.5 rounded-[4px]")} />
        <i className={cn(bone, "mt-0.5 h-[5px] w-[85%]")} />
        <i className={cn(bone, "h-[5px] w-[70%]")} />
        <i className={cn(bone, "h-[5px] w-[78%]")} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[5px] rounded-[5px] border border-(--border) bg-(--background) p-[6px]">
        <i className={cn(bone, "h-[5px] w-[50%]")} />
        <span className="grid flex-1 grid-cols-2 gap-[5px]">
          <i className={cn(bone, "h-full rounded-[4px]")} />
          <i className={cn(bone, "h-full rounded-[4px]")} />
        </span>
        <i className={cn(bone, "h-[5px] w-[70%]")} />
      </span>
    </span>
  );
}

// ---------- text & comfort ----------

/** Live text sample in the chosen font and size; it fills its cell (owner). */
function TextPreview() {
  return (
    <div className="flex h-full w-full flex-col rounded-lg bg-muted/50 p-3">
      <p className="text-[10px] tracking-[0.06em] text-muted-foreground uppercase">Preview</p>
      <p className="mt-1.5 text-base leading-tight font-semibold">Trip #2418</p>
      <p className="mt-1">
        <span className="rounded-full border border-primary/35 bg-brand-soft px-1.5 py-px text-xs">Confirmed</span>
      </p>
      <p className="mt-2 text-sm">Pickup 09:40 at Menara airport</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Youssef Alami · Dacia Logan 12-A-345</p>
      <p className="mt-auto pt-3 text-xs text-muted-foreground">Agadir → Taghazout · 2 adults, 1 child · 3 bags</p>
    </div>
  );
}

/** The "General" sub-item, with or without the marker line. */
function MarkerSample({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      data-aw-control
      className={cn(
        "inline-flex h-[26px] items-center rounded-(--radius-control) bg-brand-soft px-2.5 text-xs font-medium max-md:hidden",
        on && "shadow-[inset_2px_0_0_var(--primary)]"
      )}
    >
      General
    </span>
  );
}
