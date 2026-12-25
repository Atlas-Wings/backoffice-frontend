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
//   (28/283 of the panel's width, 28/400 of its height), colour = Form settings accent.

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

// ── The Form settings accent (workspace-wide, not the per-user back office accent) ──
// Read once and shared by every car on screen; Form settings calls setFormAccent after a save,
// so every car changes colour at once. A failed read = the forms' default teal.
let accent: string | null = null;
let reading: Promise<string> | null = null;
const listeners = new Set<(v: string) => void>();
const clean = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : PANEL_FALLBACK);

/** The accent now (read from the server the first time). */
export function readFormAccent(): Promise<string> {
  if (accent) return Promise.resolve(accent);
  reading ??= api<{ appearance?: { accent?: unknown } | null }>("/config/form-settings")
    .then((s) => clean(s?.appearance?.accent))
    .catch(() => PANEL_FALLBACK)
    .then((v) => {
      setFormAccent(v);
      reading = null;
      return v;
    });
  return reading;
}

/** Form settings saved a new accent: every car on screen follows. */
export function setFormAccent(v: string) {
  accent = clean(v);
  listeners.forEach((l) => l(accent!));
}

export function useFormAccent(): string {
  const [v, setV] = useState(accent ?? PANEL_FALLBACK);
  useEffect(() => {
    listeners.add(setV);
    void readFormAccent().then(setV);
    return () => {
      listeners.delete(setV);
    };
  }, []);
  return v;
}

/** The panel alone (for a 3:2 box that is already there). */
export function CarPanel({ colour }: { colour?: string }) {
  const auto = useFormAccent();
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
