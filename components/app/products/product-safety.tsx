"use client";

import * as Isx from "iconsax-react";
import { Tip } from "@/components/app/tip";
import { Switch } from "@/components/ui/switch";
import { SAFETY_KINDS, SAFETY_MAX_QUANTITY, type SafetyKind } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconMenu } from "./icons";
import { BlockTitle, Err, MoneyBox, NOTE, NumberBox } from "./product-fields";
import type { SafetyRow } from "./product-model";
import { DROP_LINE, HANDLE_CLASS, moved, useRowDrag } from "./row-drag";

// Batch 19 (design/batch-19/safety-section-contract.md): the option's "Safety" items, before its Experience add-ons
// and in the same look. Each row: ⠿ handle (drag with the mouse or a finger, or ↑ ↓ on it) · icon · name · on/off ·
// price per unit (empty = 0 = free) · limit per booking (empty = up to 20). Saved as options[i].safety in this order.

const ICON: Record<SafetyKind, typeof Isx.ShieldTick> = { booster: Isx.ShieldTick, child_seat: Isx.SecurityUser };
const labelOf = (k: SafetyKind) => SAFETY_KINDS.find((x) => x.kind === k)?.label ?? k;

export function SafetyBlock({ optionKey, rows, issues, onChange }: { optionKey: string; rows: SafetyRow[]; issues: Record<string, string>; onChange: (rows: SafetyRow[]) => void }) {
  const set = (kind: SafetyKind, change: Partial<SafetyRow>) => onChange(rows.map((x) => (x.kind === kind ? { ...x, ...change } : x)));
  const kinds = rows.map((x) => x.kind);
  const { listRef, over, handle } = useRowDrag(kinds, (kind, to) => onChange(moved(rows, kinds.indexOf(kind), to)));
  return (
    <div className="flex flex-col gap-2">
      <BlockTitle icon={<Isx.Shield size={16} variant="Bulk" color="currentColor" className="text-muted-foreground" />} title="Safety" />
      <p className={NOTE}>Switched on = offered with this option, in this order, before the add-ons. Price per unit (empty or 0 = free); limit per booking (empty = up to {SAFETY_MAX_QUANTITY}).</p>
      <ul ref={listRef} className="@container flex flex-col">
        {rows.map((x, i) => {
          const Icon = ICON[x.kind];
          const label = labelOf(x.kind);
          const ep = issues[`opt:${optionKey}:safety:${x.kind}:price`];
          const em = issues[`opt:${optionKey}:safety:${x.kind}:max`];
          const target = over && over.to === i && over.key !== x.kind;
          return (
            <li key={x.kind} data-drag-row className={cn("flex flex-col gap-1 border-b border-dashed py-2 last:border-b-0", over?.key === x.kind && "opacity-60", target && DROP_LINE)}>
              <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto_calc(var(--aw-px)*120)_calc(var(--aw-px)*96)] items-center gap-x-2.5 gap-y-2 @max-[30rem]:grid-cols-[auto_auto_minmax(0,1fr)_auto]">
                <Tip label="Drag to change the order. Keys: ↑ ↓">
                  <button
                    type="button"
                    aria-label={`Move ${label}, place ${i + 1} of ${rows.length}. Up and down arrows move it in the list.`}
                    {...handle(x.kind, i)}
                    className={HANDLE_CLASS}
                  >
                    <IconMenu aria-hidden className="size-3.5" />
                  </button>
                </Tip>
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Icon size={16} variant="Bulk" color="currentColor" />
                </span>
                <span className={cn("min-w-0 truncate text-sm font-medium", !x.active && "text-muted-foreground")}>{label}</span>
                <Switch checked={x.active} onCheckedChange={(on) => set(x.kind, { active: on })} aria-label={`Offer ${label} with this option`} />
                <span className="min-w-0 @max-[30rem]:col-span-2 @max-[30rem]:col-start-3">
                  <MoneyBox value={x.price} onChange={(price) => set(x.kind, { price })} placeholder="Free" label={`${label} price per unit`} invalid={Boolean(ep)} disabled={!x.active} />
                </span>
                <span className="min-w-0 @max-[30rem]:col-span-2 @max-[30rem]:col-start-3">
                  <NumberBox value={x.max} onChange={(max) => set(x.kind, { max: max.replace(/\D/g, "").slice(0, 2) })} label={`${label} limit per booking`} placeholder={String(SAFETY_MAX_QUANTITY)} unit="max" invalid={Boolean(em)} disabled={!x.active} />
                </span>
              </div>
              {(ep || em) && (
                <span className="pl-[calc(var(--aw-px)*70)]">
                  <Err text={(ep ?? em)!} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {issues[`opt:${optionKey}:safety`] && <Err text={issues[`opt:${optionKey}:safety`]} />}
    </div>
  );
}
