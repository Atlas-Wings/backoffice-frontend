"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import * as Isx from "iconsax-react";
import { Tip } from "@/components/app/tip";
import { Switch } from "@/components/ui/switch";
import { SAFETY_KINDS, SAFETY_MAX_QUANTITY, type SafetyKind } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconMenu } from "./icons";
import { BlockTitle, Err, MoneyBox, NOTE, NumberBox } from "./product-fields";
import type { SafetyRow } from "./product-model";

// Batch 19 (design/batch-19/safety-section-contract.md): the option's "Safety" items, before its Experience add-ons
// and in the same look. Each row: ⠿ handle (drag with the mouse or a finger, or ↑ ↓ on it) · icon · name · on/off ·
// price per unit (empty = 0 = free) · limit per booking (empty = up to 20). Saved as options[i].safety in this order.

const ICON: Record<SafetyKind, typeof Isx.ShieldTick> = { booster: Isx.ShieldTick, child_seat: Isx.SecurityUser };
const labelOf = (k: SafetyKind) => SAFETY_KINDS.find((x) => x.kind === k)?.label ?? k;

export function SafetyBlock({ optionKey, rows, issues, onChange }: { optionKey: string; rows: SafetyRow[]; issues: Record<string, string>; onChange: (rows: SafetyRow[]) => void }) {
  const listRef = useRef<HTMLUListElement>(null);
  const drag = useRef<{ kind: SafetyKind; pointerId: number; startY: number; active: boolean; mids: number[] } | null>(null);
  const [over, setOver] = useState<{ kind: SafetyKind; to: number } | null>(null);
  const set = (kind: SafetyKind, change: Partial<SafetyRow>) => onChange(rows.map((x) => (x.kind === kind ? { ...x, ...change } : x)));
  const moveTo = (kind: SafetyKind, to: number) => {
    const from = rows.findIndex((x) => x.kind === kind);
    const at = Math.max(0, Math.min(rows.length - 1, to));
    if (from < 0 || from === at) return;
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(at, 0, moved);
    onChange(next);
  };
  const onDown = (kind: SafetyKind) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !listRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const mids = [...listRef.current.children].map((li) => {
      const b = li.getBoundingClientRect();
      return (b.top + b.bottom) / 2;
    });
    drag.current = { kind, pointerId: e.pointerId, startY: e.clientY, active: false, mids };
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.active && Math.abs(e.clientY - d.startY) < 4) return;
    d.active = true;
    const from = rows.findIndex((x) => x.kind === d.kind);
    const k = d.mids.filter((m) => m < e.clientY).length;
    setOver({ kind: d.kind, to: k > from ? k - 1 : k });
  };
  const onUp = (kind: SafetyKind) => (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const v = over;
    drag.current = null;
    setOver(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d?.active && v) moveTo(kind, v.to);
  };
  const onKey = (kind: SafetyKind, i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape") {
      drag.current = null;
      setOver(null);
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    moveTo(kind, i + (e.key === "ArrowUp" ? -1 : 1));
  };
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
          const target = over && over.to === i && over.kind !== x.kind;
          return (
            <li key={x.kind} className={cn("flex flex-col gap-1 border-b border-dashed py-2 last:border-b-0", over?.kind === x.kind && "opacity-60", target && "shadow-[inset_0_calc(var(--aw-px)*2)_0_var(--primary)]")}>
              <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto_calc(var(--aw-px)*120)_calc(var(--aw-px)*96)] items-center gap-x-2.5 gap-y-2 @max-[30rem]:grid-cols-[auto_auto_minmax(0,1fr)_auto]">
                <Tip label="Drag to change the order. Keys: ↑ ↓">
                  <button
                    type="button"
                    aria-label={`Move ${label}, place ${i + 1} of ${rows.length}. Up and down arrows move it in the list.`}
                    onPointerDown={onDown(x.kind)}
                    onPointerMove={onMove}
                    onPointerUp={onUp(x.kind)}
                    onPointerCancel={() => {
                      drag.current = null;
                      setOver(null);
                    }}
                    onKeyDown={onKey(x.kind, i)}
                    className="-ml-1 grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-muted-foreground/60 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing max-md:h-10 max-md:w-7"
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
