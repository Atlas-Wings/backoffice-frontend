"use client";

import { useId, useState, type ReactNode } from "react";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { AMOUNT_MAX, applyChange, calendarError, monthEnd, monthStart, RAISE_PERCENT_MAX, SEATS_LIMIT_MAX, weekday as _wd, type CalendarDay, type PriceChange } from "@/lib/product-calendar";
import { euro, type Product } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowDown, IconArrowUp, IconCross, IconEye, IconInfoCircle, IconLock, IconMoneyChange, IconPeople, IconRotateLeft, IconUnlock } from "../icons";
import { MONTHS, WD, dayNum, longDay, monthName } from "./cal-kit";

// ---------------- selection text ----------------

const MON3 = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3);

/** "Sat 12, 19, 26 Dec", "All of July 2027", "12 Dec – 3 Jan". */
export function selectionText(dates: string[], today: string) {
  const s = [...dates].sort();
  if (!s.length) return "";
  const sameMonth = s[0].slice(0, 7) === s[s.length - 1].slice(0, 7);
  if (sameMonth && s.length > 3) {
    const from = monthStart(s[0]) < today ? today : monthStart(s[0]);
    const open = Math.round((Date.parse(monthEnd(s[0])) - Date.parse(from)) / 86400000) + 1;
    if (s.length === open) return from === monthStart(s[0]) ? `All of ${monthName(s[0])}` : `The rest of ${monthName(s[0])}`;
  }
  if (s.length <= 4) {
    if (sameMonth) {
      const wd = new Set(s.map(_wd));
      const nums = s.map(dayNum).join(", ");
      return wd.size === 1 ? `${WD[_wd(s[0])]} ${nums} ${MON3(s[0])}` : `${nums} ${MON3(s[0])}`;
    }
    return s.map((d) => `${dayNum(d)} ${MON3(d)}`).join(", ");
  }
  return `${dayNum(s[0])} ${MON3(s[0])} – ${dayNum(s[s.length - 1])} ${MON3(s[s.length - 1])}`;
}
/** "Saturday 12, 19 and 26 December 2026" for 1–4 days, else the short text. */
export function selectionLong(dates: string[], today: string) {
  const s = [...dates].sort();
  if (s.length === 1) return longDay(s[0]);
  if (s.length <= 4 && s[0].slice(0, 7) === s[s.length - 1].slice(0, 7)) {
    const wd = new Set(s.map(_wd));
    const nums = s.map(dayNum);
    const list = `${nums.slice(0, -1).join(", ")} and ${nums[nums.length - 1]}`;
    const day = longDay(s[0]).split(" ")[0];
    return `${wd.size === 1 ? `${day} ` : ""}${list} ${monthName(s[0])}`;
  }
  return selectionText(s, today);
}
export const daysText = (n: number) => (n === 1 ? "1 day" : `${n} days`);

// ---------------- selection bar ----------------

