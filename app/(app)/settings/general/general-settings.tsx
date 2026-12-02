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
import {
  ACCENTS,
  AUTO_ACCENT_NAME,
  COLOUR_TOP,
  COPY,
  DENSITIES,
  FONTS,
  GRID,
  INNER,
  INNER_NARROW,
  MARKER_SAMPLE,
  MINI_BOX,
  MODES,
  Picker,
  PREVIEW_BOX,
  Row,
  RowLabel,
  Section as SectionFrame,
  SEGMENT,
  SEGMENTED,
  shapeCorners,
  SHAPES,
  SIDEBARS,
  SWATCH,
  SWATCH_DOT,
  SWATCH_NAME,
  SWITCHES,
  TEMPLATE_CHIP,
  TEMPLATE_NAME,
  TEMPLATE_PREVIEW,
  TEMPLATES,
  TEXT_GRID,
  TEXT_LEFT,
  TEXT_SIZE_ROW,
  TEXT_SIZES,
  TILE as TILE_BOX,
  TILE_NAME,
  TILE_NAME_SIZE,
  TILE_NOTE,
  TILE_PREVIEW,
} from "./parts";

// Settings › General (design/general/SPEC.md + SPEC-templates.md + SPEC-v3.md,
// with the owner's changes: no Icons section, no cards (a line after each
// section title), Mode + Accent on one row, the marker in Comfort, Text in one
// row with a preview). Every choice applies at once and saves itself.
// Texts, lists and sizes live in ./parts, shared with the loader (general-loader.tsx).

type Template = Preferences["template"];

