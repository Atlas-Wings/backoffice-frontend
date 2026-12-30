"use client";

import { Popover } from "@base-ui/react/popover";
import { createContext, useCallback, useEffect, useState, type ReactNode } from "react";
import { Assigned, RefText, STATUS } from "@/components/app/bookings/parts";
import { Button } from "@/components/ui/button";
import { calApi, calError, isLower, raiseText, type CalDay, type CalQuery, type CalRange, type CalRule, type DayBooking, type Raise } from "@/lib/calendar";
import { addDays, type CalendarDay } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconCross, IconLock, IconPeople, IconTicket } from "@/components/app/products/icons";
import { Tip } from "@/components/app/tip";
import { shortDay } from "@/components/app/products/calendar/cal-kit";
import { timeSortKey, timeText, type BookingStatus } from "@/lib/bookings";
import { sp } from "@/lib/px";

// The global calendar's small parts (design/calendar/v1). The v3 product calendar gives
// the cell rules (calendar.css: status border, price tag, hatch, today block).

// ---------------- status ----------------

/** The booking's left line (owner: amber = New needs action, blue = Confirmed, accent = Assigned, grey = Done). */
export const LINE: Record<BookingStatus, string> = {
  NEW: "border-l-amber-500",
  AWAITING_PAYMENT: "border-l-violet-500 border-dashed",
  CONFIRMED: "border-l-blue-500",
  ASSIGNED: "border-l-foreground",
  DONE: "border-l-muted-foreground/45 text-muted-foreground",
  CANCELLED: "border-l-muted-foreground/35 text-muted-foreground line-through decoration-1",
};

/** New = needs action: an amber tint on the small chips. */
export const NEW_TINT = "bg-amber-500/12 dark:bg-amber-400/12";

export function StatusDot({ status, className }: { status: BookingStatus; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[calc(var(--aw-px)*12)] font-medium whitespace-nowrap", status === "NEW" && "text-amber-700 dark:text-amber-400", className)}>
      <i className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

/** The product's picture as a small square (its colour in the calendar). */
export function Thumb({ url, size = 14, className }: { url: string | null; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: sp(size), height: sp(size), backgroundImage: url ? `url("${url}")` : undefined }}
      className={cn("inline-block shrink-0 rounded-[calc(var(--aw-px)*4)] bg-muted bg-cover bg-center", className)}
    />
  );
}

// ---------------- counts and tags ----------------

export const peopleText = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export const bookingsWord = (n: number) => `${n} booking${n === 1 ? "" : "s"}`;

/** Ticket + bookings, then people ("9 · 28 ppl"). */
export function Counts({ d, className, row }: { d: Pick<CalDay, "bookingCount" | "peopleCount">; className?: string; row?: boolean }) {
  return (
    <span className={cn("flex text-[calc(var(--aw-px)*11.5)] leading-tight text-muted-foreground tabular-nums", row ? "items-center gap-2" : "flex-col items-start", className)} title={`${bookingsWord(d.bookingCount)}, ${peopleText(d.peopleCount)}`}>
      <span className="inline-flex items-center gap-[calc(var(--aw-px)*3)] font-semibold text-foreground/80">
        <IconTicket className="size-[calc(var(--aw-px)*13)]" />
        {d.bookingCount}
      </span>
      <span>{d.peopleCount} ppl</span>
    </span>
  );
}

