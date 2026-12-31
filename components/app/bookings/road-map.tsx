"use client";

// The road map of a transfer booking: Google Maps when a browser key is set and Google answers, else (or as soon as
// Google fails) OpenStreetMap, like the other hub maps. Client only: booking-road.tsx imports it with next/dynamic.
import dynamic from "next/dynamic";
import { useMapProvider } from "@/components/app/products/map-provider";

export type RoadPoint = { lat: number; lng: number; label: string };
export type RoadMapProps = { a: RoadPoint; b: RoadPoint; /** The road; null = the two pins only (never a straight line). */ line: [number, number][] | null; label: string };

const skeleton = () => <span aria-hidden className="block h-full w-full animate-pulse bg-muted motion-reduce:animate-none" />;
const OsmRoadMap = dynamic(() => import("./road-map-osm"), { ssr: false, loading: skeleton });
const GoogleRoadMap = dynamic(() => import("./road-map-google"), { ssr: false, loading: skeleton });

export default function RoadMap(props: RoadMapProps) {
  const [provider, fail] = useMapProvider();
  return (
    <div className="h-full w-full" data-map={provider ?? "wait"}>
      {provider === null ? skeleton() : provider === "google" ? <GoogleRoadMap {...props} onFail={fail} /> : <OsmRoadMap {...props} />}
    </div>
  );
}
