"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { Flag } from "@/app/(app)/configuration/form-settings/flag";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DROPOFF_ADDRESS_MAX, DROPOFF_NAME_MAX, GUIDE_LANGUAGES, GUIDE_TYPES, OTHER_LANGUAGE_MAX, euro, type DropoffMode, type GuideLanguage } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconLocation, IconPeople, IconTick } from "./icons";
import type { MapFound } from "./pickup-map";
import { Err, Field, MoneyBox, NOTE, NumberBox } from "./product-fields";
import type { DropoffDraft, GuideDraft, OptionRow } from "./product-model";

// Each option's Capacity, Guide and Drop-off (design/option-capacity-guide-dropoff), in the
// same style as its Pickup block.

const PickupMap = dynamic(() => import("./pickup-map"), { ssr: false, loading: () => <span aria-hidden className="block h-72 w-full animate-pulse bg-muted max-md:h-56 motion-reduce:animate-none" /> });

/** A block's title row (the same as Pickup's). */
function Head({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-sm font-medium">
        {icon}
        {title}
      </span>
      {children}
    </div>
  );
}

/** A small segmented choice (the same look as Pickup's None / Places / Radius). */
function Segmented<V extends string>({ label, value, options, onChange, className }: { label: string; value: V; options: { value: V; label: string; hidden?: boolean }[]; onChange: (v: V) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-lg bg-muted p-0.5 max-md:w-full", className)}>
      {options
        .filter((o) => !o.hidden)
        .map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-md px-3.5 py-1.5 text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:flex-1 max-md:py-2.5 max-md:text-sm",
              value === o.value ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
          </button>
        ))}
    </div>
  );
}

// ---------------- Capacity ----------------

/** "20 seats" (the closed card's line). */
export const capacityLine = (o: OptionRow) => (Number(o.seats) > 0 ? `${o.seats} ${Number(o.seats) === 1 ? "seat" : "seats"}` : null);

export function CapacityBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<Pick<OptionRow, "minPeople" | "maxPeople" | "seats">>) => void }) {
  const e = (f: string) => issues[`opt:${o.key}:${f}`];
  const box = (key: "minPeople" | "maxPeople" | "seats", label: string, help: string) => (
    <Field id={`o-${key}-${o.key}`} label={label} help={help} error={e(key)}>
      <NumberBox id={`o-${key}-${o.key}`} value={o[key]} onChange={(v) => onChange({ [key]: v.replace(/\D/g, "").slice(0, 5) })} invalid={Boolean(e(key))} />
    </Field>
  );
  return (
    <div className="flex flex-col gap-3">
      <Head icon={<IconPeople className="size-4 text-muted-foreground" />} title="Capacity" />
      <div className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
        {box("seats", "Seats per day", "All bookings of this option together. The calendars count it.")}
        {box("minPeople", "Min people per booking", "All people types together.")}
        {box("maxPeople", "Max people per booking", "All people types together.")}
      </div>
    </div>
  );
}

// ---------------- Guide ----------------

/** "Guide: English, French" / "Guide €50" (the closed card's line). */
export function guideLine(g: GuideDraft): string | null {
  if (!g.provided) return null;
  return g.included ? "Guide included" : `Guide ${g.price.trim() ? euro(Number(g.price.replace(",", "."))) : ""}`.trim();
}