const TAG = "inline-flex h-[calc(var(--aw-px)*19)] min-w-0 max-w-full shrink-0 items-center gap-1 rounded-[calc(var(--aw-px)*5)] px-1.5 text-[calc(var(--aw-px)*10.5)] font-semibold whitespace-nowrap";
/** The tag text: cut with … when the tag (or its span over several days) is too short. */
const Txt = ({ children }: { children: ReactNode }) => <span className="min-w-0 truncate">{children}</span>;
export function StopTag({ scope, className }: { scope?: string | null; className?: string }) {
  return (
    <span className={cn(TAG, "border bg-card text-muted-foreground", className)}>
      <IconLock className="size-[calc(var(--aw-px)*11)] shrink-0" />
      <Txt>Stopped{scope ? ` · ${scope}` : ""}</Txt>
    </span>
  );
}
/** Price colours (owner): up = red (the danger token), down = green; soft backgrounds, light and dark. */
export const PRICE_UP = "bg-destructive/12 text-destructive dark:bg-destructive/20";
export const PRICE_DOWN = "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300";
/** "↑ +20%" (+ the scope when the rule is not for all products: "↑ +20% · Ourika"). */
export function RaiseTag({ raise, scope, className }: { raise: Raise; scope?: string | null; className?: string }) {
  const text = `${isLower(raise) ? "↓" : "↑"} ${raiseText(raise)}${scope ? ` · ${scope}` : ""}`;
  // Owner: a raise is red (↑), a lower (promo) green (↓), both on a soft background (as the price previews).
  return <span className={cn(TAG, isLower(raise) ? PRICE_DOWN : PRICE_UP, className)}><Txt>{text}</Txt></span>;
}
export function FullTag({ n, className }: { n: number; className?: string }) {
  return <span className={cn(TAG, "bg-destructive text-white", className)}><Txt>{n} full</Txt></span>;
}

/**
 * The value of each price rule (id → % or €), from the rules list of the page. A day's
 * `raise` is only the rule for the filtered scope (no filter = ALL rules only), so a raise
 * on a product, a category or an option comes in `day.rules` without its value.
 */
export const RulePrices = createContext<ReadonlyMap<string, Raise> | null>(null);
export const pricesOf = (rules: CalRule[] | null): ReadonlyMap<string, Raise> => new Map((rules ?? []).flatMap((r) => (r.kind === "RAISE" && r.priceChange ? [[r.id, r.priceChange] as const] : [])));

// ---------------- data ----------------

const key = (q: CalQuery) => JSON.stringify(q);
/** One range with the filters. After a change (`ver` + 1) the old days stay while the new ones load. */
/** The API gives at most 62 days a call: a longer range (the Year view) is asked in parts and joined. */
const RANGE_MAX_DAYS = 62;
async function rangeInParts(q: CalQuery): Promise<CalRange> {
  const parts: CalQuery[] = [];
  for (let from = q.from; from <= q.to; ) {
    const end = addDays(from, RANGE_MAX_DAYS - 1);
    const to = end < q.to ? end : q.to;
    parts.push({ ...q, from, to });
    from = addDays(to, 1);
  }
  if (parts.length === 1) return calApi.range(q);
  const all = await Promise.all(parts.map((x) => calApi.range(x)));
  return { ...all[0], from: q.from, to: q.to, days: all.flatMap((r) => r.days) };
}

