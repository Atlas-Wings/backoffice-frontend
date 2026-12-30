"use client";

import { useEffect, useState } from "react";
import { googleHasFailed, googleUsable, loadMapsKey, mapsKeyNow, onGoogleFail } from "@/lib/transfer-zones";

export type MapProvider = "google" | "osm";

/**
 * Which map to show: Google when a browser key is known (Settings › Integrations, else the env key) and Google
 * has not failed in this visit; else OpenStreetMap. null = still asking the server for the key (a skeleton).
 * Any Google failure later switches every map to OpenStreetMap (`fail` does it for this one).
 */
export function useMapProvider(): [MapProvider | null, () => void] {
  const [provider, setProvider] = useState<MapProvider | null>(() => (googleHasFailed() ? "osm" : mapsKeyNow() === null ? null : googleUsable() ? "google" : "osm"));
  useEffect(() => {
    if (provider !== null) return;
    let off = false;
    loadMapsKey().then(() => !off && setProvider(googleUsable() ? "google" : "osm"));
    return () => {
      off = true;
    };
  }, [provider]);
  useEffect(() => onGoogleFail(() => setProvider("osm")), []);
  return [provider, () => setProvider("osm")];
}
