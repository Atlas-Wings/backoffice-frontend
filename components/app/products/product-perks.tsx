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
  const [adding, setAdding] = useState<NewPerk | null>(null);
  const [tried, setTried] = useState(false);
  const used = new Set(draft.extras.map((x) => (x.type === "other" ? `other:${x.name.trim().toLowerCase()}` : `${x.type}:${x.item}`)));
  const items = adding ? (catalog.find((t) => t.code === adding.type)?.items ?? []) : [];
  const nameNeeded = adding?.type === "other";
  const dupe = adding && used.has(nameNeeded ? `other:${adding.name.trim().toLowerCase()}` : `${adding.type}:${adding.item}`);
  const problem = !adding
    ? null
    : nameNeeded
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
  const priceBad = !!adding && adding.pricing !== "included" && !(Number(adding.price.replace(",", ".")) >= 0 && adding.price.trim() !== "");
  const add = () => {
    setTried(true);
    if (!adding || problem || priceBad) return;
    const row: ExtraRow = { key: newKey(), id: null, type: adding.type, item: nameNeeded ? null : adding.item, name: nameNeeded ? adding.name.trim() : "", pricing: adding.pricing, price: adding.pricing === "included" ? "" : adding.price };
    set("extras", (l) => [...l, row]);
    setAdding(null);
    setTried(false);
  };
  return (
    <Card id="extras" title="Perks (Optional)" sub="Things that come with the trip or that the customer can add on the form, like lunch or a camel ride." bad={bad} error={issues["section:extras"]}>
      <div className={cn("flex flex-col gap-2", changed.has("extras") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        {draft.extras.length > 0 && (
          <ul className="flex flex-col divide-y rounded-[calc(var(--radius)*1.1)] border">
            {draft.extras.map((x) => {
              const e = issues[`extra:${x.key}:name`] ?? issues[`extra:${x.key}:price`];
              const name = perkName({ type: x.type, item: x.item, name: x.name }, catalog);
              return (
                <li key={x.key} className="flex flex-col gap-1 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <TypeIcon type={x.type} />
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="truncate text-sm font-medium" title={name}>
                        {name || "—"}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">{catalog.find((t) => t.code === x.type)?.label}</span>
                    </span>
                    <span className={cn("shrink-0 text-sm tabular-nums", x.pricing === "included" ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-foreground")}>
                      {perkPriceText({ pricing: x.pricing, price: x.price.trim() ? Number(x.price.replace(",", ".")) : 0 }, euro)}
                    </span>
                    <Tip label={`Remove ${name || "this perk"}`}>
                      <button type="button" aria-label={`Remove ${name || "this perk"}`} onClick={() => set("extras", (l) => l.filter((y) => y.key !== x.key))} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-10">
                        <IconTrash className="size-4" />
                      </button>
                    </Tip>
                  </div>
                  {e && <Err text={e} />}
                </li>
              );
            })}
          </ul>
        )}

        {adding ? (
          // The add row (owner): Type → Perk → Pricing → Price (hidden when Included).
          <div className="flex flex-col gap-3 rounded-[calc(var(--radius)*1.1)] border border-dashed p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3 max-md:grid-cols-1">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-[calc(var(--aw-px)*12.5)] font-medium">Type</span>
                <OptionSelect value={adding.type} onChange={(v) => setAdding({ ...adding, type: v as ExtraType, item: null, name: "" })} options={TYPES} label="Perk type" className="w-full" />
              </label>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-[calc(var(--aw-px)*12.5)] font-medium">Perk</span>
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
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <span className="flex flex-col gap-1.5">
                <span className="text-[calc(var(--aw-px)*12.5)] font-medium">Pricing</span>
                <Segmented label="Pricing" value={adding.pricing} options={PRICINGS} onChange={(pricing) => setAdding({ ...adding, pricing })} />
              </span>
              {adding.pricing !== "included" && (
                <span className="flex flex-col gap-1.5">
                  <span className="text-[calc(var(--aw-px)*12.5)] font-medium">Price {adding.pricing === "perPerson" ? "per person" : "per group"}</span>
                  <MoneyBox value={adding.price} onChange={(price) => setAdding({ ...adding, price })} placeholder="0" label="Perk price" invalid={tried && priceBad} className="w-[calc(var(--aw-px)*140)]" />
                </span>
              )}
              <span className="ml-auto flex gap-2 max-md:ml-0 max-md:w-full">
                <Button type="button" variant="ghost" onClick={() => { setAdding(null); setTried(false); }} className="max-md:flex-1">
                  Cancel
                </Button>
                <Button type="button" onClick={add} className="max-md:flex-1">
                  Add the perk
                </Button>
              </span>
            </div>
            {tried && (problem || priceBad) && <Err text={problem ?? "Enter a price (0 or more)."} />}
            <p className={NOTE}>Included = part of the trip, shown as “Included” on the form. Per person or per group = the customer can add it; the total includes it.</p>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(START)} className="inline-flex h-9 items-center gap-1.5 self-start rounded-md border border-dashed px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground max-md:h-11 max-md:w-full max-md:justify-center">
            <IconPlus className="size-4" />
            Add a perk
          </button>
        )}
      </div>
    </Card>
  );
}
