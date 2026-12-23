"use client";

import type { CSSProperties } from "react";
import { Slider } from "@base-ui/react/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { IconAdd, IconMinus } from "@/components/app/bookings/parts";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { IconSuccess } from "@/components/app/icons";
import { cn } from "@/lib/utils";
import { BONE } from "../../settings/general/parts";
import { ACCENTS, FORM_FONTS, SIZE, isHex, type FormFont } from "./parts";

// Batch 16c: Configuration › Form settings › Appearance (both public forms).
// The accent swatches + a hex field, the font select (each name in its own font)
// the size slider (50–150%, steps of 5) and a live preview of the form with the chosen
// colour, size and font; the preview follows the back office's light / dark mode.

const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";
const fontCss = (id: FormFont) => FORM_FONTS.find((f) => f.id === id)?.css ?? "inherit";

/** The preset swatches, then a hex field (its chip shows the typed colour). */
export function AccentField({ value, onChange, changed, invalid, bones }: { value: string; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*380)] rounded-(--radius-control) max-md:w-full")} />;
  const v = value.trim().toLowerCase();
  const custom = !ACCENTS.some((a) => a.hex === v);
  return (
    <span className="flex flex-wrap items-center gap-2.5 max-md:w-full">
      <span role="radiogroup" aria-label="Accent colour presets" className="flex items-center gap-1.5">
        {ACCENTS.map((a) => {
          const on = a.hex === v;
          return (
            <button
              key={a.hex}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${a.name} ${a.hex}`}
              title={`${a.name} ${a.hex}`}
              onClick={() => onChange(a.hex)}
              style={{ background: a.hex, "--sw": a.hex } as CSSProperties}
              className={cn(
                "grid size-[calc(var(--aw-px)*24)] place-items-center rounded-full text-white ring-1 ring-foreground/15 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                on && "ring-2 ring-offset-2 ring-offset-background",
                on && (changed ? "ring-amber-500" : "ring-(--sw)")
              )}
            >
              {on && <IconSuccess className="size-3.5" />}
            </button>
          );
        })}
      </span>
      <span className="relative block w-[calc(var(--aw-px)*120)] max-md:flex-1">
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 rounded-[calc(var(--aw-px)*4)] ring-1 ring-black/10"
          style={{ background: isHex(v) ? v : "transparent" }}
        />
        <Input
          id="form-accent"
          value={value}
          onChange={(e) => {
            const t = e.target.value.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
            onChange(t && !t.startsWith("#") ? `#${t}` : t);
          }}
          spellCheck={false}
          aria-label="Accent colour code"
          aria-invalid={invalid || undefined}
          placeholder="#008768"
          className={cn("pl-8 font-mono uppercase", custom && changed && CHANGED)}
        />
      </span>
    </span>
  );
}

/** The 6 fonts; each name is written in its own font (in the list and the box). */
export function FontSelect({ value, onChange, changed, bones }: { value: FormFont; onChange: (v: FormFont) => void; changed?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*220)] rounded-(--radius-control) max-md:h-11 max-md:w-full")} />;
  return (
    <span className="block w-[calc(var(--aw-px)*220)] max-md:w-full" style={{ fontFamily: fontCss(value) }}>
      <OptionSelect
        id="form-font"
        label="Font"
        value={value}
        onChange={(v) => onChange(v as FormFont)}
        options={FORM_FONTS.map((f) => ({ value: f.id, label: f.name }))}
        item={(o) => <span style={{ fontFamily: fontCss(o.value as FormFont) }}>{o.label}</span>}
        className={cn("w-full", changed && CHANGED)}
      />
    </span>
  );
}

