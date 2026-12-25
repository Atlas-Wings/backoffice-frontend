"use client";

// Drawn transfer zones on Google Maps (core Maps JS API only: no Drawing library, it is deprecated).
// The point editing is ours, the same as the OpenStreetMap map. Google fails (Google's error box for a bad key,
// quota, billing or referrer; gm_authFailure) → onFail: zone-map.tsx shows the OpenStreetMap map instead.
import { useEffect, useRef, useState } from "react";
import { MAP_HOME } from "@/lib/products";
import { loadGoogleMaps, onGoogleFail, type GMap, type GMaps, type GShape } from "@/lib/transfer-zones";
import { centroid, midpoints, type ZoneMapImplProps } from "./zone-map-parts";

const r6 = (n: number) => Number(n.toFixed(6));

export default function GoogleZoneMap(props: ZoneMapImplProps & { onFail: () => void; onReady?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [g, setG] = useState<{ maps: GMaps; map: GMap } | null>(null);
  // The newest props for the map's listeners (they are made once per draw).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  // Load the API, make the map, watch for Google's error box (it replaces the map when the key is refused).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let off = false;
    const fail = () => !off && latest.current.onFail();
    const stopFail = onGoogleFail(fail);
    const watch = new MutationObserver(() => {
      if (el.querySelector(".gm-err-container, .gm-err-content, .gm-err-message")) fail();
    });
    watch.observe(el, { childList: true, subtree: true });
    loadGoogleMaps().then(
      (maps) => {
        if (off) return;
        const map = new maps.Map(el, {
          center: { lat: MAP_HOME.lat, lng: MAP_HOME.lng },
          zoom: MAP_HOME.zoom,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: false,
          gestureHandling: "cooperative",
          disableDoubleClickZoom: true,
        });
        const all = latest.current.zones.flatMap((z) => z.points);
        if (all.length) {
          const b = new maps.LatLngBounds();
          for (const p of all) b.extend(p);
          map.fitBounds(b, 40);
        }
        map.addListener("click", (e) => {
          if (e.latLng) latest.current.onMapClick({ lat: r6(e.latLng.lat()), lng: r6(e.latLng.lng()) });
        });
        setG({ maps, map });
        latest.current.onReady?.();
      },
      () => fail()
    );
    return () => {
      off = true;
      stopFail();
      watch.disconnect();
    };
  }, []);

  // Draw the zones again on every change (a few shapes: cheap). Listeners call the newest props.
  const { zones, editing, adding } = props;
  useEffect(() => {
    if (!g) return;
    const { maps, map } = g;
    map.setOptions({ draggableCursor: adding ? "crosshair" : null });
    const made: GShape[] = [];
    const edit = zones.find((z) => z.key === editing) ?? null;
    const clickable = !edit || edit.closed;
    for (const z of zones) {
      if (z.key === editing || z.points.length < 3) continue;
      const poly = new maps.Polygon({
        map,
        paths: z.points,
        strokeColor: z.colour,
        strokeOpacity: z.active ? 0.9 : 0.5,
        strokeWeight: 2,
        fillColor: z.colour,
        fillOpacity: z.active ? 0.18 : 0.05,
        clickable,
        zIndex: 1,
      });
      poly.addListener("click", () => latest.current.onZoneClick(z.key));
      made.push(poly);
      if (z.name.trim())
        made.push(
          new maps.Marker({
            map,
            position: centroid(z.points),
            clickable: false,
            icon: { path: maps.SymbolPath.CIRCLE, scale: 0 },
            label: { text: `${z.name.trim().slice(0, 40)}${z.active ? "" : " · off"}`, color: z.active ? "#111827" : "#6b7280", fontSize: "11px", fontWeight: "600" },
            zIndex: 2,
          })
        );
    }
    if (edit) {
      const path = edit.points;
      if (edit.closed) made.push(new maps.Polygon({ map, paths: path, strokeColor: edit.colour, strokeWeight: 3, fillColor: edit.colour, fillOpacity: 0.22, clickable: false, zIndex: 3 }));
      else if (path.length > 1) made.push(new maps.Polyline({ map, path, strokeColor: edit.colour, strokeWeight: 3, strokeOpacity: 0.9, clickable: false, zIndex: 3 }));
      for (const m of midpoints(path, edit.closed)) {
        const mid = new maps.Marker({
          map,
          position: { lat: m.lat, lng: m.lng },
          title: "Add a point here",
          icon: { path: maps.SymbolPath.CIRCLE, scale: 4, fillColor: "#ffffff", fillOpacity: 0.85, strokeColor: edit.colour, strokeWeight: 2 },
          zIndex: 4,
        });
        mid.addListener("click", () => latest.current.onMidClick(m.after, { lat: r6(m.lat), lng: r6(m.lng) }));
        made.push(mid);
      }
      path.forEach((p, i) => {
        const first = !edit.closed && i === 0 && path.length >= 3;
        const v = new maps.Marker({
          map,
          position: p,
          draggable: true,
          title: first ? "Click to close the shape" : "Drag to move, click to remove",
          icon: { path: maps.SymbolPath.CIRCLE, scale: first ? 8 : 6, fillColor: first ? edit.colour : "#ffffff", fillOpacity: 1, strokeColor: first ? "#ffffff" : edit.colour, strokeWeight: 2.5 },
          zIndex: 5,
        });
        let moved = false;
        v.addListener("dragstart", () => (moved = true));
        v.addListener("dragend", () => {
          const at = v.getPosition();
          if (at) latest.current.onPointMove(i, { lat: r6(at.lat()), lng: r6(at.lng()) });
        });
        v.addListener("click", () => {
          if (!moved) latest.current.onPointClick(i);
          moved = false;
        });
        made.push(v);
      });
    }
    return () => {
      for (const s of made) s.setMap(null);
    };
  }, [g, zones, editing, adding]);

  return <div ref={box} className="h-full w-full" role="region" aria-label={props.label} />;
}
