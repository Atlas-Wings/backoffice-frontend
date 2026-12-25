"use client";

import { useEffect, useState } from "react";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ZONE_LIMITS, zoneColour, zoneModeOf, type TransferZones, type ZonePoint } from "@/lib/transfer-zones";
import { cn } from "@/lib/utils";
import { IconCross, IconEdit, IconMenu, IconPlus } from "./icons";
import { Err, MoneyBox, NOTE } from "./product-fields";
import { MAP_ROW, RadiusZones, type RadiusValue } from "./product-pickup";
import { newKey, type RingRow } from "./product-model";
import { DROP_LINE, HANDLE_CLASS, moved, useRowDrag } from "./row-drag";
import { ZoneMap, type MapProvider } from "./zone-map";

// Transfer zones (zones-contract.md draft 2): AIRPORT and IN_CITY ("City") → zones the owner draws on the map,
// each with a name and a price, in order (drag handle; the first zone wins on overlap; the colour follows the
// place in the list). CITY_TO_CITY and GOLF → rings around one center (the pickup "Radius" block; golf rings
// have no price). The contract has no on/off for a zone: a zone is removed like a ring.

// ---------------- draft ----------------
/** `closed`: the owner finished the shape (only on the page; a saved zone is always closed). */
export type AreaDraft = { key: string; id: string | null; name: string; price: string; points: ZonePoint[]; closed: boolean };
export type ZonesDraft = { areas: AreaDraft[]; rings: RadiusValue };
export const emptyZones = (): ZonesDraft => ({ areas: [], rings: { center: null, rings: [] } });

const money = (v: string) => (v.trim() === "" ? null : Number(v.trim().replace(",", ".")));
const km = (v: string) => (/^\d+([.,]\d)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);

/** The stored zones → the page's draft (only the kind's own mode comes back; the other stays empty). */
export function zonesDraft(z: TransferZones | null | undefined): ZonesDraft {
  const d = emptyZones();
  if (z?.mode === "drawn") d.areas = z.polygons.map((a) => ({ key: a.id ?? newKey(), id: a.id ?? null, name: a.name, price: a.price ? String(a.price) : "", points: a.points, closed: true }));
  if (z?.mode === "radius")
    d.rings = {
      center: z.center ? { lat: z.center.lat, lng: z.center.lng, label: z.center.label ?? null } : null,
      rings: z.rings.map((r) => ({ key: r.id ?? newKey(), id: r.id ?? null, km: String(r.radiusKm), price: r.price ? String(r.price) : "" })),
    };
  return d;
}
/** The kind's zones for the POST / PUT body (PUT is the full product: always sent; null = no zone check). */
export function zonesBody(kind: string, d: ZonesDraft): TransferZones | null {
  if (zoneModeOf(kind) === "drawn") {
    if (!d.areas.length) return null;
    return { mode: "drawn", polygons: d.areas.map((a) => ({ id: a.id, name: a.name.trim(), price: money(a.price), points: a.points })) };
  }
  const c = d.rings.center;
  if (!c && !d.rings.rings.length) return null;
  const golf = kind === "GOLF";
  return {
    mode: "radius",
    center: { lat: c?.lat ?? 0, lng: c?.lng ?? 0, label: c?.label ?? null },
    // Golf rings have no price (they only mark the pickup area): left out.
    rings: d.rings.rings.map((r: RingRow) => ({ id: r.id, radiusKm: km(r.km), ...(golf ? {} : { price: money(r.price) }) })),
  };
}

/** Two sides of the shape cross (not neighbours): the backend does not check it, the editor must. */
export function crossesItself(pts: ZonePoint[]): boolean {
  const n = pts.length;
  if (n < 4) return false;
  const o = (a: ZonePoint, b: ZonePoint, c: ZonePoint) => Math.sign((b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng));
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      const c = pts[j], e = pts[(j + 1) % n];
      if (o(a, b, c) * o(a, b, e) < 0 && o(c, e, a) * o(c, e, b) < 0) return true;
    }
  }
  return false;
}

