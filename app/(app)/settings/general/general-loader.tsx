"use client";

// Settings › General — loading skeleton (design/settings-general-loader/SPEC.md).
//
// Rule: the page's own layout with the values swapped for bones. Texts, lists,
// layout pieces and sizes come from ./parts, the same file the page uses, so the
// two can not drift: nothing moves when the page arrives. Static text (title,
// section titles, row labels and help) stays real. A text bone keeps the real
// words inside, made transparent, so it is exactly as wide and tall as they are.

import type { CSSProperties, ReactNode } from "react";
import { PageHeader } from "@/components/app/page-ui";
import { usePrefs } from "@/components/app/preferences-provider";
import { Button } from "@/components/ui/button";
import { SWITCH_SHAPE } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  ACCENTS,
  AUTO_ACCENT_NAME,
  BONE,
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
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  Picker,
  PREVIEW_BOX,
  Row,
  RowLabel,
  Section,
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
  TEXT_BONE,
  TEXT_SIZES,
  TILE,
  TILE_NAME,
  TILE_NAME_SIZE,
  TILE_NOTE,
  TILE_PREVIEW,
} from "./parts";

const TEXT = TEXT_BONE;

const ACCENT_NAMES = [{ id: "auto", name: AUTO_ACCENT_NAME }, ...ACCENTS];

export function GeneralLoader() {
  const { prefs } = usePrefs();
  return (
    <div aria-busy="true" aria-label="Loading general settings">
      <PageHeader
        title={PAGE_TITLE}
        description={PAGE_DESCRIPTION}
        action={
          <div className="flex items-center gap-3">
            <span className={cn(TEXT, "inline-flex items-center gap-1 text-xs max-sm:hidden")}>
              <span className="size-3.5" />
              Changes save by themselves
            </span>
            <Button variant="outline" size="sm" tabIndex={-1} aria-hidden className={cn(BONE, "pointer-events-none border-transparent text-transparent")}>
              Reset to defaults
            </Button>
          </div>
        }
      />
      <div className="pb-4">
        <Section title="Theme & colour">
          <div className={COLOUR_TOP}>
            <Picker label={COPY.mode.label} help={COPY.mode.help}>
              <Tiles grid={GRID.mode} items={MODES.map((m) => ({ name: m.name, preview: <span className={cn(BONE, "block rounded-md", MINI_BOX)} /> }))} />
            </Picker>
            <Picker label={COPY.accent.label} help={COPY.accent.help(prefs.template)}>
              <div data-m="group" className={GRID.accent}>
                {/* The chosen accent's name is medium weight on the page, so its bone is too. */}
                {ACCENT_NAMES.map((a) => (
                  <div key={a.id} className={SWATCH}>
                    <span className={cn(BONE, "grid", SWATCH_DOT)} />
                    <span className={cn(TEXT, SWATCH_NAME, a.id === prefs.accent && "font-medium")}>{a.name}</span>
                  </div>
                ))}
              </div>
            </Picker>
          </div>
          <Picker label={COPY.template.label} help={COPY.template.help}>
            <div data-m="group" className={GRID.template}>
              {TEMPLATES.map((t) => (
                <div key={t.id} className={cn(TILE, "gap-[5px] pt-[5px]")}>
                  <span className="flex flex-col px-[5px]">
                    <span className={cn(BONE, TEMPLATE_PREVIEW)} />
                  </span>
                  <span className={cn(INNER, "items-center py-1")}>
                    <span className={cn(TEXT, TEMPLATE_NAME)}>{t.name}</span>
                    {t.id === "atlas" && <span className={cn(TEXT, TEMPLATE_CHIP)}>Default</span>}
                  </span>
                </div>
              ))}
            </div>
          </Picker>
        </Section>

        <Section title="Layout">
          <Picker label={COPY.shape.label} help={COPY.shape.help}>
            <Tiles grid={GRID.shape} items={SHAPES.map((s) => ({ name: s.name, note: s.note, preview: <ShapeBone shape={s} /> }))} />
          </Picker>
          <Picker label={COPY.sidebar.label} help={COPY.sidebar.help}>
            <Tiles
              grid={GRID.sidebar}
              items={SIDEBARS.map((s) => ({
                name: s.name,
                note: s.note,
                // Lined is square, as on the page.
                preview: <span className={cn(BONE, "block", MINI_BOX, s.id !== "lined" && "rounded-md")} />,
              }))}
            />
          </Picker>
        </Section>

        <Section title="Text">
          <div className={TEXT_GRID}>
            <div className={TEXT_LEFT}>
              <Picker label={COPY.font.label} help={COPY.font.help}>
                <Tiles
                  narrow
                  grid={GRID.font}
                  items={FONTS.map((f) => ({
                    name: f.name,
                    font: f.family,
                    preview: (
                      <span className="flex w-full flex-col items-start" style={{ fontFamily: f.family }}>
                        <span className={cn(TEXT, "text-[22px] leading-[1.1] font-semibold tracking-[-0.02em]")}>Aa</span>
                        <span className={cn(TEXT, "max-w-full truncate text-[11px]")}>Agadir 09:40</span>
                      </span>
                    ),
                  }))}
                />
              </Picker>
              <div className={TEXT_SIZE_ROW}>
                <RowLabel label={COPY.textSize.label} help={COPY.textSize.help} />
                <Seg options={TEXT_SIZES} value={prefs.textSize} />
              </div>
            </div>
            <PreviewBone />
          </div>
        </Section>

        <Section title="Comfort">
          <Row label={COPY.density.label} help={COPY.density.help}>
            <Seg options={DENSITIES} value={prefs.density} />
          </Row>
          {SWITCHES.map((s) => (
            <Row key={s.key} label={s.label} help={s.help} keepInline>
              {s.key === "activeMarker" ? (
                <span className="flex items-center gap-3">
                  <span data-m="marker" className={cn(TEXT, MARKER_SAMPLE)}>
                    General
                  </span>
                  <SwitchBone />
                </span>
              ) : (
                <SwitchBone />
              )}
            </Row>
          ))}
        </Section>
      </div>
    </div>
  );
}