export function useCal(q: CalQuery, ver: number, off = false) {
  const base = key(q);
  const k = `${base}|${ver}`;
  const [tries, setTries] = useState(0);
  const [res, setRes] = useState<{ key: string; data: CalRange | null; error: string | null }>({ key: "", data: null, error: null });
  useEffect(() => {
    if (off) return;
    let live = true;
    rangeInParts(q).then(
      (data) => live && setRes({ key: k, data, error: null }),
      (e) => live && setRes({ key: k, data: null, error: calError(e) })
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, tries, off]);
  const fresh = res.key === k;
  const same = res.key.startsWith(`${base}|`);
  const retry = useCallback(() => setTries((n) => n + 1), []);
  return { data: fresh || same ? res.data : null, error: fresh ? res.error : null, loading: !fresh, retry };
}

export const daysBy = (r: CalRange | null) => new Map((r?.days ?? []).map((d) => [d.date, d]));
/** The bookings by day, with the product picture (from the lists). */
/** The bookings of each day, in the order of the day: by time, then the next-day starts (01:00 +1), then no time / time slots. */
export function bookingsBy(r: CalRange | null, imageOf: (productId: string) => string | null) {
  return new Map((r?.days ?? []).map((d) => [d.date, [...d.bookings].sort((a, b) => timeSortKey(a).localeCompare(timeSortKey(b))).map((b): DayBooking => ({ ...b, tripDate: d.date, imageUrl: imageOf(b.productId) }))]));
}

/**
 * The v3 small month reads product-calendar days: a dot = bookings, red = a product
 * full, a dash = stopped. This turns the calendar's days into that shape.
 */
export function miniDays(r: CalRange | null): Map<string, CalendarDay> | null {
  if (!r) return null;
  return new Map(
    r.days.map((d) => {
      const full = d.fullProducts > 0 && !d.stopped;
      const day: CalendarDay = {
        date: d.date,
        active: !d.stopped,
        seatsLimit: 1,
        seatsTaken: full ? 1 : d.bookingCount > 0 ? 0.5 : 0,
        bookings: d.bookingCount,
        full: full && !d.past,
        past: d.past,
        basePrice: null,
        price: null,
        custom: false,
        override: null,
      };
      return [d.date, day];
    })
  );
}

// ---------------- the booking peek ----------------

export type Peek = { booking: DayBooking; el: HTMLElement } | null;

/** Click a booking = a small card → Open booking (the Bookings side panel). */
export function BookingPeek({ peek, onClose, onOpen, onAssign }: { peek: Peek; onClose: () => void; onOpen: (b: DayBooking) => void; onAssign: (b: DayBooking) => void }) {
  const b = peek?.booking;
  return (
    <Popover.Root open={!!peek} onOpenChange={(o) => !o && onClose()}>
      <Popover.Portal>
        <Popover.Positioner anchor={peek?.el} side="bottom" align="start" sideOffset={6} collisionPadding={12} className="isolate z-50 outline-none">
          <Popover.Popup className="aw-layer awc relative w-[calc(var(--aw-px)*260)] origin-(--transform-origin) rounded-[calc(var(--radius)*1.1)] border bg-popover p-3 text-popover-foreground shadow-lg outline-none data-ending-style:opacity-0 data-starting-style:opacity-0">
            {b && (
              <div className="flex flex-col gap-1.5 text-[calc(var(--aw-px)*12.5)]">
                {/* The same X as the shared CloseX (CloseCircle, top right, "Close"), for a popover. */}
                <Tip label="Close">
                  <Popover.Close render={<Button variant="ghost" size="icon-sm" aria-label="Close" className="absolute top-2 right-2 text-muted-foreground" />}>
                    <IconCross className="size-[calc(var(--aw-px)*18)]" />
                  </Popover.Close>
                </Tip>
                <span className="flex items-center justify-between gap-2 pr-8">
                  <RefText reference={b.reference} />
                  <StatusDot status={b.status} />
                </span>
                <Popover.Title className="text-[calc(var(--aw-px)*13.5)] leading-snug font-semibold">{b.productName}</Popover.Title>
                <Popover.Description className="text-[calc(var(--aw-px)*12)] text-muted-foreground">
                  {shortDay(b.tripDate)} · {timeText(b)}
                </Popover.Description>
                <span className="flex items-center gap-1.5 text-[calc(var(--aw-px)*12)]">
                  <IconPeople className="size-3.5 text-muted-foreground" />
                  {peopleText(b.peopleCount)} · {b.customerName}
                </span>
                <span className="text-[calc(var(--aw-px)*12)]">
                  <Assigned fleet={b.assignedTo} />
                </span>
                <span className="mt-1.5 flex justify-end gap-1.5">
                  {!b.assignedTo && (b.status === "NEW" || b.status === "CONFIRMED") && (
                    <Button variant="outline" size="sm" onClick={() => onAssign(b)}>
                      Assign
                    </Button>
                  )}
                  <Button size="sm" onClick={() => onOpen(b)}>
                    Open booking
                  </Button>
                </span>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
