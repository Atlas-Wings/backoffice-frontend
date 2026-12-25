"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import * as Isx from "iconsax-react";
import { Tip } from "@/components/app/tip";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PERK_CATALOG, PERK_NAME_MAX, perkName, type ExtraPricing, type ExtraType, type PerkTypeDef } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconMenu, IconPlus, IconTrash } from "./icons";
import { Card, Err, MoneyBox, NOTE, type SectionProps } from "./product-fields";
import { Segmented } from "./product-option-more";
import { newKey, type ExtraRow } from "./product-model";

// Experience add-ons (batch 12 §2; was "Perks (Optional)", design/perks): Type → Add-on (that type's list;
// Other = a name) → Pricing → Price → Required. Batch 12 §1: each row's Pricing, Price and Required are edited
// in place (type and name stay; the row keeps its id, so the options' perkIds stay). §3: Required = always
// added on the form, for Per person / Per group only (a small "Required" tag on the row).
// Owner: drag the ⠿ handle to set the order (mouse and touch; ↑ ↓ on the handle; Esc cancels). The saved order is
// the order on the booking form (the extras array is sent in this order).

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

/** A drag in progress: the row, the pointer, and where each row is (measured at the start). */
type Drag = { key: string; pointerId: number; startX: number; startY: number; active: boolean; geos: { key: string; top: number; bottom: number }[]; left: number; width: number };
type DragView = { key: string; x: number; y: number; lineY: number; to: number; left: number; width: number };

type NewPerk = { type: ExtraType; item: string | null; name: string; pricing: ExtraPricing; price: string; required: boolean };
const START: NewPerk = { type: "food_drinks", item: null, name: "", pricing: "perPerson", price: "", required: false };

