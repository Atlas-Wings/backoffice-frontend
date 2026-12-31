"use client";

// The road map of a transfer booking on Google Maps (core Maps JS API only, no Places): read only, pins A and B,
// the road when there is one. Google fails (no script, gm_authFailure, Google's error box) → onFail: road-map.tsx
// shows the OpenStreetMap one.
import { useEffect, useRef, useState } from "react";
import { letterPin, type PinArt } from "@/components/app/products/pickup-map-parts";
import { googleFail, loadGoogleMaps, onGoogleFail, type GMap, type GMaps, type GShape } from "@/lib/transfer-zones";
import type { RoadMapProps } from "./road-map";

const svgUrl = (svg: string) => `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
const pinIcon = (maps: GMaps, a: PinArt) => ({ url: svgUrl(a.svg), scaledSize: new maps.Size(a.w, a.h), anchor: new maps.Point(a.w / 2, a.h - 1) });

export default function GoogleRoadMap(props: RoadMapProps & { onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [g, setG] = useState<{ maps: GMaps; map: GMap } | null>(null);
  const failRef = useRef(props.onFail);
  useEffect(() => {
    failRef.current = props.onFail;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let off = false;
    const fail = () => !off && failRef.current();
    const stopFail = onGoogleFail(fail);
    const watch = new MutationObserver(() => {
      if (el.querySelector(".gm-err-container, .gm-err-content, .gm-err-message")) googleFail();
    });
    watch.observe(el, { childList: true, subtree: true });
    loadGoogleMaps().then(
      (maps) => {
        if (off) return;
        const map = new maps.Map(el, { center: { lat: props.a.lat, lng: props.a.lng }, zoom: 12, disableDefaultUI: true, clickableIcons: false, gestureHandling: "none", keyboardShortcuts: false });
        setG({ maps, map });
      },
      () => fail()
    );
    return () => {
      off = true;
      stopFail();
      watch.disconnect();
    };
    // Made once; the drawing below follows the props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { a, b, line } = props;
  useEffect(() => {
    if (!g) return;
    const { maps, map } = g;
    const made: GShape[] = [];
    const road = line && line.length > 1 ? line : null;
    if (road) {
      const path = road.map(([lat, lng]) => ({ lat, lng }));
      made.push(new maps.Polyline({ map, path, clickable: false, strokeColor: "#ffffff", strokeWeight: 7, strokeOpacity: 0.9, zIndex: 1 }));
      made.push(new maps.Polyline({ map, path, clickable: false, strokeColor: "#2563eb", strokeWeight: 4, strokeOpacity: 0.95, zIndex: 2 }));
    }
    made.push(new maps.Marker({ map, position: { lat: a.lat, lng: a.lng }, icon: pinIcon(maps, letterPin("A", false)), title: `A · ${a.label}`, clickable: false, zIndex: 10 }));
    made.push(new maps.Marker({ map, position: { lat: b.lat, lng: b.lng }, icon: pinIcon(maps, letterPin("B", false)), title: `B · ${b.label}`, clickable: false, zIndex: 11 }));
    const bounds = new maps.LatLngBounds();
    for (const [lat, lng] of road ?? [[a.lat, a.lng], [b.lat, b.lng]]) bounds.extend({ lat, lng });
    map.fitBounds(bounds, 28);
    return () => {
      for (const s of made) s.setMap(null);
    };
    // The values, not the objects: the details page makes new ones on each render.
  }, [g, a.lat, a.lng, b.lat, b.lng, a.label, b.label, line]);

  return <div ref={box} className="h-full w-full" role="img" aria-label={props.label} />;
}
