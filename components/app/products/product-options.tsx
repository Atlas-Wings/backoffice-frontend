"use client";

import { useEffect, useRef, useState } from "react";
import { IconDanger } from "@/components/app/icons";
import { usePrefs } from "@/components/app/preferences-provider";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DURATION_DAYS_MAX, DURATION_HOURS_MAX, OPTION_DESCRIPTION_MAX, OPTIONS_MAX, durationText, euro, perkName, perkPriceText, windowEnd } from "@/lib/products";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { RibbonRow } from "./option-ribbon";
import { IconChevronDown } from "@/components/app/icons";
import { IconAddSquare, IconClock, IconCopy, IconCross, IconMenu, IconMore, IconPeople, IconPlus, IconTick, IconTrash } from "./icons";
import { PickupBlock, pickupLine } from "./product-pickup";
import { SafetyBlock } from "./product-safety";
import { CopyItinerary, copiedItinerary, optionName } from "./itinerary-copy";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { DROP_LINE, HANDLE_CLASS, moved, useRowDrag } from "./row-drag";
import { ItineraryBlock } from "./product-itinerary";
import { PeopleBlock, ScheduleBlock } from "./product-schedule";
import { DropoffBlock, GuidesBlock, OptionTopGrid, Segmented, capacityLine, guideLine } from "./product-option-more";
import { AREA, BlockTitle, Card, Err, Field, ListEditor, NOTE, NumberBox, useReorder, type SectionProps } from "./product-fields";
import { generatedTimes, newKey, newOption, noticeBody, num, optionMinutes, optionProblems, optionTypes, type OptionRow, type ExtraRow, type TextItem } from "./product-model";
import { Textarea } from "@/components/app/textarea";
import { noticeFromHours } from "@/lib/notice";

const copyItems = (l: TextItem[]) => l.map((i) => ({ key: newKey(), text: i.text }));

/** "Notice 2 h" / "Notice 2 days", only when the option has its own minimum notice (empty = the general one). */
function noticeLine(o: OptionRow): string | null {
  const h = noticeBody(o);
  if (h == null || Number.isNaN(h)) return null;
  const { value, unit } = noticeFromHours(h);
  return unit === "days" ? `Notice ${value} ${value === "1" ? "day" : "days"}` : `Notice ${value} h`;
}

/** "8 h · 08:00, 09:30 · from €20" (the closed card's line). */
function optionLine(o: OptionRow) {
  const rows = optionTypes(o);
  // By vehicle: every row's price for the whole vehicle; Travelers by group size: every range's ticket price ("from" = the cheapest).
  const ranged = o.peopleMode === "travelers" && o.tranges.length > 0;
  const prices = (ranged ? o.tranges.map((x) => num(x.price)) : rows.length ? rows.map((t) => num(o.prices[t.code]?.price ?? "")) : o.peopleMode === "byVehicle" ? o.vcards.flatMap((c) => c.ranges.map((x) => num(x.price))) : []).filter((n) => n >= 0);
  const first = rows.length && !ranged ? num(o.prices[rows[0].code]?.price ?? "") : -1;
  const from = first >= 0 ? first : prices.length ? Math.min(...prices) : null;
  const times = generatedTimes(o);
  // The times as the editor names them: "No time", "Time slot 18:00–03:00 (next day)", or the start times.
  const timeText =
    o.schedMode === "none"
      ? "No time"
      : o.schedMode === "open"
        ? o.windows.filter((w) => w.from && w.to).map((w) => `Time slot ${w.from}–${w.to}${windowEnd(w.from, w.to) === "nextDay" ? " (next day)" : ""}`).join(", ") || null
        : times.length > 4
          ? `${times.length} start times`
          : times.join(", ") || null;
  return [durationText(optionMinutes(o)), timeText, from != null ? `from ${euro(from)}` : null, capacityLine(o), noticeLine(o), guideLine(o.guides), pickupLine(o.pickup)].filter(Boolean).join(" · ") || "Not set yet";
}