/** Size: − · a slider (50–150, steps of 5; arrow keys, Page Up/Down, Home/End) · + · the value. */
export function SizeField({ value, onChange, changed, invalid, bones }: { value: number; onChange: (v: number) => void; changed?: boolean; invalid?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*300)] rounded-(--radius-control) max-md:w-full")} />;
  const v = Number.isFinite(value) ? Math.min(SIZE.max, Math.max(SIZE.min, value)) : 90;
  const step = (d: number) => onChange(Math.min(SIZE.max, Math.max(SIZE.min, Math.round((v + d) / SIZE.step) * SIZE.step)));
  return (
    <span className={cn("flex w-[calc(var(--aw-px)*300)] items-center gap-2 rounded-(--radius-control) max-md:w-full", changed && "ring-3 ring-amber-500/25", invalid && "ring-1 ring-destructive")}>
      <Button type="button" variant="outline" size="icon-sm" aria-label="Smaller by 5%" disabled={v <= SIZE.min} onClick={() => step(-SIZE.step)}>
        <IconMinus />
      </Button>
      <Slider.Root value={v} min={SIZE.min} max={SIZE.max} step={SIZE.step} largeStep={25} onValueChange={(n) => onChange(Array.isArray(n) ? n[0] : n)} className="min-w-0 flex-1">
        <Slider.Control className="flex h-6 cursor-pointer touch-none items-center select-none">
          <Slider.Track className="relative h-1.5 w-full rounded-full bg-muted">
            <Slider.Indicator className="rounded-full bg-primary" />
            <Slider.Thumb
              aria-label="Size of both forms"
              getAriaValueText={(f) => `${f}%`}
              className="size-4 rounded-full border-2 border-primary bg-background shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <Button type="button" variant="outline" size="icon-sm" aria-label="Bigger by 5%" disabled={v >= SIZE.max} onClick={() => step(SIZE.step)}>
        <IconAdd />
      </Button>
      <output aria-live="polite" className="w-[calc(var(--aw-px)*40)] text-right text-[calc(var(--aw-px)*13)] font-semibold tabular-nums">
        {v}%
      </output>
    </span>
  );
}

/**
 * The live preview (owner): the chosen option, a mini receipt (title, a ticket line,
 * total), one text line and the Pay button, in the chosen colour, size (em units from one
 * font size) and font. Light / dark follow the back office. Wide screens: it fills the
 * height of the 3 setting rows (`fill`); a big size scrolls inside it.
 */
export function FormPreview({ accent, size, font, fill, bones }: { accent: string; size: number; font: FormFont; fill?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block min-h-[calc(var(--aw-px)*200)] flex-1 rounded-xl")} />;
  const color = isHex(accent) ? accent : ACCENTS[0].hex;
  const style = {
    "--fa": color,
    fontFamily: fontCss(font),
    fontSize: `calc(var(--aw-px) * ${(13 * size) / 100})`,
  } as CSSProperties;
  const line = "flex items-baseline justify-between gap-3";
  return (
    <div className={cn("relative flex min-h-0 flex-1 flex-col rounded-xl border bg-card text-card-foreground shadow-xs", fill && "lg:absolute lg:inset-0")}>
      <span aria-hidden className="absolute -top-2 left-3 z-10 bg-background px-1.5 text-[calc(var(--aw-px)*11)] leading-4 text-muted-foreground">
        Preview
      </span>
      <div role="img" aria-label="Preview of the booking form" className="grid min-h-0 flex-1 content-start gap-[0.7em] overflow-y-auto p-[1em] lg:grid-cols-2 lg:gap-x-[1em]" style={style}>
        <div className="flex flex-col gap-[0.7em]">
          <div className="flex items-center justify-between gap-2 rounded-[0.6em] border-[1.5px] border-(--fa) bg-[color-mix(in_oklab,var(--fa)_10%,var(--card))] px-[0.8em] py-[0.5em]">
            <span className="flex items-center gap-[0.5em]">
              <span className="grid size-[1.05em] place-items-center rounded-full bg-(--fa)">
                <span className="size-[0.4em] rounded-full bg-white" />
              </span>
              <span className="font-medium">Group tour</span>
            </span>
            <span className="font-semibold">€17</span>
          </div>
          <p className="flex items-center gap-[0.45em] text-[0.88em] text-muted-foreground">
            <IconSuccess className="size-[1.1em] flex-none text-(--fa)" />
            Free cancellation up to 24 hours before.
          </p>
        </div>
        <div className="flex flex-col gap-[0.7em]">
          <div className="rounded-[0.6em] bg-muted/60 px-[0.9em] py-[0.65em] ring-1 ring-border">
            <span className={line}>
              <span className="font-semibold">Guided group tour + lunch</span>
            </span>
            <span className={cn(line, "mt-[0.35em] text-[0.92em]")}>
              <span className="text-muted-foreground">2 × Adult</span>
              <span className="tabular-nums">€34</span>
            </span>
            <span className={cn(line, "mt-[0.45em] border-t border-dashed pt-[0.45em] font-semibold")}>
              <span>Total</span>
              <span className="tabular-nums">€34</span>
            </span>
          </div>
          <span className="flex h-[2.5em] flex-none items-center justify-center rounded-[0.6em] bg-(--fa) font-semibold text-white">Pay €34</span>
        </div>
      </div>
    </div>
  );
}
