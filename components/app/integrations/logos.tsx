"use client";

import { useCallback, useState } from "react";
import { sp } from "@/lib/px";
import { cn } from "@/lib/utils";

/**
 * A service's logo (owner: like brand logos, nothing stored). The server fetches it live
 * from the company's site: `logoUrl` from GET /api/integrations/services
 * (/api/integrations/services/{service}/logo). While it loads, and when it fails (404),
 * a neutral tile with the first letter shows at the SAME size: never a broken image.
 */
export function ServiceLogo({ name, url, size = 16, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  // A new address starts again (the key resets the state).
  return <LogoImage key={url ?? "none"} name={name} url={url ?? null} size={size} className={className} />;
}

function LogoImage({ name, url, size, className }: { name: string; url: string | null; size: number; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "failed">(url ? "loading" : "failed");
  // The image may finish before React is ready: read it when it mounts.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setState(img.naturalWidth > 0 ? "ok" : "failed");
  }, []);
  const box = { width: sp(size), height: sp(size) };
  const tile = cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[calc(var(--radius-control)*0.7)]", className);
  return (
    <span aria-hidden style={box} className={tile}>
      {state !== "ok" && (
        <span
          className="absolute inset-0 grid place-items-center bg-muted font-semibold text-muted-foreground"
          style={{ fontSize: sp(Math.max(9, Math.round(size * 0.55))) }}
        >
          {name.trim().charAt(0).toUpperCase()}
        </span>
      )}
      {url && state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element -- live logos from the server (any size, SVG too)
        <img
          ref={ref}
          src={url}
          alt=""
          draggable={false}
          onLoad={() => setState("ok")}
          onError={() => setState("failed")}
          className={cn("relative size-full bg-transparent object-contain", state === "loading" && "opacity-0")}
        />
      )}
    </span>
  );
}
