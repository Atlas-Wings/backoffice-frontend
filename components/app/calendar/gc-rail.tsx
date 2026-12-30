"use client";

import type { ReactNode } from "react";
import { ProductCombobox } from "@/components/app/product-combobox";
import { Bone } from "@/components/app/data-table/parts";
import { IconChevronDown } from "@/components/app/icons";
import { STATUS } from "@/components/app/bookings/parts";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BOOKING_STATUSES, type BookingLists, type BookingStatus } from "@/lib/bookings";
import { DEFAULT_STATUSES, rangeText, scopeLabel, type CalRule } from "@/lib/calendar";
import { BrandLogo } from "@/components/app/config/brand-logo";
import { cn } from "@/lib/utils";
import { Counts, FullTag, LINE, RaiseTag, StopTag } from "./gc-kit";

// ---------------- filters ----------------

export type Filters = { categoryId: string; brandId: string; productId: string; assignedTo: string; statuses: BookingStatus[] };
export const START: Filters = { categoryId: "", brandId: "", productId: "", assignedTo: "", statuses: DEFAULT_STATUSES };
const sameStatuses = (a: BookingStatus[], b: BookingStatus[]) => a.length === b.length && a.every((s) => b.includes(s));
export const filterCount = (f: Filters) => [f.categoryId, f.brandId, f.productId, f.assignedTo].filter(Boolean).length + (sameStatuses(f.statuses, DEFAULT_STATUSES) ? 0 : 1);

export function statusText(list: BookingStatus[]) {
  if (!list.length) return "No status";
  if (list.length === BOOKING_STATUSES.length) return "Every status";
  return BOOKING_STATUSES.filter((s) => list.includes(s))
    .map((s) => STATUS[s].label)
    .join(", ");
}

