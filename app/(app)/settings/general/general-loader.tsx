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
import { useMyRole } from "@/components/app/permissions";
import { useWorkspaceIcon } from "@/components/app/workspace-icon";
import { usePrefs } from "@/components/app/preferences-provider";
import { MAX_CUSTOM_ACCENTS, type Preferences } from "@/lib/preferences";
import { Button } from "@/components/ui/button";
import { SWITCH_SHAPE } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  FAVICON_ROW,
  FAVICON_COPY,
  DROP_BOX,
  PREVIEW_SIZES,
  HELP_LINE,
  AUTO_ACCENT_NAME,
  CUSTOM_ACCENT_NAME,
  SWATCH,
  SWATCH_DOT,
  SWATCH_NAME,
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

/** The saved colours, plus a custom accent saved before the list existed (same rule as the page). */
const accentList = (p: Preferences) =>
  p.accent !== "auto" && !p.customAccents.includes(p.accent) ? [...p.customAccents, p.accent].slice(-MAX_CUSTOM_ACCENTS) : p.customAccents;


export function GeneralLoader() {
  const { prefs } = usePrefs();
  const owner = useMyRole() === "OWNER";
  const { url: logoUrl } = useWorkspaceIcon();
  return (
    <div aria-busy="true" aria-label="Loading general settings">
      <PageHeader
        title={PAGE_TITLE}
        description={PAGE_DESCRIPTION}
        action={
          <Button variant="outline" size="sm" tabIndex={-1} aria-hidden className={cn(BONE, "pointer-events-none border-transparent text-transparent")}>
            Reset to defaults
          </Button>
        }
      />
      <div className="pb-4">
        {/* Owner: the Favicon section first, same box as the page (tile, two lines, one button). */}
        {owner && (
          <Section title={FAVICON_COPY.section}>
            <Row
              label={FAVICON_COPY.label}
              help={FAVICON_COPY.help}
              below={
                // Same row as the page: the square drop box, then the 3 previews (or the note).
                <div data-m="group" className={FAVICON_ROW}>
                  <div className={cn(DROP_BOX, "relative cursor-default")}>
                    {logoUrl ? (
                      // The icon inside the box, and the trash in its corner (as on the page).
                      <>
                        <span className={cn(BONE, "block size-24 rounded-2xl max-md:size-[calc(var(--aw-px)*72)] max-md:rounded-xl")} />
                        <span className={cn(BONE, "absolute top-1.5 right-1.5 block size-7 rounded-md max-md:size-9")} />
                      </>
                    ) : (
                      <>
                        <span className={cn(BONE, "block size-11 rounded-xl max-md:size-9 max-md:rounded-lg")} />
                        <span className={cn(TEXT, "text-sm leading-snug font-medium max-md:text-xs")}>{FAVICON_COPY.dropTitle}</span>
                        <span className={cn(TEXT, "text-[calc(var(--aw-px)*11)]")}>or click to browse</span>
                      </>
                    )}
                  </div>
                  {logoUrl ? (
                    <div>
                      <div className="flex items-end gap-8 max-md:gap-6">
                        {PREVIEW_SIZES.map((p) => (
                          <div key={p.label} className="flex flex-col items-center gap-1.5">
                            <span className={cn(BONE, "block border border-transparent", p.tile)} />
                            <span className="flex flex-col items-center text-xs leading-tight">
                              <span className={cn(TEXT, "tabular-nums")}>
                                {p.px} × {p.px} px
                              </span>
                              <span className={cn(TEXT, "text-[calc(var(--aw-px)*11)]")}>{p.label}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <span className={cn(TEXT, HELP_LINE, "max-w-[calc(var(--aw-px)*220)] self-center")}>{FAVICON_COPY.dropTypes}. Or drag a file anywhere on this page.</span>
                  )}
                </div>
              }
            />
          </Section>
        )}
        <Section title="Theme & colour">
          <div className={COLOUR_TOP}>
            <Picker label={COPY.mode.label} help={COPY.mode.help}>
              <Tiles grid={GRID.mode} items={MODES.map((m) => ({ name: m.name, preview: <span className={cn(BONE, "block rounded-md", MINI_BOX)} /> }))} />
            </Picker>
            <Picker label={COPY.accent.label} help={COPY.accent.help(prefs.template)}>
              <div data-m="group" className={GRID.accent}>
                {/* The chosen swatch's name is medium weight on the page, so its bone is too. */}
                {/* Template, the saved colours, then "+" (hidden at 8), as on the page. */}
                {[
                  { name: AUTO_ACCENT_NAME, on: prefs.accent === "auto", mono: false },
                  ...accentList(prefs).map((hex) => ({ name: hex, on: prefs.accent === hex, mono: true })),
                  ...(accentList(prefs).length < MAX_CUSTOM_ACCENTS ? [{ name: CUSTOM_ACCENT_NAME, on: false, mono: false }] : []),
                ].map((a) => (
                  <div key={a.name} className={SWATCH}>
                    <span className={cn(BONE, "grid", SWATCH_DOT)} />
                    <span className={cn(TEXT, SWATCH_NAME, a.mono && "font-mono tracking-tight", a.on && "font-medium")}>{a.name}</span>
                  </div>
                ))}
              </div>
            </Picker>
          </div>
          <Picker label={COPY.template.label} help={COPY.template.help}>
            <div data-m="group" className={GRID.template}>
              {TEMPLATES.map((t) => (
                <div key={t.id} className={cn(TILE, "gap-[calc(var(--aw-px)*5)] pt-[calc(var(--aw-px)*5)]")}>
                  <span className="flex flex-col px-[calc(var(--aw-px)*5)]">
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
                        <span className={cn(TEXT, "text-[calc(var(--aw-px)*22)] leading-[1.1] font-semibold tracking-[-0.02em]")}>Aa</span>
                        <span className={cn(TEXT, "max-w-full truncate text-[calc(var(--aw-px)*11)]")}>Agadir 09:40</span>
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
        <div key={o.name} className={cn(TILE, "gap-[calc(var(--aw-px)*5)]")}>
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
      className={cn(BONE, "flex w-full max-w-[calc(var(--aw-px)*136)] flex-col gap-1.5 border border-transparent p-2 max-md:gap-1 max-md:p-1")}
      style={{ borderRadius: card, ...squircle }}
    >
      <span className="flex h-[calc(var(--aw-px)*22)] max-md:h-[calc(var(--aw-px)*18)]" style={{ borderRadius: control }} />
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
      <p className="text-[calc(var(--aw-px)*10)] tracking-[0.06em] text-muted-foreground uppercase">Preview</p>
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
