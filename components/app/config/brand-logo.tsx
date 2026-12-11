"use client";

import { useCallback, useState } from "react";
import { Global } from "iconsax-react";
import { logoPath, type Brand } from "@/lib/config";
import { cn } from "@/lib/utils";
import { sp } from "@/lib/px";

/**
 * The brand's logo (owner). Logos are not stored: the server fetches them live
 * (GET /api/config/brands/{id}/logo, cached for a while). Three states at the
 * SAME size and corner, so nothing moves: loading = a shimmer tile; loaded = the
 * whole image (object-fit: contain) on a transparent tile; failed / none = the
 * Iconsax "Global" icon (Bulk). `src` (the sheet): a picked or found image
 * (data URL), or null = no logo. `version` changes after "Fetch again", so the
 * browser asks again. Used in the table, sheet, phone cards and Channels.
 */
export function BrandLogo({
  brand,
  size = 26,
  src,
  version,
  className,
}: {
  brand: Pick<Brand, "id" | "name"> & Partial<Pick<Brand, "logoUrl">>;
  size?: number;
  src?: string | null;
  version?: number;
  className?: string;
}) {
  // The server's address (its ?v= changes after Fetch again, a new website or upload), else built from the id.
  const live = brand.logoUrl ?? (brand.id ? `/api${logoPath(brand.id)}` : null);
  const url = src !== undefined ? src : live ? `${live}${version ? `${live.includes("?") ? "&" : "?"}r=${version}` : ""}` : null;
  // A new address starts loading again (the key resets the state).
  return <LogoImage key={url ?? "none"} url={url} size={size} className={className} />;
}

function LogoImage({ url, size, className }: { url: string | null; size: number; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "failed">(url ? "loading" : "failed");
  // The image may finish before React is ready (server HTML): read it when it mounts.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setState(img.naturalWidth > 0 ? "ok" : "failed");
  }, []);
  const box = { width: sp(size), height: sp(size) };
  const tile = cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[calc(var(--radius-control)*0.8)]", className);
  if (!url || state === "failed") {
    return (
      <span aria-hidden style={box} className={cn(tile, "bg-muted text-muted-foreground")}>
        <Global variant="Bulk" color="currentColor" size={Math.round(size * 0.62)} />
      </span>
    );
  }
  return (
    <span aria-hidden style={box} className={tile}>
      {state === "loading" && <span className="absolute inset-0 animate-pulse bg-muted motion-reduce:animate-none" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- live logos from the server (any size, SVG too) */}
      <img
        ref={ref}
        src={url}
        alt=""
        onLoad={() => setState("ok")}
        onError={() => setState("failed")}
        className={cn("size-full bg-transparent object-contain transition-opacity duration-150", state === "loading" && "opacity-0")}
      />
    </span>
  );
}
