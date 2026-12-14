"use client";

import { useAhead } from "@/components/app/products/calendar/book-ahead";
import { useRef, type MouseEvent, type PointerEvent } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { dayLoad, lineName, seatsLoad, shortName, type CalDay, type DayBooking, type ProductCell } from "@/lib/calendar";
import { addDays, mondayOf, monthEnd, monthStart } from "@/lib/product-calendar";
import { euro } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconTickSquare } from "@/components/app/products/icons";
import type { DayInput } from "@/components/app/products/calendar/cal-input";
import { MONTHS, SUN, WD, dayMonth, dayNum, isSunday, useFitRows } from "@/components/app/products/calendar/cal-kit";
import { Counts, FullTag, LINE, NEW_TINT, RaiseTag, StopTag, bookingsWord, peopleText } from "./gc-kit";
import { sp } from "@/lib/px";

export function monthRange(month: string) {
  const from = mondayOf(monthStart(month));
  return { from, to: addDays(mondayOf(monthEnd(month)), 6) };
}
const MON3 = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3);

/** True when the day shows tags (DayTags renders something). */
export function hasTags(d: CalDay, one?: boolean) {
  const full = d.past ? 0 : d.fullProducts;
  return d.rules.some((r) => r.kind === "STOP") || (!!d.raise && !d.stopped) || (!one && full > 0 && !d.stopped);
}

/** The rules of a day as tags: "Stopped" (+ scope), "↑ +20%", "2 full". */
export function DayTags({ d, one, className }: { d: CalDay; one?: boolean; className?: string }) {
  const stops = d.rules.filter((r) => r.kind === "STOP");
  const full = d.past ? 0 : d.fullProducts;
  if (!stops.length && !d.raise && !full) return null;
  return (
    <span className={cn("flex min-w-0 flex-wrap gap-1", className)} title={[...stops.map((r) => `Stopped${r.scope === "ALL" ? "" : ` · ${r.scopeName}`}`), d.raise && !d.stopped ? (d.raise.value < 0 ? "Lowered price" : "Raised price") : "", !one && full > 0 && !d.stopped ? `${full} full` : ""].filter(Boolean).join(", ")}>
      {stops.map((r) => (
        <StopTag key={r.id} scope={r.scope === "ALL" ? (one ? "All" : null) : r.scopeName} />
      ))}
      {d.raise && !d.stopped && <RaiseTag raise={d.raise} />}
      {!one && full > 0 && !d.stopped && <FullTag n={full} />}
    </span>
  );
}

// The row height comes from the window (useFitRows): a cell never grows with its content.
const CELL = "relative flex min-w-0 flex-col gap-1.5 overflow-hidden border-r border-b px-2 pt-3 pb-2 nth-[7n]:border-r-0";
/** Short rows (laptops): smaller number, tighter padding. */
const TIGHT = "gap-1 pt-2 pb-1.5";
const ROW_TIGHT = 104;
const ROW_MIN = 64;
/** How many booking chips fit in a row of `h` px (null = not measured: 2). */
function chipsFit(h: number | null, tags: boolean, seats: boolean) {
  if (h === null) return 2;
  const tight = h < ROW_TIGHT;
  const gap = tight ? 4 : 6;
  const room = h - (tight ? 14 : 20) - (tight ? 22 : 28) - gap - (tags ? 19 + gap : 0) - (seats ? 16 + gap : 0);
  return Math.max(0, Math.floor((room + 4) / 25));
}
const stop = (e: MouseEvent | PointerEvent) => e.stopPropagation();

/** A booking line in a cell: time · short product name (the left line = status). */
export function Chip({ b, onPeek }: { b: DayBooking; onPeek: (b: DayBooking, el: HTMLElement) => void }) {
  return (
    <button
      type="button"
      onPointerDown={stop}
      onClick={(e) => {
        stop(e);
        onPeek(b, e.currentTarget);
      }}
      title={`${b.startTime ?? "Open hours"} · ${b.productName} · ${peopleText(b.peopleCount)} · ${b.customerName}`}
      className={cn("flex h-[calc(var(--aw-px)*21)] w-full min-w-0 items-center gap-1.5 rounded-[calc(var(--aw-px)*4)] border border-l-[calc(var(--aw-px)*3)] bg-card px-1.5 text-left text-[calc(var(--aw-px)*11.5)] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", LINE[b.status], b.status === "NEW" && NEW_TINT)}
    >
      <b className="font-semibold tabular-nums">{b.startTime ?? "Open"}</b>
      <span className="min-w-0 truncate">{shortName(b.productName)}</span>
    </button>
  );
}

