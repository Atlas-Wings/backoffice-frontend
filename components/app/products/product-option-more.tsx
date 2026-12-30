"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { Flag } from "@/app/(app)/configuration/form-settings/flag";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DROPOFF_ADDRESS_MAX, DROPOFF_NAME_MAX, GUIDE_LANGUAGES, GUIDE_TYPES, OTHER_LANGUAGE_MAX, PRIVACY_CHOICES, euro, type DropoffMode, type GuideLanguage } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconClock, IconLocation, IconLock, IconPeople } from "./icons";
import type { MapFound } from "./pickup-map";
import { RadiusZones } from "./product-pickup";
import { BlockTitle, Err, Field, MoneyBox, NOTE, NumberBox } from "./product-fields";
import type { DropoffDraft, GuideDraft, OptionRow } from "./product-model";

// Each option's Capacity, Guide and Drop-off (design/option-capacity-guide-dropoff), in the
// same style as its Pickup block.

const PickupMap = dynamic(() => import("./pickup-map"), { ssr: false, loading: () => <span aria-hidden className="block h-72 w-full animate-pulse bg-muted max-md:h-56 motion-reduce:animate-none" /> });

/** A block's title row: the shared BlockTitle (title + dashed line + the control at the end). */
function Head({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return <BlockTitle icon={icon} title={title} aside={children} />;
}

/** A small segmented choice (the same look as Pickup's None / Places / Radius). `null` = nothing chosen yet.
 * Too narrow for one line (a wide font, a bigger text size): the choices wrap, never leave the column. */
export function Segmented<V extends string>({ label, value, options, onChange, className, invalid }: { label: string; value: V | null; invalid?: boolean; options: { value: V; label: string; hidden?: boolean }[]; onChange: (v: V) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={invalid || undefined} className={cn("inline-flex max-w-full flex-wrap rounded-lg bg-muted p-0.5 max-md:w-full", invalid && "ring-1 ring-destructive", className)}>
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

// ---------------- The option's top grid (owner: use the space) ----------------

const SEAT_MODES: { value: "limited" | "unlimited"; label: string }[] = [
  { value: "limited", label: "Limited" },
  { value: "unlimited", label: "Unlimited" },
];
// Labels may wrap (owner 2026-12-30): with a wide font or a bigger text size nothing leaves its column.
const LABEL = "flex min-h-5 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[calc(var(--aw-px)*12.5)] font-medium";

/**
 * Private? · Offered by (coming soon) · Max · Min · Seats per day, in one grid. It follows the card's own
 * width (container queries), not the screen's: 5 columns (Seats per day wider, so its Limited / Unlimited
 * switch stays on the label's line); then the two choices on one row and the three
 * numbers on the next (6 tracks); then 2 columns. Labels wrap, so nothing sticks out of its column with any
 * font or text size.
 */
export function OptionTopGrid({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const e = (f: string) => issues[`opt:${o.key}:${f}`];
  const box = (key: "minPeople" | "maxPeople" | "seats", label: string, title: string) => (
    <div className="flex min-w-0 flex-col gap-1.5 @max-[57rem]:col-span-2 @max-[33rem]:col-span-1">
      <label htmlFor={`o-${key}-${o.key}`} className={LABEL} title={title}>
        {label}
      </label>
      <NumberBox id={`o-${key}-${o.key}`} value={o[key]} onChange={(v) => onChange({ [key]: v.replace(/\D/g, "").slice(0, 5) })} invalid={Boolean(e(key))} />
      {e(key) && <Err text={e(key)!} />}
    </div>
  );
  const pErr = e("privacy");
  return (
    <div className="@container flex flex-col gap-2">
      <div className="grid grid-cols-[max-content_max-content_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)] items-start gap-x-4 gap-y-3 @max-[57rem]:grid-cols-6 @max-[33rem]:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5 @max-[57rem]:col-span-3 @max-[33rem]:col-span-2">
          <span className={LABEL}>
            <IconLock className="size-3.5 text-muted-foreground" />
            Is this option private?
          </span>
          <Segmented label="Is this option private?" value={o.privacy} options={PRIVACY_CHOICES} onChange={(privacy) => onChange({ privacy })} invalid={Boolean(pErr)} className="max-md:w-full" />
          {pErr ? <Err text={pErr} /> : o.id && !o.privacy && <small className="text-xs text-amber-700 dark:text-amber-400">Choose one before you save.</small>}
        </div>
        <div aria-disabled="true" className="pointer-events-none flex min-w-0 flex-col gap-1.5 opacity-60 select-none @max-[57rem]:col-span-3 @max-[33rem]:col-span-2">
          <span className={LABEL}>
            Offered by
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 px-2 py-0.5 text-[calc(var(--aw-px)*11)] font-medium text-blue-700 dark:text-blue-300">
              <IconClock className="size-3" />
              Coming soon
            </span>
          </span>
          <div aria-hidden className="inline-flex rounded-lg bg-muted p-0.5 max-md:w-full">
            {["Atlas Wings", "A partner"].map((t) => (
              <span key={t} className="rounded-md px-3.5 py-1.5 text-xs whitespace-nowrap text-muted-foreground max-md:flex-1 max-md:py-2.5 max-md:text-center max-md:text-sm">
                {t}
              </span>
            ))}
          </div>
        </div>
        {box("maxPeople", "Max participants", "Per booking, all people together.")}
        {box("minPeople", "Min participants", "Per booking, all people together.")}
        {/* Update 3: Limited / Unlimited; Unlimited hides the number (sends null). */}
        <div className="flex min-w-0 flex-col gap-1.5 @max-[57rem]:col-span-2 @max-[33rem]:col-span-2">
          <span className={cn(LABEL, "justify-between")}>
            <label htmlFor={`o-seats-${o.key}`} className="min-w-0" title="All bookings of this option together. The calendars count it.">
              Seats per day
            </label>
            <Segmented label="Seats per day" value={o.seatsUnlimited ? "unlimited" : "limited"} options={SEAT_MODES} onChange={(v) => onChange({ seatsUnlimited: v === "unlimited" })} className="h-5 p-px [&>button]:px-1.5 [&>button]:py-0 [&>button]:text-[calc(var(--aw-px)*10.5)] max-md:w-auto max-md:[&>button]:py-0" />
          </span>
          {o.seatsUnlimited ? (
            <span className="flex h-8 items-center rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground max-md:h-11">∞ Unlimited</span>
          ) : (
            <NumberBox id={`o-seats-${o.key}`} value={o.seats} onChange={(v) => onChange({ seats: v.replace(/\D/g, "").slice(0, 5) })} invalid={Boolean(e("seats"))} />
          )}
          {!o.seatsUnlimited && e("seats") && <Err text={e("seats")!} />}
        </div>
      </div>
      <p className={NOTE}>Private: only the customer’s own group. Both: the customer chooses. Participants count per booking; seats per day count all bookings of this option.</p>
    </div>
  );
}

// ---------------- Capacity ----------------

/** "20 seats" (the closed card's line). */
export const capacityLine = (o: OptionRow) => (o.seatsUnlimited ? "Unlimited seats" : Number(o.seats) > 0 ? `${o.seats} ${Number(o.seats) === 1 ? "seat" : "seats"}` : null);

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
            <Segmented label="Guide type" value={g.type ?? ("" as never)} options={GUIDE_TYPES} onChange={(type) => set({ type })} className="w-fit max-w-full flex-wrap self-start max-md:w-full max-md:self-stretch" />,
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
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggleLang(l.value)}
                      className={cn(
                        // Owner: flat (no outline): flag + name; on = a soft background.
                        "inline-flex h-8 items-center gap-2 rounded-full pr-3 pl-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10",
                        on ? "bg-primary/10 font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {/* Owner: a round mark before the flag. Several languages can be on, so it is a round
                          checkbox (a tick when on), not a radio. */}
                      <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/45 bg-background")}>
                        {on && (
                          <svg viewBox="0 0 16 16" className="size-2.5" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3.5 8.5l3 3 6-7" />
                          </svg>
                        )}
                      </span>
                      {l.flag ? <Flag iso={l.flag} /> : <span aria-hidden className="inline-grid h-3.5 w-5 place-items-center rounded-sm bg-muted text-[0.625rem] font-semibold">+</span>}
                      {l.label}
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

/**
 * After Pickup: None / Same as pickup (only with a pickup) / Other place (a named map pin or an address; free) /
 * Radius (batch 13: rings around a center with a price per booking, the pickup radius editor itself).
 */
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
            { value: "other", label: "Other place" },
            { value: "radius", label: "Radius" },
          ]}
          onChange={(m) => set({ mode: m })}
        />
      </Head>
      {noPickup && <p className={NOTE}>“Same as pickup” is hidden: this option has no pickup. Choose Places or Radius in Pickup to offer it.</p>}
      {mode === "none" && <p className={NOTE}>No drop-off: the trip ends at the meeting point.</p>}
      {mode === "samePickup" && <p className={NOTE}>The customer is dropped off where they were picked up. Free.</p>}
      {mode === "radius" && (
        <>
          <p className={NOTE}>Click the map or search to set the center (drag it to move). Each ring has its own price per booking (empty = free). The customer sets the drop-off point on the form; outside every ring it is not accepted.</p>
          <RadiusZones
            value={{ center: d.center, rings: d.rings }}
            onChange={set}
            err={(f) => issues[`opt:${o.key}:d${f}`]}
            invalid={Boolean(e(""))}
            mapLabel="Map: click to set the drop-off center"
          />
        </>
      )}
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
