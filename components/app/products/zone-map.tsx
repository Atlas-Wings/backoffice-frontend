"use client";

import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { googleUsable, onGoogleFail } from "@/lib/transfer-zones";
import { cn } from "@/lib/utils";
import type { ZoneMapImplProps } from "./zone-map-parts";

// The drawn-zones map: Google Maps when NEXT_PUBLIC_GOOGLE_MAPS_KEY is set and Google answers, else (no key, the
// script fails, a refused key, quota…) OpenStreetMap at once, with the same zones. Both are client-only.

const skeleton = () => <span aria-hidden className="block h-full w-full animate-pulse bg-muted motion-reduce:animate-none" />;
const OsmZoneMap = dynamic(() => import("./zone-map-osm"), { ssr: false, loading: skeleton });
const GoogleZoneMap = dynamic(() => import("./zone-map-google"), { ssr: false, loading: skeleton });

export type MapProvider = "google" | "osm";

export function ZoneMap({ hint, className, onProvider, ...props }: ZoneMapImplProps & { hint?: ReactNode; className?: string; onProvider?: (p: MapProvider) => void }) {
  const [provider, setProvider] = useState<MapProvider>(() => (googleUsable() ? "google" : "osm"));
  useEffect(() => onGoogleFail(() => setProvider("osm")), []);
  useEffect(() => onProvider?.(provider), [provider, onProvider]);
  return (
    <div className={cn("relative z-0 min-w-0 overflow-hidden", className)} data-map={provider}>
      {provider === "google" ? <GoogleZoneMap {...props} onFail={() => setProvider("osm")} /> : <OsmZoneMap {...props} />}
      {hint && <div className="pointer-events-none absolute inset-x-2 bottom-7 z-[1100] flex justify-center">{hint}</div>}
    </div>
  );
}
