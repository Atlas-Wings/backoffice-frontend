"use client";

import type { CSSProperties } from "react";
import { FontChoice, fontCss } from "@/app/(app)/configuration/form-settings/appearance-fields";
import { ACCENTS, type FormFont } from "@/app/(app)/configuration/form-settings/parts";
import { IconSuccess } from "@/components/app/icons";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RIBBON_DEFAULT_COLOR, RIBBON_MAX } from "@/lib/products";
import { cn } from "@/lib/utils";
import { useFormLook } from "./car-panel";
import { BlockTitle, Err } from "./product-fields";
import { IconLabels } from "./icons";
import { RIBBON_HEX } from "./product-model";

/** The ribbon's look (design/option-ribbon-style): text, colour ("" / null = default green), text colour (null = Auto) and font (null = the form's). */
export type RibbonValue = { text: string | null; color: string | null; textColor: string | null; font: string | null };

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;

// The words on the strip: exactly booking-forms src/lib/appearance.ts inkOn() (af5f293), so the sample and the form
// always agree: dark #1d1d1f or white, whichever contrasts more.
export function ribbonInk(hex: string): string {
  const L = luminance(hex);
  const dark = 0.0177; // #1d1d1f
  return (L + 0.05) / (dark + 0.05) > 1.05 / (L + 0.05) ? "#1d1d1f" : "#ffffff";
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** The WCAG contrast ratio of two "#rrggbb" colours (1 to 21). */
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** A valid "#rrggbb" in lower case, else null (empty or still being typed). */
const hexOf = (v: string | null) => (v?.trim() && RIBBON_HEX.test(v.trim()) ? v.trim().toLowerCase() : null);

const HARD = "These two colours are hard to read together. A darker or lighter text colour, or Auto, reads better.";

type Swatch = { hex: string; name: string };
// Owner 2026-12-31: white, near-black and a few useful text colours; four of the Form settings accents for the
// background (its teal is the Default chip). Both rows have the same parts, so the two columns line up.
const INKS: readonly Swatch[] = [
  { hex: "#ffffff", name: "White" },
  { hex: "#1d1d1f", name: "Near black" },
  { hex: "#fcd34d", name: "Gold" },
  { hex: "#1e3a8a", name: "Navy" },
];
const BACKS: readonly Swatch[] = ACCENTS.filter((a) => ["Blue", "Rose", "Orange", "Ink"].includes(a.name));

/**
 * One colour row on one line (no wrap): the null chip (Auto / Default), four swatches, then the hex box, which
 * takes the room left. Same parts in both rows, so they line up to the pixel in the two columns.
 */
function ColourRow({
  id,
  labelId,
  name,
  value,
  onChange,
  auto,
  presets,
  placeholder,
  invalid,
}: {
  id: string;
  labelId: string;
  name: string;
  value: string | null;
  onChange: (v: string | null) => void;
  auto: { label: string; tip: string; dot: string };
  presets: readonly Swatch[];
  placeholder: string;
  invalid?: boolean;
}) {
  const v = (value ?? "").trim().toLowerCase();
  const none = !v;
  return (
    // Narrow (the option column at 768): the chip keeps only its dot (its name in the tooltip and for screen
    // readers), so the hex box still has room. Both rows are the same width, so they switch together.
    <span className="@container/cr block min-w-0">
      <span className="flex min-w-0 items-center gap-1.5 @max-[280px]/cr:gap-1">
        <span role="radiogroup" aria-labelledby={labelId} className="flex shrink-0 items-center gap-1.5 @max-[280px]/cr:gap-1">
          <button
            type="button"
            role="radio"
            aria-checked={none}
            title={auto.tip}
            onClick={() => onChange(null)}
            className={cn(
              "inline-flex h-8 w-[calc(var(--aw-px)*84)] shrink-0 items-center gap-1.5 rounded-(--radius-control) px-2 outline-none @max-[280px]/cr:w-8 @max-[280px]/cr:justify-center @max-[280px]/cr:px-0 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
              T(12.5),
              none && "bg-muted font-medium"
            )}
          >
            <span aria-hidden className="grid size-[calc(var(--aw-px)*18)] shrink-0 place-items-center rounded-full text-white ring-1 ring-foreground/25" style={{ background: auto.dot }}>
              {none && <IconSuccess className="size-3 drop-shadow-[0_0_1px_rgb(0_0_0/0.6)]" />}
            </span>
            <span className="truncate @max-[280px]/cr:sr-only">{auto.label}</span>
          </button>
          {presets.map((s) => {
            const on = s.hex === v;
            return (
              <button
                key={s.hex}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${s.name} ${s.hex}`}
                title={`${s.name} ${s.hex}`}
                onClick={() => onChange(s.hex)}
                style={{ background: s.hex }}
                className={cn(
                  "grid size-[calc(var(--aw-px)*22)] shrink-0 place-items-center rounded-full ring-1 ring-foreground/25 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  ribbonInk(s.hex) === "#ffffff" ? "text-white" : "text-[#1d1d1f]",
                  on && "ring-2 ring-foreground/60 ring-offset-1 ring-offset-background"
                )}
              >
                {on && <IconSuccess className="size-3" />}
              </button>
            );
          })}
        </span>
        <span className="relative block min-w-0 flex-1">
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 rounded-[calc(var(--aw-px)*4)] ring-1 ring-black/10" style={{ background: hexOf(v) ?? "transparent" }} />
          <Input
            id={id}
            value={value ?? ""}
            onChange={(e) => {
              const t = e.target.value.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
              onChange(!t ? null : t.startsWith("#") ? t : `#${t}`);
            }}
            spellCheck={false}
            aria-label={`${name} code`}
            aria-invalid={invalid || undefined}
            placeholder={placeholder}
            className="pl-8 font-mono uppercase @max-[280px]/cr:pr-1.5 @max-[280px]/cr:pl-7"
          />
        </span>
      </span>
    </span>
  );
}

/**
 * The option's ribbon (owner 2026-12-26, in place of the tiers): a switch; on = the words on the strip of this
 * option's card on the booking form (24 characters, one line). Off = no ribbon (null). Owner 2026-12-30: its own
 * colour (the Form settings colour picker, with "Default") and font (the Form settings font picker, "Form font"
 * first), and a sample of the strip as the form draws it. Colour and font are kept while the ribbon is off.
 */
export function RibbonRow({
  id,
  value,
  onChange,
  error,
  colorError,
  textColorError,
  fontError,
  className,
}: {
  id: string;
  value: RibbonValue;
  onChange: (v: Partial<RibbonValue>) => void;
  error?: string;
  colorError?: string;
  textColorError?: string;
  fontError?: string;
  className?: string;
}) {
  const on = value.text !== null;
  const look = useFormLook();
  const bg = hexOf(value.color) ?? RIBBON_DEFAULT_COLOR;
  const ownInk = hexOf(value.textColor);
  const ink = ownInk ?? ribbonInk(bg);
  // Only a chosen text colour can be hard to read (Auto always picks the better of dark and white).
  const hard = !!ownInk && contrast(ownInk, bg) < 3;
  const font = (value.font ?? look.font) as FormFont | null;
  const strip = {
    "--rc": bg,
    color: ink,
    fontFamily: font ? fontCss(font) : undefined,
  } as CSSProperties;
  const shown = value.text?.trim() || "Most popular";
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Owner: flat like the other blocks of an option (no box): the heading line with the switch, then the fields. */}
      <BlockTitle
        icon={<IconLabels className="size-4 text-muted-foreground" />}
        title="Ribbon"
        aside={<Switch checked={on} onCheckedChange={(v) => onChange({ text: v ? (value.text ?? "") : null })} aria-label="Ribbon" />}
        sub={on ? "The words on the strip of this option's card on the form, their colour, the strip's colour and the font." : "Off: no strip on this option's card."}
      />
      {on && (
        // Owner 2026-12-30 (ribbon-layout): left, Text | Font on one row and Colour under them; right, a dashed
        // "Preview" card as high as both rows, the live strip in its centre. By the block's own width (the option
        // column is narrow at 768): narrow = the fields, then the card at full width.
        <div className="@container">
        <div className="grid items-stretch gap-x-6 gap-y-4 @min-[640px]:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*250)]">
          <div className="flex min-w-0 flex-col gap-3">
            {/* Owner 2026-12-31: Text | Font, then Text colour | Background colour under them, the two pairs on the
                same two columns. One column when narrow, in the order Text, Font, Text colour, Background colour. */}
            <div className="@container">
            <div className="grid items-start gap-x-4 gap-y-3 @min-[600px]:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={id} className={cn("font-medium", T(12.5))}>
                  Text
                </label>
                <span className="relative block w-full">
                  <Input id={id} value={value.text ?? ""} maxLength={RIBBON_MAX} placeholder="Most popular" aria-invalid={error ? true : undefined} onChange={(e) => onChange({ text: e.target.value.replace(/[\r\n]/g, " ") })} className="pr-[calc(var(--aw-px)*64)]" />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*11)] text-muted-foreground tabular-nums">
                    {(value.text ?? "").length} / {RIBBON_MAX}
                  </span>
                </span>
                {error && <Err text={error} />}
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className={cn("font-medium", T(12.5))}>Font</span>
                <FontChoice id={`${id}-font`} label="Ribbon font" value={value.font as FormFont | null} onChange={(f) => onChange({ font: f })} defaultLabel="Form font" className="w-full" />
                {fontError && <Err text={fontError} />}
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span id={`${id}-ink-label`} className={cn("font-medium", T(12.5))}>
                  Text colour
                </span>
                <ColourRow
                  id={`${id}-ink`}
                  labelId={`${id}-ink-label`}
                  name="Ribbon text colour"
                  value={value.textColor}
                  onChange={(c) => onChange({ textColor: c })}
                  auto={{ label: "Auto", tip: "Auto: dark or white, whichever reads better on the background", dot: "linear-gradient(135deg,#ffffff 50%,#1d1d1f 50%)" }}
                  presets={INKS}
                  placeholder="#rrggbb"
                  invalid={!!textColorError}
                />
                {textColorError && <Err text={textColorError} />}
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span id={`${id}-colour-label`} className={cn("font-medium", T(12.5))}>
                  Background colour
                </span>
                <ColourRow
                  id={`${id}-colour`}
                  labelId={`${id}-colour-label`}
                  name="Ribbon background colour"
                  value={value.color}
                  onChange={(c) => onChange({ color: c })}
                  auto={{ label: "Default", tip: `Default: the form's green ${RIBBON_DEFAULT_COLOR}`, dot: RIBBON_DEFAULT_COLOR }}
                  presets={BACKS}
                  placeholder={RIBBON_DEFAULT_COLOR}
                  invalid={!!colorError}
                />
                {colorError && <Err text={colorError} />}
              </div>
              {/* A calm one-line note, never a block on saving. */}
              {hard && (
                <p title={HARD} className={cn("truncate text-muted-foreground @min-[600px]:col-span-2", T(11.5))}>
                  {HARD}
                </p>
              )}
            </div>
            </div>
          </div>
          {/* The owner's inner card (asked for by name, so it is allowed): dashed, "Preview" in its top left corner. */}
          <div className="relative flex min-h-[calc(var(--aw-px)*110)] min-w-0 items-center justify-center rounded-xl border border-dashed px-4 py-7">
            <span aria-hidden className="absolute top-2 left-3 text-[calc(var(--aw-px)*11)] leading-4 text-muted-foreground">
              Preview
            </span>
            {/* The strip as the form draws it (booking.css .oc-rib): gradient, bold capitals, one line cut with "…"
                (the full words in the tooltip), and the folded tail hanging from its bottom right corner. */}
            <span role="img" aria-label={`Ribbon sample: ${shown}`} title={shown} className="inline-flex max-w-full min-w-0 pb-[calc(var(--aw-px)*7)]">
              <span className="relative inline-flex max-w-full min-w-0">
                <span
                  style={strip}
                  className={cn(
                    "relative flex h-[calc(var(--aw-px)*22)] max-w-full min-w-0 items-center overflow-hidden rounded-l-[calc(var(--aw-px)*5)] px-[calc(var(--aw-px)*11)] font-extrabold tracking-[0.035em] whitespace-nowrap uppercase shadow-[0_1px_2.5px_rgb(0_0_0/0.18)]",
                    "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--rc)_78%,white)_0%,var(--rc)_48%,color-mix(in_oklab,var(--rc)_86%,black)_100%)]",
                    T(11)
                  )}
                >
                  <span className="truncate">{shown}</span>
                </span>
                <span
                  aria-hidden
                  className="absolute top-full right-0 size-0 border-t-[calc(var(--aw-px)*7)] border-r-[calc(var(--aw-px)*7)] border-r-transparent"
                  style={{ borderTopColor: `color-mix(in oklab, ${bg} 55%, black)` }}
                />
              </span>
            </span>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