/** Keys: "zones" (the block), "zone:<key>:name|price|shape", "ring:<key>:km|price" (contract §2d). */
export function zoneProblems(kind: string, d: ZonesDraft, p: Partial<Record<string, string>>) {
  const badPrice = (v: string) => {
    const n = money(v);
    return n != null && !(n >= 0 && n <= ZONE_LIMITS.price && Math.round(n * 100) === n * 100);
  };
  if (zoneModeOf(kind) === "drawn") {
    const seen = new Set<string>();
    if (d.areas.length > ZONE_LIMITS.zones) p.zones = `${ZONE_LIMITS.zones} zones at most.`;
    for (const a of d.areas) {
      const n = a.name.trim().toLowerCase();
      if (!n) p[`zone:${a.key}:name`] = "Add a name.";
      else if (seen.has(n)) p[`zone:${a.key}:name`] = "Another zone has this name.";
      seen.add(n);
      if (badPrice(a.price)) p[`zone:${a.key}:price`] = "0 to €100,000, or empty (free).";
      if (a.points.length < 3) p[`zone:${a.key}:shape`] = "Draw at least 3 points on the map.";
      else if (!a.closed) p[`zone:${a.key}:shape`] = "Close the shape: click its first point.";
      else if (crossesItself(a.points)) p[`zone:${a.key}:shape`] = "The shape crosses itself. Move a point.";
    }
    return;
  }
  const r = d.rings;
  if (!r.center && !r.rings.length) return;
  if (!r.center) p.zones = "Click the map to set the center.";
  else if (!r.rings.length) p.zones = "Add at least 1 ring.";
  let last = 0;
  for (const x of r.rings) {
    const v = km(x.km);
    if (!(v > 0 && v <= ZONE_LIMITS.radiusKm)) p[`ring:${x.key}:km`] = `0.1 to ${ZONE_LIMITS.radiusKm} km (one decimal).`;
    else if (!(v > last)) p[`ring:${x.key}:km`] = "Each ring must be bigger than the one before.";
    if (v > 0) last = Math.max(last, v);
    if (kind !== "GOLF" && badPrice(x.price)) p[`ring:${x.key}:price`] = "0 to €100,000, or empty (free).";
  }
}
/** The zones key a server reason ("zones.polygons[1].name: …") belongs to. */
export function zoneReasonKey(path: string, d: ZonesDraft): string {
  const poly = /^zones\.polygons\[(\d+)\](?:\.(\w+))?/.exec(path);
  if (poly) {
    const a = d.areas[Number(poly[1])];
    return a ? `zone:${a.key}:${poly[2] === "name" ? "name" : poly[2] === "price" ? "price" : "shape"}` : "zones";
  }
  const ring = /^zones\.rings\[(\d+)\](?:\.(\w+))?/.exec(path);
  if (ring) {
    const x = d.rings.rings[Number(ring[1])];
    return x ? `ring:${x.key}:${ring[2] === "price" ? "price" : "km"}` : "zones";
  }
  return "zones";
}

// ---------------- the block ----------------
export function TransferZonesBlock({ kind, value, onChange, err, invalid }: { kind: string; value: ZonesDraft; onChange: (z: ZonesDraft) => void; err: (k: string) => string | undefined; invalid?: boolean }) {
  if (zoneModeOf(kind) === "radius")
    return (
      <div className="flex flex-col gap-2">
        <RadiusZones value={value.rings} onChange={(c) => onChange({ ...value, rings: { ...value.rings, ...c } })} err={err} invalid={invalid} mapLabel="Zones map: rings around one center" priceless={kind === "GOLF"} />
        <p className={NOTE}>
          {kind === "GOLF"
            ? "The rings only mark the pickup area: a hotel inside is served, the golf price stays the same. Outside the last ring the form offers WhatsApp."
            : "Click the map (or search) to set the center, then add rings. The ring price is added to the car price of each leg. Outside the last ring the form offers WhatsApp."}
        </p>
      </div>
    );
  return <DrawnZones areas={value.areas} onChange={(areas) => onChange({ ...value, areas })} err={err} invalid={invalid} />;
}

/** handle · number · name · extra · shape · remove (phone: two lines). */
const GRID = "grid grid-cols-[1.25rem_1.25rem_minmax(0,1fr)_8.5rem_8.5rem_2rem] gap-2 max-md:grid-cols-[1.75rem_1.25rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem]";
const HINT = "pointer-events-auto flex max-w-full items-center gap-2 rounded-full border bg-background/95 py-1 pr-1 pl-3 text-[calc(var(--aw-px)*12)] font-medium text-foreground shadow-md backdrop-blur";
const HINT_BTN = "h-6 shrink-0 rounded-full px-2.5 text-[calc(var(--aw-px)*11.5)] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-8";