/**
 * Options and prices (v2 §1–2): one or more options, each a card that opens and
 * closes. Name, short description, duration, start times, the price per people type
 * (+ optional old price, with the live "The form shows" preview), and the option's own
 * Included / Not included lists. Drag the handle to reorder; ⋯ Duplicate, Delete.
 */
const UNIT_CHOICES: { value: OptionRow["durUnit"]; label: string }[] = [
  { value: "days", label: "Days" },
  { value: "hours", label: "Hours" },
];
/** The other unit, so both are visible (Update 2): 30 h → "= 1 day 6 h"; 2 days → "= 48 h". */
function otherUnit(unit: OptionRow["durUnit"], amount: string): string {
  const n = Number(amount);
  if (!amount.trim() || !(n > 0)) return "";
  if (unit === "days") return `= ${n * 24} h`;
  if (n < 24) return "";
  const d = Math.floor(n / 24);
  const h = n % 24;
  return `= ${d} ${d === 1 ? "day" : "days"}${h ? ` ${h} h` : ""}`;
}
/** Switching the unit keeps the same duration when it fits whole (48 h ⇄ 2 days), else keeps the number. */
function switchUnit(o: OptionRow, unit: OptionRow["durUnit"]): Partial<OptionRow> {
  if (unit === o.durUnit) return {};
  const n = Number(o.durAmount);
  if (!o.durAmount.trim() || !(n > 0)) return { durUnit: unit, durationEdited: true };
  if (unit === "hours") return { durUnit: unit, durAmount: String(n * 24), durationEdited: true };
  return n % 24 === 0 ? { durUnit: unit, durAmount: String(n / 24), durationEdited: true } : { durUnit: unit, durationEdited: true };
}

