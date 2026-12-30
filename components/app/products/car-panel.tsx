"use client";

import { useEffect, useState, type CSSProperties, type ImgHTMLAttributes, type ReactNode } from "react";
import { api } from "@/lib/api";
import { sp } from "@/lib/px";
import { cn } from "@/lib/utils";
import { IconImage } from "./icons";

// Owner: the panel behind every vehicle class image is drawn by the back office (and the forms),
// never baked into the file. The stored image is the plain car on a transparent 600×400 PNG
// (car-backdrop.ts fits it). The panel's geometry, measured on the first live images:
//   box 600×400 (3:2) · panel x 91 to 373 (w 283), y 0 to 400 (full height) · corners 28 px.
// In CSS, relative to the 3:2 box (so it scales with any size):
//   left 15.1667% · width 47.1667% · top 0 · height 100% · border-radius 9.894% / 7%
//   (28/283 of the panel's width, 28/400 of its height), colour = appearance.carPanel, else the accent.

export const PANEL_FALLBACK = "#008768";

/** The panel inside a 3:2 box (position: relative). Exact, at any size. */
export const PANEL_STYLE: CSSProperties = {
  position: "absolute",
  left: `${(91 / 600) * 100}%`,
  width: `${(283 / 600) * 100}%`,
  top: 0,
  height: "100%",
  borderRadius: `${(28 / 283) * 100}% / ${(28 / 400) * 100}%`,
};

// ── The panel colour: Form settings appearance.carPanel, else the form accent ──
// (design/car-panel-colour/contract.md). Read once and shared by every car on screen. Form settings
// calls setFormAccent after a save (it never sends carPanel, so the server keeps it); the Vehicle
// classes page calls setCarPanel after saving the panel colour. Every car follows at once.
// A failed read = the forms' default teal, no own colour.
/** `font`: the forms' font id (the option ribbon's sample uses it when the option has none). */
type Look = { accent: string; carPanel: string | null; font: string | null };
let look: Look | null = null;
let reading: Promise<Look> | null = null;
const listeners = new Set<(v: Look) => void>();
const hex = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : null);
const clean = (v: unknown) => hex(v) ?? PANEL_FALLBACK;
const tell = () => listeners.forEach((l) => l(look!));

/** The accent and the panel colour now (read from the server the first time). */
export function readFormLook(): Promise<Look> {
  if (look) return Promise.resolve(look);
  reading ??= api<{ appearance?: { accent?: unknown; carPanel?: unknown; font?: unknown } | null }>("/config/form-settings")
    .then((s) => ({ accent: clean(s?.appearance?.accent), carPanel: hex(s?.appearance?.carPanel), font: typeof s?.appearance?.font === "string" ? s.appearance.font : null }))
    .catch(() => ({ accent: PANEL_FALLBACK, carPanel: null, font: null }))
    .then((v) => {
      look ??= v;
      reading = null;
      tell();
      return look;
    });
  return reading;
}

/** Form settings saved a new accent: cars with no own panel colour follow. */
export function setFormAccent(v: string, font?: string | null) {
  look = { accent: clean(v), carPanel: look?.carPanel ?? null, font: font !== undefined ? font : (look?.font ?? null) };
  tell();
}

/** The Vehicle classes page saved the panel colour (null = same as the form accent). */
export function setCarPanel(v: string | null) {
  look = { accent: look?.accent ?? PANEL_FALLBACK, carPanel: hex(v), font: look?.font ?? null };
  tell();
}

/** { accent, carPanel } kept up to date; `ready` = read from the server (or failed) at least once. */
export function useFormLook(): Look & { ready: boolean } {
  const [v, setV] = useState<Look | null>(look);
  useEffect(() => {
    listeners.add(setV);
    void readFormLook().then(setV);
    return () => {
      listeners.delete(setV);
    };
  }, []);
  return v ? { ...v, ready: true } : { accent: PANEL_FALLBACK, carPanel: null, font: null, ready: false };
}

/** The colour every panel uses: carPanel ?? accent. */
export function usePanelColour(): string {
  const v = useFormLook();
  return v.carPanel ?? v.accent;
}

/** The panel alone (for a 3:2 box that is already there). */
export function CarPanel({ colour }: { colour?: string }) {
  const auto = usePanelColour();
  return <span aria-hidden style={{ ...PANEL_STYLE, background: colour ?? auto }} />;
}

/**
 * A vehicle class image: a 3:2 box, the panel, then the car on top (contained). Older files that
 * have the panel painted in sit exactly on the drawn one. `className` sizes the box.
 */
export function CarImage({
  url,
  colour,
  className,
  img,
  children,
}: {
  url: string | null | undefined;
  colour?: string;
  className?: string;
  img?: Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "className">;
  children?: ReactNode;
}) {
  return (
    <span className={cn("relative block aspect-[3/2] overflow-hidden", className)}>
      <CarPanel colour={colour} />
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- stored car images (and local blob previews)
        <img alt="" draggable={false} {...img} src={url} className="absolute inset-0 size-full object-contain" />
      )}
      {children}
    </span>
  );
}

/** A small framed car for tables and lists: `size` = the height; the box is 3:2. No image = a grey icon. */
export function CarThumb({ url, size = 36, className }: { url: string | null | undefined; size?: number; className?: string }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-[calc(var(--radius)*0.8)] border bg-muted text-muted-foreground/70", className)}
      style={{ width: sp(size * 1.5), height: sp(size) }}
    >
      {url ? <CarImage url={url} className="size-full" /> : <IconImage className="size-[42%]" />}
    </span>
  );
}
