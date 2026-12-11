"use client";

import { useState } from "react";
import { IconDanger } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DURATION_DAYS_MAX, OPTIONS_MAX, durationText, euro, type PeopleTypeDef } from "@/lib/products";
import { PriceTag } from "./parts";
import { cn } from "@/lib/utils";
import { IconChevronDown } from "@/components/app/icons";
import { IconCopy, IconCross, IconMenu, IconMore, IconPlus, IconTick, IconTrash } from "./icons";
import { PickupBlock, pickupLine } from "./product-pickup";
import { CapacityBlock, DropoffBlock, GuideBlock, capacityLine, guideLine } from "./product-option-more";
import { AREA, Card, Err, Field, ListEditor, MoneyBox, NOTE, NumberBox, TimeChips, useReorder, type SectionProps } from "./product-fields";
import { enabledTypes, newKey, newOption, num, optionMinutes, optionProblems, type OptionRow, type PriceCell, type TextItem } from "./product-model";

const copyItems = (l: TextItem[]) => l.map((i) => ({ key: newKey(), text: i.text }));

/** "8 h · 08:00, 09:30 · from €20" (the closed card's line). */
function optionLine(o: OptionRow, adult: string | undefined) {
  const prices = Object.entries(o.prices)
    .map(([, c]) => num(c.price))
    .filter((n) => n >= 0);
  const from = adult && num(o.prices[adult]?.price ?? "") >= 0 ? num(o.prices[adult].price) : prices.length ? Math.min(...prices) : null;
  return [durationText(optionMinutes(o)), o.startTimes.join(", ") || null, from != null ? `from ${euro(from)}` : null, capacityLine(o), guideLine(o.guide), pickupLine(o.pickup)].filter(Boolean).join(" · ") || "Not set yet";
}

/**
 * Options and prices (v2 §1–2): one or more options, each a card that opens and
 * closes. Name, short description, duration, start times, the price per people type
 * (+ optional old price, with the live "The form shows" preview), and the option's own
 * Included / Not included lists. Drag the handle to reorder; ⋯ Duplicate, Delete.
 */
export function OptionsSection({ draft, set, issues, changed, bad, defs }: SectionProps & { bad: number; defs: PeopleTypeDef[] }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(draft.options.slice(0, 1).map((o) => o.key)));
  const toggle = (key: string, to?: boolean) => setOpen((s) => {
    const n = new Set(s);
    if (to ?? !n.has(key)) n.add(key);
    else n.delete(key);
    return n;
  });
  const order = useReorder(draft.options, (next) => set("options", next));
  const types = enabledTypes(draft, defs);
  const adult = types.find((t) => t.code === "adult")?.code ?? types[0]?.code;
  const edit = (key: string, change: Partial<OptionRow>) => set("options", (l) => l.map((o) => (o.key === key ? { ...o, ...change } : o)));
  const add = () => {
    const o = newOption();
    set("options", (l) => [...l, o]);
    toggle(o.key, true);
  };
  const duplicate = (o: OptionRow) => {
    const copy: OptionRow = { ...o, key: newKey(), id: null, name: `${o.name} (copy)`.slice(0, 80), included: copyItems(o.included), notIncluded: copyItems(o.notIncluded), prices: JSON.parse(JSON.stringify(o.prices)) };
    set("options", (l) => {
      const i = l.findIndex((x) => x.key === o.key);
      return [...l.slice(0, i + 1), copy, ...l.slice(i + 1)];
    });
    toggle(copy.key, true);
  };
  // Any option with a problem opens, so its red fields show.
  const openNow = new Set([...open, ...draft.options.filter((o) => optionProblems(issues, o.key)).map((o) => o.key)]);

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
          return (
            <div key={o.key} className={cn("rounded-[calc(var(--radius)*1.1)] border bg-card", isOpen && "shadow-sm", nBad && "border-destructive/50", order.over === i && "ring-3 ring-primary/40")}>
              {/* The head: drag handle, number, name + line, ⋯, open / close. */}
              <div {...order.handlers(i)} className="flex min-h-14 items-center gap-2.5 py-2 pr-2 pl-3">
                <IconMenu aria-hidden className="size-3.5 shrink-0 cursor-grab text-muted-foreground/60" />
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-[calc(var(--aw-px)*12)] font-semibold tabular-nums">{i + 1}</span>
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(o.key)} className="flex min-w-0 flex-1 flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="truncate text-[calc(var(--aw-px)*13.5)] font-semibold" title={o.name}>
                    {o.name.trim() || <span className="font-normal text-muted-foreground">New option</span>}
                  </span>
                  <span className="truncate text-[calc(var(--aw-px)*12)] text-muted-foreground">{optionLine(o, adult)}</span>
                </button>
                {nBad > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[calc(var(--aw-px)*11.5)] font-medium text-destructive">
                    <IconDanger className="size-3.5" />
                    {nBad} to fix
                  </span>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label={`Actions for option ${i + 1}`} className="grid size-8 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11">
                    <IconMore className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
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
                <div className="flex flex-col gap-4 border-t px-4 pt-4 pb-4 max-md:px-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*240)] gap-3 max-md:grid-cols-1">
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
                    <Field label="Duration" help={`Shown on the form, e.g. “8 h” or “2 days 3 h”. ${DURATION_DAYS_MAX} days at most.`} error={e("duration")}>
                      <span className="grid grid-cols-2 gap-1.5">
                        <NumberBox value={o.days} unit="days" label="Duration days" placeholder="0" onChange={(v) => edit(o.key, { days: v.replace(/\D/g, "").slice(0, 2), durationEdited: true })} invalid={Boolean(e("duration"))} />
                        <NumberBox value={o.hours} unit="h" label="Duration hours" placeholder="0" onChange={(v) => edit(o.key, { hours: v.replace(/\D/g, "").slice(0, 2), durationEdited: true })} invalid={Boolean(e("duration"))} />
                      </span>
                      {/* An older duration that isn't whole hours: the boxes show it rounded; it is kept until edited. */}
                      {!o.durationEdited && o.savedMinutes != null && o.savedMinutes % 60 !== 0 && <small className={NOTE}>Was {durationText(o.savedMinutes)}</small>}
                    </Field>
                  </div>
                  <Field id={`o-desc-${o.key}`} label="Short description" help="One line under the option name on the form." error={e("description")}>
                    <textarea
                      id={`o-desc-${o.key}`}
                      rows={2}
                      value={o.description}
                      maxLength={200}
                      onChange={(ev) => edit(o.key, { description: ev.target.value.replace(/\n/g, " ") })}
                      aria-invalid={e("description") ? true : undefined}
                      className={cn(AREA, "resize-none")}
                    />
                  </Field>
                  <Field label="Start times" help="The customer chooses one of these times." error={e("times")}>
                    <TimeChips value={o.startTimes} onChange={(startTimes) => edit(o.key, { startTimes })} />
                  </Field>
                  <PriceTable option={o} types={types} issues={issues} onChange={(prices) => edit(o.key, { prices })} />
                  <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
                    <Field label="Included in this option" help="Added to the product's Included list.">
                      <ListEditor label="Included in this option" items={o.included} onChange={(v) => edit(o.key, { included: v })} placeholder="Add, e.g. Lunch in a Berber house" icon={<IconTick className="size-4 text-emerald-600 dark:text-emerald-400" />} />
                    </Field>
                    <Field label="Not included in this option" help="Added to the product's Not included list.">
                      <ListEditor label="Not included in this option" items={o.notIncluded} onChange={(v) => edit(o.key, { notIncluded: v })} placeholder="Add, e.g. Private vehicle" icon={<IconCross className="size-4 text-destructive" />} />
                    </Field>
                  </div>
                  {e("lists") && <Err text={e("lists")!} />}
                  {/* Capacity, guide (design/option-capacity-guide-dropoff), pickup (design/pickup-zones), drop-off. */}
                  <div className="border-t border-dashed pt-4">
                    <CapacityBlock option={o} issues={issues} onChange={(c) => edit(o.key, c)} />
                  </div>
                  <div className="border-t border-dashed pt-4">
                    <GuideBlock option={o} issues={issues} onChange={(guide) => edit(o.key, { guide })} />
                  </div>
                  <div className="border-t border-dashed pt-4">
                    <PickupBlock option={o} issues={issues} onChange={(pickup) => edit(o.key, { pickup })} />
                  </div>
                  <div className="border-t border-dashed pt-4">
                    <DropoffBlock option={o} issues={issues} onChange={(dropoff) => edit(o.key, { dropoff })} />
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
    </Card>
  );
}