export function OptionsSection({ draft, set, issues, changed, bad, productId, hidden }: SectionProps & { bad: number; /** The saved product (the itinerary's route Retry). */ productId?: string | null; /** Tab mode: another section is shown. */ hidden?: boolean }) {
  // Owner: every option starts closed (add and edit pages); the owner opens the one they want.
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  // Owner: one option open at a time; opening one closes the other, clicking the open one closes it. Settings ›
  // General › Comfort can turn it off: pref "optionsAccordion" (left out = on, until that switch exists).
  const accordion = (usePrefs().prefs as { optionsAccordion?: boolean }).optionsAccordion !== false;
  const toggle = (key: string, to?: boolean) =>
    setOpen((s) => {
      const opening = to ?? !s.has(key);
      if (accordion) return new Set(opening ? [key] : []);
      const n = new Set(s);
      if (opening) n.add(key);
      else n.delete(key);
      return n;
    });
  // Owner 2026-12-30: going to another section closes every option (the draft and its problems stay).
  const [wasHidden, setWasHidden] = useState(hidden);
  if (hidden !== wasHidden) {
    setWasHidden(hidden);
    if (hidden) setOpen(new Set());
  }
  const order = useReorder(draft.options, (next) => set("options", next));
  const edit = (key: string, change: Partial<OptionRow>) => set("options", (l) => l.map((o) => (o.key === key ? { ...o, ...change } : o)));
  // Owner: copy an option's itinerary to others (new stops, same order); the targets become unsaved changes.
  const [toast, setToast] = useState<ToastData | null>(null);
  const copyItinerary = (from: OptionRow, keys: string[]) => {
    set("options", (l) => l.map((o) => (keys.includes(o.key) ? { ...o, itinerary: copiedItinerary(from.itinerary) } : o)));
    const i = draft.options.findIndex((o) => o.key === keys[0]);
    setToast({ id: Date.now(), text: `Itinerary copied to ${keys.length === 1 && i >= 0 ? optionName(draft.options[i], i) : `${keys.length} options`}` });
  };
  const add = () => {
    const o = newOption();
    set("options", (l) => [...l, o]);
    toggle(o.key, true);
  };
  const duplicate = (o: OptionRow) => {
    // A copied option's guides are new guides (no ids: guide ids belong to their option, API.md).
    const copy: OptionRow = { ...o, key: newKey(), id: null, guides: o.guides.map((g) => ({ ...g, key: newKey(), id: null })), savedStarts: [], savedWindowTimes: [], name: `${o.name} (copy)`.slice(0, 80), included: copyItems(o.included), notIncluded: copyItems(o.notIncluded), prices: JSON.parse(JSON.stringify(o.prices)) };
    set("options", (l) => {
      const i = l.findIndex((x) => x.key === o.key);
      return [...l.slice(0, i + 1), copy, ...l.slice(i + 1)];
    });
    toggle(copy.key, true);
  };
  // After a failed save (new problems show up), the first option with a problem opens and scrolls into view,
  // so nothing is hidden. Fixing problems never moves the page (only new ones do).
  const badKeys = draft.options.filter((o) => optionProblems(issues, o.key)).map((o) => o.key);
  const badSig = badKeys.join(",");
  const seenBad = useRef<string[]>([]);
  useEffect(() => {
    const now = badSig ? badSig.split(",") : [];
    const fresh = now.some((k) => !seenBad.current.includes(k));
    seenBad.current = now;
    if (!fresh) return;
    const first = now[0];
    setOpen((s) => (accordion ? new Set([first]) : new Set([...s, first])));
    // After the open option renders.
    requestAnimationFrame(() => document.getElementById(`opt-${first}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [badSig, accordion]);
  const openNow = open;

  return (
    <Card
      id="options"
      title="Options and prices"
      sub="What the customer picks on the form. Each option has its own times, prices and included items. At least one."
      bad={bad}
      error={issues["section:options"]}
    >
      <div className={cn("flex flex-col gap-2.5", changed.has("options") && "rounded-xl ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {draft.options.map((o, i) => {
          const isOpen = openNow.has(o.key);
          const nBad = optionProblems(issues, o.key);
          const e = (f: string) => issues[`opt:${o.key}:${f}`];
          const { draggable, onMouseDown, onDragStart, onDragEnd, ...drop } = order.handlers(i);
          return (
            <div key={o.key} id={`opt-${o.key}`} data-drag-row {...drop} className={cn("scroll-mt-(--sec-offset) rounded-[calc(var(--radius)*1.1)] border bg-card", isOpen && "shadow-sm", nBad && "border-destructive/50", order.over === i && "ring-3 ring-primary/40")}>
              {/* The head: drag handle, number, name + line, on/off (owner: just before ⋯), ⋯, open / close. Off = not on
                  the booking forms: the name and line are dimmed with "Hidden from the form". */}
              <div className="flex min-h-14 items-center gap-2.5 py-2 pr-2 pl-3">
                {/* Only the handle starts a drag (a click on the name opens the option); the whole card is a drop place. */}
                <span draggable={draggable} onMouseDown={onMouseDown} onDragStart={onDragStart} onDragEnd={onDragEnd} className="-m-1.5 grid shrink-0 cursor-grab place-items-center p-1.5 active:cursor-grabbing">
                  <IconMenu aria-hidden className="size-3.5 text-muted-foreground/60" />
                </span>
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-[calc(var(--aw-px)*12)] font-semibold tabular-nums">{i + 1}</span>
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(o.key)} className={cn("flex min-w-0 flex-1 flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", !o.active && "opacity-55")}>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[calc(var(--aw-px)*13.5)] font-semibold" title={o.name}>
                      {o.name.trim() || <span className="font-normal text-muted-foreground">New option</span>}
                    </span>
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[calc(var(--aw-px)*12)] text-muted-foreground">
                    {!o.active && <span className="max-w-full shrink-0 truncate rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 font-medium text-foreground/80">Hidden from the form</span>}
                    <span className="truncate">{optionLine(o)}</span>
                  </span>
                </button>
                {nBad > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[calc(var(--aw-px)*11.5)] font-medium text-destructive">
                    <IconDanger className="size-3.5" />
                    {nBad} to fix
                  </span>
                )}
                <Tip label="Show on the booking form">
                  <span className="grid shrink-0 place-items-center max-md:size-11">
                    <Switch checked={o.active} onCheckedChange={(on) => edit(o.key, { active: on })} aria-label={`Show ${o.name.trim() || `option ${i + 1}`} on the booking form`} />
                  </span>
                </Tip>
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label={`Actions for option ${i + 1}`} className="grid size-8 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11">
                    <IconMore className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-44">
                    <DropdownMenuItem disabled={draft.options.length >= OPTIONS_MAX} onClick={() => duplicate(o)}>
                      <IconCopy />
                      Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" disabled={draft.options.length <= 1} onClick={() => set("options", (l) => l.filter((x) => x.key !== o.key))}>
                      <IconTrash />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Tip label={isOpen ? "Close" : "Open"}>
                  <button type="button" aria-label={isOpen ? "Close the option" : "Open the option"} onClick={() => toggle(o.key)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
                    <IconChevronDown className={cn("size-3.5 transition-transform", isOpen && "rotate-180")} />
                  </button>
                </Tip>
              </div>

              {isOpen && (
                <div className="flex flex-col gap-5 px-4 pt-1 pb-4 max-md:px-3">
                  {/* Owner: every block starts with its title + a dashed line on the same row (no lines between blocks). */}
                  <BlockTitle icon={<IconPeople className="size-4 text-muted-foreground" />} title="Capacity" />
                  {/* Owner: private? · offered by · max · min · seats in one grid, then the rest. */}
                  <OptionTopGrid option={o} issues={issues} onChange={(c) => edit(o.key, c)} />
                  {/* Owner: 3 columns. Left 1/3: name, then duration (stacked). Right 2/3: the description,
                      spanning both rows (as tall as the two together). Phones: stacked. */}
                  <BlockTitle icon={<IconClock className="size-4 text-muted-foreground" />} title="Name and duration" />
                  <div className="grid grid-cols-3 items-stretch gap-x-4 gap-y-3 max-md:grid-cols-1">
                    <div className="col-start-1 row-start-1 max-md:row-auto">
                      <Field id={`o-name-${o.key}`} label="Option name" error={e("name")}>
                        <Input
                          id={`o-name-${o.key}`}
                          value={o.name}
                          maxLength={100}
                          placeholder="e.g. Guided group tour + lunch"
                          onChange={(ev) => edit(o.key, { name: ev.target.value })}
                          aria-invalid={e("name") ? true : undefined}
                        />
                      </Field>
                    </div>
                    <Field label="Duration" help={`Days or hours. ${DURATION_DAYS_MAX} days (${DURATION_HOURS_MAX} h) at most.`} error={e("duration")} className="col-start-1 row-start-2 max-md:row-auto">
                      <span className="flex flex-wrap items-center gap-2">
                        <Segmented label="Duration unit" value={o.durUnit} options={UNIT_CHOICES} onChange={(u) => edit(o.key, switchUnit(o, u))} className="shrink-0 max-md:w-auto" />
                        <NumberBox
                          value={o.durAmount}
                          unit={o.durUnit === "days" ? "days" : "h"}
                          label={o.durUnit === "days" ? "Duration in days" : "Duration in hours"}
                          placeholder="0"
                          onChange={(v) => edit(o.key, { durAmount: v.replace(/\D/g, "").slice(0, 3), durationEdited: true })}
                          invalid={Boolean(e("duration"))}
                          className="w-[calc(var(--aw-px)*88)] shrink-0"
                        />
                        {/* Plain muted text (owner): the other unit. */}
                        <span className="min-w-0 truncate text-xs text-muted-foreground tabular-nums">{otherUnit(o.durUnit, o.durAmount)}</span>
                      </span>
                      {/* An older duration that isn't whole hours: the boxes show it rounded; it is kept until edited. */}
                      {!o.durationEdited && o.savedMinutes != null && o.savedMinutes % 60 !== 0 && <small className={NOTE}>Was {durationText(o.savedMinutes)}</small>}
                    </Field>
                    <Field id={`o-desc-${o.key}`} label="Short description" help="One line under the option name on the form." error={e("description")} className="col-span-2 col-start-2 row-span-2 row-start-1 max-md:col-span-1 max-md:col-start-1 max-md:row-span-1 max-md:row-auto">
                      <Textarea
                        id={`o-desc-${o.key}`}
                        rows={2}
                        value={o.description}
                        maxLength={OPTION_DESCRIPTION_MAX}
                        wrapperClassName="min-h-0 flex-1 max-md:flex-none"
                        onChange={(ev) => edit(o.key, { description: ev.target.value.replace(/\n/g, " ") })}
                        aria-invalid={e("description") ? true : undefined}
                        className={cn(AREA, "min-h-0 flex-1 resize-none max-md:min-h-20 max-md:flex-none")}
                      />
                    </Field>
                    {/* Owner 2026-12-26: the ribbon replaces the tiers (the stored tier is kept, not shown). */}
                    <RibbonRow
                      id={`o-ribbon-${o.key}`}
                      value={{ text: o.ribbon, color: o.ribbonColor, textColor: o.ribbonTextColor, font: o.ribbonFont }}
                      onChange={(v) => edit(o.key, { ...("text" in v ? { ribbon: v.text ?? null } : {}), ...("color" in v ? { ribbonColor: v.color ?? null } : {}), ...("textColor" in v ? { ribbonTextColor: v.textColor ?? null } : {}), ...("font" in v ? { ribbonFont: v.font ?? null } : {}) })}
                      error={e("ribbon")}
                      colorError={e("ribbonColor")}
                      textColorError={e("ribbonTextColor")}
                      fontError={e("ribbonFont")}
                      className="col-span-3 max-md:col-span-1"
                    />
                  </div>
                  <div>
                    <ScheduleBlock option={o} issues={issues} onChange={(c) => edit(o.key, c)} />
                  </div>
                  {/* People live in each option now (owner): how this option prices people, then its prices. */}
                  <div className="flex flex-col gap-4">
                    <PeopleBlock option={o} issues={issues} onChange={(c) => edit(o.key, c)} />
                  </div>
                  <BlockTitle icon={<IconTick className="size-4 text-muted-foreground" />} title="Included / Not included" />
                  <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
                    <Field label="Included in this option" help="Added to the product's Included list.">
                      <ListEditor label="Included in this option" items={o.included} onChange={(v) => edit(o.key, { included: v })} placeholder="Add, e.g. Lunch in a Berber house" icon={<IconTick className="size-4 text-emerald-600 dark:text-emerald-400" />} />
                    </Field>
                    <Field label="Not included in this option" help="Added to the product's Not included list.">
                      <ListEditor label="Not included in this option" items={o.notIncluded} onChange={(v) => edit(o.key, { notIncluded: v })} placeholder="Add, e.g. Private vehicle" icon={<IconCross className="size-4 text-destructive" />} />
                    </Field>
                  </div>
                  {e("lists") && <Err text={e("lists")!} />}
                  {/* batch-6 §1: which of the product's perks this option includes (new perks start off). */}
                  <div className="flex flex-col gap-5">
                    {/* Batch 19: Safety (booster / child seat) before the option's add-ons, the same look. */}
                    <SafetyBlock optionKey={o.key} rows={o.safety} issues={issues} onChange={(safety) => edit(o.key, { safety })} />
                    <OptionPerks extras={draft.extras} value={o.perkIds} onChange={(perkIds) => edit(o.key, { perkIds })} />
                  </div>
                  {/* Guide (design/option-capacity-guide-dropoff), pickup (design/pickup-zones), drop-off. */}
                  <div>
                    <GuidesBlock option={o} issues={issues} onChange={(guides) => edit(o.key, { guides })} />
                  </div>
                  <div>
                    <PickupBlock option={o} issues={issues} onChange={(pickup) => edit(o.key, { pickup })} />
                  </div>
                  <div>
                    <DropoffBlock option={o} issues={issues} onChange={(dropoff) => edit(o.key, { dropoff })} />
                  </div>
                  <div>
                    <ItineraryBlock option={o} productId={productId ?? null} issues={issues} onChange={(itinerary) => edit(o.key, { itinerary })} copy={<CopyItinerary option={o} options={draft.options} onCopy={(keys) => copyItinerary(o, keys)} />} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <Button type="button" variant="ghost" size="sm" className="self-start" disabled={draft.options.length >= OPTIONS_MAX} onClick={add}>
          <IconPlus />
          Add an option
        </Button>
      </div>
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </Card>
  );
}

/** Price per people type (the enabled ones): price, optional old price, and what the form shows. */

/**
 * The product's perks with a switch each: ON = this option includes it. A perk not saved yet can't be picked. The ON
 * ones come first, in this option's own order (`perkIds` is sent in that order): drag them by the handle, or ↑ ↓ on
 * it. A perk switched on goes to the end of that list.
 */
function OptionPerks({ extras, value, onChange }: { extras: ExtraRow[]; value: string[]; onChange: (ids: string[]) => void }) {
  const on = value.filter((id) => extras.some((x) => x.id === id));
  const { listRef, over, handle } = useRowDrag(on, (id, to) => onChange(moved(on, on.indexOf(id), to)));
  const rows = [...on.map((id) => extras.find((x) => x.id === id)!), ...extras.filter((x) => !x.id || !on.includes(x.id))];
  return (
    <div className="flex flex-col gap-2">
      <BlockTitle icon={<IconAddSquare className="size-4 text-muted-foreground" />} title="Experience add-ons" />
      {extras.length === 0 ? (
        <p className={NOTE}>No add-ons yet. Add them in Experience add-ons; then switch on the ones this option includes.</p>
      ) : (
        <>
          <p className={NOTE}>Only the add-ons switched on are offered with this option, in this order. Drag ⠿ to change it.</p>
          <ul ref={listRef} className="flex flex-col">
            {rows.map((x) => {
              const i = x.id ? on.indexOf(x.id) : -1;
              const name = perkName({ type: x.type, item: x.item, name: x.name });
              return (
                <li key={x.key} data-drag-row={i >= 0 ? "" : undefined} className={cn("flex min-h-9 items-center gap-1.5", i >= 0 && over?.key === x.id && "opacity-60", i >= 0 && over && over.to === i && over.key !== x.id && DROP_LINE)}>
                  {i >= 0 ? (
                    <Tip label="Drag to change the order. Keys: ↑ ↓">
                      <button type="button" aria-label={`Move ${name || "add-on"}, place ${i + 1} of ${on.length}. Up and down arrows move it in the list.`} {...handle(x.id!, i)} className={HANDLE_CLASS}>
                        <IconMenu aria-hidden className="size-3.5" />
                      </button>
                    </Tip>
                  ) : (
                    <span aria-hidden className="-ml-1 w-5 shrink-0 max-md:w-7" />
                  )}
                  <label className={cn("flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 text-sm", x.id ? "cursor-pointer hover:bg-muted/40" : "text-muted-foreground")} title={x.id ? undefined : "Save the product first: then it can be switched on here."}>
                    <Switch checked={i >= 0} disabled={!x.id} onCheckedChange={(c) => x.id && onChange(c ? [...on, x.id] : on.filter((id) => id !== x.id))} aria-label={`${name} in this option`} />
                    <span title={name || undefined} className={cn("min-w-0 flex-1 truncate", i < 0 && "text-muted-foreground")}>{name || "—"}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{perkPriceText({ pricing: x.pricing, price: x.price.trim() ? Number(x.price.replace(",", ".")) : 0 }, euro)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
