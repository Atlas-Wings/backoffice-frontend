"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PICKUP_NOTE_MAX, PICKUP_PLACE_NAME_MAX, PICKUP_PLACES_MAX, PICKUP_RINGS_MAX, euro, type PickupMode } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconLocation, IconPlus, IconTrash } from "./icons";
import type { MapFound } from "./pickup-map";
import { BlockTitle, Err, Field, MoneyBox, NOTE, NumberBox } from "./product-fields";
import { newKey, type OptionRow, type PickupDraft, type RingRow } from "./product-model";

// Pickup per option (design/pickup-zones): None / Places / Radius, on an OpenStreetMap map.
// v2 (owner): a bigger map with our own zoom and an address search; Places: the map left and the
// numbered list right (a row lights up its pin, a pin click goes to its row); Radius: the rings
// as coloured chips with a legend, labels on the circles, Fit to rings. Data and rules unchanged.

/** The map is client-only (Leaflet needs the browser); its loader has the map's exact size. */
/** One height for a map and the panel beside it (owner): --aw-map-h, set on their row. */
export const MAP_ROW = "[--aw-map-h:calc(var(--aw-px)*360)] max-md:[--aw-map-h:calc(var(--aw-px)*256)]";
const MAP_H = "h-(--aw-map-h)";
const PickupMap = dynamic(() => import("./pickup-map"), { ssr: false, loading: () => <span aria-hidden className={cn("h-(--aw-map-h,calc(var(--aw-px)*360))", "block w-full animate-pulse bg-muted motion-reduce:animate-none")} /> });
/** Ring colours, inner to outer (the map draws the same). */
const RING_COLOURS = ["#16a34a", "#2563eb", "#9333ea", "#ea580c", "#db2777"];
const MODES: { value: PickupMode; label: string; line: string }[] = [
  { value: "none", label: "None", line: "No pickup" },
  { value: "places", label: "Places", line: "Fixed points, each with a price" },
  { value: "radius", label: "Radius", line: "Rings around one center" },
];
const ICON_BTN = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11";
const km = (v: string) => (/^\d+([.,]\d)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);
const priceText = (v: string) => {
  const n = Number(v.trim().replace(",", "."));
  return v.trim() === "" || n === 0 ? "Free" : Number.isNaN(n) ? "—" : euro(n);
};

/** "Pickup: 3 places" / "Pickup: 2 rings" / null (the closed card's line). */
export function pickupLine(p: PickupDraft): string | null {
  if (p.mode === "places") return `Pickup: ${p.places.length} ${p.places.length === 1 ? "place" : "places"}`;
  if (p.mode === "radius") return `Pickup: ${p.rings.length} ${p.rings.length === 1 ? "ring" : "rings"}`;
  return null;
}

/**
 * One option's pickup. None: no pickup field on the form. Places: click the map (or search) →
 * a numbered pin and a row (Name, Price; empty = Free). Radius: click the map (or search) → the
 * center (drag it to move), then rings (km, Price; + Add ring), all drawn from that center.
 * Price per booking; outside every zone the form offers WhatsApp instead.
 */
