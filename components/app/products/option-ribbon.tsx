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
import { BlockTitle, Err } from "./product-fields";
import { IconLabels } from "./icons";
import { RIBBON_HEX } from "./product-model";

/** The ribbon's look (design/option-ribbon-style): text, colour ("" / null = default green) and font (null = the form's). */
export type RibbonValue = { text: string | null; color: string | null; font: string | null };

const T = (px: number) => `text-[length:calc(calc(var(--aw-px)*${px})*var(--aw-text-scale))]`;

// The words on the strip: exactly booking-forms src/lib/appearance.ts inkOn() (af5f293), so the sample and the form
// always agree: dark #1d1d1f or white, whichever contrasts more.
export function ribbonInk(hex: string): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const dark = 0.0177; // #1d1d1f
  return (L + 0.05) / (dark + 0.05) > 1.05 / (L + 0.05) ? "#1d1d1f" : "#ffffff";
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
  const shown = value.text?.trim() || "Most popular";
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Owner: flat like the other blocks of an option (no box): the heading line with the switch, then the fields. */}
      <BlockTitle
        icon={<IconLabels className="size-4 text-muted-foreground" />}
        title="Ribbon"
        aside={<Switch checked={on} onCheckedChange={(v) => onChange({ text: v ? (value.text ?? "") : null })} aria-label="Ribbon" />}
        sub={on ? "The words on the strip of this option's card on the form, its colour and its font." : "Off: no strip on this option's card."}
      />
      {on && (
        // Owner 2026-12-30 (ribbon-layout): left, Text | Font on one row and Colour under them; right, a dashed
        // "Preview" card as high as both rows, the live strip in its centre. By the block's own width (the option
        // column is narrow at 768): narrow = the fields, then the card at full width.
        <div className="@container">
        <div className="grid items-stretch gap-x-6 gap-y-4 @min-[640px]:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*250)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid items-start gap-x-4 gap-y-3 @min-[440px]:grid-cols-2">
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
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className={cn("font-medium", T(12.5))}>Colour</span>
              <span className="flex flex-wrap items-center gap-2.5">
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
              {colorError && <Err text={colorError} />}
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
