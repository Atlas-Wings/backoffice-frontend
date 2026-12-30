"use client";

// Drawn transfer zones on OpenStreetMap (Leaflet, our own point editing: no draw plugin). Always the fallback
// of the Google map (zone-map.tsx), with the same zones and the same clicks. Client-only (next/dynamic).
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polygon, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { MAP_HOME } from "@/lib/products";
import type { ZonePoint } from "@/lib/transfer-zones";
import { Controls, SearchBox, SizeWatch } from "./pickup-map-osm";
import { centroid, midpoints, type ZoneMapImplProps } from "./zone-map-parts";

const r6 = (n: number) => Number(n.toFixed(6));
const esc = (s: string) => s.replace(/[<>&"]/g, "");

/** A point of the zone being edited: a white dot with the zone's colour (the first one bigger while drawing). */
const vertexIcon = (colour: string, first: boolean) => {
  const s = first ? 18 : 14;
  return L.divIcon({
    className: "",
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2],
    html: `<span style="display:block;width:${s}px;height:${s}px;box-sizing:border-box;border-radius:999px;background:${first ? colour : "#fff"};border:2.5px solid ${first ? "#fff" : colour};box-shadow:0 1px 4px rgb(0 0 0/.45);cursor:pointer"></span>`,
  });
};
/** Between two points: click to add a point there. */
const midIcon = (colour: string) =>
  L.divIcon({
    className: "",
    iconSize: [10, 10],
    iconAnchor: [5, 5],
    html: `<span style="display:block;width:10px;height:10px;box-sizing:border-box;border-radius:999px;background:#fff;opacity:.85;border:2px solid ${colour};cursor:copy"></span>`,
  });
/** The zone's name, in its middle. */
const nameIcon = (text: string, colour: string, off: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis;background:#fff;color:${off ? "#6b7280" : "#111827"};border:1.5px solid ${colour};border-radius:999px;padding:1px 7px;font:600 11px/1.4 system-ui,sans-serif;box-shadow:0 1px 4px rgb(0 0 0/.2)">${esc(text)}${off ? " · off" : ""}</span>`,
  });

function Clicks({ onClick }: { onClick: (p: ZonePoint) => void }) {
  useMapEvents({ click: (e) => onClick({ lat: r6(e.latlng.lat), lng: r6(e.latlng.lng) }) });
  return null;
}

function boundsOf(zones: ZoneMapImplProps["zones"]): L.LatLngBounds | null {
  const all = zones.flatMap((z) => z.points.map((p) => [p.lat, p.lng] as [number, number]));
  return all.length ? L.latLngBounds(all) : null;
}

function FirstView({ bounds }: { bounds: L.LatLngBounds | null }) {
  const map = useMap();
  useEffect(() => {
    if (bounds) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return null;
}

/** The crosshair while points can be added. */
function Cursor({ adding }: { adding: boolean }) {
  const map = useMap();
  useEffect(() => {
    map.getContainer().style.cursor = adding ? "crosshair" : "";
  }, [map, adding]);
  return null;
}

export default function OsmZoneMap({ zones, editing, label, adding, onMapClick, onZoneClick, onPointClick, onPointMove, onMidClick }: ZoneMapImplProps) {
  const fit = boundsOf(zones);
  const edit = zones.find((z) => z.key === editing) ?? null;
  // A drag ends with a click on some browsers: that click must not remove the point.
  const dragged = useRef(false);
  const names = useMemo(() => zones.filter((z) => z.points.length >= 3 && z.name.trim()).map((z) => ({ key: z.key, at: centroid(z.points), icon: nameIcon(z.name.trim(), z.colour, !z.active) })), [zones]);
  return (
    <MapContainer center={[MAP_HOME.lat, MAP_HOME.lng]} zoom={MAP_HOME.zoom} zoomControl={false} scrollWheelZoom={false} doubleClickZoom={false} className="h-full w-full" aria-label={label}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FirstView bounds={fit} />
      <SizeWatch />
      <Cursor adding={adding} />
      <Clicks onClick={onMapClick} />
      <SearchBox placeholder="Search a place: a district, an airport…" onFound={() => undefined} />
      <Controls fit={fit} fitLabel="Fit to zones" />
      {/* The other zones: filled; a click picks one (not while a shape is being drawn). */}
      {zones
        .filter((z) => z.key !== editing && z.points.length >= 3)
        .map((z) => {
          const clickable = !edit || edit.closed;
          return (
            <Polygon
              key={`${z.key}-${clickable}-${z.active}`}
              positions={z.points.map((p) => [p.lat, p.lng] as [number, number])}
              pathOptions={{ color: z.colour, weight: 2, opacity: z.active ? 0.9 : 0.5, fillOpacity: z.active ? 0.18 : 0.05, dashArray: z.active ? undefined : "6 6" }}
              interactive={clickable}
              bubblingMouseEvents={false}
              eventHandlers={{ click: () => onZoneClick(z.key) }}
            />
          );
        })}
      {names
        .filter((n) => n.key !== editing)
        .map((n) => (
          <Marker key={`n-${n.key}`} position={[n.at.lat, n.at.lng]} icon={n.icon} interactive={false} keyboard={false} />
        ))}
      {/* The zone being edited: its shape, its points (drag / click) and the add-a-point dots between them. */}
      {edit && (
        <>
          {edit.closed ? (
            <Polygon key={`e-${edit.key}`} positions={edit.points.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: edit.colour, weight: 3, fillOpacity: 0.22 }} interactive={false} />
          ) : (
            edit.points.length > 1 && <Polyline key={`e-${edit.key}`} positions={edit.points.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: edit.colour, weight: 3, dashArray: "6 6" }} interactive={false} />
          )}
          {midpoints(edit.points, edit.closed).map((m) => (
            <Marker key={`m-${edit.key}-${m.after}-${m.lat}-${m.lng}`} position={[m.lat, m.lng]} icon={midIcon(edit.colour)} title="Add a point here" eventHandlers={{ click: () => onMidClick(m.after, { lat: r6(m.lat), lng: r6(m.lng) }) }} />
          ))}
          {edit.points.map((p, i) => (
            <Marker
              key={`v-${edit.key}-${i}-${p.lat}-${p.lng}`}
              position={[p.lat, p.lng]}
              icon={vertexIcon(edit.colour, !edit.closed && i === 0 && edit.points.length >= 3)}
              draggable
              zIndexOffset={1000}
              title={!edit.closed && i === 0 && edit.points.length >= 3 ? "Click to close the shape" : "Drag to move, click to remove"}
              eventHandlers={{
                dragstart: () => {
                  dragged.current = true;
                },
                dragend: (e) => {
                  const ll = (e.target as L.Marker).getLatLng();
                  onPointMove(i, { lat: r6(ll.lat), lng: r6(ll.lng) });
                  setTimeout(() => (dragged.current = false), 50);
                },
                click: () => {
                  if (!dragged.current) onPointClick(i);
                },
              }}
            />
          ))}
        </>
      )}
    </MapContainer>
  );
}