export function GeneralSettings() {
  const { prefs, setPref, setPrefs, status } = usePrefs();
  const shape = SHAPES.find((s) => s.id === prefs.shape) ?? SHAPES[2];
  const accent = ACCENTS.find((a) => a.id === prefs.accent) ?? null;
  const mini = { template: prefs.template, accent, r: shape.r };

  return (
    <div className="pb-4">
      <Section id="colour" title="Theme & colour" status={status}>
        {/* Owner: Mode and Accent colour on one row, then Template. */}
        <div className={COLOUR_TOP}>
          <Picker label={COPY.mode.label} help={COPY.mode.help}>
            <Tiles
              label={COPY.mode.label}
              grid={GRID.mode}
              value={prefs.theme}
              onChange={(v) => setPref("theme", v)}
              options={MODES.map((m) => ({
                id: m.id,
                name: m.name,
                preview: <ModeSkeleton mode={m.id} template={prefs.template} />,
              }))}
            />
          </Picker>
          <Picker label={COPY.accent.label} help={COPY.accent.help(prefs.template)}>
            <Swatches value={prefs.accent} template={prefs.template} onChange={(v) => setPref("accent", v)} />
          </Picker>
        </div>
        <Picker label={COPY.template.label} help={COPY.template.help}>
          <TemplateTiles value={prefs.template} onChange={(v) => setPrefs({ template: v, accent: "auto" })} />
        </Picker>
      </Section>

      <Section id="layout" title="Layout" status={status}>
        <Picker label={COPY.shape.label} help={COPY.shape.help}>
          <Tiles
            label={COPY.shape.label}
            grid={GRID.shape}
            value={prefs.shape}
            onChange={(v) => setPref("shape", v)}
            options={SHAPES.map((s) => ({ id: s.id, name: s.name, note: s.note, preview: <ShapePreview shape={s} /> }))}
          />
        </Picker>
        <Picker label={COPY.sidebar.label} help={COPY.sidebar.help}>
          <Tiles
            label={COPY.sidebar.label}
            grid={GRID.sidebar}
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
        {/* Owner: Font (8 equal tiles) and Text size on the left; the preview always on the
            right, as tall as both rows. */}
        <div className={TEXT_GRID}>
          <div className={TEXT_LEFT}>
            <Picker label={COPY.font.label} help={COPY.font.help}>
              <Tiles
                label={COPY.font.label}
                grid={GRID.font}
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
            <div className={TEXT_SIZE_ROW}>
              <RowLabel label={COPY.textSize.label} help={COPY.textSize.help} />
              <Segmented label={COPY.textSize.label} value={prefs.textSize} onChange={(v) => setPref("textSize", v)} options={TEXT_SIZES} />
            </div>
          </div>
          <TextPreview />
        </div>
      </Section>

      <Section id="comfort" title="Comfort" status={status}>
        <Row label={COPY.density.label} help={COPY.density.help}>
          <Segmented label={COPY.density.label} value={prefs.density} onChange={(v) => setPref("density", v)} options={DENSITIES} />
        </Row>
        {SWITCHES.map((s) => {
          const toggle = <Switch aria-label={s.label} checked={prefs[s.key]} onCheckedChange={(v) => setPref(s.key, v)} />;
          return (
            <Row key={s.key} label={s.label} help={s.help} keepInline>
              {s.key === "activeMarker" ? (
                <span className="flex items-center gap-3">
                  <MarkerSample on={prefs.activeMarker} />
                  {toggle}
                </span>
              ) : (
                toggle
              )}
            </Row>
          );
        })}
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

/** The shared section frame, with the save state: "Saved" after the line, or an error under it. */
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
    <SectionFrame
      id={id}
      title={title}
      aside={
        // "Saved" fades in for 2s after a successful save, at the end of the line. Success green
        // (not the accent), readable in light and dark on every template.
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
      }
      below={
        mine === "error" && (
          <p role="alert" className="mt-1 inline-flex items-center gap-1.5 text-xs text-destructive">
            <IconDanger className="size-4" />
            Could not save. Try again.
          </p>
        )
      }
    >
      {children}
    </SectionFrame>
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

// The tiles: the shared sizes (./parts) plus hover, focus and the selected state.
const TILE = cn(
  TILE_BOX,
  "outline-none transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_var(--ring)]"
);
const TILE_ON = "border-primary shadow-[0_0_0_1px_var(--primary),0_0_0_4px_var(--ring)] hover:border-primary";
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
    <div role="radiogroup" aria-label={label} onKeyDown={keys.onKeyDown} className={cn(GRID.tiles, grid)}>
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
            <span aria-hidden className={TILE_PREVIEW}>
              {o.preview}
            </span>
            <span className={cn(INNER, "transition-colors", narrow && INNER_NARROW, on && INNER_ON)}>
              <span className="mt-px max-md:hidden">
                <Radio on={on} />
              </span>
              <span className="flex min-w-0 flex-col gap-px">
                <span
                  className={cn(TILE_NAME, narrow ? TILE_NAME_SIZE.narrow : TILE_NAME_SIZE.wide)}
                  style={o.font ? { fontFamily: o.font } : undefined}
                >
                  {o.name}
                </span>
                {o.note && <span className={cn(TILE_NOTE, "text-muted-foreground")}>{o.note}</span>}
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
  options: readonly { id: T; label: ReactNode }[];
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
      className={cn(SEGMENTED, "bg-muted/50")}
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
              SEGMENT,
              "text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring",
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
      className={GRID.template}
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
              <span className={TEMPLATE_NAME}>{t.name}</span>
              {t.id === "atlas" && <span className={cn(TEMPLATE_CHIP, "bg-muted text-muted-foreground")}>Default</span>}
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
            TEMPLATE_PREVIEW,
            "overflow-hidden border border-(--border) bg-(--background)",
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
        className={cn(SWATCH, "outline-none focus-visible:ring-3 focus-visible:ring-ring")}
      >
        <span className={cn("grid place-items-center", SWATCH_DOT, on && "shadow-[0_0_0_2px_var(--card),0_0_0_3.5px_var(--primary)]")}>
          {dot}
        </span>
        <span className={cn(SWATCH_NAME, "text-muted-foreground", on && "font-medium text-foreground")}>{name}</span>
      </button>
    );
  };
  return (
    <div
      role="radiogroup"
      aria-label="Accent colour"
      onKeyDown={keys.onKeyDown}
      className={GRID.accent}
    >
      {/* "Template": the template's own colour (light and dark halves). */}
      {swatch(
        "auto",
        0,
        AUTO_ACCENT_NAME,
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
  const { card, control: ctl } = shapeCorners(shape);
  const squircle: CSSProperties = shape.squircle ? ({ cornerShape: "squircle" } as CSSProperties) : {};
  return (
    <span
      className="flex w-full max-w-[136px] flex-col gap-1.5 border bg-background p-2 shadow-[0_4px_10px_-6px_rgba(0,0,0,.2)] max-md:gap-1 max-md:p-1"
      style={{ borderRadius: card, ...squircle }}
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
      <span className={cn("relative block", MINI_BOX)}>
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
      className={cn("flex overflow-hidden", MINI_BOX, "shadow-[0_0_0_1px_rgba(0,0,0,.08),0_4px_10px_-6px_rgba(0,0,0,.25)]", !square && "rounded-md")}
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
      <span className={cn("relative block", MINI_BOX)}>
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
      className={cn(MINI_BOX, "flex gap-[5px] overflow-hidden rounded-md bg-(--sidebar) p-[5px] shadow-[0_0_0_1px_rgba(0,0,0,.08),0_4px_10px_-6px_rgba(0,0,0,.25)]")}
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
    <div className={PREVIEW_BOX}>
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
        MARKER_SAMPLE,
        "bg-brand-soft",
        on && "shadow-[inset_2px_0_0_var(--primary)]"
      )}
    >
      General
    </span>
  );
}
