"use client";

// The pickup map on Google Maps (core Maps JS API + Places): the same pins, rings, labels, buttons and clicks
// as the OpenStreetMap map. The address search uses Places Autocomplete (New), kept cheap: at least 3 letters,
// a pause while typing, one session token per search, and Place details ask only for location and
// formattedAddress (the name comes from the suggestion). Google fails (no script, gm_authFailure, Google's
// error box, a Places quota / denied answer) → onFail: pickup-map.tsx shows the OpenStreetMap map, with the
// same pins and the typed text.
import { useEffect, useRef, useState } from "react";
import { MAP_HOME } from "@/lib/products";
import { googleFail, loadGoogleMaps, onGoogleFail, type GMap, type GMaps, type GPlacePrediction, type GShape } from "@/lib/transfer-zones";
import { CONTROLS_SPOT, ControlButtons, SEARCH_SPOT, SearchPanel, centerPin, cleanLabel, fitName, numberPin, r6, searchPlaceholder, viewBox, type Box, type Hit, type PickupMapProps, type PinArt, type SearchState, type SearchText } from "./pickup-map-parts";

const svgUrl = (svg: string) => `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
const pinIcon = (maps: GMaps, a: PinArt) => ({ url: svgUrl(a.svg), scaledSize: new maps.Size(a.w, a.h), anchor: new maps.Point(a.w / 2, a.h - 1) });
/** A ring's label on its top edge: the same white pill with the ring's colour as on OpenStreetMap. */
function ringLabelIcon(maps: GMaps, text: string, colour: string) {
  const t = cleanLabel(text);
  const w = Math.round(t.length * 6.6 + 18);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 4}" height="24" viewBox="0 0 ${w + 4} 24"><rect x="2" y="3" width="${w}" height="18" rx="9" fill="#fff" stroke="${colour}" stroke-width="1.5"/><text x="${(w + 4) / 2}" y="12.5" text-anchor="middle" dominant-baseline="central" fill="#111827" style="font:600 11px system-ui,sans-serif">${t}</text></svg>`;
  return { url: svgUrl(svg), scaledSize: new maps.Size(w + 4, 24), anchor: new maps.Point((w + 4) / 2, 12) };
}
const bounds = (maps: GMaps, b: Box) => new maps.LatLngBounds().extend({ lat: b.south, lng: b.west }).extend({ lat: b.north, lng: b.east });

/** A Places answer that means "no more Google": quota, billing, a refused or restricted key. */
const placesRefused = (e: unknown) => /OVER_QUERY_LIMIT|REQUEST_DENIED|PERMISSION_DENIED|RESOURCE_EXHAUSTED|quota|denied|billing|not authorized|API key/i.test(String((e as { code?: string })?.code ?? "") + " " + String((e as Error)?.message ?? e));

export default function GooglePickupMap(props: PickupMapProps & { text: SearchText; onFail: () => void }) {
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
      if (el.querySelector(".gm-err-container, .gm-err-content, .gm-err-message")) googleFail();
    });
    watch.observe(el, { childList: true, subtree: true });
    loadGoogleMaps().then(
      (maps) => {
        if (off) return;
        const map = new maps.Map(el, {
          center: { lat: MAP_HOME.lat, lng: MAP_HOME.lng },
          zoom: MAP_HOME.zoom,
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: "cooperative",
          draggableCursor: "crosshair",
        });
        const first = viewBox(latest.current);
        if (first) {
          map.fitBounds(bounds(maps, first), 32);
          const once = map.addListener("idle", () => {
            once.remove();
            if ((map.getZoom() ?? 0) > 14) map.setZoom(14);
          });
        }
        map.addListener("click", (e) => {
          if (e.latLng) latest.current.onPick(r6(e.latLng.lat()), r6(e.latLng.lng()));
        });
        setG({ maps, map });
      },
      () => fail()
    );
    return () => {
      off = true;
      stopFail();
      watch.disconnect();
    };
  }, []);

  // Draw the pins, rings and line again on every change (a few shapes: cheap). Listeners call the newest props.
  const { mode, pins, active, center, rings, line, lineDashed, centerFixed, onPinMove } = props;
  useEffect(() => {
    if (!g) return;
    const { maps, map } = g;
    const made: GShape[] = [];
    if (line && line.length > 1) {
      const path = line.map(([lat, lng]) => ({ lat, lng }));
      made.push(new maps.Polyline({ map, path, clickable: false, strokeColor: "#ffffff", strokeWeight: 7, strokeOpacity: 0.9, zIndex: 1 }));
      made.push(
        new maps.Polyline(
          lineDashed
            ? { map, path, clickable: false, strokeOpacity: 0, zIndex: 2, icons: [{ icon: { path: "M 0,-1 0,1", strokeColor: "#2563eb", strokeOpacity: 0.95, strokeWeight: 4, scale: 2 }, offset: "0", repeat: "16px" }] }
            : { map, path, clickable: false, strokeColor: "#2563eb", strokeWeight: 4, strokeOpacity: 0.95, zIndex: 2 }
        )
      );
    }
    if (mode === "places" || pins.length > 0)
      for (const p of pins) {
        const on = p.key === active;
        const m = new maps.Marker({ map, position: { lat: p.lat, lng: p.lng }, icon: pinIcon(maps, numberPin(p.n, on, false)), title: `${p.n}. ${p.name || "Place"}${onPinMove ? " (drag to move)" : ""}`, draggable: Boolean(onPinMove), zIndex: on ? 1000 : 10 });
        m.addListener("click", () => latest.current.onPinClick(p.key));
        m.addListener("dragend", () => {
          const at = m.getPosition();
          if (at) latest.current.onPinMove?.(p.key, r6(at.lat()), r6(at.lng()));
        });
        made.push(m);
      }
    if (mode === "radius" && center) {
      // Outer first, so the smaller rings stay on top.
      [...rings].reverse().forEach((r, i) => made.push(new maps.Circle({ map, center, radius: r.km * 1000, strokeColor: r.colour, strokeWeight: 2, strokeOpacity: 1, fillColor: r.colour, fillOpacity: 0.07, clickable: false, zIndex: 3 + i })));
      for (const r of rings) made.push(new maps.Marker({ map, position: { lat: center.lat + r.km / 111.32, lng: center.lng }, icon: ringLabelIcon(maps, r.label, r.colour), clickable: false, zIndex: 50 }));
      const c = new maps.Marker({ map, position: center, icon: pinIcon(maps, centerPin(false)), draggable: !centerFixed, title: centerFixed ? "Center of the zone" : "Center (drag to move)", zIndex: 900 });
      c.addListener("dragend", () => {
        const at = c.getPosition();
        if (at) latest.current.onCenterMove(r6(at.lat()), r6(at.lng()));
      });
      made.push(c);
    }
    return () => {
      for (const s of made) s.setMap(null);
    };
  }, [g, mode, pins, active, center, rings, line, lineDashed, centerFixed, onPinMove]);

  const fitTo = viewBox(props);
  const zoomBy = (d: number) => g && g.map.setZoom((g.map.getZoom() ?? MAP_HOME.zoom) + d);
  const fit = () => {
    if (!g || !fitTo) return;
    g.map.fitBounds(bounds(g.maps, fitTo), 32);
    const once = g.map.addListener("idle", () => {
      once.remove();
      if ((g.map.getZoom() ?? 0) > 14) g.map.setZoom(14);
    });
  };

  return (
    <div className="relative h-full w-full">
      <div ref={box} className="h-full w-full" role="region" aria-label={props.label} />
      {g && (
        <>
          <PlacesSearch g={g} placeholder={searchPlaceholder(props)} text={props.text} onFound={(f) => latest.current.onFound(f)} />
          <div className={`absolute z-[1000] ${CONTROLS_SPOT}`}>
            <ControlButtons zoomIn={() => zoomBy(1)} zoomOut={() => zoomBy(-1)} fit={fitTo ? fit : null} fitLabel={fitName(props)} />
          </div>
        </>
      )}
    </div>
  );
}