/** Price per people type (the enabled ones): price, optional old price, and what the form shows. */
function PriceTable({ option, types, issues, onChange }: { option: OptionRow; types: PeopleTypeDef[]; issues: Record<string, string>; onChange: (prices: Record<string, PriceCell>) => void }) {
  const cell = (code: string) => option.prices[code] ?? { price: "", old: "" };
  const setCell = (code: string, change: Partial<PriceCell>) => onChange({ ...option.prices, [code]: { ...cell(code), ...change } });
  // Owner: no box; small price boxes, as wide as the age boxes (People types: 120px).
  const GRID = "grid grid-cols-[calc(var(--aw-px)*110)_calc(var(--aw-px)*120)_calc(var(--aw-px)*120)_minmax(0,1fr)] items-start gap-x-3 gap-y-2 max-md:grid-cols-2";
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[calc(var(--aw-px)*13)] font-medium">Price per people type</span>
      {types.length === 0 ? (
        <p className={NOTE}>Turn on a people type first (People types).</p>
      ) : (
        <div className="flex flex-col gap-2 max-md:gap-3">
          <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden")}>
            <span>People type</span>
            <span>Price</span>
            <span>
              Old price <span className="text-muted-foreground/70">Optional</span>
            </span>
            <span>The form shows</span>
          </div>
          {types.map((t) => {
            const c = cell(t.code);
            const ep = issues[`opt:${option.key}:price:${t.code}`];
            const eo = issues[`opt:${option.key}:old:${t.code}`];
            const price = num(c.price);
            const old = c.old.trim() ? num(c.old) : null;
            return (
              <div key={t.code} className={GRID}>
                <span className="flex h-8 items-center text-[calc(var(--aw-px)*13)] font-semibold max-md:col-span-2 max-md:h-auto">{t.label}</span>
                <span className="flex flex-col gap-1">
                  <small className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground md:hidden">Price</small>
                  <MoneyBox value={c.price} onChange={(v) => setCell(t.code, { price: v })} label={`${t.label} price`} placeholder="0" invalid={Boolean(ep)} />
                  {ep && <Err text={ep} />}
                </span>
                <span className="flex flex-col gap-1">
                  <small className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground md:hidden">Old price (optional)</small>
                  <MoneyBox value={c.old} onChange={(v) => setCell(t.code, { old: v })} label={`${t.label} old price`} placeholder="—" invalid={Boolean(eo)} />
                  {eo && <Err text={eo} />}
                </span>
                <span className="flex h-8 items-center gap-2 text-[calc(var(--aw-px)*13)] max-md:col-span-2">
                  <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground md:hidden">The form shows:</span>
                  <PriceTag price={price >= 0 ? price : null} old={old} />
                </span>
              </div>
            );
          })}
        </div>
      )}
      <p className={NOTE}>The discount is computed from the old price. Empty old price = no discount. 0 = Free.</p>
    </div>
  );
}