/** "Required": a checkbox, off and locked for Included (already part of the trip). */
function RequiredBox({ checked, pricing, onChange, label }: { checked: boolean; pricing: ExtraPricing; onChange: (v: boolean) => void; label: string }) {
  const off = pricing === "included";
  return (
    <label className={cn("inline-flex min-h-8 items-center gap-2 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap max-md:min-h-11", off ? "cursor-default text-muted-foreground/60" : "cursor-pointer")} title={off ? "Included is already part of the trip." : "Always added on the form; the customer can't remove it."}>
      <input type="checkbox" checked={!off && checked} disabled={off} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="size-4 shrink-0 accent-primary" />
      Required
    </label>
  );
}
export function RequiredTag({ className }: { className?: string }) {
  return <span className={cn("inline-flex h-[calc(var(--aw-px)*18)] shrink-0 items-center rounded-[calc(var(--aw-px)*5)] bg-amber-500/14 px-1.5 text-[calc(var(--aw-px)*10.5)] font-semibold text-amber-800 dark:text-amber-300", className)}>Required</span>;
}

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
        ? "Choose an add-on."
        : dupe
          ? "Already in the list."
          : null;
  const priceBad = adding.pricing !== "included" && !(Number(adding.price.replace(",", ".")) >= 0 && adding.price.trim() !== "");
  const add = () => {
    setTried(true);
    if (problem || priceBad) return;
    const row: ExtraRow = { key: newKey(), id: null, type: adding.type, item: nameNeeded ? null : adding.item, name: nameNeeded ? adding.name.trim() : "", pricing: adding.pricing, price: adding.pricing === "included" ? "" : adding.price, required: adding.pricing !== "included" && adding.required };
    set("extras", (l) => [...l, row]);
    setAdding({ ...START, type: adding.type });
    setTried(false);
  };
  // ---------- the order: drag the handle (mouse, touch) or ↑ ↓ on it ----------
  const listRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [view, setView] = useState<DragView | null>(null);
  const stopDrag = useCallback(() => {
    drag.current = null;
    setView(null);
  }, []);
  useEffect(() => {
    if (!view) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && stopDrag();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, stopDrag]);
  const moveTo = (key: string, to: number) =>
    set("extras", (l) => {
      const from = l.findIndex((y) => y.key === key);
      const at = Math.max(0, Math.min(l.length - 1, to));
      if (from < 0 || from === at) return l;
      const next = [...l];
      const [moved] = next.splice(from, 1);
      next.splice(at, 0, moved);
      return next;
    });
  // A row is `display: contents` on desktop (its cells sit in the shared grid): measure its first cell then.
  const boxOf = (key: string) => {
    const el = document.getElementById(`ex-${key}`);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return b.height > 0 ? b : (el.firstElementChild?.getBoundingClientRect() ?? null);
  };
  const onDown = (key: string) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !listRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const g = listRef.current.getBoundingClientRect();
    drag.current = {
      key,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      left: g.left,
      width: g.width,
      geos: draft.extras.flatMap((y) => {
        const b = boxOf(y.key);
        return b ? [{ key: y.key, top: b.top, bottom: b.bottom }] : [];
      }),
    };
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || !d.geos.length) return;
    if (!d.active && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    d.active = true;
    // The gap the pointer is nearest to (0 = before the first row).
    const k = d.geos.filter((g) => (g.top + g.bottom) / 2 < e.clientY).length;
    const lineY = k === 0 ? d.geos[0].top : d.geos[k - 1].bottom;
    const from = d.geos.findIndex((g) => g.key === d.key);
    setView({ key: d.key, x: e.clientX, y: e.clientY, lineY, to: k > from ? k - 1 : k, left: d.left, width: d.width });
  };
  const onUp = (key: string) => (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const v = view;
    stopDrag();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d?.active && v) moveTo(key, v.to);
  };
  const onKey = (key: string, i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    moveTo(key, i + (e.key === "ArrowUp" ? -1 : 1));
  };
  const dragged = view ? draft.extras.find((y) => y.key === view.key) : undefined;

  /** Edit one row in place (Pricing, Price, Required); Included clears the price and Required. */
  const edit = (key: string, patch: Partial<Pick<ExtraRow, "pricing" | "price" | "required">>) =>
    set("extras", (l) => l.map((y) => (y.key === key ? { ...y, ...patch, ...(patch.pricing === "included" ? { price: "", required: false } : {}) } : y)));
  // Owner: Type · Add-on · Pricing · Price · Required · button on ONE row (desktop), the list rows in the same columns.
  // One grid for the header, the list and the add row (rows use `contents`), so the columns line up.
  const cell = "min-w-0 md:border-b md:border-dashed md:py-2";
  const head = "text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden";
  return (
    <Card id="extras" title="Experience add-ons" sub="Things that come with the trip or that the customer can add on the form, like lunch or a camel ride." bad={bad} error={issues["section:extras"]}>
      <div className={cn("flex flex-col gap-2", changed.has("extras") && "rounded-lg ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background")}>
        <div ref={listRef} className="flex flex-col gap-2 md:grid md:grid-cols-[calc(var(--aw-px)*150)_minmax(calc(var(--aw-px)*150),1fr)_max-content_calc(var(--aw-px)*112)_max-content_calc(var(--aw-px)*72)] md:items-center md:gap-x-3 md:gap-y-0">
          <span className={head}>Type</span>
          <span className={head}>Add-on</span>
          <span className={head}>Pricing</span>
          <span className={head}>Price</span>
          <span className={head} />
          <span className={head} />
          {draft.extras.map((x, i) => {
            const e = issues[`extra:${x.key}:name`] ?? issues[`extra:${x.key}:price`];
            const name = perkName({ type: x.type, item: x.item, name: x.name }, catalog);
            const typeLabel = catalog.find((t) => t.code === x.type)?.label ?? "";
            return (
              <div key={x.key} id={`ex-${x.key}`} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-dashed pb-3 md:contents", view?.key === x.key && "*:opacity-50")}>
                <span className={cn(cell, "flex min-w-0 items-center gap-2")}>
                  {/* The ⠿ handle (as on the option cards): drag it (mouse, touch), or ↑ ↓ when it has focus. */}
                  <Tip label="Drag to change the order. Keys: ↑ ↓">
                    <button
                      type="button"
                      aria-label={`Move ${name || "this add-on"}, place ${i + 1} of ${draft.extras.length}. Up and down arrows move it in the list.`}
                      onPointerDown={onDown(x.key)}
                      onPointerDownCapture={() => window.getSelection()?.removeAllRanges()}
                      onDragStart={(e) => e.preventDefault()}
                      onPointerMove={onMove}
                      onPointerUp={onUp(x.key)}
                      onPointerCancel={stopDrag}
                      onKeyDown={onKey(x.key, i)}
                      className="-ml-1 grid h-7 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-muted-foreground/60 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing max-md:h-10 max-md:w-7"
                    >
                      <IconMenu aria-hidden className="size-3.5" />
                    </button>
                  </Tip>
                  <TypeIcon type={x.type} className="size-7" />
                  <span className="truncate text-xs text-muted-foreground md:hidden">{typeLabel} ·</span>
                  <span className="truncate text-xs text-muted-foreground max-md:hidden" title={typeLabel}>
                    {typeLabel}
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium md:hidden">
                    <span className="truncate" title={name}>
                      {name || "—"}
                    </span>
                    {x.required && x.pricing !== "included" && <RequiredTag />}
                  </span>
                </span>
                <span className={cn(cell, "flex min-w-0 items-center gap-1.5 text-sm font-medium max-md:hidden md:h-[calc(var(--aw-px)*49)]")}>
                  <span className="truncate" title={name}>
                    {name || "—"}
                  </span>
                  {x.required && x.pricing !== "included" && <RequiredTag />}
                </span>
                <span className={cn(cell, "max-md:col-span-2 md:flex md:h-[calc(var(--aw-px)*49)] md:items-center")}>
                  <Segmented label={`${name || "Add-on"} pricing`} value={x.pricing} options={PRICINGS} onChange={(pricing) => edit(x.key, { pricing, ...(pricing !== "included" && !x.price.trim() ? { price: "0" } : {}) })} />
                </span>
                <span className={cn(cell, "md:flex md:h-[calc(var(--aw-px)*49)] md:items-center")}>
                  {x.pricing !== "included" ? (
                    <MoneyBox value={x.price} onChange={(price) => edit(x.key, { price })} placeholder="0" label={`${name || "Add-on"} price ${x.pricing === "perPerson" ? "per person" : "per group"}`} invalid={!!issues[`extra:${x.key}:price`]} className="w-full" />
                  ) : (
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 md:hidden">Included in the trip</span>
                  )}
                </span>
                <span className={cn(cell, "md:flex md:h-[calc(var(--aw-px)*49)] md:items-center")}>
                  <RequiredBox checked={x.required} pricing={x.pricing} onChange={(required) => edit(x.key, { required })} label={`${name || "Add-on"} required`} />
                </span>
                {/* Phones: the bin on the first line, next to the name. */}
                <span className={cn(cell, "flex justify-end max-md:col-start-2 max-md:row-start-1 md:h-[calc(var(--aw-px)*49)] md:items-center")}>
                  <Tip label={`Remove ${name || "this add-on"}`}>
                    <button type="button" aria-label={`Remove ${name || "this add-on"}`} onClick={() => set("extras", (l) => l.filter((y) => y.key !== x.key))} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-10">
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
              <OptionSelect value={adding.type} onChange={(v) => setAdding({ ...adding, type: v as ExtraType, item: null, name: "" })} options={TYPES} label="Add-on type" className="w-full" />
            </span>
            <span className="min-w-0 md:pt-2">
              {nameNeeded ? (
                <Input value={adding.name} maxLength={PERK_NAME_MAX + 10} placeholder="e.g. Henna tattoo" aria-label="Add-on name" onChange={(ev) => setAdding({ ...adding, name: ev.target.value })} aria-invalid={tried && problem ? true : undefined} />
              ) : (
                <OptionSelect
                  value={adding.item ?? ""}
                  onChange={(v) => setAdding({ ...adding, item: v || null })}
                  options={[{ value: "", label: "Choose an add-on" }, ...items.map((i) => ({ value: i.code, label: used.has(`${adding.type}:${i.code}`) ? `${i.label} (added)` : i.label }))]}
                  label="Add-on"
                  className="w-full"
                />
              )}
            </span>
            <span className="col-span-2 min-w-0 md:col-span-1 md:pt-2">
              <Segmented label="Pricing" value={adding.pricing} options={PRICINGS} onChange={(pricing) => setAdding({ ...adding, pricing, ...(pricing === "included" ? { required: false } : {}) })} />
            </span>
            <span className="min-w-0 md:pt-2">
              {adding.pricing !== "included" && <MoneyBox value={adding.price} onChange={(price) => setAdding({ ...adding, price })} placeholder="0" label={`Add-on price ${adding.pricing === "perPerson" ? "per person" : "per group"}`} invalid={tried && priceBad} className="w-full" />}
            </span>
            <span className="min-w-0 md:pt-2">
              <RequiredBox checked={adding.required} pricing={adding.pricing} onChange={(required) => setAdding({ ...adding, required })} label="New add-on required" />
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
        <p className={NOTE}>Drag ⠿ to set the order the booking form shows. Included = part of the trip, shown as “Included” on the form. Per person or per group = the customer can add it; the total includes it. Required = always added; the customer can&apos;t remove it.</p>
      </div>
      {view &&
        dragged &&
        createPortal(
          <>
            <span aria-hidden className="pointer-events-none fixed z-50 h-[calc(var(--aw-px)*3)] rounded-full bg-primary" style={{ top: view.lineY - 1.5, left: view.left, width: view.width }} />
            <span
              aria-hidden
              className="pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-2 rounded-[calc(var(--radius)*0.9)] border bg-card px-3 py-1.5 text-[calc(var(--aw-px)*12.5)] font-semibold shadow-[0_calc(var(--aw-px)*14)_calc(var(--aw-px)*28)_calc(var(--aw-px)*-10)_rgb(0_0_0/0.45)] ring-4 ring-ring/40"
              style={{ top: view.y, left: Math.min(view.x + 14, window.innerWidth - 220) }}
            >
              <IconMenu aria-hidden className="size-3.5" />
              {perkName({ type: dragged.type, item: dragged.item, name: dragged.name }, catalog) || "Add-on"}
              <span className="rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 py-px text-[calc(var(--aw-px)*10.5)] font-medium text-muted-foreground">Place {view.to + 1}</span>
            </span>
          </>,
          document.body
        )}
    </Card>
  );
}