/** The address search on Google: Places Autocomplete (New), then one Place's location. */
function PlacesSearch({ g, placeholder, text, onFound }: { g: { maps: GMaps; map: GMap }; placeholder: string; text: SearchText; onFound: (f: { lat: number; lng: number; name: string }) => void }) {
  const { q, setQ } = text;
  // Each answer keeps the text it is for: a newer text shows "Searching…", never old places.
  const [found, setFound] = useState<{ q: string; hits: Hit[] } | null>(null);
  const hits = found && found.q === q.trim() ? found.hits : null;
  const [state, setState] = useState<SearchState>("idle");
  const [open, setOpen] = useState(false);
  // One session token per search: made at the first suggestion request, dropped after a pick (or a clear).
  const token = useRef<object | null>(null);
  useEffect(() => {
    const t0 = q.trim();
    if (!t0) token.current = null;
    if (t0.length < 3) return;
    const places = g.maps.places;
    if (!places) {
      googleFail();
      return;
    }
    let off = false;
    const t = setTimeout(() => {
      setState("busy");
      token.current ??= new places.AutocompleteSessionToken();
      const c = g.map.getCenter();
      places.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: t0, sessionToken: token.current, language: "en", ...(c ? { locationBias: { center: { lat: c.lat(), lng: c.lng() }, radius: 50000 } } : {}) }).then(
        (r) => {
          if (off) return;
          const list = r.suggestions.map((s) => s.placePrediction).filter((p): p is GPlacePrediction => Boolean(p));
          setFound({ q: t0, hits: list.slice(0, 6).map((p) => ({ lat: 0, lng: 0, name: (p.mainText?.text || p.text.text).slice(0, 80), line: p.secondaryText?.text ?? "", ref: p })) });
          setState("idle");
        },
        (e) => {
          if (off) return;
          if (placesRefused(e)) googleFail();
          else setState("error");
        }
      );
    }, 450);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [q, g]);
  const pick = (h: Hit) => {
    const p = h.ref as GPlacePrediction;
    const place = p.toPlace();
    setState("busy");
    place.fetchFields({ fields: ["location", "formattedAddress"] }).then(
      () => {
        token.current = null;
        setState("idle");
        if (!place.location) return setState("error");
        const at = { lat: r6(place.location.lat()), lng: r6(place.location.lng()) };
        g.map.panTo(at);
        g.map.setZoom(15);
        onFound({ ...at, name: h.name });
        setOpen(false);
        setQ("");
      },
      (e) => {
        token.current = null;
        if (placesRefused(e)) googleFail();
        else setState("error");
      }
    );
  };
  return (
    <div className={`absolute z-[1000] ${SEARCH_SPOT}`}>
      <SearchPanel placeholder={placeholder} q={q} setQ={setQ} hits={hits} state={state} open={open} setOpen={setOpen} onPick={pick} credit="Search by Google" />
    </div>
  );
}