// ---------- bones ----------

type Item = { name: string; note?: string; font?: string; preview: ReactNode };

function Tiles({ grid, narrow, items }: { grid: string; narrow?: boolean; items: Item[] }) {
  return (
    <div data-m="group" className={cn(GRID.tiles, grid)}>
      {items.map((o) => (
        <div key={o.name} className={cn(TILE, "gap-[5px]")}>
          <span className={TILE_PREVIEW}>{o.preview}</span>
          <span className={cn(INNER, narrow && INNER_NARROW)}>
            <span className="mt-px max-md:hidden">
              <span className={cn(BONE, "grid size-3.5 rounded-full")} />
            </span>
            <span className="flex min-w-0 flex-col gap-px">
              <span
                className={cn(TEXT, "w-fit max-w-full", TILE_NAME, narrow ? TILE_NAME_SIZE.narrow : TILE_NAME_SIZE.wide)}
                style={o.font ? { fontFamily: o.font } : undefined}
              >
                {o.name}
              </span>
              {o.note && <span className={cn(TEXT, "w-fit max-w-full", TILE_NOTE)}>{o.note}</span>}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The shape card as one bone: same box as ShapePreview (field 22px + button row 20px). */
function ShapeBone({ shape }: { shape: (typeof SHAPES)[number] }) {
  const { card, control } = shapeCorners(shape);
  const squircle = (shape.squircle ? { cornerShape: "squircle" } : {}) as CSSProperties;
  return (
    <span
      className={cn(BONE, "flex w-full max-w-[136px] flex-col gap-1.5 border border-transparent p-2 max-md:gap-1 max-md:p-1")}
      style={{ borderRadius: card, ...squircle }}
    >
      <span className="flex h-[22px] max-md:h-[18px]" style={{ borderRadius: control }} />
      <span className="flex items-center gap-1">
        <span className="inline-flex h-5 max-md:h-4" />
        <span className="inline-flex h-4 max-md:hidden" />
      </span>
    </span>
  );
}

/** The chosen option is medium weight on the page, so its bone is too (same width). */
function Seg<T extends string>({ options, value }: { options: { id: T; label: string }[]; value: T }) {
  return (
    <div data-m="group" className={cn(BONE, SEGMENTED, "border-transparent")}>
      {options.map((o) => (
        <span key={o.id} className={cn(SEGMENT, "inline-flex items-center justify-center text-transparent select-none", o.id === value && "font-medium")}>
          {o.label}
        </span>
      ))}
    </div>
  );
}

function SwitchBone() {
  return <span data-m="switch" className={cn(BONE, SWITCH_SHAPE)} />;
}

/** The Text preview box: same box and lines, the lines are bones. */
function PreviewBone() {
  return (
    <div data-m="preview" className={PREVIEW_BOX}>
      <p className="text-[10px] tracking-[0.06em] text-muted-foreground uppercase">Preview</p>
      <p className="mt-1.5 text-base leading-tight font-semibold">
        <span className={TEXT}>Trip #2418</span>
      </p>
      <p className="mt-1">
        <span className={cn(TEXT, "rounded-full border border-transparent px-1.5 py-px text-xs")}>Confirmed</span>
      </p>
      <p className="mt-2 text-sm">
        <span className={TEXT}>Pickup 09:40 at Menara airport</span>
      </p>
      <p className="mt-0.5 text-xs">
        <span className={TEXT}>Youssef Alami · Dacia Logan 12-A-345</span>
      </p>
      <p className="mt-auto pt-3 text-xs">
        <span className={TEXT}>Agadir → Taghazout · 2 adults, 1 child · 3 bags</span>
      </p>
    </div>
  );
}