export function SelectionBar({
  dates,
  days,
  today,
  onPrice,
  onActive,
  onSeats,
  onReset,
  onClear,
  lead,
}: {
  /** At the dock's start (the product calendar's "Apply to"). */
  lead?: ReactNode;
  dates: string[];
  days: CalendarDay[];
  today: string;
  onPrice: () => void;
  onActive: (on: boolean) => void;
  onSeats: () => void;
  onReset: () => void;
  onClear: () => void;
}) {
  const allOff = days.length > 0 && days.every((d) => !d.active);
  const anyCustom = days.some((d) => d.custom);
  const btn = "h-8 gap-1.5 px-2.5 text-[calc(var(--aw-px)*12.5)] max-md:h-11 max-md:flex-col max-md:gap-0.5 max-md:px-1 max-md:text-[calc(var(--aw-px)*11)] [&_svg]:size-[calc(var(--aw-px)*15)]";
  return (
    <div
      role="toolbar"
      aria-label="Selected days"
      className="awc z-30 flex items-center gap-1 rounded-[calc(var(--radius)*1.3)] border bg-card py-2 pr-2 pl-4 shadow-lg max-md:fixed max-md:inset-x-2 max-md:bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-md:flex-wrap max-md:px-2 md:absolute md:-bottom-4 md:left-1/2 md:w-max md:max-w-full md:-translate-x-1/2"
    >
      {lead && <span className="mr-1 shrink-0 max-md:order-first max-md:w-full max-md:px-1 max-md:pb-1 [&>button]:max-md:w-full [&>button]:max-md:max-w-none">{lead}</span>}
      <span className="mr-2 flex min-w-0 flex-col leading-tight max-md:w-full max-md:flex-row max-md:items-baseline max-md:gap-2 max-md:px-1 max-md:pb-1">
        <b className="text-[calc(var(--aw-px)*13)] font-semibold tabular-nums">{daysText(dates.length)}</b>
        <small className="truncate text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{selectionText(dates, today)}</small>
      </span>
      <span className="flex items-center gap-1 max-md:grid max-md:flex-1 max-md:grid-cols-5">
        <Button variant="ghost" className={btn} onClick={onPrice}>
          <IconMoneyChange />
          Change price
        </Button>
        <Button variant="ghost" className={btn} onClick={() => onActive(allOff)}>
          {allOff ? <IconUnlock /> : <IconLock />}
          {allOff ? "Make active" : "Make inactive"}
        </Button>
        <Button variant="ghost" className={btn} onClick={onSeats}>
          <IconPeople />
          Seats limit
        </Button>
        <Tip label={anyCustom ? "Back to the product settings" : "Nothing changed on these days"}>
          <Button variant="ghost" className={btn} onClick={onReset} disabled={!anyCustom}>
            <IconRotateLeft />
            Reset
          </Button>
        </Tip>
        <Tip label="Comes with Module 4">
          <span tabIndex={0} className="inline-flex max-md:contents">
            <Button variant="ghost" className={btn} disabled>
              <IconEye />
              View bookings
            </Button>
          </span>
        </Tip>
      </span>
      <Tip label="Clear the selection">
        <Button variant="ghost" size="icon-sm" aria-label="Clear the selection" onClick={onClear} className="text-muted-foreground max-md:absolute max-md:top-1.5 max-md:right-1.5">
          <IconCross className="size-[calc(var(--aw-px)*17)]" />
        </Button>
      </Tip>
    </div>
  );
}

// ---------------- a dialog on desktop, a bottom sheet on phone ----------------

/**
 * The calendar dialogs (design/dialogs.md): one section, Cancel first and the main action last in
 * `foot`, the shared X (none on a `confirm`), the size from the standard (sm 400 · md 520 · lg 600).
 * Phone: a bottom sheet, main action on top and Cancel below, full width.
 */
export function Modal({ open, onOpenChange, pending, title, sub, children, foot, size = "md", confirm }: { open: boolean; onOpenChange: (o: boolean) => void; pending?: boolean; title: string; sub: string; children: ReactNode; foot: ReactNode; size?: "sm" | "md" | "lg"; confirm?: boolean }) {
  const phone = useIsMobile();
  const set = (o: boolean) => !pending && onOpenChange(o);
  if (phone)
    return (
      <Sheet open={open} onOpenChange={set}>
        <SheetContent side="bottom" showCloseButton={!confirm} closeDisabled={pending} className="awc max-h-[92svh] gap-0 rounded-t-[calc(var(--radius)*1.8)] p-0">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className={cn("px-4 pt-3 pb-2", !confirm && "pr-12")}>
            <SheetTitle className="text-base font-semibold">{title}</SheetTitle>
            <SheetDescription className="mt-0.5 text-[calc(var(--aw-px)*12.5)]">{sub}</SheetDescription>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3">{children}</div>
          <div className="flex flex-col-reverse gap-2 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] [&_button]:h-11 [&_button]:w-full">{foot}</div>
        </SheetContent>
      </Sheet>
    );
  return (
    <Dialog open={open} onOpenChange={set}>
      <DialogContent size={size} showCloseButton={!confirm} closeDisabled={pending} className="awc gap-3">
        <DialogHeader className="gap-1">
          <DialogTitle className="text-base leading-snug font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-[calc(var(--aw-px)*12.5)]">{sub}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter className="mt-1">{foot}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Seg<T extends string>({ value, options, onChange, label, className }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <span role="radiogroup" aria-label={label} className={cn("inline-flex rounded-lg border bg-muted/50 p-0.5", className)}>
      {options.map(([v, t]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn("inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring", value === v ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {t}
        </button>
      ))}
    </span>
  );
}

export function Pending({ on, idle, busy }: { on: boolean; idle: string; busy: string }) {
  return (
    <>
      {on && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
      {on ? busy : idle}
    </>
  );
}

export const Err = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} role="alert" className="text-[calc(var(--aw-px)*12)] text-destructive">
    {children}
  </p>
);

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="flex items-start gap-1.5 text-[calc(var(--aw-px)*12)] text-muted-foreground">
    <IconInfoCircle className="mt-0.5 size-[calc(var(--aw-px)*13)]" />
    <span>{children}</span>
  </p>
);

