"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { IconDanger, IconSuccess } from "@/components/app/icons";
import { useMyRole } from "@/components/app/permissions";
import { usePrefs, type PrefField, type PrefSection } from "@/components/app/preferences-provider";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { UnsavedBar, useLeaveWarning } from "@/components/app/unsaved-bar";
import * as Isx from "iconsax-react";
import { Check, X } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { allNavCountsPatch, MAX_CUSTOM_ACCENTS, navCountsShown, navCountsState, oneNavCountPatch, parseHex, type Preferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { sp } from "@/lib/px";
import {
  AUTO_ACCENT_NAME,
  COLOUR_TOP,
  COPY,
  CUSTOM_ACCENT_NAME,
  customShades,
  DENSITIES,
  FAVICON_COPY,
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
  HEX_EXAMPLE,
  SIDEBARS,
  SWATCH,
  SWATCH_DOT,
  SWATCH_MINI,
  SWATCH_NAME,
  SWITCHES,
  NavCountRows,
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
import { FaviconSection, useFaviconDraft } from "./favicon-section";

// Settings › General (design/general/SPEC.md + SPEC-templates.md + SPEC-v3.md,
// with the owner's changes: no Icons section, no cards (a line after each
// section title), Mode + Accent on one row, the marker in Comfort, Text in one
// row with a preview). Every choice applies at once and saves itself.
// Texts, lists and sizes live in ./parts, shared with the loader (general-loader.tsx).

type Template = Preferences["template"];

/** One line (owner): "Mode not saved", "Template, Shape and Sidebar not saved", "Template, Shape, Sidebar and 3 more not saved". */
function notSavedLine(names: string[]) {
  const head = names.length <= 3 ? names.slice(0, -1).join(", ") : names.slice(0, 3).join(", ");
  const tail = names.length <= 3 ? names[names.length - 1] : `${names.length - 3} more`;
  return names.length === 1 ? `${names[0]} not saved` : `${head} and ${tail} not saved`;
}

/** The bar's names for the changed fields (in page order). */
const FIELD_NAMES: Record<PrefField, string> = {
  theme: COPY.mode.label,
  accent: COPY.accent.label,
  customAccents: "Saved colours",
  template: COPY.template.label,
  shape: COPY.shape.label,
  sidebar: COPY.sidebar.label,
  font: COPY.font.label,
  textSize: COPY.textSize.label,
  density: COPY.density.label,
  navCountModules: "Counters per item",
  ...(Object.fromEntries(SWITCHES.map((w) => [w.key, w.label])) as Record<(typeof SWITCHES)[number]["key"], string>),
};

export function GeneralSettings() {
  // The page shows the SELECTIONS (draft); the app keeps the saved look until Save.
  const { prefs: saved, draft: prefs, setPref, setPrefs, status, changed, commit, discard, subMenuHoverKnown, navCountsKnown, productTabsKnown, optionsAccordionKnown } = usePrefs();
  const fav = useFaviconDraft();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const dirty = (k: PrefField) => changed.includes(k);
  const names = [...(fav.draft ? [FAVICON_COPY.section] : []), ...changed.map((k) => FIELD_NAMES[k])];
  const count = names.length;
  // Owner: every change on this page waits for Save; leaving with changes asks first.
  useLeaveWarning(count > 0);
  // Leaving the page drops the preview (the provider does it on the route change).

  async function saveAll() {
    setSaving(true);
    setSaveError(null);
    try {
      // ONE preferences PUT, then the favicon (if staged).
      if (changed.length) await commit();
      if (fav.draft) await fav.save();
      setToast({ id: Date.now(), text: count === 1 ? "Saved. 1 change." : `Saved. ${count} changes.` });
    } catch (err) {
      setSaveError(err instanceof Error && err.message ? err.message : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }
  function discardAll() {
    setSaveError(null);
    discard();
    fav.discard();
  }
  const shape = SHAPES.find((s) => s.id === prefs.shape) ?? SHAPES[2];
  const accent = prefs.accent === "auto" ? null : customShades(prefs.accent);
  const mini = { template: prefs.template, accent, r: shape.r };
  const owner = useMyRole() === "OWNER";

  return (
    <div className="pb-4">
      {/* Owner only, first (owner): the workspace favicon. */}
      {owner && <FaviconSection fav={fav} />}
      <Section id="colour" title="Theme & colour" status={status}>
        {/* Owner: Mode and Accent colour on one row, then Template. */}
        <div className={COLOUR_TOP}>
          <Picker label={COPY.mode.label} help={COPY.mode.help} changed={dirty("theme")}>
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
          <Picker label={COPY.accent.label} help={COPY.accent.help(prefs.template)} changed={dirty("accent") || dirty("customAccents")}>
            <AccentPicker
              value={prefs.accent}
              saved={prefs.customAccents}
              template={prefs.template}
              onChange={(accent, customAccents) => setPrefs(customAccents ? { accent, customAccents } : { accent })}
            />
          </Picker>
        </div>
        <Picker label={COPY.template.label} help={COPY.template.help} changed={dirty("template")}>
          <TemplateTiles value={prefs.template} onChange={(v) => v !== prefs.template && setPrefs({ template: v, accent: "auto" })} />
        </Picker>
      </Section>

      <Section id="layout" title="Layout" status={status}>
        <Picker label={COPY.shape.label} help={COPY.shape.help} changed={dirty("shape")}>
          <Tiles
            label={COPY.shape.label}
            grid={GRID.shape}
            value={prefs.shape}
            onChange={(v) => setPref("shape", v)}
            options={SHAPES.map((s) => ({ id: s.id, name: s.name, note: s.note, preview: <ShapePreview shape={s} /> }))}
          />
        </Picker>
        <Picker label={COPY.sidebar.label} help={COPY.sidebar.help} changed={dirty("sidebar")}>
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
            <Picker label={COPY.font.label} help={COPY.font.help} changed={dirty("font")}>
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
                      <span className="text-[calc(var(--aw-px)*22)] leading-[1.1] font-semibold tracking-[-0.02em]">Aa</span>
                      <span className="max-w-full truncate text-[calc(var(--aw-px)*11)] text-muted-foreground">Agadir 09:40</span>
                    </span>
                  ),
                }))}
              />
            </Picker>
            <div className={TEXT_SIZE_ROW}>
              <RowLabel label={COPY.textSize.label} help={COPY.textSize.help} changed={dirty("textSize")} />
              <Segmented label={COPY.textSize.label} value={prefs.textSize} onChange={(v) => setPref("textSize", v)} options={TEXT_SIZES} />
            </div>
          </div>
          <TextPreview />
        </div>
      </Section>

      <Section id="comfort" title="Comfort" status={status}>
        <Row label={COPY.density.label} help={COPY.density.help} changed={dirty("density")}>
          <Segmented label={COPY.density.label} value={prefs.density} onChange={(v) => setPref("density", v)} options={DENSITIES} />
        </Row>
        {SWITCHES.map((s) => {
          // "Open sub-menus on hover" needs the backend field: an older backend refuses it, so the switch stays off and locked.
          // "Product page in tabs" too (batch: productTabs), and "One option open at a time" (optionsAccordion).
          const locked = (s.key === "subMenuOpenOnHover" && !subMenuHoverKnown) || (s.key === "productTabs" && !productTabsKnown) || (s.key === "optionsAccordion" && !optionsAccordionKnown);
          // "Show counters" is an "all" switch over the items below (on / mixed "–" / off); a click from mixed turns all on.
          const counts = s.key === "showNavCounts" && navCountsKnown ? navCountsState(prefs) : null;
          const toggle = counts ? (
            <Switch aria-label={s.label} checked={counts === "on"} mixed={counts === "mixed"} onCheckedChange={() => setPrefs(allNavCountsPatch(counts !== "on"))} />
          ) : (
            <Switch aria-label={s.label} checked={prefs[s.key]} disabled={locked} onCheckedChange={(v) => setPref(s.key, v)} />
          );
          return (
            <Row
              key={s.key}
              label={s.label}
              help={locked ? `${s.help} Coming soon: needs a server update.` : s.help}
              changed={dirty(s.key)}
              keepInline
              below={
                s.key === "showNavCounts" && (
                  <NavCountRows
                    values={navCountsShown(prefs)}
                    saved={navCountsShown(saved)}
                    known={navCountsKnown}
                    onChange={(id, on) => setPrefs(oneNavCountPatch(prefs, id, on))}
                  />
                )
              }
            >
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
      {/* The page's one "not saved" bar (fixed at the bottom, as on the other pages). */}
      {count > 0 && (
        <UnsavedBar title={notSavedLine(names)} error={saveError} pending={saving || fav.saving} onDiscard={discardAll} onSave={() => void saveAll()}>
          {/* Desktop: the names, cut with "…"; phones: the count (the names would be cut to nothing). */}
          <span className="max-md:hidden">{notSavedLine(names)}</span>
          <span className="md:hidden">{count === 1 ? "1 change not saved" : `${count} changes not saved`}</span>
        </UnsavedBar>
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/** Page header action (owner: top right, next to the title): reset everything, after a confirm. */
/** "Reset to defaults": only staged like any change (Save or Discard in the bar). */
export function ResetPreferences() {
  const { reset } = usePrefs();
  return (
    <Button variant="outline" size="sm" onClick={reset}>
      Reset to defaults
    </Button>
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
        "grid size-3.5 flex-none place-items-center rounded-full border-[calc(var(--aw-px)*1.5)] border-foreground/30 bg-background",
        on && "border-primary bg-primary"
      )}
    >
      {on && <i className="size-[calc(var(--aw-px)*5)] rounded-full bg-primary-foreground" />}
    </span>
  );
}

// The tiles: the shared sizes (./parts) plus hover, focus and the selected state.
const TILE = cn(
  TILE_BOX,
  "outline-none transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:border-primary focus-visible:shadow-[0_0_0_calc(var(--aw-px)*3)_var(--ring)]"
);
const TILE_ON = "border-primary shadow-[0_0_0_1px_var(--primary),0_0_0_calc(var(--aw-px)*4)_var(--ring)] hover:border-primary";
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
            className={cn(TILE, "gap-[calc(var(--aw-px)*5)]", on && TILE_ON)}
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
            className={cn(TILE, "gap-[calc(var(--aw-px)*5)] pt-[calc(var(--aw-px)*5)]", on && TILE_ON)}
          >
            <span className="flex flex-col px-[calc(var(--aw-px)*5)]">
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
            <i className="h-[calc(var(--aw-px)*3)] w-3/4 rounded-full bg-(--foreground) opacity-25" />
            <i className="h-[calc(var(--aw-px)*3)] w-3/4 rounded-full bg-(--foreground) opacity-25" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col justify-between p-1.5">
            <span className="flex flex-col gap-[calc(var(--aw-px)*3)] rounded-[calc(var(--aw-px)*3)] border border-(--border) bg-(--card) p-1">
              <i className="h-[calc(var(--aw-px)*3)] w-[70%] rounded-full bg-(--foreground) opacity-80" />
              <i className="h-[calc(var(--aw-px)*3)] w-[45%] rounded-full bg-(--muted-foreground) opacity-60" />
            </span>
            <span className="flex items-center gap-[calc(var(--aw-px)*3)]">
              <i className="mr-0.5 h-[calc(var(--aw-px)*7)] w-4 rounded-[calc(var(--aw-px)*2)] bg-(--primary)" />
              {[1, 2, 3, 4].map((n) => (
                <i key={n} className="size-[calc(var(--aw-px)*5)] rounded-full" style={{ background: `var(--chart-${n})` }} />
              ))}
            </span>
          </span>
        </span>
      ))}
    </>
  );
}