/**
 * Month (design v1 §2): the top border = the busiest product, the big number, bookings
 * and people top-right, the first 2 bookings, then "+N more"; tags at the bottom.
 * One product in the filter = the product calendar's cell (price tag, seats).
 */
export function MonthGrid({
  month,
  days,
  bookings,
  cells,
  today,
  input,
  onPeek,
  onDay,
  onMonth,
}: {
  month: string;
  days: Map<string, CalDay> | null;
  bookings: Map<string, DayBooking[]>;
  /** One product filtered: its own days (price tag, seats). */
  cells: Map<string, ProductCell> | null;
  today: string;
  input: DayInput;
  onPeek: (b: DayBooking, el: HTMLElement) => void;
  onDay: (date: string) => void;
  onMonth: (date: string) => void;
}) {
  const { from, to } = monthRange(month);
  const list: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) list.push(d);
  const m = month.slice(0, 7);
  const rows = list.length / 7;
  const ref = useRef<HTMLDivElement>(null);
  const rowH = useFitRows(ref, rows, ROW_MIN);
  const tight = rowH !== null && rowH < ROW_TIGHT;
  return (
    <div ref={ref} className="overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card select-none">
      <div className="grid grid-cols-7 border-b" aria-hidden>
        {WD.map((w, i) => (
          <span key={w} className={cn("px-3 py-2.5 text-[calc(var(--aw-px)*11.5)] font-semibold tracking-[0.04em] text-muted-foreground uppercase", i === SUN && "awc-sun")}>
            {w}
          </span>
        ))}
      </div>
      <div
        className="grid grid-cols-7 [&>*:nth-last-child(-n+7)]:border-b-0"
        // Before it is measured (first paint, the loader): a close guess from the window height.
        style={{ gridTemplateRows: rowH ? `repeat(${rows}, ${rowH}px)` : `repeat(${rows}, max(${sp(ROW_MIN)}, calc((100svh - ${sp(320)}) / ${rows})))` }}
        role="grid" aria-label={`${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`}>
        {list.map((date) => {
          if (date.slice(0, 7) !== m)
            return (
              <button
                key={date}
                type="button"
                onClick={() => onMonth(date)}
                aria-label={`${dayNum(date)} ${MONTHS[Number(date.slice(5, 7)) - 1]}, go to that month`}
                className={cn(CELL, tight && TIGHT, "items-start bg-muted/30 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
              >
                <span className={cn("text-[calc(var(--aw-px)*22)] leading-none font-semibold tracking-[-0.04em] text-muted-foreground/50 tabular-nums", tight && "text-[calc(var(--aw-px)*18)]", isSunday(date) && "awc-sun opacity-45")}>{dayNum(date)}</span>
                <small className={cn("text-[calc(var(--aw-px)*10.5)] font-medium tracking-[0.04em] text-muted-foreground/70 uppercase", tight && "hidden")}>{MON3(date)}</small>
              </button>
            );
          const d = days?.get(date);
          if (!d) return <SkeletonCell key={date} tight={tight} />;
          return <Cell key={date} d={d} list={bookings.get(date) ?? []} cell={cells?.get(date)} one={cells !== null} rowH={rowH} today={today} input={input} onPeek={onPeek} onDay={onDay} />;
        })}
      </div>
    </div>
  );
}

/** The loading cell: the number left, the counts right (a column), then chips (as many as fit). */
function SkeletonCell({ tight }: { tight: boolean }) {
  return (
    <div className={cn(CELL, tight && TIGHT, "awc-top ks-sk")} aria-hidden>
      <div className="flex items-start gap-2">
        <Bone w={tight ? 26 : 34} h={tight ? 20 : 26} r={6} />
        <span className={cn("ml-auto flex flex-col items-end", tight ? "gap-1" : "gap-1.5 pt-0.5")}>
          <Bone w={22} h={10} />
          <Bone w={30} h={9} />
        </span>
      </div>
      <Bone w="100%" h={21} r={4} className="shrink-0" />
      <Bone w="100%" h={21} r={4} className="shrink-0" />
    </div>
  );
}

function Cell({ d, list, cell, one, rowH, today, input, onPeek, onDay }: { d: CalDay; list: DayBooking[]; cell: ProductCell | undefined; one: boolean; rowH: number | null; today: string; input: DayInput; onPeek: (b: DayBooking, el: HTMLElement) => void; onDay: (date: string) => void }) {
  // One product: the border = that product's seats (as its own calendar).
  const load = one && cell ? (d.past ? "past" : d.stopped || !cell.active ? null : seatsLoad(cell)) : dayLoad(d, today);
  const isToday = d.date === today;
  const multi = input.sel.has(d.date);
  const ahead = useAhead()(d.date);
  const hatched = d.stopped || (one && cell && !cell.active);
  const tight = rowH !== null && rowH < ROW_TIGHT;
  const seats = one && !!cell && !hatched;
  // As many chips as the row has room for; when some don't fit, one line goes to "+N more".
  const fit = chipsFit(rowH, hasTags(d, one), seats);
  const shown = list.length <= fit ? list : list.slice(0, Math.max(0, fit - 1));
  const more = fit > 0 ? list.length - shown.length : 0;
  const changed = cell && cell.price != null && cell.basePrice != null && cell.price !== cell.basePrice;
  const label = `${dayMonth(d.date)}, ${bookingsWord(d.bookingCount)}, ${peopleText(d.peopleCount)}${hatched ? ", reservations stopped" : ""}${load === "full" ? ", an option is full" : ""}${d.busiest && !hatched ? `, busiest: ${lineName(d.busiest)} ${d.busiest.seatsTaken}/${d.busiest.seatsLimit}` : ""}`;
  return (
    <div
      role="gridcell"
      tabIndex={0}
      aria-label={label}
      title={d.busiest && !hatched ? `Busiest: ${lineName(d.busiest)} · ${d.busiest.seatsTaken}/${d.busiest.seatsLimit} seats` : undefined}
      aria-selected={multi}
      {...input.bind(d.date)}
      className={cn(
        CELL,
        tight && TIGHT,
        "awc-cell cursor-pointer outline-none focus-visible:shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--ring)]",
        load && !hatched && `awc-top ks-${load}`,
        d.past && "past",
        hatched && "awc-hatch",
        ahead && "awc-ahead",
        multi && "msel"
      )}
    >
      {/* The top row: the day number left, the counts right (tickets over people). */}
      <div className="flex min-w-0 shrink-0 items-start gap-1.5">
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            stop(e);
            if (input.selecting) input.bind(d.date).onClick(e);
            else onDay(d.date);
          }}
          aria-label={`Open ${dayMonth(d.date)} in the Day view`}
          className={cn(
            "shrink-0 rounded-md text-[calc(var(--aw-px)*28)] leading-none font-bold tracking-[-0.045em] tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
            tight && "text-[calc(var(--aw-px)*22)]",
            d.past && "text-muted-foreground",
            isSunday(d.date) && !isToday && "awc-sun",
            isSunday(d.date) && !isToday && d.past && "opacity-60",
            isToday && "awc-acc-bg -mt-0.5 -ml-[calc(var(--aw-px)*3)] rounded-lg px-1.5 pt-0.5 pb-[calc(var(--aw-px)*3)] hover:no-underline"
          )}
        >
          {dayNum(d.date)}
        </button>
        {one ? (
          <span className={cn("ml-auto flex min-w-0 flex-col items-end gap-1", tight && "flex-row-reverse items-center gap-1.5")}>
            {cell && !hatched && cell.price != null && (
              <span className="awc-pt">
                {changed && <s className="awc-old">{euro(cell.basePrice)}</s>}
                <span className={cn("awc-tg", changed && "ch")}>{euro(cell.price)}</span>
              </span>
            )}
            <Counts d={d} row className="[&>span:last-child]:hidden" />
          </span>
        ) : (
          // Owner: a column on the right, tickets on top, people below. Same height as the number
          // (smaller text in compact rows), so the cell does not grow.
          <Counts d={d} className={cn("ml-auto min-w-0 items-end overflow-hidden text-right whitespace-nowrap [&>span]:max-w-full [&>span:last-child]:truncate", tight && "text-[calc(var(--aw-px)*10.5)] leading-[1.05] [&_svg]:size-[calc(var(--aw-px)*11)]", multi && "invisible")} />
        )}
        {multi && <IconTickSquare strong className="absolute top-2 right-2 size-4 text-primary" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1 [&>*]:shrink-0">
        {shown.map((b) => (
          <Chip key={b.id} b={b} onPeek={onPeek} />
        ))}
        {more > 0 && (
          <button
            type="button"
            onPointerDown={stop}
            onClick={(e) => {
              stop(e);
              onDay(d.date);
            }}
            className="self-start rounded-sm px-0.5 text-[calc(var(--aw-px)*11.5)] font-medium text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            +{more} more
          </button>
        )}
      </div>
      <div className="mt-auto flex min-w-0 shrink-0 flex-col gap-1">
        <DayTags d={d} one={one} className="h-[calc(var(--aw-px)*19)] flex-nowrap overflow-hidden" />
        {one && cell && !hatched && (
          <span className={cn("text-[calc(var(--aw-px)*11.5)] text-muted-foreground tabular-nums", seatsLoad(cell) === "full" && !d.past && "awc-bad font-semibold")} title={`${cell.seatsTaken} of ${cell.seatsLimit} seats taken`}>
            {cell.seatsTaken}/{cell.seatsLimit}
          </span>
        )}
      </div>
    </div>
  );
}

