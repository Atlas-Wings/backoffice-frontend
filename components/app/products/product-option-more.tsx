"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Flag } from "@/app/(app)/configuration/form-settings/flag";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconChevronDown } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { DROPOFF_ADDRESS_MAX, DROPOFF_NAME_MAX, GUIDE_EXTRA_MAX, GUIDE_LANGUAGES, GUIDE_NAME_MAX, GUIDE_TYPES, GUIDES_MAX, OTHER_LANGUAGE_MAX, PRIVACY_CHOICES, euro, guideLabel, guideLanguagesText, guideTypeLabel, type DropoffMode, type GuideLanguage } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconClock, IconLocation, IconLock, IconMenu, IconMore, IconPeople, IconPlus } from "./icons";
import type { MapFound } from "./pickup-map";
import { RadiusZones } from "./product-pickup";
import { BlockTitle, Err, Field, MoneyBox, NOTE, NumberBox, useReorder } from "./product-fields";
import { newGuide, type DropoffDraft, type GuideRow, type OptionRow } from "./product-model";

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

// ---------------- Guides (design/multiple-guides, SPEC part B) ----------------

/** The guide's price for the folded row and the summary line ("€25.00", "Included", "—" not set yet). */
const guidePriceText = (g: GuideRow) => (g.included ? "Included" : g.price.trim() && money(g.price) >= 0 ? euro(money(g.price)) : null);
const money = (s: string) => {
  const t = s.trim().replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
};

/** The closed card's line: "Guide €25" / "Guide included" (one active guide), "3 guides" (several), none = null. */
export function guideLine(list: GuideRow[]): string | null {
  const on = list.filter((g) => g.active);
  if (!on.length) return null;
  if (on.length > 1) return `${on.length} guides`;
  const g = on[0];
  const price = guidePriceText(g);
  return g.included ? `${guideLabel(g)} included` : `${guideLabel(g)}${price ? ` ${price}` : ""}`;
}

/** The problems of one guide (the "2 problems" badge). */
const guideIssues = (issues: Record<string, string>, optKey: string, g: GuideRow) => Object.keys(issues).filter((k) => k.startsWith(`opt:${optKey}:guide:${g.key}:`)).length;

/** Flags of the guide's languages: 3 at most, then "+N" (the full list follows in words). */
function GuideFlags({ g }: { g: GuideRow }) {
  const flags = g.languages.map((l) => GUIDE_LANGUAGES.find((x) => x.value === l)).filter((x): x is (typeof GUIDE_LANGUAGES)[number] => Boolean(x?.flag));
  if (!flags.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {flags.slice(0, 3).map((f) => (
        <Flag key={f.value} iso={f.flag!} />
      ))}
      {flags.length > 3 && <span className="rounded bg-muted px-1 text-[calc(var(--aw-px)*10.5)] font-medium text-muted-foreground">+{flags.length - 3}</span>}
    </span>
  );
}

/**
 * The option's guides: a flat list (a line between rows), each row folds open to its fields. Up to 10, drag or
 * ⋯ Move up / Move down to change the order (= the form's order), Active off = hidden on the form. No Delete.
 */
