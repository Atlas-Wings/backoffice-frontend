"use client";

// The pickup map (pickup, drop-off, itinerary stops, a booking's point): Google Maps when a browser key is set
// (Settings › Integrations, else the env key) and Google answers; else, or as soon as Google fails, the
// OpenStreetMap map with the same pins, rings and line. The search text is kept here, so a switch keeps what
// was typed (the OpenStreetMap map then searches it with Nominatim, never with Google).
// Client-only: the editors import this file with next/dynamic (ssr: false).
import { useState } from "react";
import dynamic from "next/dynamic";
import { useMapProvider } from "./map-provider";
import type { PickupMapProps } from "./pickup-map-parts";

export type { MapFound, MapPin, MapRing } from "./pickup-map-parts";

const skeleton = () => <span aria-hidden className="block h-full w-full animate-pulse bg-muted motion-reduce:animate-none" />;
const OsmPickupMap = dynamic(() => import("./pickup-map-osm"), { ssr: false, loading: skeleton });
const GooglePickupMap = dynamic(() => import("./pickup-map-google"), { ssr: false, loading: skeleton });

export default function PickupMap(props: PickupMapProps) {
  const [provider, fail] = useMapProvider();
  const [q, setQ] = useState("");
  const text = { q, setQ };
  return (
    <div className="h-full w-full" data-map={provider ?? "wait"}>
      {provider === null ? skeleton() : provider === "google" ? <GooglePickupMap {...props} text={text} onFail={fail} /> : <OsmPickupMap {...props} text={text} />}
    </div>
  );
}