/** Phone: a small month (number + bookings), top border, a dot = price changed (raised or lowered), hatched = stopped. */
export function PhoneMonthGrid({ month, days, today, input }: { month: string; days: Map<string, CalDay> | null; today: string; input: DayInput }) {
  const first = monthStart(month);
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const n = Number(monthEnd(month).slice(8, 10));
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  const ahead = useAhead();
  return (
    <div className="rounded-[calc(var(--radius)*1.3)] border bg-card p-3">
      <div className="grid grid-cols-7 gap-1.5 select-none">
        {WD.map((w) => (
          <span key={w} className={cn("pb-1 text-center text-[calc(var(--aw-px)*11.5)] font-semibold text-muted-foreground", w === WD[SUN] && "awc-sun")} aria-hidden>
            {w[0]}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={i} />;
          const d = days?.get(date);
          if (!d) return <Bone key={date} w="100%" h={52} r={8} />;
          const load = dayLoad(d, today);
          const on = input.sel.has(date);
          return (
            <button
              key={date}
              type="button"
              {...input.bind(date)}
              aria-label={`${dayMonth(date)}, ${bookingsWord(d.bookingCount)}${d.stopped ? ", stopped" : ""}${d.raise ? (d.raise.value < 0 ? ", lowered price" : ", raised price") : ""}`}
              aria-pressed={on}
              className={cn(
                "awc-cell relative flex h-[calc(var(--aw-px)*52)] flex-col items-center justify-center overflow-hidden rounded-lg bg-muted/40 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                load && !d.stopped && `awc-top ks-${load}`,
                d.stopped && "awc-hatch",
                ahead(date) && "awc-ahead",
                d.past && "text-muted-foreground",
                on && "shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--foreground)]"
              )}
            >
              <b className={cn("text-[calc(var(--aw-px)*16)] leading-none font-bold", date === today && "underline underline-offset-2", isSunday(date) && "awc-sun", isSunday(date) && d.past && "opacity-60")}>{dayNum(date)}</b>
              <small className="mt-1 text-[calc(var(--aw-px)*11)] text-muted-foreground">{d.stopped ? "—" : d.bookingCount}</small>
              {d.raise && !d.stopped && <i className="absolute right-1 bottom-1 size-1.5 rounded-full bg-foreground" />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[calc(var(--aw-px)*12)]">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-1 w-5 rounded-sm bg-destructive" />A product full
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-1.5 rounded-full bg-foreground" />
          Price changed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="awc-hatch size-3 rounded-[calc(var(--aw-px)*3)] border" />
          Stopped
        </span>
        <span className="w-full text-muted-foreground">Number = bookings</span>
      </div>
    </div>
  );
}
