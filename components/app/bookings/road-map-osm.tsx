"use client";

// The road map of a transfer booking on OpenStreetMap (owner 2026-12-31, version A): read only (no zoom, drag or
// clicks), pins A and B, the road when there is one. The fallback of the Google one (road-map.tsx).
import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import { SizeWatch } from "@/components/app/products/pickup-map-osm";
import { letterPin, type PinArt } from "@/components/app/products/pickup-map-parts";
import type { RoadMapProps } from "./road-map";

const divPin = (a: PinArt) => L.divIcon({ className: "", iconSize: [a.w, a.h], iconAnchor: [a.w / 2, a.h - 1], html: a.svg });
const PIN_A = divPin(letterPin("A"));
const PIN_B = divPin(letterPin("B"));

/** The view: the road (or the two pins), with room for the pins' heads at the top. */
function Fit({ pts }: { pts: [number, number][] }) {
  const map = useMap();
  const key = JSON.stringify(pts);
  useEffect(() => {
    // Only "© OpenStreetMap" in the corner (version A), no "Leaflet" prefix.
    map.attributionControl?.setPrefix(false);
    map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [24, 34], paddingBottomRight: [24, 14], maxZoom: 15 });
    // `key` stands for the points.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

export default function OsmRoadMap({ a, b, line, label }: RoadMapProps) {
  const pts: [number, number][] = line && line.length > 1 ? line : [[a.lat, a.lng], [b.lat, b.lng]];
  return (
    <MapContainer
      center={[a.lat, a.lng]}
      zoom={12}
      zoomControl={false}
      dragging={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      boxZoom={false}
      keyboard={false}
      touchZoom={false}
      zoomSnap={0.25}
      className="aw-road-map h-full w-full"
      aria-label={label}
    >
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Fit pts={pts} />
      <SizeWatch />
      {line && line.length > 1 && (
        <>
          <Polyline positions={line} pathOptions={{ color: "#ffffff", weight: 7, opacity: 0.9 }} interactive={false} />
          <Polyline positions={line} pathOptions={{ color: "#2563eb", weight: 4, opacity: 0.95 }} interactive={false} />
        </>
      )}
      <Marker position={[a.lat, a.lng]} icon={PIN_A} title={`A · ${a.label}`} keyboard={false} />
      <Marker position={[b.lat, b.lng]} icon={PIN_B} title={`B · ${b.label}`} keyboard={false} />
    </MapContainer>
  );
}