/**
 * Owner: round swatches. "Template" (the template's own colour), then the saved
 * custom colours (at most 8), then a dashed "+" that opens a tiny popover with a
 * hex field: Apply adds the colour and selects it. A click selects a saved
 * colour (all pages, saved to the account). Each saved colour has a small ×
 * (hover; long press on phones; Delete key) that removes it at once; removing
 * the selected one goes back to Template.
 */
function AccentPicker({
  value,
  saved,
  template,
  onChange,
}: {
  value: Preferences["accent"];
  saved: Preferences["customAccents"];
  template: Template;
  /** The new accent, and the new saved list when it changed. */
  onChange: (accent: Preferences["accent"], customAccents?: Preferences["customAccents"]) => void;
}) {
  // (A custom accent saved before the list existed is in `saved` already: normalizePrefs.)
  const list = saved;
  const full = list.length >= MAX_CUSTOM_ACCENTS;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  /** Phones: the circle whose × shows after a long press. */
  const [armed, setArmed] = useState<string | null>(null);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const typed = parseHex(text);
  const preview = typed ? customShades(typed) : null;

  const ids = ["auto", ...list] as Preferences["accent"][];
  const keys = useArrowKeys(ids, value, (id) => onChange(id));
  /** Arrow keys move between the circles (Template + the saved ones). */
  function bindRef(i: number) {
    return (el: HTMLButtonElement | null) => {
      keys.refs.current[i] = el;
    };
  }

  function openAdd() {
    if (full) return;
    setText("");
    setError(false);
    setOpen(true);
    setTimeout(() => field.current?.focus(), 50);
  }
  /** Apply: adds the colour (or picks it if it is already saved) and selects it. False keeps the popover open. */
  function apply(): boolean {
    if (!typed) {
      setError(true);
      field.current?.focus();
      return false;
    }
    if (list.includes(typed)) {
      if (typed !== value) onChange(typed);
    } else onChange(typed, [...list, typed].slice(-MAX_CUSTOM_ACCENTS));
    return true;
  }
  function remove(hex: `#${string}`) {
    setArmed(null);
    onChange(value === hex ? "auto" : value, list.filter((h) => h !== hex));
  }

  // Owner: the selected swatch has ONE ring (a gap, then the accent), and no hairline inside it.
  const ring = "ring-2 ring-primary ring-offset-2 ring-offset-card";
  const hairline = "shadow-[inset_0_0_0_1px_rgba(0,0,0,.12)]";
  // Owner: the names sit OUTSIDE the clickable swatch (plain, selectable text), all with the
  // same class as "Template" (a hex code is as small as the word "Template").
  const label = (on: boolean, name: string) => (
    <span className={cn(SWATCH_NAME, "cursor-text text-muted-foreground select-text", on && "font-medium text-foreground")}>{name}</span>
  );
  // The swatch itself: the shape setting's control corner (Pill = round), like the other controls.
  const dotButton = "rounded-(--radius-control) outline-none focus-visible:ring-3 focus-visible:ring-ring";

  return (
    <div role="radiogroup" aria-label="Accent colour" onKeyDown={keys.onKeyDown} className={GRID.accent}>
      {/* "Template": the template's own colour (light and dark halves). */}
      <div className={SWATCH}>
        <button
          ref={bindRef(0)}
          type="button"
          role="radio"
          aria-checked={value === "auto"}
          aria-label={AUTO_ACCENT_NAME}
          tabIndex={value === "auto" ? 0 : -1}
          onClick={() => value !== "auto" && onChange("auto")}
          className={cn("grid place-items-center", SWATCH_DOT, dotButton, value === "auto" && ring)}
        >
          <span className={cn("relative grid size-full place-items-center overflow-hidden rounded-[inherit]", value !== "auto" && hairline)}>
            {(["light", "dark"] as const).map((mode) => (
              <span
                key={mode}
                data-template={template}
                data-mode={mode}
                className={cn(
                  "absolute inset-0 place-items-center rounded-[inherit] bg-(--primary) text-(--primary-foreground)",
                  mode === "light" ? "grid dark:hidden" : "hidden dark:grid"
                )}
              >
                {value === "auto" && <Check className="size-3" strokeWidth={3} aria-hidden />}
              </span>
            ))}
          </span>
        </button>
        {label(value === "auto", AUTO_ACCENT_NAME)}
      </div>

      {/* The saved colours. */}
      {list.map((hex, i) => {
        const on = value === hex;
        const shades = customShades(hex);
        return (
          <div key={hex} className={cn(SWATCH, "group/sw relative")}>
            <button
              ref={bindRef(i + 1)}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`Custom colour ${hex}`}
              tabIndex={on ? 0 : -1}
              onClick={() => {
                if (longPressed.current) {
                  longPressed.current = false;
                  return;
                }
                setArmed(null);
                // The selected one again: nothing changes.
                if (hex !== value) onChange(hex);
              }}
              onKeyDown={(e) => {
                if (e.key === "Delete" || e.key === "Backspace") {
                  e.preventDefault();
                  remove(hex);
                }
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== "touch") return;
                longPressed.current = false;
                press.current = setTimeout(() => {
                  longPressed.current = true;
                  setArmed(hex);
                }, 500);
              }}
              onPointerUp={() => press.current && clearTimeout(press.current)}
              onPointerLeave={() => press.current && clearTimeout(press.current)}
              onContextMenu={(e) => e.preventDefault()}
              className={cn("grid place-items-center select-none [-webkit-touch-callout:none]", SWATCH_DOT, dotButton, on && ring)}
            >
              <span
                className={cn("grid size-full place-items-center rounded-[inherit] bg-(--sw) text-(--sw-fg) dark:bg-(--sw-d) dark:text-(--sw-dfg)", !on && hairline)}
                style={{ "--sw": shades.hex, "--sw-d": shades.hex, "--sw-fg": readableOn(hex), "--sw-dfg": readableOn(hex) } as CSSProperties}
              >
                {on && <Check className="size-3" strokeWidth={3} aria-hidden />}
              </span>
            </button>
            {label(on, hex)}
            {/* × : hover (mouse), long press (touch); removes at once. */}
            <button
              type="button"
              aria-label={`Delete colour ${hex}`}
              title="Delete colour"
              tabIndex={-1}
              onClick={() => remove(hex)}
              className={cn(
                "absolute top-0 right-1.5 grid size-4 place-items-center rounded-full border bg-background text-muted-foreground shadow-sm transition-opacity hover:border-destructive/40 hover:text-destructive max-md:size-5",
                armed === hex ? "opacity-100" : "pointer-events-none opacity-0 group-hover/sw:pointer-events-auto group-hover/sw:opacity-100"
              )}
            >
              <X className="size-2.5" strokeWidth={3} aria-hidden />
            </button>
          </div>
        );
      })}

      {/* "+": add a colour (hidden at 8). */}
      {!full && (
        <div className={SWATCH}>
          <button
            ref={anchor}
            type="button"
            aria-label="Add a custom colour"
            onClick={openAdd}
            className={cn("grid place-items-center border-[calc(var(--aw-px)*1.5)] border-dashed border-muted-foreground/55 text-muted-foreground", SWATCH_DOT, dotButton)}
          >
            <Isx.Add variant="Linear" className="size-4" color="currentColor" aria-hidden />
          </button>
          {label(false, CUSTOM_ACCENT_NAME)}
        </div>
      )}

      {/* Owner: a tiny popover at the circles' scale: one small hex field with its swatch + a check button.
          Enter applies, Esc closes. */}
      <Popover.Root open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <Popover.Portal>
          <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={6} className="isolate z-50 outline-none">
            <Popover.Popup
              aria-label="Add a custom colour"
              className="aw-layer w-[calc(var(--aw-px)*212)] max-w-[calc(100vw-2rem)] rounded-lg bg-popover p-2 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
            >
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2">
                    {preview ? (
                      <span className={cn(SWATCH_MINI, "size-3.5 bg-(--sw)")} style={{ "--sw": preview.hex } as CSSProperties} />
                    ) : (
                      <span className={cn(SWATCH_MINI, "size-3.5 border border-dashed border-muted-foreground/60 shadow-none")} />
                    )}
                  </span>
                  <Input
                    ref={field}
                    aria-label="Hex code"
                    aria-invalid={error || undefined}
                    aria-describedby={error ? "accent-hex-error" : undefined}
                    placeholder={HEX_EXAMPLE}
                    maxLength={7}
                    spellCheck={false}
                    autoComplete="off"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setError(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (apply()) setOpen(false);
                      }
                    }}
                    className="h-7 rounded-md pr-1.5 pl-7 font-mono text-xs max-md:h-8 md:text-xs"
                  />
                </div>
                <Button type="button" size="icon-sm" aria-label="Apply" className="size-7 max-md:size-8" onClick={() => apply() && setOpen(false)}>
                  <Check className="size-3.5" strokeWidth={3} />
                </Button>
              </div>
              {error && (
                <p id="accent-hex-error" className="mt-1 truncate text-xs text-destructive">
                  3 or 6 hex digits, like {HEX_EXAMPLE}
                </p>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

/** White or near-black text on a colour (oklch-ish lightness from sRGB luminance). */
function readableOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return y > 0.4 ? "#1a1a1a" : "#ffffff";
}

// ---------- layout previews ----------

/** A card with a field, a button and a chip, at that shape's corners (real size). */
function ShapePreview({ shape }: { shape: (typeof SHAPES)[number] }) {
  const { card, control: ctl } = shapeCorners(shape);
  const squircle: CSSProperties = shape.squircle ? ({ cornerShape: "squircle" } as CSSProperties) : {};
  return (
    <span
      className="flex w-full max-w-[calc(var(--aw-px)*136)] flex-col gap-1.5 border bg-background p-2 shadow-[0_calc(var(--aw-px)*4)_calc(var(--aw-px)*10)_calc(var(--aw-px)*-6)_rgba(0,0,0,.2)] max-md:gap-1 max-md:p-1"
      style={{ borderRadius: card, ...squircle }}
    >
      <span
        className="flex h-[calc(var(--aw-px)*22)] items-center overflow-hidden border bg-background px-2 text-[calc(var(--aw-px)*10.5)] whitespace-nowrap text-muted-foreground max-md:h-[calc(var(--aw-px)*18)] max-md:px-1 max-md:text-[calc(var(--aw-px)*9)]"
        style={{ borderRadius: ctl, ...squircle }}
      >
        Pickup time
      </span>
      <span className="flex items-center gap-1">
        <span
          className="inline-flex h-5 items-center bg-primary px-2 text-[calc(var(--aw-px)*10.5)] font-semibold text-primary-foreground max-md:h-4 max-md:px-1.5 max-md:text-[calc(var(--aw-px)*9)]"
          style={{ borderRadius: ctl, ...squircle }}
        >
          Save
        </span>
        <span className="inline-flex h-4 items-center rounded-full border border-primary/35 bg-brand-soft px-1.5 text-[calc(var(--aw-px)*9.5)] max-md:hidden">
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
  /** A custom accent's light and dark shades; null = the template's own colour. */
  accent: { l: string; d: string } | null;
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
  const R = (n: number) => (square ? "0px" : sp(Math.max(0, (n * r) / 10)));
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
    floating: { ...panelCard, borderRadius: R(6), margin: `${sp(4)} 0 ${sp(4)} ${sp(4)}` },
    lined: { background: "var(--sidebar)", borderRight: line },
  }[sidebar];
  const panel: CSSProperties = {
    inset: { ...panelCard, margin: "4px 4px 4px 0" },
    flush: { background: "var(--background)" },
    // Floating: only the menu is a card; the page sits on the page background, no border.
    floating: { margin: sp(4) },
    lined: { background: "var(--background)", padding: 0 },
  }[sidebar];
  return (
    <span
      data-template={template}
      data-mode={dark ? "dark" : "light"}
      className={cn("flex overflow-hidden", MINI_BOX, "shadow-[0_0_0_1px_rgba(0,0,0,.08),0_calc(var(--aw-px)*4)_calc(var(--aw-px)*10)_calc(var(--aw-px)*-6)_rgba(0,0,0,.25)]", !square && "rounded-md")}
      style={{ background: wrapBg[sidebar] }}
    >
      <span className="flex w-[34%] flex-col gap-1 px-[calc(var(--aw-px)*5)] py-1.5" style={sb}>
        {sidebar === "lined" ? (
          <span className="-mx-[calc(var(--aw-px)*5)] -mt-1.5 mb-[calc(var(--aw-px)*3)] flex h-[calc(var(--aw-px)*13)] items-center gap-1 px-[calc(var(--aw-px)*5)]" style={{ borderBottom: line }}>
            <i className="block size-[calc(var(--aw-px)*6)] rounded-[calc(var(--aw-px)*1.5)]" style={{ background: "var(--foreground)" }} />
            <i className="block h-[calc(var(--aw-px)*3)] w-[55%] rounded-sm" style={{ background: bar }} />
          </span>
        ) : (
          <span className="mb-[calc(var(--aw-px)*3)] block h-3" style={{ borderRadius: R(4), background: "var(--background)", border: line }} />
        )}
        <span className="flex h-2 items-center px-1" style={{ borderRadius: R(3), background: `color-mix(in oklab, ${acc} ${dark ? 22 : 13}%, transparent)` }}>
          <i className="block h-[calc(var(--aw-px)*3)] w-[70%] rounded-sm" style={{ background: acc }} />
        </span>
        {[0, 1, 2].map((k) => (
          <span key={k} className="flex h-2 items-center px-1">
            <i className="block h-[calc(var(--aw-px)*3)] w-[70%] rounded-sm" style={{ background: bar }} />
          </span>
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-2" style={panel}>
        {sidebar === "lined" ? (
          <span className="flex h-[calc(var(--aw-px)*13)] flex-none items-center px-1.5" style={{ borderBottom: line }}>
            <i className="block h-[calc(var(--aw-px)*3)] w-[40%] rounded-sm" style={{ background: "var(--foreground)" }} />
          </span>
        ) : (
          <span className="block h-[calc(var(--aw-px)*5)] w-[45%] rounded-sm" style={{ background: "var(--foreground)" }} />
        )}
        <span className={cn("grid max-h-[calc(var(--aw-px)*34)] flex-1 grid-cols-2 gap-[calc(var(--aw-px)*5)]", sidebar === "lined" && "mx-1.5")}>
          {[0, 1].map((k) => (
            <span key={k} className="block min-h-[calc(var(--aw-px)*18)]" style={{ border: line, background: "var(--muted)", borderRadius: R(5) }} />
          ))}
        </span>
        {big && (
          <span className={cn("mt-auto block h-[calc(var(--aw-px)*9)] w-[34%] flex-none", sidebar === "lined" && "mb-1.5 ml-1.5")} style={{ background: acc, borderRadius: R(3) }} />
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
    "block animate-pulse rounded-[calc(var(--aw-px)*3)] bg-[color-mix(in_oklab,var(--foreground)_13%,transparent)] motion-reduce:animate-none";
  return (
    <span
      data-template={template}
      data-mode={dark ? "dark" : "light"}
      className={cn(MINI_BOX, "flex gap-[calc(var(--aw-px)*5)] overflow-hidden rounded-md bg-(--sidebar) p-[calc(var(--aw-px)*5)] shadow-[0_0_0_1px_rgba(0,0,0,.08),0_calc(var(--aw-px)*4)_calc(var(--aw-px)*10)_calc(var(--aw-px)*-6)_rgba(0,0,0,.25)]")}
    >
      <span className="flex w-[28%] flex-col gap-[calc(var(--aw-px)*5)] pt-0.5">
        <i className={cn(bone, "h-2.5 rounded-[calc(var(--aw-px)*4)]")} />
        <i className={cn(bone, "mt-0.5 h-[calc(var(--aw-px)*5)] w-[85%]")} />
        <i className={cn(bone, "h-[calc(var(--aw-px)*5)] w-[70%]")} />
        <i className={cn(bone, "h-[calc(var(--aw-px)*5)] w-[78%]")} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[calc(var(--aw-px)*5)] rounded-[calc(var(--aw-px)*5)] border border-(--border) bg-(--background) p-[calc(var(--aw-px)*6)]">
        <i className={cn(bone, "h-[calc(var(--aw-px)*5)] w-[50%]")} />
        <span className="grid flex-1 grid-cols-2 gap-[calc(var(--aw-px)*5)]">
          <i className={cn(bone, "h-full rounded-[calc(var(--aw-px)*4)]")} />
          <i className={cn(bone, "h-full rounded-[calc(var(--aw-px)*4)]")} />
        </span>
        <i className={cn(bone, "h-[calc(var(--aw-px)*5)] w-[70%]")} />
      </span>
    </span>
  );
}

// ---------- text & comfort ----------

/** Live text sample in the chosen font and size; it fills its cell (owner). */
function TextPreview() {
  return (
    <div className={PREVIEW_BOX}>
      <p className="text-[calc(var(--aw-px)*10)] tracking-[0.06em] text-muted-foreground uppercase">Preview</p>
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
        on && "shadow-[inset_calc(var(--aw-px)*2)_0_0_var(--primary)]"
      )}
    >
      General
    </span>
  );
}