// ---------------- change price ----------------

/** Owner MVP: Raise or Lower by % or € for every option and people type ("Set exact prices" comes later). */
export function PriceDialog({
  open,
  onOpenChange,
  dates,
  days,
  today,
  product,
  onApply,
  applyTo,
  optionIds,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  dates: string[];
  days: CalendarDay[];
  today: string;
  product: Product | null;
  onApply: (c: PriceChange) => Promise<void>;
  /** "Apply to" (options): shown at the top. */
  applyTo?: ReactNode;
  /** The options the change goes to: only their prices are listed. */
  optionIds?: string[];
}) {
  const [mode, setMode] = useState<"raise" | "lower">("raise");
  const [unit, setUnit] = useState<"percent" | "amount">("percent");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const errId = useId();

  const v = Number(text.replace(",", "."));
  const change: PriceChange | null = text.trim() && Number.isFinite(v) && v > 0 ? { type: unit, value: mode === "raise" ? v : -v } : null;
  const enabled = new Set((product?.peopleTypes ?? []).filter((p) => p.enabled).map((p) => p.code));
  const label = (code: string) => product?.peopleTypes.find((p) => p.code === code)?.label ?? code.charAt(0).toUpperCase() + code.slice(1);
  const rows = (product?.options ?? []).filter((o) => !optionIds || !o.id || optionIds.includes(o.id)).flatMap((o) => o.prices.filter((p) => (enabled.has(p.peopleType) || !enabled.size) && p.price > 0).map((p, i) => ({ key: `${o.id ?? o.name}-${p.peopleType}`, option: i === 0 ? o.name : "", type: label(p.peopleType), price: p.price })));
  const lowest = Math.min(...(product?.options ?? []).flatMap((o) => o.prices.map((p) => p.price)));

  let problem: string | null = null;
  if (!text.trim() || !Number.isFinite(v) || v <= 0) problem = "Type an amount above 0.";
  else if (unit === "percent" && mode === "lower" && v > 100) problem = "Lower by 100% at most (100% = free).";
  else if (unit === "percent" && v > RAISE_PERCENT_MAX) problem = `Raise by ${RAISE_PERCENT_MAX}% at most.`;
  else if (unit === "amount" && v > AMOUNT_MAX) problem = "This amount is too big.";
  else if (unit === "amount" && mode === "lower" && Number.isFinite(lowest) && v > lowest) problem = `Lower by ${euro(lowest)} at most: a price can't go below €0 (the lowest price is ${euro(lowest)}).`;
  else if (Math.round(v * 100) !== v * 100) problem = "Use at most 2 decimals.";

  const replaces = days.some((d) => d.override?.priceChange);
  const n = dates.length;

  async function apply() {
    setTried(true);
    if (problem || !change) return;
    setPending(true);
    setError(null);
    try {
      await onApply(change);
      onOpenChange(false);
    } catch (e) {
      setError(calendarError(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      pending={pending}
      size="lg"
      title={`Change the price · ${daysText(n)}`}
      sub={selectionLong(dates, today)}
      foot={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={pending}>
            <Pending on={pending} idle={n === 1 ? "Apply to this day" : `Apply to ${daysText(n)}`} busy="Applying…" />
          </Button>
        </>
      }
    >
      {applyTo}
      {/* Owner: [↑ Raise | ↓ Lower] [amount] [% / €] on one row. */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Seg
          label="Raise or lower"
          value={mode}
          onChange={setMode}
          options={[
            [
              "raise",
              <>
                <IconArrowUp className="size-3.5" />
                Raise
              </>,
            ],
            [
              "lower",
              <>
                <IconArrowDown className="size-3.5" />
                Lower
              </>,
            ],
          ]}
          className="shrink-0"
        />
        <input
          inputMode="decimal"
          autoFocus
          aria-label={unit === "percent" ? "Percent" : "Amount in euros"}
          aria-invalid={tried && !!problem}
          aria-describedby={tried && problem ? errId : undefined}
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && apply()}
          placeholder="20"
          className="h-9 w-[calc(var(--aw-px)*90)] rounded-md border bg-background px-3 text-[calc(var(--aw-px)*13)] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive max-md:h-11"
        />
        <Seg
          label="Unit"
          value={unit}
          onChange={setUnit}
          options={[
            ["percent", "%"],
            ["amount", "€"],
          ]}
        />
        <span className="text-[calc(var(--aw-px)*12)] text-muted-foreground">for every option and people type</span>
      </div>
      {tried && problem && <Err id={errId}>{problem}</Err>}
      <div className="overflow-hidden rounded-[var(--radius)] border text-[calc(var(--aw-px)*12.5)]">
        <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*70)_calc(var(--aw-px)*70)_calc(var(--aw-px)*110)] gap-2 border-b bg-muted/40 px-3 py-2 font-medium text-muted-foreground max-md:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*50)_calc(var(--aw-px)*50)_calc(var(--aw-px)*90)]">
          <span>Option</span>
          <span>Type</span>
          <span>Normal</span>
          <span>New</span>
        </div>
        {rows.map((r) => {
          const next = change ? applyChange(r.price, change) : r.price;
          return (
            <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*70)_calc(var(--aw-px)*70)_calc(var(--aw-px)*110)] items-center gap-2 border-b px-3 py-2 last:border-b-0 max-md:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*50)_calc(var(--aw-px)*50)_calc(var(--aw-px)*90)]">
              <span className="truncate" title={r.option}>
                {r.option}
              </span>
              <span>{r.type}</span>
              <span className="text-muted-foreground tabular-nums">{euro(r.price)}</span>
              <b className="flex items-center gap-1.5 font-semibold tabular-nums">
                {euro(next)}
                {change && next !== r.price && (
                  <span className={cn("inline-flex items-center gap-0.5 rounded px-1 py-px text-[calc(var(--aw-px)*10.5)] font-semibold", next > r.price ? "bg-destructive/12 text-destructive dark:bg-destructive/20" : "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300")}>
                    {next > r.price ? <IconArrowUp className="size-2.5" /> : <IconArrowDown className="size-2.5" />}
                    {change.type === "percent" ? `${Math.abs(change.value)}%` : euro(Math.abs(next - r.price))}
                  </span>
                )}
              </b>
            </div>
          );
        })}
        {!rows.length && <p className="px-3 py-3 text-muted-foreground">This product has no prices yet.</p>}
      </div>
      <Note>
        Bookings already made keep their price. Old prices (crossed out on the form) do not change.
        {replaces && " This replaces the price change these days already have."}
      </Note>
      {error && <Err id={`${errId}-s`}>{error}</Err>}
    </Modal>
  );
}

