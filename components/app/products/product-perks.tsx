"use client";

import { useState } from "react";
import * as Isx from "iconsax-react";
import { Tip } from "@/components/app/tip";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PERK_CATALOG, PERK_NAME_MAX, euro, perkName, perkPriceText, type ExtraPricing, type ExtraType, type PerkTypeDef } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconPlus, IconTrash } from "./icons";
import { Card, Err, MoneyBox, NOTE, type SectionProps } from "./product-fields";
import { Segmented } from "./product-option-more";
import { newKey, type ExtraRow } from "./product-model";

// Perks (Optional), design/perks: Type → Perk (that type's list; Other = a name) → Pricing → Price.
// The rows show: type icon · perk name · "Included" or "€12 per person".

const TYPE_ICON: Record<ExtraType, typeof Isx.Coffee> = {
  food_drinks: Isx.Coffee,
  accommodation: Isx.Building,
  transport: Isx.Car,
  experience: Isx.MagicStar,
  fees: Isx.Ticket,
  other: Isx.AddSquare,
};
const PRICINGS: { value: ExtraPricing; label: string }[] = [
  { value: "included", label: "Included" },
  { value: "perPerson", label: "Per person" },
  { value: "perGroup", label: "Per group" },
];

function TypeIcon({ type, className }: { type: ExtraType; className?: string }) {
  const I = TYPE_ICON[type] ?? Isx.AddSquare;
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground", className)}>
      <I size={16} variant="Bulk" color="currentColor" />
    </span>
  );
}

type NewPerk = { type: ExtraType; item: string | null; name: string; pricing: ExtraPricing; price: string };
const START: NewPerk = { type: "food_drinks", item: null, name: "", pricing: "perPerson", price: "" };

