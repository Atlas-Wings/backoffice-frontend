"use client";

import type { CSSProperties } from "react";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { IconSuccess } from "@/components/app/icons";
import { cn } from "@/lib/utils";
import { BONE } from "../../settings/general/parts";
import { ACCENTS, FORM_FONTS, isHex, type FormFont } from "./parts";

// Batch 16c: Configuration › Form settings › Appearance (both public forms).
// The accent swatches + a hex field, the font select (each name in its own font)
// and a small live preview of the form with the chosen colour, size and font.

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
                "grid size-[calc(var(--aw-px)*24)] place-items-center rounded-full text-white outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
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

/**
 * The live preview (owner: a big card, as tall as the 3 setting rows): the chosen
 * option, a mini receipt (title, ticket lines, total), one text line and the Pay
 * button, in the chosen colour, size (em units from one font size) and font.
 */
export function FormPreview({ accent, size, font, bones }: { accent: string; size: number; font: FormFont; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block min-h-[calc(var(--aw-px)*260)] flex-1 rounded-xl")} />;
  const color = isHex(accent) ? accent : ACCENTS[0].hex;
  const style = { "--fa": color, fontFamily: fontCss(font), fontSize: `calc(var(--aw-px) * ${(13 * size) / 100})` } as CSSProperties;
  const line = "flex items-baseline justify-between gap-3";
  return (
    <div role="img" aria-label="Preview of the booking form" className="flex flex-1 flex-col gap-[0.9em] rounded-xl border bg-white p-[1.2em] text-neutral-900 shadow-xs" style={style}>
      <div className="flex items-center justify-between gap-2 rounded-[0.6em] border-[1.5px] border-(--fa) bg-[color-mix(in_oklab,var(--fa)_8%,white)] px-[0.85em] py-[0.6em]">
        <span className="flex items-center gap-[0.55em]">
          <span className="grid size-[1.05em] place-items-center rounded-full bg-(--fa)">
            <span className="size-[0.4em] rounded-full bg-white" />
          </span>
          <span className="font-medium">Shared basket</span>
        </span>
        <span className="font-semibold text-(--fa)">1 950 MAD</span>
      </div>
      <div className="rounded-[0.6em] bg-neutral-50 px-[0.95em] py-[0.8em] ring-1 ring-neutral-200/80">
        <p className="font-semibold">Sunrise balloon flight</p>
        <p className="text-[0.85em] text-neutral-500">Sat 12 Jul · 06:00 · Shared basket</p>
        <div className="mt-[0.7em] flex flex-col gap-[0.3em] text-[0.92em]">
          <span className={line}>
            <span className="text-neutral-600">2 × Adult</span>
            <span className="tabular-nums">3 900 MAD</span>
          </span>
          <span className={line}>
            <span className="text-neutral-600">1 × Child</span>
            <span className="tabular-nums">975 MAD</span>
          </span>
        </div>
        <span className={cn(line, "mt-[0.6em] border-t border-dashed border-neutral-300 pt-[0.6em] font-semibold")}>
          <span>Total</span>
          <span className="text-[1.1em] text-(--fa) tabular-nums">4 875 MAD</span>
        </span>
      </div>
      <p className="flex items-center gap-[0.45em] text-[0.88em] text-neutral-600">
        <IconSuccess className="size-[1.1em] flex-none text-(--fa)" />
        Free cancellation up to 24 hours before.
      </p>
      <span className="mt-auto flex h-[2.7em] items-center justify-center rounded-[0.6em] bg-(--fa) font-semibold text-white">Pay 4 875 MAD</span>
    </div>
  );
}