export function PickupBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (p: PickupDraft) => void }) {
  const p = o.pickup;
  const k = `opt:${o.key}`;
  const e = (f: string) => issues[`${k}:${f}`];
  const set = (change: Partial<PickupDraft>) => onChange({ ...p, ...change });
  const [active, setActive] = useState<string | null>(null);
  const addPlace = (lat: number, lng: number, name = "") => {
    if (p.places.length >= PICKUP_PLACES_MAX) return;
    const key = newKey();
    set({ places: [...p.places, { key, id: null, name: name.slice(0, PICKUP_PLACE_NAME_MAX), lat, lng, price: "" }] });
    // The new row's name box gets the focus (after it is on the page).
    setTimeout(() => document.getElementById(`pk-place-${key}`)?.focus(), 50);
  };
  const map = p.mode === "places" && (
    <div className={cn(MAP_H, "relative z-0 min-w-0 overflow-hidden rounded-[calc(var(--radius)*1.1)] border", e("pickup") && "border-destructive")}>
      <PickupMap
        mode="places"
        pins={p.places.map((x, i) => ({ key: x.key, n: i + 1, lat: x.lat, lng: x.lng, name: x.name }))}
        active={active}
        center={null}
        rings={[]}
        onPick={(lat, lng) => addPlace(lat, lng)}
        onFound={(f: MapFound) => addPlace(f.lat, f.lng, f.name)}
        onPinClick={(key) => {
          setActive(key);
          const el = document.getElementById(`pk-place-${key}`);
          el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          el?.focus({ preventScroll: true });
        }}
        onCenterMove={() => undefined}
        label="Map: click to add a pickup place"
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <BlockTitle
        icon={<IconLocation className="size-4 text-muted-foreground" />}
        title="Pickup"
        aside={
          <div role="radiogroup" aria-label={`Pickup for ${o.name || "this option"}`} className="inline-flex rounded-lg bg-muted p-0.5 max-md:w-full">
      {MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          role="radio"
          aria-checked={p.mode === m.value}
          title={m.line}
          onClick={() => set({ mode: m.value })}
          className={cn(
            "rounded-md px-3.5 py-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:flex-1 max-md:py-2.5 max-md:text-sm",
            p.mode === m.value ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
        }
      />

      {p.mode === "none" ? (
        <div className="flex items-center gap-3 rounded-[calc(var(--radius)*1.1)] border border-dashed px-4 py-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
            <IconLocation className="size-4" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-medium">No pickup for this option</span>
            <span className={NOTE}>The customer comes to the meeting point. Choose Places or Radius to offer a pickup, with its price.</span>
          </span>
        </div>
      ) : (
        <>
          <p className={NOTE}>
            {p.mode === "places"
              ? "Click the map or search to add a place. Each place has its own price per booking (empty = free)."
              : "Click the map or search to set the center (drag it to move). Each ring has its own price per booking (empty = free)."}{" "}
            Outside every zone, the form shows “Contact us on WhatsApp”.
          </p>

          {p.mode === "places" && (
            <div className={cn(MAP_ROW, "grid grid-cols-[minmax(0,1fr)_minmax(0,20rem)] items-start gap-4 max-lg:grid-cols-1")}>
              {map}
              {/* Exactly the map's height on desktop (top and bottom aligned); scrolls inside when longer. */}
              <div className="flex min-w-0 flex-col gap-2 lg:h-(--aw-map-h) lg:overflow-y-auto lg:pr-2 lg:[scrollbar-gutter:stable]">
                <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {p.places.length} {p.places.length === 1 ? "place" : "places"}
                  </span>
                  <span>{PICKUP_PLACES_MAX} at most</span>
                </div>
                {p.places.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-6 text-center lg:flex-1">
                    <IconLocation className="size-5 text-muted-foreground" />
                    <p className="text-sm font-medium">No places yet</p>
                    <p className={NOTE}>Click the map or search to add the first place.</p>
                  </div>
                ) : (
                  p.places.map((x, i) => {
                    const en = e(`place:${x.key}:name`);
                    const ep = e(`place:${x.key}:price`);
                    const on = active === x.key;
                    return (
                      <div
                        key={x.key}
                        onMouseEnter={() => setActive(x.key)}
                        onMouseLeave={() => setActive((a) => (a === x.key ? null : a))}
                        onFocus={() => setActive(x.key)}
                        className={cn("flex flex-col gap-1.5 rounded-lg border p-2.5 transition-colors", on && "border-primary/60 bg-primary/5", (en || ep) && "border-destructive/50")}
                      >
                        <div className="flex items-start gap-2">
                          <span className={cn("mt-1 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums max-md:mt-2.5", on ? "bg-primary text-primary-foreground" : "bg-foreground text-background")}>{i + 1}</span>
                          <span className="flex min-w-0 flex-1 flex-col gap-1">
                            <Input
                              id={`pk-place-${x.key}`}
                              value={x.name}
                              maxLength={PICKUP_PLACE_NAME_MAX + 10}
                              placeholder="e.g. Marrakech Medina"
                              aria-label={`Place ${i + 1} name`}
                              onChange={(ev) => set({ places: p.places.map((y) => (y.key === x.key ? { ...y, name: ev.target.value } : y)) })}
                              aria-invalid={en ? true : undefined}
                            />
                            {en && <Err text={en} />}
                          </span>
                          <Tip label="Remove this place">
                            <button type="button" aria-label={`Remove place ${i + 1}`} onClick={() => set({ places: p.places.filter((y) => y.key !== x.key) })} className={ICON_BTN}>
                              <IconTrash className="size-4" />
                            </button>
                          </Tip>
                        </div>
                        <div className="flex items-center gap-2 pl-8">
                          <MoneyBox value={x.price} onChange={(v) => set({ places: p.places.map((y) => (y.key === x.key ? { ...y, price: v } : y)) })} placeholder="Free" label={`Place ${i + 1} price per booking`} invalid={Boolean(ep)} className="w-32" />
                          <small className="min-w-0 truncate text-xs text-muted-foreground tabular-nums" title={`${x.lat}, ${x.lng}`}>
                            {x.lat.toFixed(4)}, {x.lng.toFixed(4)}
                          </small>
                        </div>
                        {ep && (
                          <span className="pl-8">
                            <Err text={ep} />
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
                {p.places.length >= PICKUP_PLACES_MAX && <p className={NOTE}>{PICKUP_PLACES_MAX} places at most.</p>}
              </div>
            </div>
          )}

          {p.mode === "radius" && (
            <RadiusZones
              value={{ center: p.center, rings: p.rings }}
              onChange={set}
              err={(f) => e(f)}
              invalid={Boolean(e("pickup"))}
              mapLabel="Map: click to set the center"
            />
          )}
          {e("pickup") && <Err text={e("pickup")!} />}

          <Field id={`pk-note-${o.key}`} label="Pickup note" optional help={`Shown under the pickup field on the form. ${PICKUP_NOTE_MAX} characters at most.`} error={e("pickupNote")}>
            <Input
              id={`pk-note-${o.key}`}
              value={p.note}
              maxLength={PICKUP_NOTE_MAX + 20}
              placeholder="e.g. Pickup from hotels and riads"
              onChange={(ev) => set({ note: ev.target.value })}
              aria-invalid={e("pickupNote") ? true : undefined}
            />
          </Field>
        </>
      )}
    </div>
  );
}

// ---------------- Radius zones (pickup and drop-off) ----------------

export type RadiusValue = { center: PickupDraft["center"]; rings: RingRow[] };

/**
 * Rings around one center, on the map (pickup "Radius" and drop-off "Radius": the same rules and look).
 * Click the map (or search) → the center (drag it to move), then rings (Up to km, Price per booking;
 * empty = free; + Add ring). `err(field)`: "ring:<row>:km" / "ring:<row>:price" → the text to show.
 */
export function RadiusZones({ value, onChange, err, invalid, mapLabel, priceless }: { value: RadiusValue; onChange: (c: Partial<RadiusValue>) => void; err: (field: string) => string | undefined; invalid?: boolean; mapLabel: string; /** Golf transfers: the rings only mark the area (no price column). */ priceless?: boolean }) {
  const { center, rings } = value;
  const addRing = () => {
    const last = rings.length ? km(rings[rings.length - 1].km) : 0;
    onChange({ rings: [...rings, { key: newKey(), id: null, km: last > 0 ? String(Math.min(300, Math.round(last + 5))) : "5", price: "" }] });
  };
  // The rings that can be drawn, with their legend ("0–5 km · Free", "5–8 km · €100").
  const drawn = rings
    .map((r, i) => ({ r, i, v: km(r.km) }))
    .filter((x) => x.v > 0)
    .map((x, j, all) => ({ ...x, from: j > 0 ? all[j - 1].v : 0, colour: RING_COLOURS[x.i % RING_COLOURS.length] }));
  const legend = (x: (typeof drawn)[number]) => (priceless ? `${x.from}–${x.v} km` : `${x.from}–${x.v} km · ${priceText(x.r.price)}`);
  const cols = priceless ? "grid-cols-[1.75rem_8rem_2rem] max-md:grid-cols-[1.75rem_minmax(0,1fr)_2.75rem]" : "grid-cols-[1.75rem_8rem_9rem_2rem] max-md:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem]";
  return (
    <div className={cn(MAP_ROW, "flex flex-col gap-3")}>
      <div className={cn(MAP_H, "relative z-0 min-w-0 overflow-hidden rounded-[calc(var(--radius)*1.1)] border", invalid && "border-destructive")}>
        <PickupMap
          mode="radius"
          pins={[]}
          active={null}
          center={center}
          rings={drawn.map((x) => ({ km: x.v, label: legend(x), colour: x.colour }))}
          onPick={(lat, lng) => onChange({ center: { lat, lng, label: center?.label ?? null } })}
          onFound={(f: MapFound) => onChange({ center: { lat: f.lat, lng: f.lng, label: f.name } })}
          onPinClick={() => undefined}
          onCenterMove={(lat, lng) => onChange({ center: { lat, lng, label: center?.label ?? null } })}
          label={mapLabel}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <span className="text-muted-foreground">Center:</span>
        {center ? (
          <span className="min-w-0 truncate font-medium tabular-nums" title={`${center.lat}, ${center.lng}`}>
            {center.label ? `${center.label} · ` : ""}
            {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
          </span>
        ) : (
          <span className="text-muted-foreground">none yet. Click the map or search.</span>
        )}
      </div>
      {/* The legend: one chip per ring, the same colour as its circle. */}
      {drawn.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Rings">
          {drawn.map((x) => (
            <span key={x.r.key} className="inline-flex h-7 items-center gap-1.5 rounded-full border bg-background px-2.5 text-xs font-medium tabular-nums">
              <span aria-hidden className="size-2.5 rounded-full border-2" style={{ borderColor: x.colour }} />
              {legend(x)}
            </span>
          ))}
        </div>
      )}
      {rings.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-3 py-5 text-center">
          <p className="text-sm font-medium">No rings yet</p>
          <p className={NOTE}>{priceless ? "Add a ring, e.g. 20 km around the golf course." : "Add a ring, e.g. 5 km free, then 8 km for €100."}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className={cn("grid gap-2 text-xs text-muted-foreground max-md:hidden", cols)}>
            <span />
            <span>Up to</span>
            {!priceless && <span>Price per booking</span>}
            <span />
          </div>
          {rings.map((r, i) => {
            const ek = err(`ring:${r.key}:km`);
            const ep = err(`ring:${r.key}:price`);
            return (
              <div key={r.key} className={cn("grid items-start gap-2", cols)}>
                <span className="grid h-8 place-items-center max-md:h-11">
                  <span aria-hidden className="size-3.5 rounded-full border-2" style={{ borderColor: RING_COLOURS[i % RING_COLOURS.length] }} />
                </span>
                <span className="flex flex-col gap-1">
                  <NumberBox value={r.km} unit="km" label={`Ring ${i + 1} distance`} onChange={(v) => onChange({ rings: rings.map((y) => (y.key === r.key ? { ...y, km: v.replace(/[^\d.,]/g, "").slice(0, 5) } : y)) })} invalid={Boolean(ek)} />
                  {ek && <Err text={ek} />}
                </span>
                {!priceless && <span className="flex flex-col gap-1">
                  <MoneyBox value={r.price} onChange={(v) => onChange({ rings: rings.map((y) => (y.key === r.key ? { ...y, price: v } : y)) })} placeholder="Free" label={`Ring ${i + 1} price`} invalid={Boolean(ep)} />
                  {ep && <Err text={ep} />}
                </span>}
                <Tip label="Remove this ring">
                  <button type="button" aria-label={`Remove ring ${i + 1}`} onClick={() => onChange({ rings: rings.filter((y) => y.key !== r.key) })} className={ICON_BTN}>
                    <IconTrash className="size-4" />
                  </button>
                </Tip>
              </div>
            );
          })}
        </div>
      )}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={rings.length >= PICKUP_RINGS_MAX} onClick={addRing}>
        <IconPlus />
        Add ring
      </Button>
    </div>
  );
}
