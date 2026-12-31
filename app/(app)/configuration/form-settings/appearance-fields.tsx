"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Slider } from "@base-ui/react/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { IconAdd, IconMinus } from "@/components/app/bookings/parts";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { IconSuccess } from "@/components/app/icons";
import { useWorkspaceIcon } from "@/components/app/workspace-icon";
import { WORKSPACE_PATH, safeFaviconUrl } from "@/lib/favicon";
import { cn } from "@/lib/utils";
import { BONE } from "../../settings/general/parts";
import { Flag } from "./flag";
import { ACCENTS, ACCENT_TEXTS, FORM_FONTS, SIZE, isHex, type AccentText, type FormBackground, type FormCorners, type FormFont, type FormHeader } from "./parts";

// Batch 16c: Configuration › Form settings › Appearance (both public forms).
// The accent swatches + a hex field, the font select (each name in its own font)
// the size slider (50–150%, steps of 5) and a live preview of the form with the chosen
// colour, size and font; the preview follows the back office's light / dark mode.

const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";
export const fontCss = (id: FormFont) => FORM_FONTS.find((f) => f.id === id)?.css ?? "inherit";

/** The preset swatches, then a hex field (its chip shows the typed colour). */
export function AccentField({
  value,
  onChange,
  changed,
  invalid,
  bones,
  id = "form-accent",
  name = "Accent colour",
}: {
  value: string;
  onChange: (v: string) => void;
  changed?: boolean;
  invalid?: boolean;
  bones?: boolean;
  /** The hex field's id (the Vehicle classes panel colour reuses this picker). */
  id?: string;
  /** What the colour is, for screen readers ("Panel colour"). */
  name?: string;
}) {
  if (bones) return <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*304)] rounded-(--radius-control) max-md:h-11 max-md:w-full")} />;
  const v = value.trim().toLowerCase();
  const custom = !ACCENTS.some((a) => a.hex === v);
  return (
    <span className="flex flex-wrap items-center gap-2.5 max-md:w-full">
      <span role="radiogroup" aria-label={`${name} presets`} className="flex items-center gap-1.5">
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
          id={id}
          value={value}
          onChange={(e) => {
            const t = e.target.value.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
            onChange(t && !t.startsWith("#") ? `#${t}` : t);
          }}
          spellCheck={false}
          aria-label={`${name} code`}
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
  return <FontChoice id="form-font" label="Font" value={value} onChange={(v) => v && onChange(v)} changed={changed} bones={bones} />;
}

/**
 * The font picker (each name in its own font). `defaultLabel` adds a first choice for null, e.g. "Form font"
 * (the product editor's option ribbon reuses it).
 */
export function FontChoice({
  id,
  label,
  value,
  onChange,
  defaultLabel,
  changed,
  invalid,
  bones,
  className,
}: {
  id: string;
  label: string;
  value: FormFont | null;
  onChange: (v: FormFont | null) => void;
  defaultLabel?: string;
  changed?: boolean;
  invalid?: boolean;
  bones?: boolean;
  className?: string;
}) {
  if (bones) return <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*220)] rounded-(--radius-control) max-md:h-11 max-md:w-full", className)} />;
  const options = [...(defaultLabel ? [{ value: "", label: defaultLabel }] : []), ...FORM_FONTS.map((f) => ({ value: f.id, label: f.name }))];
  return (
    <span className={cn("block w-[calc(var(--aw-px)*220)] max-md:w-full", className)} style={value ? { fontFamily: fontCss(value) } : undefined}>
      <OptionSelect
        id={id}
        label={label}
        value={value ?? ""}
        onChange={(v) => onChange(v ? (v as FormFont) : null)}
        options={options}
        item={(o) => <span style={o.value ? { fontFamily: fontCss(o.value as FormFont) } : undefined}>{o.label}</span>}
        invalid={invalid}
        className={cn("w-full", changed && CHANGED)}
      />
    </span>
  );
}