function DrawnZones({ areas, onChange, err, invalid }: { areas: AreaDraft[]; onChange: (a: AreaDraft[]) => void; err: (k: string) => string | undefined; invalid?: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [provider, setProvider] = useState<MapProvider | null>(null);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2600);
    return () => clearTimeout(t);
  }, [flash]);
  const editIndex = areas.findIndex((a) => a.key === editing);
  const edit = areas[editIndex] ?? null;
  const put = (key: string, c: Partial<AreaDraft> | ((a: AreaDraft) => Partial<AreaDraft>)) => onChange(areas.map((a) => (a.key === key ? { ...a, ...(typeof c === "function" ? c(a) : c) } : a)));
  const newArea = (points: ZonePoint[] = []): AreaDraft => {
    let n = areas.length + 1;
    while (areas.some((a) => a.name.trim().toLowerCase() === `zone ${n}`)) n++;
    return { key: newKey(), id: null, name: `Zone ${n}`, price: "", points, closed: false };
  };
  const full = areas.length >= ZONE_LIMITS.zones;
  const addZone = () => {
    if (full) return;
    const a = newArea();
    onChange([...areas, a]);
    setEditing(a.key);
  };
  const { listRef, over, handle } = useRowDrag(
    areas.map((a) => a.key),
    (key, to) => onChange(moved(areas, areas.findIndex((a) => a.key === key), to))
  );

  // The map's clicks: add a point (or start a zone), close the shape, remove / move / add between points.
  const onMapClick = (p: ZonePoint) => {
    if (edit && !edit.closed) {
      if (edit.points.length >= ZONE_LIMITS.points) return setFlash(`${ZONE_LIMITS.points} points at most.`);
      return put(edit.key, (a) => ({ points: [...a.points, p] }));
    }
    if (edit) return setEditing(null);
    if (full) return setFlash(`${ZONE_LIMITS.zones} zones at most.`);
    const a = newArea([p]);
    onChange([...areas, a]);
    setEditing(a.key);
  };
  const onPointClick = (i: number) => {
    if (!edit) return;
    if (!edit.closed && i === 0 && edit.points.length >= 3) return put(edit.key, { closed: true });
    if (edit.closed && edit.points.length <= 3) return setFlash("A shape needs at least 3 points.");
    put(edit.key, (a) => ({ points: a.points.filter((_, j) => j !== i) }));
  };
  const onPointMove = (i: number, p: ZonePoint) => edit && put(edit.key, (a) => ({ points: a.points.map((x, j) => (j === i ? p : x)) }));
  const onMidClick = (after: number, p: ZonePoint) => {
    if (!edit || edit.points.length >= ZONE_LIMITS.points) return;
    put(edit.key, (a) => ({ points: [...a.points.slice(0, after + 1), p, ...a.points.slice(after + 1)] }));
  };

  const dot = (c: string) => <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: c }} />;
  const hint = flash ? (
    <span className={cn(HINT, "pr-3 text-amber-800 dark:text-amber-300")} role="status">
      {flash}
    </span>
  ) : !edit ? (
    <span className={cn(HINT, "pr-3")} role="status">
      <IconPlus className="size-3.5 shrink-0" />
      {areas.length ? "Click on the map to add points of a new zone" : "Click on the map to add points"}
    </span>
  ) : !edit.closed ? (
    <span className={HINT} role="status">
      {dot(zoneColour(editIndex))}
      <span className="min-w-0 truncate">{edit.points.length < 3 ? `Click on the map to add points · ${edit.points.length} of 3` : "Click the first point to close the shape"}</span>
      {edit.points.length > 0 && (
        <button type="button" className={cn(HINT_BTN, "hover:bg-muted")} onClick={() => put(edit.key, (a) => ({ points: a.points.slice(0, -1) }))}>
          Undo
        </button>
      )}
      {edit.points.length >= 3 && (
        <button type="button" className={cn(HINT_BTN, "bg-foreground text-background hover:bg-foreground/85")} onClick={() => put(edit.key, { closed: true })}>
          Close shape
        </button>
      )}
    </span>
  ) : (
    <span className={HINT} role="status">
      {dot(zoneColour(editIndex))}
      <span className="min-w-0 truncate">Drag a point to move it · click a point to remove it</span>
      <button type="button" className={cn(HINT_BTN, "bg-foreground text-background hover:bg-foreground/85")} onClick={() => setEditing(null)}>
        Done
      </button>
    </span>
  );

  return (
    <div className={cn(MAP_ROW, "flex flex-col gap-3")}>
      <ZoneMap
        className={cn("h-(--aw-map-h) rounded-[calc(var(--radius)*1.1)] border", invalid && "border-destructive")}
        zones={areas.map((a, i) => ({ key: a.key, name: a.name, colour: zoneColour(i), points: a.points, closed: a.closed, active: true }))}
        editing={editing}
        adding={!edit || !edit.closed}
        label="Zones map: click to add points"
        onMapClick={onMapClick}
        onZoneClick={setEditing}
        onPointClick={onPointClick}
        onPointMove={onPointMove}
        onMidClick={onMidClick}
        hint={hint}
        onProvider={setProvider}
      />
      <p className={cn(NOTE, "-mt-1.5")}>
        {provider === "google" ? "Map: Google Maps." : "Map: OpenStreetMap."} Click to add points, click the first point to close the shape. Drag a point to move it, click a point to remove it, click a small dot to add one between two points.
      </p>

      {areas.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-3 py-5 text-center">
          <p className="text-sm font-medium">No zones yet</p>
          <p className={NOTE}>Draw your first zone on the map, e.g. “Medina and Gueliz”, then give it a price. No zones = no zone check.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className={cn(GRID, "text-xs text-muted-foreground max-md:hidden")}>
            <span />
            <span />
            <span>Zone name</span>
            <span>Extra per leg</span>
            <span>Shape</span>
            <span />
          </div>
          <ul ref={listRef} className="flex flex-col gap-1.5" aria-label="Zones, in order">
            {areas.map((a, i) => {
              const en = err(`zone:${a.key}:name`);
              const ep = err(`zone:${a.key}:price`);
              const es = err(`zone:${a.key}:shape`);
              const on = a.key === editing;
              const label = a.name.trim() || `Zone ${i + 1}`;
              return (
                <li
                  key={a.key}
                  data-drag-row
                  className={cn("flex flex-col gap-1 rounded-lg px-1 py-1", on && "bg-muted/60", over?.to === i && over.key !== a.key && DROP_LINE, over?.key === a.key && "opacity-60")}
                >
                  <div className={cn(GRID, "items-center max-md:gap-y-1.5")}>
                    <Tip label="Drag to change the order (or ↑ ↓)">
                      <button type="button" aria-label={`Move ${label}`} className={HANDLE_CLASS} {...handle(a.key, i)}>
                        <IconMenu className="size-4" />
                      </button>
                    </Tip>
                    <Tip label={i === 0 ? "Zone 1: checked first when zones overlap" : `Zone ${i + 1} in the order`}>
                      <span className="grid size-5 place-items-center rounded-full text-[calc(var(--aw-px)*10.5)] font-bold text-white tabular-nums" style={{ background: zoneColour(i) }}>
                        {i + 1}
                      </span>
                    </Tip>
                    <Input value={a.name} maxLength={ZONE_LIMITS.name} aria-label={`Zone ${i + 1} name`} placeholder="e.g. Medina and Gueliz" aria-invalid={en ? true : undefined} onChange={(e) => put(a.key, { name: e.target.value })} className="max-md:col-span-3 max-md:h-11" />
                    <MoneyBox value={a.price} onChange={(v) => put(a.key, { price: v })} placeholder="Free" label={`${label} price`} invalid={Boolean(ep)} className="max-md:col-span-3 max-md:col-start-1 max-md:row-start-2" />
                    <Button
                      type="button"
                      variant={on ? "secondary" : "outline"}
                      size="sm"
                      onClick={() => setEditing(on ? null : a.key)}
                      aria-pressed={on}
                      className={cn("justify-start gap-1.5 px-2 max-md:col-start-4 max-md:row-start-2 max-md:h-11", es && "border-destructive text-destructive")}
                    >
                      <IconEdit className="size-3.5" />
                      <span className="truncate">{on ? "Editing" : a.closed ? `${a.points.length} points` : a.points.length ? "Not closed" : "Draw it"}</span>
                    </Button>
                    <Tip label="Remove this zone">
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        onClick={() => {
                          if (editing === a.key) setEditing(null);
                          onChange(areas.filter((x) => x.key !== a.key));
                        }}
                        className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:col-start-5 max-md:row-start-2 max-md:size-11"
                      >
                        <IconCross className="size-3.5" />
                      </button>
                    </Tip>
                  </div>
                  {(en || ep || es) && (
                    <div className="flex flex-col gap-0.5 pl-[3rem] max-md:pl-1">
                      {en && <Err text={en} />}
                      {ep && <Err text={ep} />}
                      {es && <Err text={es} />}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={full} onClick={addZone}>
        <IconPlus />
        Add zone
      </Button>
    </div>
  );
}