function Row({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[calc(var(--aw-px)*12.5)] font-medium max-md:text-[calc(var(--aw-px)*14)]">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Category, Brand, Product, Driver or car, Status (default New + Confirmed + Assigned). */
export function FiltersForm({ f, set, lists, phone }: { f: Filters; set: (p: Partial<Filters>) => void; lists: BookingLists | null; phone?: boolean }) {
  if (!lists)
    return (
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="flex flex-col gap-1.5">
            <Bone w={60} h={10} />
            <Bone w="100%" h={32} r={8} />
          </span>
        ))}
      </div>
    );
  const cat = lists.categories.find((c) => c.id === f.categoryId)?.name;
  const products = lists.products.filter((p) => !cat || p.categoryPath.includes(cat));
  const field = cn("w-full", phone && "h-11");
  return (
    <div className="flex flex-col gap-3">
      <Row id="gc-category" label="Category">
        <ProductCombobox id="gc-category" value={f.categoryId} onChange={(v) => set({ categoryId: v, productId: "" })} allLabel="All categories" placeholder="Search a category" noMatch="No category matches." products={lists.categories.map((c) => ({ id: c.id, name: c.name }))} className={field} />
      </Row>
      <Row id="gc-brand" label="Brand">
        <ProductCombobox id="gc-brand" value={f.brandId} onChange={(v) => set({ brandId: v })} allLabel="All brands" placeholder="Search a brand" noMatch="No brand matches." products={lists.brands.map((b) => ({ id: b.id, name: b.name, icon: <BrandLogo brand={b} size={16} /> }))} className={field} />
      </Row>
      <Row id="gc-product" label="Product">
        {/* batch-6 §3: the shared searchable product list. */}
        <ProductCombobox id="gc-product" value={f.productId} onChange={(v) => set({ productId: v })} allLabel="All products" products={products.map((p) => ({ id: p.id, name: p.name }))} className={field} />
      </Row>
      <Row id="gc-fleet" label="Driver or car">
        <ProductCombobox
          id="gc-fleet"
          value={f.assignedTo}
          onChange={(v) => set({ assignedTo: v })}
          allLabel="Everyone"
          placeholder="Search a driver or car"
          noMatch="No driver or car matches."
          products={[{ id: "none", name: "Not assigned", pinned: true }, ...lists.fleet.map((c) => ({ id: c.id, name: c.name }))]}
          className={field}
        />
      </Row>
      <Row id="gc-status" label="Status">
        <DropdownMenu>
          <DropdownMenuTrigger
            id="gc-status"
            className={cn(
              "flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
              phone && "h-11",
              !sameStatuses(f.statuses, DEFAULT_STATUSES) && "border-foreground/40 bg-muted/60"
            )}
          >
            <span className="truncate">{statusText(f.statuses)}</span>
            <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-(--anchor-width) min-w-48">
            {BOOKING_STATUSES.map((s) => (
              <DropdownMenuCheckboxItem
                key={s}
                checked={f.statuses.includes(s)}
                closeOnClick={false}
                onCheckedChange={(on) => set({ statuses: on ? BOOKING_STATUSES.filter((x) => x === s || f.statuses.includes(x)) : f.statuses.filter((x) => x !== s) })}
              >
                <i className={cn("size-2 rounded-full", STATUS[s].dot)} />
                {STATUS[s].label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <small className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">Cancelled bookings show only when you pick Cancelled.</small>
      </Row>
    </div>
  );
}

// ---------------- stops and price changes ----------------

export function scopeText(r: CalRule) {
  const s = scopeLabel(r.scope, r.scopeName);
  return r.reason ? `${s} · ${r.reason}` : s;
}

/** The active rules, each with Reopen (stop) or Remove (price change). */
export function RulesList({ rules, today, busy, onUndo }: { rules: CalRule[] | null; today: string; busy: string | null; onUndo: (r: CalRule) => void }) {
  if (!rules)
    return (
      <div className="flex flex-col gap-3">
        {[0, 1].map((i) => (
          <span key={i} className="flex flex-col gap-1.5">
            <Bone w={60} h={16} r={5} />
            <Bone w={140} h={11} />
            <Bone w={110} h={9} />
          </span>
        ))}
      </div>
    );
  const live = rules.filter((r) => r.to >= today);
  if (!live.length) return <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground">None. Select days to stop reservations or change prices.</p>;
  return (
    <ul className="flex flex-col">
      {live.map((r) => (
        <li key={r.id} className="flex items-start gap-2 border-b border-dashed py-2.5 first:pt-0 last:border-b-0 last:pb-0">
          <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
            {r.kind === "STOP" ? <StopTag /> : r.priceChange && <RaiseTag raise={r.priceChange} />}
            <b className="text-[calc(var(--aw-px)*13)] font-semibold">{rangeText(r.from < today ? today : r.from, r.to)}</b>
            <small className="max-w-full truncate text-[calc(var(--aw-px)*12)] text-muted-foreground" title={scopeText(r)}>
              {scopeText(r)}
            </small>
          </span>
          <Button variant="ghost" size="sm" className="-mr-2 shrink-0" disabled={busy === r.id} onClick={() => onUndo(r)}>
            {busy === r.id ? "…" : r.kind === "STOP" ? "Reopen" : "Remove"}
          </Button>
        </li>
      ))}
    </ul>
  );
}

// ---------------- legend ----------------

function L({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-[calc(var(--aw-px)*12)] leading-snug">
      <i className="inline-flex w-[calc(var(--aw-px)*70)] shrink-0 items-center not-italic">{icon}</i>
      <span className="min-w-0">{children}</span>
    </span>
  );
}
export function GcLegend() {
  const st = (k: string) => <i className={cn("block h-1 w-[calc(var(--aw-px)*22)] rounded-sm bg-(--st)", k)} />;
  const ln = (s: BookingStatus) => <i className={cn("block h-3.5 w-[calc(var(--aw-px)*22)] rounded-[calc(var(--aw-px)*3)] border border-l-[calc(var(--aw-px)*3)] bg-card", LINE[s])} />;
  return (
    <div className="flex flex-col gap-2">
      <b className="text-[calc(var(--aw-px)*11)] font-semibold text-muted-foreground">Top border = the busiest product</b>
      <L icon={st("ks-ok")}>Space left (under 75%)</L>
      <L icon={st("ks-warn")}>Filling up (75% or more)</L>
      <L icon={st("ks-full")}>A product is full</L>
      <b className="mt-0.5 text-[calc(var(--aw-px)*11)] font-semibold text-muted-foreground">Bookings (left line)</b>
      <L icon={ln("NEW")}>New: needs action</L>
      <L icon={ln("AWAITING_PAYMENT")}>Awaiting payment</L>
      <L icon={ln("CONFIRMED")}>Confirmed</L>
      <L icon={ln("ASSIGNED")}>Assigned</L>
      <L icon={ln("DONE")}>Done</L>
      <b className="mt-0.5 text-[calc(var(--aw-px)*11)] font-semibold text-muted-foreground">Tags</b>
      <L icon={<StopTag className="px-1" />}>Reservations stopped</L>
      <L icon={<RaiseTag raise={{ type: "percent", value: 20 }} />}>Raised price</L>
      <L icon={<RaiseTag raise={{ type: "percent", value: -20 }} />}>Lowered price (promo)</L>
      <L icon={<FullTag n={2} />}>Products full that day</L>
      <b className="mt-0.5 text-[calc(var(--aw-px)*11)] font-semibold text-muted-foreground">In the day</b>
      <L icon={<Counts d={{ bookingCount: 9, peopleCount: 24 }} row />}>Bookings · people</L>
      <L icon={<span className="text-[calc(var(--aw-px)*11.5)] font-medium text-muted-foreground">+3 more</span>}>More bookings: open the day</L>
      <L icon={<b className="text-[calc(var(--aw-px)*11.5)] font-semibold tabular-nums">01:00 +1</b>}>Starts the next day (after midnight)</L>
      <L icon={<b className="text-[calc(var(--aw-px)*11.5)] font-semibold tabular-nums">18:00–03:00 +1</b>}>A time slot: its hours</L>
      <L icon={<b className="text-[calc(var(--aw-px)*11.5)] font-semibold">No time</b>}>The date only</L>
      <L icon={<i className="block h-3.5 w-[calc(var(--aw-px)*22)] rounded-[calc(var(--aw-px)*3)] border border-l-[calc(var(--aw-px)*3)] border-l-muted-foreground/35 bg-card" />}>Cancelled (only with that filter)</L>
      <L icon={<i className="awc-hatch block size-3 rounded-[calc(var(--aw-px)*3)] border" />}>Hatched day: stopped</L>
      <L icon={<i className="awc-acc-bg rounded-md px-1.5 py-px text-[calc(var(--aw-px)*13)] font-bold not-italic">6</i>}>Today</L>
      <L icon={<i className="text-[calc(var(--aw-px)*15)] font-bold text-muted-foreground not-italic">5</i>}>Past day (grey)</L>
      <L icon={<i className="text-[calc(var(--aw-px)*15)] font-semibold text-muted-foreground/50 not-italic">30</i>}>Other month: click to go there</L>
    </div>
  );
}
