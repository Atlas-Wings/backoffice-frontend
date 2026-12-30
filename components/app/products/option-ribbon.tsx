"use client";

import type { CSSProperties } from "react";
import { AccentField, FontChoice, fontCss } from "@/app/(app)/configuration/form-settings/appearance-fields";
import type { FormFont } from "@/app/(app)/configuration/form-settings/parts";
import { IconSuccess } from "@/components/app/icons";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RIBBON_DEFAULT_COLOR, RIBBON_MAX } from "@/lib/products";
import { cn } from "@/lib/utils";
import { useFormLook } from "./car-panel";
import { Err, NOTE } from "./product-fields";
import { RIBBON_HEX } from "./product-model";

/** The ribbon's look (design/option-ribbon-style): text, colour ("" / null = default green) and font (null = the form's). */
export type RibbonValue = { text: string | null; color: string | null; font: string | null };

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;

// The words on the strip turn dark or white by themselves, whichever reads better (WCAG contrast).
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const DARK = "#111827";
/** White, or dark when the colour is light (the one with the higher contrast). */
export function ribbonInk(hex: string) {
  const l = lum(hex);
  return (1.05 / (l + 0.05) >= (l + 0.05) / (lum(DARK) + 0.05) ? "#ffffff" : DARK);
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
  className,
}: {
  id: string;
  value: RibbonValue;
  onChange: (v: Partial<RibbonValue>) => void;
  error?: string;
  colorError?: string;
  className?: string;
}) {
  const on = value.text !== null;
  const look = useFormLook();
  const own = !!value.color;
  const valid = own && RIBBON_HEX.test(value.color!.trim());
  const bg = valid ? value.color!.trim().toLowerCase() : RIBBON_DEFAULT_COLOR;
  const font = (value.font ?? look.font) as FormFont | null;
  const strip = {
    "--rc": bg,
    color: ribbonInk(bg),
    fontFamily: font ? fontCss(font) : undefined,
  } as CSSProperties;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-col gap-3 rounded-[calc(var(--radius)*1.1)] border px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex min-w-0 flex-1 basis-[calc(var(--aw-px)*220)] items-center gap-3">
            <Switch checked={on} onCheckedChange={(v) => onChange({ text: v ? (value.text ?? "") : null })} aria-label="Ribbon" />
            <span className="flex min-w-0 flex-col leading-tight">
              <label htmlFor={on ? id : undefined} className="text-[calc(var(--aw-px)*13)] font-semibold">
                Ribbon
              </label>
              <span className={NOTE}>{on ? "The words on the strip of this option's card on the form." : "Off: no strip on this option's card."}</span>
            </span>
          </span>
          {on && (
            <span className="flex min-w-0 flex-wrap items-center gap-3 max-md:w-full">
              <span className="relative w-[calc(var(--aw-px)*220)] max-md:w-full">
                <Input id={id} value={value.text ?? ""} maxLength={RIBBON_MAX} placeholder="Most popular" aria-invalid={error ? true : undefined} onChange={(e) => onChange({ text: e.target.value.replace(/[\r\n]/g, " ") })} className="pr-14" />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*11)] text-muted-foreground tabular-nums">
                  {(value.text ?? "").length} / {RIBBON_MAX}
                </span>
              </span>
              {/* The strip as the form draws it (booking.css .oc-rib): gradient, bold capitals, the folded tail. */}
              <span aria-label={`Ribbon sample: ${value.text?.trim() || "Most popular"}`} role="img" className="relative inline-flex pr-[calc(var(--aw-px)*7)] pb-[calc(var(--aw-px)*7)]">
                <span
                  style={strip}
                  className={cn(
                    "relative flex h-[calc(var(--aw-px)*22)] max-w-[calc(var(--aw-px)*200)] items-center overflow-hidden rounded-l-[calc(var(--aw-px)*5)] px-[calc(var(--aw-px)*11)] font-extrabold tracking-[0.035em] whitespace-nowrap uppercase shadow-[0_1px_2.5px_rgb(0_0_0/0.18)]",
                    "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--rc)_78%,white)_0%,var(--rc)_48%,color-mix(in_oklab,var(--rc)_86%,black)_100%)]",
                    T(11)
                  )}
                >
                  <span className="truncate">{value.text?.trim() || "Most popular"}</span>
                </span>
                <span aria-hidden className="absolute right-0 bottom-0 border-t-[calc(var(--aw-px)*7)] border-r-[calc(var(--aw-px)*7)] border-r-transparent" style={{ borderTopColor: `color-mix(in oklab, ${bg} 55%, black)` }} />
              </span>
            </span>
          )}
        </div>
        {on && (
          <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
            <div className="flex min-w-0 flex-col gap-1.5 max-md:w-full">
              <span className={cn("font-medium", T(12.5))}>Colour</span>
              <span className="flex flex-wrap items-center gap-2.5 max-md:w-full">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!own}
                  onClick={() => onChange({ color: null })}
                  className={cn("inline-flex h-8 items-center gap-2 rounded-(--radius-control) px-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", T(12.5), !own && "bg-muted font-medium")}
                >
                  <span aria-hidden className="grid size-[calc(var(--aw-px)*18)] place-items-center rounded-full text-white ring-1 ring-foreground/25" style={{ background: RIBBON_DEFAULT_COLOR }}>
                    {!own && <IconSuccess className="size-3" />}
                  </span>
                  Default
                </button>
                {/* The Form settings colour picker (presets + hex), reused as it is. */}
                <AccentField id={`${id}-colour`} name="Ribbon colour" value={value.color ?? ""} onChange={(c) => onChange({ color: c || null })} invalid={!!colorError} />
              </span>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 max-md:w-full">
              <span className={cn("font-medium", T(12.5))}>Font</span>
              <FontChoice id={`${id}-font`} label="Ribbon font" value={value.font as FormFont | null} onChange={(f) => onChange({ font: f })} defaultLabel="Form font" />
            </div>
          </div>
        )}
      </div>
      {error && <Err text={error} />}
      {colorError && <Err text={colorError} />}
    </div>
  );
}