export function GuidesBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (guides: GuideRow[]) => void }) {
  const list = o.guides;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const order = useReorder(list, onChange);
  const edit = (key: string, change: Partial<GuideRow>) => onChange(list.map((g) => (g.key === key ? { ...g, ...change } : g)));
  const move = (i: number, to: number) => {
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    const [g] = next.splice(i, 1);
    next.splice(to, 0, g);
    onChange(next);
  };
  const add = () => {
    const g = newGuide();
    onChange([...list, g]);
    setOpenKey(g.key);
  };
  // After a failed save: the first guide with a problem opens (only when a new one shows up).
  const firstBad = list.find((g) => guideIssues(issues, o.key, g) > 0)?.key ?? null;
  const [seenBad, setSeenBad] = useState<string | null>(null);
  if (firstBad !== seenBad) {
    setSeenBad(firstBad);
    if (firstBad) setOpenKey(firstBad);
  }
  const full = list.length >= GUIDES_MAX;
  const addButton = (
    <Tip label={full ? `${GUIDES_MAX} guides at most` : "Add a guide"}>
      <span className="inline-flex">
        <Button type="button" variant="outline" size="sm" disabled={full} onClick={add}>
          <IconPlus />
          Add a guide
        </Button>
      </span>
    </Tip>
  );
  const listErr = issues[`opt:${o.key}:guides`];
  return (
    <div className="flex flex-col gap-3">
      <Head
        icon={<IconPeople className="size-4 text-muted-foreground" />}
        title="Guides"
      >
        <span className="flex items-center gap-3">
          {list.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{list.length} of {GUIDES_MAX}</span>}
          {addButton}
        </span>
      </Head>
      {!list.length ? (
        <p className={NOTE}>No guide with this option. Add one to offer it on the form.</p>
      ) : (
        <>
          <p className={NOTE}>The client picks one guide on the form. Off = hidden on the form. Drag to change the order.</p>
          <div className="flex flex-col border-t">
            {list.map((g, i) => {
              const isOpen = openKey === g.key;
              const nBad = guideIssues(issues, o.key, g);
              const e = (f: string) => issues[`opt:${o.key}:guide:${g.key}:${f}`];
              const price = guidePriceText(g);
              const title = guideLabel(g);
              const langs = guideLanguagesText({ languages: g.languages, otherLanguage: g.other.trim() || null });
              const { draggable, onMouseDown, onDragStart, onDragEnd, ...drop } = order.handlers(i);
              return (
                <div key={g.key} data-drag-row {...drop} className={cn("relative border-b", isOpen && "bg-muted/35", order.over === i && "ring-2 ring-primary/40 ring-inset")}>
                  {nBad > 0 && <span aria-hidden className="absolute inset-y-0 -left-2.5 w-[calc(var(--aw-px)*3)] rounded-full bg-destructive" />}
                  <div className="flex min-h-14 items-center gap-2 py-2 pr-1">
                    <span draggable={draggable} onMouseDown={onMouseDown} onDragStart={onDragStart} onDragEnd={onDragEnd} className="-my-1.5 grid shrink-0 cursor-grab place-items-center p-1.5 active:cursor-grabbing" aria-hidden>
                      <IconMenu className="size-3.5 text-muted-foreground/60" />
                    </span>
                    <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} ${title}`} onClick={() => setOpenKey(isOpen ? null : g.key)} className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <IconChevronDown className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} />
                      <span className={cn("flex min-w-0 flex-1 flex-col", !g.active && "opacity-55")}>
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-[calc(var(--aw-px)*13.5)] font-semibold" title={title}>
                            {title}
                          </span>
                          {nBad > 0 && <span className="shrink-0 text-[calc(var(--aw-px)*11.5)] font-medium text-destructive">{nBad === 1 ? "1 problem" : `${nBad} problems`}</span>}
                        </span>
                        <span className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[calc(var(--aw-px)*12)] text-muted-foreground" title={[g.name.trim() ? guideTypeLabel(g.type) : null, langs, g.extra.trim()].filter(Boolean).join(" · ")}>
                          {!g.active && <span className="max-w-full shrink-0 truncate rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 font-medium text-foreground/80">Off · hidden on the form</span>}
                          {g.name.trim() && <span className="shrink-0">{guideTypeLabel(g.type)}</span>}
                          {g.name.trim() && (g.languages.length > 0 || g.extra.trim()) && <span aria-hidden>·</span>}
                          <GuideFlags g={g} />
                          {langs && <span className="truncate">{langs}</span>}
                          {g.extra.trim() && (
                            <>
                              <span aria-hidden>·</span>
                              <span className="truncate">{g.extra.trim()}</span>
                            </>
                          )}
                        </span>
                      </span>
                    </button>
                    {g.included ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[calc(var(--aw-px)*11.5)] font-medium text-emerald-700 dark:text-emerald-300">Included</span>
                    ) : (
                      <span className={cn("shrink-0 text-sm font-semibold tabular-nums", !price && "font-normal text-muted-foreground")}>{price ?? "—"}</span>
                    )}
                    <Tip label="Show on the booking form">
                      <span className="grid shrink-0 place-items-center max-md:size-11">
                        <Switch checked={g.active} onCheckedChange={(on) => edit(g.key, { active: on })} aria-label={`Show ${title} on the booking form`} />
                      </span>
                    </Tip>
                    <DropdownMenu>
                      <DropdownMenuTrigger aria-label={`Actions for guide ${i + 1}`} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11">
                        <IconMore className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-40">
                        <DropdownMenuItem disabled={i === 0} onClick={() => move(i, i - 1)}>
                          Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === list.length - 1} onClick={() => move(i, i + 1)}>
                          Move down
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {isOpen && <GuideFields optKey={o.key} g={g} e={e} set={(c) => edit(g.key, c)} />}
                </div>
              );
            })}
          </div>
        </>
      )}
      {listErr && <Err text={listErr} />}
    </div>
  );
}

/** A counter on the label's line: "optional · 5/60". */
function LabelRow({ id, label, count, max }: { id: string; label: string; count: number; max: number }) {
  return (
    <span className="flex items-baseline justify-between gap-3">
      <label htmlFor={id} className="text-[calc(var(--aw-px)*13)] font-medium">
        {label}
      </label>
      <span className={cn("text-[calc(var(--aw-px)*11)] text-muted-foreground tabular-nums", count > max && "text-destructive")}>optional · {count}/{max}</span>
    </span>
  );
}

/** One guide's fields: Name (optional) · Type · Languages · Price (Included or per booking) · Extra (optional). */
function GuideFields({ optKey, g, e, set }: { optKey: string; g: GuideRow; e: (f: string) => string | undefined; set: (c: Partial<GuideRow>) => void }) {
  const id = (f: string) => `g-${f}-${optKey}-${g.key}`;
  const toggleLang = (l: GuideLanguage) => set({ languages: g.languages.includes(l) ? g.languages.filter((x) => x !== l) : [...g.languages, l] });
  return (
    <div className="flex flex-col gap-4 pt-1 pr-2 pb-4 pl-[calc(var(--aw-px)*52)] max-md:pl-2">
      <div className="flex max-w-[calc(var(--aw-px)*384)] flex-col gap-1.5">
        <LabelRow id={id("name")} label="Name" count={g.name.trim().length} max={GUIDE_NAME_MAX} />
        <Input id={id("name")} value={g.name} maxLength={GUIDE_NAME_MAX + 10} placeholder={guideTypeLabel(g.type)} onChange={(ev) => set({ name: ev.target.value })} aria-invalid={e("name") ? true : undefined} />
        {e("name") ? <Err text={e("name")!} /> : <small className={NOTE}>Empty: the form shows the type, in the client’s language.</small>}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[calc(var(--aw-px)*13)] font-medium">Type</span>
        <Segmented label="Guide type" value={g.type ?? ("" as never)} options={GUIDE_TYPES} onChange={(type) => set({ type })} invalid={Boolean(e("type"))} className="w-fit self-start max-md:w-full" />
        {e("type") && <Err text={e("type")!} />}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[calc(var(--aw-px)*13)] font-medium">Languages</span>
          <span className="text-[calc(var(--aw-px)*11)] text-muted-foreground">the client picks one</span>
        </span>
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
                  "inline-flex h-8 items-center gap-2 rounded-full pr-3 pl-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10",
                  on ? "bg-primary/10 font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  e("languages") && "ring-1 ring-destructive"
                )}
              >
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
        {e("languages") && <Err text={e("languages")!} />}
        {g.languages.includes("other") && (
          <Field id={id("other")} label="Other language" error={e("other")}>
            <Input id={id("other")} value={g.other} maxLength={OTHER_LANGUAGE_MAX + 10} placeholder="e.g. German" onChange={(ev) => set({ other: ev.target.value })} aria-invalid={e("other") ? true : undefined} className="max-w-72" />
          </Field>
        )}
      </div>
      <div className="grid grid-cols-2 items-start gap-x-6 gap-y-4 max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[calc(var(--aw-px)*13)] font-medium">Price</span>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Guide price"
              value={g.included ? "in" : "out"}
              options={[
                { value: "in", label: "Included" },
                { value: "out", label: "Price per booking" },
              ]}
              onChange={(v) => set({ included: v === "in" })}
            />
            {!g.included && <MoneyBox value={g.price} onChange={(v) => set({ price: v })} placeholder="0.00" label="Guide price per booking" invalid={Boolean(e("price"))} className="w-32 max-md:w-full" />}
          </div>
          {e("price") ? <Err text={e("price")!} /> : <small className={NOTE}>{g.included ? "In the option’s price. The extra is part of it." : "Added once per booking. The extra is part of this price."}</small>}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <LabelRow id={id("extra")} label="Extra" count={g.extra.trim().length} max={GUIDE_EXTRA_MAX} />
          <Input id={id("extra")} value={g.extra} maxLength={GUIDE_EXTRA_MAX + 10} placeholder="e.g. Teaches you how to cook" onChange={(ev) => set({ extra: ev.target.value })} aria-invalid={e("extra") ? true : undefined} />
          {e("extra") && <Err text={e("extra")!} />}
        </div>
      </div>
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