// ---------------- seats limit ----------------

export function SeatsDialog({
  open,
  onOpenChange,
  dates,
  days,
  today,
  seatsPerDay,
  onApply,
  applyTo,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  dates: string[];
  days: CalendarDay[];
  today: string;
  seatsPerDay: number | null;
  onApply: (limit: number) => Promise<void>;
  applyTo?: ReactNode;
}) {
  const limits = new Set(days.map((d) => d.seatsLimit));
  const start = limits.size === 1 ? [...limits][0] : (seatsPerDay ?? 30);
  const [text, setText] = useState(String(start));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const errId = useId();
  const v = Number(text);
  const problem = !/^\d+$/.test(text) || v < 1 || v > SEATS_LIMIT_MAX ? `Type a number from 1 to ${SEATS_LIMIT_MAX}.` : null;
  const over = problem ? 0 : days.filter((d) => d.seatsTaken > v).length;
  const n = dates.length;

  async function apply() {
    setTried(true);
    if (problem) return;
    setPending(true);
    setError(null);
    try {
      await onApply(v);
      onOpenChange(false);
    } catch (e) {
      setError(calendarError(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      pending={pending}
      title={`Seats limit · ${daysText(n)}`}
      sub={selectionLong(dates, today)}
      foot={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={pending}>
            <Pending on={pending} idle={n === 1 ? "Apply to this day" : `Apply to ${daysText(n)}`} busy="Applying…" />
          </Button>
        </>
      }
    >
      {applyTo}
      <label className="flex flex-col gap-1.5 text-[calc(var(--aw-px)*12.5)] font-medium">
        Seats a day
        <input
          inputMode="numeric"
          autoFocus
          value={text}
          aria-invalid={tried && !!problem}
          aria-describedby={tried && problem ? errId : undefined}
          onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 5))}
          onKeyDown={(e) => e.key === "Enter" && apply()}
          className="h-9 w-[calc(var(--aw-px)*110)] rounded-md border bg-background px-3 text-[calc(var(--aw-px)*13)] font-normal tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive max-md:h-11"
        />
      </label>
      {tried && problem && <Err id={errId}>{problem}</Err>}
      <Note>
        {seatsPerDay != null ? `The product limit is ${seatsPerDay} a day. ` : ""}
        {over > 0 ? `${daysText(over)} already ${over === 1 ? "has" : "have"} more seats taken: ${over === 1 ? "it becomes" : "they become"} full. The bookings stay.` : "Only these days change."}
      </Note>
      {error && <Err id={`${errId}-s`}>{error}</Err>}
    </Modal>
  );
}