/** Size: − · a slider (50–150, steps of 5; arrow keys, Page Up/Down, Home/End) · + · the value. */
export function SizeField({ value, onChange, changed, invalid, bones }: { value: number; onChange: (v: number) => void; changed?: boolean; invalid?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-7 w-[calc(var(--aw-px)*300)] rounded-(--radius-control) max-md:h-11 max-md:w-full")} />;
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
 * A segmented choice (the look of products' Segmented) whose options can carry a small
 * colour swatch (Page background). Arrow keys move between the options.
 */
export function ChoiceField<V extends string>({
  label,
  value,
  options,
  onChange,
  changed,
  bones,
  boneW = 260,
}: {
  label: string;
  value: V;
  options: readonly { value: V; label: string; hex?: string; hint?: string; icon?: ReactNode }[];
  onChange: (v: V) => void;
  changed?: boolean;
  bones?: boolean;
  /** The loader's width (aw-px): the loaded control's own width, so the help next to it wraps the same. */
  boneW?: number;
}) {
  if (bones) return <span className={cn(BONE, "block h-8 w-(--bone-w) rounded-lg max-md:h-11 max-md:w-full")} style={{ "--bone-w": `calc(var(--aw-px) * ${boneW})` } as CSSProperties} />;
  const move = (d: number, group: HTMLElement) => {
    const i = (options.findIndex((o) => o.value === value) + d + options.length) % options.length;
    onChange(options[i].value);
    group.querySelectorAll<HTMLElement>("[role=radio]")[i]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        move(d, e.currentTarget);
      }}
      className={cn("inline-flex rounded-lg bg-muted p-0.5 max-md:w-full", changed && "ring-3 ring-amber-500/25")}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            title={o.hint}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:flex-1 max-md:py-2.5 max-md:text-sm",
              on ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.icon}
            {o.hex && <span aria-hidden className="size-3.5 flex-none rounded-full ring-1 ring-foreground/25" style={{ background: o.hex }} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** One corner drawn sharp (90°), soft (small radius) or round (big radius): 14px, the label's colour. */
export function CornerIcon({ kind }: { kind: FormCorners }) {
  const d = { sharp: "M3 12V3h9", soft: "M3 12V6.5A3.5 3.5 0 0 1 6.5 3H12", round: "M3 12A9 9 0 0 1 12 3" }[kind];
  return (
    <svg aria-hidden viewBox="0 0 15 15" className="size-3.5 flex-none" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** Corners → the boxes' radius (receipt, logo tile) and the controls' radius (option chip, Pay button: pills when round). */
const RADII: Record<FormCorners, { box: string; el: string }> = {
  sharp: { box: "0.1em", el: "0.1em" },
  soft: { box: "0.6em", el: "0.6em" },
  round: { box: "1em", el: "999px" },
};
/** Page background behind the form card: the light look, and a matching dark one (the preview follows dark mode). Default shows white. */
const PAGE_BG: Record<FormBackground, string> = {
  default: "bg-white dark:bg-neutral-950",
  white: "bg-white dark:bg-neutral-950",
  warm: "bg-[#f8f4ec] dark:bg-[#1c1913]",
  grey: "bg-[#f2f3f5] dark:bg-[#17181b]",
};

/**
 * The header logo (owner): the workspace logo saved in Settings › General, the same file
 * the sidebar and the browser tab show. None saved, or it fails to load → the initials
 * on the accent colour. It follows the shared context, so a save in Settings shows here
 * at once; coming back to this tab reads it again (it may have changed in another tab).
 */
function PreviewLogo() {
  const { url, setUrl } = useWorkspaceIcon();
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api${WORKSPACE_PATH}`, { headers: { Accept: "application/json" } });
        if (!res.ok) return; // a failed read keeps what we have
        const data = (await res.json()) as { faviconUrl?: unknown };
        const next = safeFaviconUrl(data.faviconUrl);
        if (next !== url) setUrl(next);
      } catch {
        /* offline: keep what we have */
      }
    };
    window.addEventListener("focus", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.removeEventListener("focus", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, [url, setUrl]);
  if (url && broken !== url) {
    return (
      <span className="grid size-[2em] flex-none place-items-center overflow-hidden rounded-(--rb)">
        {/* eslint-disable-next-line @next/next/no-img-element -- the same-origin workspace logo of any type (SVG, ICO): no optimizer. */}
        <img src={url} alt="" draggable={false} onError={() => setBroken(url)} className="size-full object-contain" />
      </span>
    );
  }
  return (
    <span className="grid size-[2em] flex-none place-items-center rounded-(--rb) bg-(--fa) text-(--fi)">
      <span className="text-[0.72em] font-bold tracking-tight">AW</span>
    </span>
  );
}

/**
 * The live preview (owner): the chosen option, a mini receipt (title, date, ticket lines,
 * total), one text line and the Pay button, in the chosen colour, size (em units from one
 * font size), font and corners, under a tiny header strip (the saved logo + name, or only the logo),
 * straight on the chosen page background in a dashed box (no card inside a card). Wide screens:
 * it fills the options column's height: header strip, option chip, then the receipt takes the rest
 * (trip lines at its top; Total, the text line and Pay pinned at its bottom).
 * Light / dark follow the back office. Its own natural height.
 */
export function FormPreview({
  accent,
  accentText = "white",
  size,
  font,
  header = "logo_name",
  corners = "soft",
  background = "white",
  guideFlag = true,
  bones,
}: {
  accent: string;
  /** The words and icons on the accent (owner's choice). */
  accentText?: AccentText;
  size: number;
  font: FormFont;
  header?: FormHeader;
  corners?: FormCorners;
  background?: FormBackground;
  /** Owner (31 Dec): the flag of the guide language next to the guide (General settings › Languages). */
  guideFlag?: boolean;
  bones?: boolean;
}) {
  if (bones) return <span className={cn(BONE, "block h-[calc(var(--aw-px)*323)] rounded-xl")} />;
  const color = isHex(accent) ? accent : ACCENTS[0].hex;
  const style = {
    "--fa": color,
    "--fi": ACCENT_TEXTS.find((t) => t.value === accentText)!.hex,
    "--rb": RADII[corners].box,
    "--re": RADII[corners].el,
    fontFamily: fontCss(font),
    fontSize: `calc(var(--aw-px) * ${(13 * size) / 100})`,
  } as CSSProperties;
  const line = "flex items-baseline justify-between gap-3";
  return (
    <div className={cn("relative flex flex-1 flex-col rounded-xl border border-dashed", PAGE_BG[background])}>
      <span aria-hidden className="absolute -top-2 left-3 z-10 bg-background px-1.5 text-[calc(var(--aw-px)*11)] leading-4 text-muted-foreground">
        Preview
      </span>
      <div role="img" aria-label="Preview of the booking form" className="flex flex-1 flex-col gap-[0.9em] p-[1.3em] text-card-foreground" style={style}>
        <div className="flex items-center gap-[0.6em]">
          <PreviewLogo />
          {header === "logo_name" && <span className="font-semibold">Atlas Wings</span>}
        </div>
        {/* Owner: no empty bands. The receipt takes the rest of the height: trip lines at its top; Total, the text line and Pay at its bottom. */}
        <div className="flex flex-1 flex-col gap-[0.9em]">
          <div className="flex items-center justify-between gap-2 rounded-(--re) border-[1.5px] border-(--fa) bg-[color-mix(in_oklab,var(--fa)_10%,transparent)] px-[0.85em] py-[0.6em]">
            <span className="flex items-center gap-[0.55em]">
              <span className="grid size-[1.05em] place-items-center rounded-full bg-(--fa)">
                <span className="size-[0.4em] rounded-full bg-(--fi)" />
              </span>
              <span className="font-medium">Group tour</span>
            </span>
            <span className="font-semibold">€17</span>
          </div>
          <div className="flex flex-1 flex-col rounded-(--rb) bg-muted/60 px-[0.95em] py-[0.8em] ring-1 ring-border">
            <p className="font-semibold">Guided group tour + lunch</p>
            <p className="text-[0.85em] text-muted-foreground">Sat 12 Jul · 09:00 · Group tour</p>
            <p className="flex items-center gap-[0.4em] text-[0.85em] text-muted-foreground">
              Guide:
              {guideFlag && <Flag iso="GB" className="h-[0.8em] w-[1.2em] rounded-[0.15em]" />}
              English
            </p>
            <div className="mt-[0.7em] flex flex-col gap-[0.3em] text-[0.92em]">
              <span className={line}>
                <span className="text-muted-foreground">2 × Adult</span>
                <span className="tabular-nums">€34</span>
              </span>
              <span className={line}>
                <span className="text-muted-foreground">1 × Child</span>
                <span className="tabular-nums">€10.20</span>
              </span>
            </div>
            <div className="mt-auto flex flex-col gap-[0.8em] pt-[0.8em]">
              <span className={cn(line, "border-t border-dashed pt-[0.6em] font-semibold")}>
                <span>Total</span>
                <span className="text-[1.1em] tabular-nums">€44.20</span>
              </span>
              <p className="flex items-center gap-[0.45em] text-[0.88em] text-muted-foreground">
                <IconSuccess className="size-[1.1em] flex-none text-(--fa)" />
                Free cancellation up to 24 hours before.
              </p>
              <span className="flex h-[2.7em] items-center justify-center rounded-(--re) bg-(--fa) font-semibold text-(--fi)">Pay €44.20</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