export function PerksSection({ draft, set, issues, changed, bad, catalog: fromApi }: SectionProps & { bad: number; /** GET /products/options `perkTypes` (V45); the built-in list only as a fallback. */ catalog?: PerkTypeDef[] }) {
  const catalog = fromApi?.length ? fromApi : PERK_CATALOG;
  const TYPES = catalog.map((t) => ({ value: t.code, label: t.label }));
  const [adding, setAdding] = useState<NewPerk>(START);
  const [tried, setTried] = useState(false);
  const used = new Set(draft.extras.map((x) => (x.type === "other" ? `other:${x.name.trim().toLowerCase()}` : `${x.type}:${x.item}`)));
  const items = catalog.find((t) => t.code === adding.type)?.items ?? [];
  const nameNeeded = adding.type === "other";
  const dupe = used.has(nameNeeded ? `other:${adding.name.trim().toLowerCase()}` : `${adding.type}:${adding.item}`);
  const problem = nameNeeded
      ? !adding.name.trim()
        ? "Enter a name."
        : adding.name.trim().length > PERK_NAME_MAX
          ? `Use ${PERK_NAME_MAX} characters or fewer.`
          : dupe
            ? "Already in the list."
            : null
      : !adding.item
        ? "Choose a perk."
        : dupe
          ? "Already in the list."
          : null;
  const priceBad = adding.pricing !== "included" && !(Number(adding.price.replace(",", ".")) >= 0 && adding.price.trim() !== "");
  const add = () => {
    setTried(true);
    if (problem || priceBad) return;
    const row: ExtraRow = { key: newKey(), id: null, type: adding.type, item: nameNeeded ? null : adding.item, name: nameNeeded ? adding.name.trim() : "", pricing: adding.pricing, price: adding.pricing === "included" ? "" : adding.price };
    set("extras", (l) => [...l, row]);
    setAdding({ ...START, type: adding.type });
    setTried(false);
  };
  // Owner: Type · Perk · Pricing · Price · button on ONE row (desktop), the list rows in the same columns.
  // One grid for the header, the list and the add row (rows use `contents`), so the columns line up.
  const cell = "min-w-0 md:border-b md:border-dashed md:py-2";
  const head = "text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden";
  return (
    <Card id="extras" title="Perks (Optional)" sub="Things that come with the trip or that the customer can add on the form, like lunch or a camel ride." bad={bad} error={issues["section:extras"]}>
      <div className={cn("flex flex-col gap-2", changed.has("extras") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div className="flex flex-col gap-2 md:grid md:grid-cols-[calc(var(--aw-px)*160)_calc(var(--aw-px)*192)_max-content_calc(var(--aw-px)*112)_minmax(0,1fr)] md:items-center md:gap-x-3 md:gap-y-0">
          <span className={head}>Type</span>
          <span className={head}>Perk</span>
          <span className={head}>Pricing</span>
          <span className={head}>Price</span>
          <span className={head} />
          {draft.extras.map((x) => {
            const e = issues[`extra:${x.key}:name`] ?? issues[`extra:${x.key}:price`];
            const name = perkName({ type: x.type, item: x.item, name: x.name }, catalog);
            const typeLabel = catalog.find((t) => t.code === x.type)?.label ?? "";
            return (
              <div key={x.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-dashed pb-2 md:contents">
                <span className={cn(cell, "flex items-center gap-2")}>
                  <TypeIcon type={x.type} className="size-7" />
                  <span className="truncate text-xs text-muted-foreground" title={typeLabel}>
                    {typeLabel}
                  </span>
                </span>
                <span className={cn(cell, "truncate text-sm font-medium max-md:col-span-2 md:flex md:h-[calc(var(--aw-px)*44)] md:items-center")} title={name}>
                  {name || "—"}
                </span>
                <span className={cn(cell, "text-xs md:flex md:h-[calc(var(--aw-px)*44)] md:items-center", x.pricing === "included" ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
                  {PRICINGS.find((q) => q.value === x.pricing)?.label}
                </span>
                <span className={cn(cell, "text-sm tabular-nums md:flex md:h-[calc(var(--aw-px)*44)] md:items-center")}>{x.pricing === "included" ? "" : perkPriceText({ pricing: x.pricing, price: x.price.trim() ? Number(x.price.replace(",", ".")) : 0 }, euro).replace(/ per (person|group)$/, "")}</span>
                <span className={cn(cell, "flex justify-end md:h-[calc(var(--aw-px)*44)] md:items-center")}>
                  <Tip label={`Remove ${name || "this perk"}`}>
                    <button type="button" aria-label={`Remove ${name || "this perk"}`} onClick={() => set("extras", (l) => l.filter((y) => y.key !== x.key))} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-10">
                      <IconTrash className="size-4" />
                    </button>
                  </Tip>
                </span>
                {e && (
                  <span className="col-span-full">
                    <Err text={e} />
                  </span>
                )}
              </div>
            );
          })}

          {/* The add row: always there, same columns. Price is hidden for Included (its cell stays, the row keeps its layout). */}
          <div className="grid grid-cols-2 items-center gap-2 pt-1 md:contents">
            <span className="min-w-0 md:pt-2">
              <OptionSelect value={adding.type} onChange={(v) => setAdding({ ...adding, type: v as ExtraType, item: null, name: "" })} options={TYPES} label="Perk type" className="w-full" />
            </span>
            <span className="min-w-0 md:pt-2">
              {nameNeeded ? (
                <Input value={adding.name} maxLength={PERK_NAME_MAX + 10} placeholder="e.g. Henna tattoo" aria-label="Perk name" onChange={(ev) => setAdding({ ...adding, name: ev.target.value })} aria-invalid={tried && problem ? true : undefined} />
              ) : (
                <OptionSelect
                  value={adding.item ?? ""}
                  onChange={(v) => setAdding({ ...adding, item: v || null })}
                  options={[{ value: "", label: "Choose a perk" }, ...items.map((i) => ({ value: i.code, label: used.has(`${adding.type}:${i.code}`) ? `${i.label} (added)` : i.label }))]}
                  label="Perk"
                  className="w-full"
                />
              )}
            </span>
            <span className="col-span-2 min-w-0 md:col-span-1 md:pt-2">
              <Segmented label="Pricing" value={adding.pricing} options={PRICINGS} onChange={(pricing) => setAdding({ ...adding, pricing })} />
            </span>
            <span className="min-w-0 md:pt-2">
              {adding.pricing !== "included" && <MoneyBox value={adding.price} onChange={(price) => setAdding({ ...adding, price })} placeholder="0" label={`Perk price ${adding.pricing === "perPerson" ? "per person" : "per group"}`} invalid={tried && priceBad} className="w-full" />}
            </span>
            <span className="flex justify-end md:pt-2">
              <Button type="button" variant="outline" onClick={add} className="max-md:h-11 max-md:w-full">
                <IconPlus />
                Add
              </Button>
            </span>
          </div>
        </div>
        {tried && (problem || priceBad) && <Err text={problem ?? "Enter a price (0 or more)."} />}
        <p className={NOTE}>Included = part of the trip, shown as “Included” on the form. Per person or per group = the customer can add it; the total includes it.</p>
      </div>
    </Card>
  );
}