// ---------------- make inactive (with bookings) ----------------

export function InactiveDialog({ open, onOpenChange, dates, bookings, today, onApply, applyTo }: { open: boolean; onOpenChange: (o: boolean) => void; dates: string[]; bookings: number; today: string; onApply: () => Promise<void>; applyTo?: ReactNode }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = dates.length;
  async function apply() {
    setPending(true);
    setError(null);
    try {
      await onApply();
      onOpenChange(false);
    } catch (e) {
      setError(calendarError(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      pending={pending}
      size="sm"
      confirm
      title={n === 1 ? "Make this day inactive?" : `Make ${daysText(n)} inactive?`}
      sub={selectionLong(dates, today)}
      foot={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending} autoFocus>
            Cancel
          </Button>
          <Button variant="destructive" onClick={apply} disabled={pending}>
            <Pending on={pending} idle="Make inactive" busy="Saving…" />
          </Button>
        </>
      }
    >
      {applyTo}
      <p className="text-[calc(var(--aw-px)*13)]">
        {n === 1 ? `This day has ${bookings} ${bookings === 1 ? "booking" : "bookings"}.` : `These days have ${bookings} ${bookings === 1 ? "booking" : "bookings"}.`} They stay; the {n === 1 ? "day is" : "days are"} hidden from the form.
      </p>
      {error && <Err id="inactive-err">{error}</Err>}
    </Modal>
  );
}