/** Step by step (owner): provided? → type → languages → included or a price per booking. */
export function GuideBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (g: GuideDraft) => void }) {
  const g = o.guide;
  const e = (f: string) => issues[`opt:${o.key}:guide:${f}`];
  const set = (change: Partial<GuideDraft>) => onChange({ ...g, ...change });
  const toggleLang = (l: GuideLanguage) => set({ languages: g.languages.includes(l) ? g.languages.filter((x) => x !== l) : [...g.languages, l] });
  const step = (n: number, title: string, body: ReactNode, error?: string) => (
    <div className="flex gap-3">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold tabular-nums">{n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-sm font-medium">{title}</span>
        {body}
        {error && <Err text={error} />}
      </div>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <Head icon={<IconPeople className="size-4 text-muted-foreground" />} title="Guide">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Do you provide a guide?</span>
          <Switch checked={g.provided} onCheckedChange={(on) => set({ provided: on })} aria-label="Do you provide a guide?" />
          <span className="w-6 font-medium">{g.provided ? "Yes" : "No"}</span>
        </label>
      </Head>
      {!g.provided ? (
        <p className={NOTE}>No guide with this option. Turn it on to choose the type, the languages and the price.</p>
      ) : (
        <div className="flex flex-col gap-4 rounded-[calc(var(--radius)*1.1)] border p-3.5">
          {step(
            1,
            "Guide type",
            <Segmented label="Guide type" value={g.type ?? ("" as never)} options={GUIDE_TYPES} onChange={(type) => set({ type })} className="flex-wrap max-md:grid max-md:grid-cols-2" />,
            e("type")
          )}
          {step(
            2,
            "Languages",
            <>
              <div role="group" aria-label="Languages" className="flex flex-wrap gap-1.5">
                {GUIDE_LANGUAGES.map((l) => {
                  const on = g.languages.includes(l.value);
                  return (
                    <button
                      key={l.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleLang(l.value)}
                      className={cn(
                        "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10",
                        on ? "border-primary/60 bg-primary/10 font-medium text-foreground" : "bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {l.flag ? <Flag iso={l.flag} /> : <span aria-hidden className="inline-grid h-3.5 w-5 place-items-center rounded-sm bg-muted text-[0.625rem] font-semibold">+</span>}
                      {l.label}
                      {on && <IconTick className="size-3.5 text-primary" />}
                    </button>
                  );
                })}
              </div>
              {g.languages.includes("other") && (
                <Field id={`g-other-${o.key}`} label="Other language" error={e("other")}>
                  <Input id={`g-other-${o.key}`} value={g.other} maxLength={OTHER_LANGUAGE_MAX + 10} placeholder="e.g. German" onChange={(ev) => set({ other: ev.target.value })} aria-invalid={e("other") ? true : undefined} className="max-w-72" />
                </Field>
              )}
            </>,
            e("languages")
          )}
          {step(
            3,
            "Price",
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label="Guide price"
                value={g.included ? "in" : "out"}
                options={[
                  { value: "in", label: "Included" },
                  { value: "out", label: "Not included" },
                ]}
                onChange={(v) => set({ included: v === "in" })}
              />
              {!g.included && (
                <span className="flex items-center gap-2">
                  <MoneyBox value={g.price} onChange={(v) => set({ price: v })} placeholder="0" label="Guide price per booking" invalid={Boolean(e("price"))} className="w-32" />
                  <span className="text-xs text-muted-foreground">per booking</span>
                </span>
              )}
              <span className="w-full text-xs text-muted-foreground">{g.included ? "In the option's price. The form shows “Guide included”." : "The form offers “Add a guide” with this price, added once per booking."}</span>
            </div>,
            e("price")
          )}
        </div>
      )}
    </div>
  );
}

// ---------------- Drop-off ----------------

/** After Pickup: None / Same as pickup (only with a pickup) / Other (a named map pin or an address). Free. */
export function DropoffBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (d: DropoffDraft) => void }) {
  const d = o.dropoff;
  const e = (f: string) => issues[`opt:${o.key}:dropoff${f}`];
  const set = (change: Partial<DropoffDraft>) => onChange({ ...d, ...change });
  const noPickup = o.pickup.mode === "none";
  // Pickup turned off after "Same as pickup" was chosen: shown as None (the rule says it can't stay).
  const mode: DropoffMode = d.mode === "samePickup" && noPickup ? "none" : d.mode;
  const place = (lat: number, lng: number, name?: string) => set({ place: { name: name ?? d.place?.name ?? "", lat, lng } });
  return (
    <div className="flex flex-col gap-3">
      <Head icon={<IconLocation className="size-4 text-muted-foreground" />} title="Drop-off">
        <Segmented
          label={`Drop-off for ${o.name || "this option"}`}
          value={mode}
          options={[
            { value: "none", label: "None" },
            { value: "samePickup", label: "Same as pickup", hidden: noPickup },
            { value: "other", label: "Other" },
          ]}
          onChange={(m) => set({ mode: m })}
        />
      </Head>
      {noPickup && <p className={NOTE}>“Same as pickup” is hidden: this option has no pickup. Choose Places or Radius in Pickup to offer it.</p>}
      {mode === "none" && <p className={NOTE}>No drop-off: the trip ends at the meeting point.</p>}
      {mode === "samePickup" && <p className={NOTE}>The customer is dropped off where they were picked up. Free.</p>}
      {mode === "other" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Drop-off point"
              value={d.how}
              options={[
                { value: "pin", label: "Map pin" },
                { value: "address", label: "Address" },
              ]}
              onChange={(how) => set({ how })}
            />
            <span className="text-xs text-muted-foreground">One point, free.</span>
          </div>
          {d.how === "pin" ? (
            <>
              <div className={cn("relative z-0 h-72 overflow-hidden rounded-[calc(var(--radius)*1.1)] border max-md:h-56", e("") && "border-destructive")}>
                <PickupMap
                  mode="places"
                  pins={d.place ? [{ key: "dropoff", n: 1, lat: d.place.lat, lng: d.place.lng, name: d.place.name }] : []}
                  active={null}
                  center={null}
                  rings={[]}
                  onPick={(lat, lng) => place(lat, lng)}
                  onFound={(f: MapFound) => place(f.lat, f.lng, f.name)}
                  onPinClick={() => document.getElementById(`do-name-${o.key}`)?.focus()}
                  onCenterMove={() => undefined}
                  label="Map: click to set the drop-off point"
                  searchLabel="Search the drop-off: an airport, a hotel…"
                  fitLabel="Show the drop-off point"
                />
              </div>
              {e("") && <Err text={e("")!} />}
              {d.place ? (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 max-md:grid-cols-1">
                  <Field id={`do-name-${o.key}`} label="Name of the drop-off point" error={e(":name")}>
                    <Input id={`do-name-${o.key}`} value={d.place.name} maxLength={DROPOFF_NAME_MAX + 10} placeholder="e.g. Marrakech Menara airport" onChange={(ev) => d.place && set({ place: { ...d.place, name: ev.target.value } })} aria-invalid={e(":name") ? true : undefined} />
                  </Field>
                  <span className="pt-7 text-xs text-muted-foreground tabular-nums max-md:pt-0">
                    {d.place.lat.toFixed(4)}, {d.place.lng.toFixed(4)}
                  </span>
                </div>
              ) : (
                <p className={NOTE}>Click the map or search to set the drop-off point.</p>
              )}
            </>
          ) : (
            <Field id={`do-address-${o.key}`} label="Drop-off address" help={`${DROPOFF_ADDRESS_MAX} characters at most.`} error={e(":address")}>
              <Input id={`do-address-${o.key}`} value={d.address} maxLength={DROPOFF_ADDRESS_MAX + 20} placeholder="e.g. Marrakech Menara airport, Terminal 1" onChange={(ev) => set({ address: ev.target.value })} aria-invalid={e(":address") ? true : undefined} />
            </Field>
          )}
        </div>
      )}
      {mode !== "other" && e("") && <Err text={e("")!} />}
    </div>
  );
}
