"use client";

import { useAhead } from "./book-ahead";
import { useRef, type CSSProperties } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { addDays, dayStatus, isCustom, mondayOf, monthEnd, monthStart, type CalendarDay } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconMore, IconTickSquare } from "../icons";
import type { DayInput } from "./cal-input";
import { Bookings, DayPrice, InactiveTag, MONTHS, Ring, SUN, Seats, WD, dayLabel, dayNum, isSunday, ks, useFitRows } from "./cal-kit";
import { sp } from "@/lib/px";

/** The days the month grid shows: full weeks, Monday first (other months fill the gaps). */
export function monthGrid(month: string) {
  const from = mondayOf(monthStart(month));
  const end = monthEnd(month);
  const to = addDays(mondayOf(end), 6);
  return { from, to };
}

// Desktop: the row height comes from the window (useFitRows), so a cell never grows with its content.
const CELL = "relative flex min-w-0 flex-col gap-1.5 overflow-hidden border-r border-b px-2.5 pt-3 pb-2 nth-[7n]:border-r-0 max-md:min-h-[calc(var(--aw-px)*64)] max-md:px-1.5 max-md:pt-2.5 max-md:pb-1";
/** Short rows (laptops): smaller number, tighter padding; the bookings move to the bottom line. */
const TIGHT = "gap-1 pt-2 pb-1.5";
/** Rows under this height use the tight cell; no row goes under ROW_MIN (the page scrolls then). */
const ROW_TIGHT = 100;
const ROW_MIN = 60;

/**
 * Month (design v3 day cell): big number top-left, the price tag top-right (old price
 * crossed + new price in the accent tag when changed), bookings under it, seats
 * bottom-left, the custom ring bottom-right, a 4px top border = seats status.
 */
export function MonthGrid({
  month,
  days,
  today,
  input,
  onMonth,
}: {
  month: string;
  days: Map<string, CalendarDay> | null;
  today: string;
  input: DayInput;
  onMonth: (date: string) => void;
}) {
  const { from, to } = monthGrid(month);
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
          <span key={w} className={cn("px-3 py-2.5 text-[calc(var(--aw-px)*11.5)] font-semibold tracking-[0.04em] text-muted-foreground uppercase max-md:px-0 max-md:text-center", i === SUN && "awc-sun")}>
            <span className="max-md:hidden">{w}</span>
            <span className="md:hidden">{w[0]}</span>
          </span>
        ))}
      </div>
      <div
        className="grid grid-cols-7 md:[grid-template-rows:var(--rows)] [&>*:nth-last-child(-n+7)]:border-b-0"
        // Before it is measured (first paint, the loader): a close guess from the window height.
        style={{ "--rows": rowH ? `repeat(${rows}, ${rowH}px)` : `repeat(${rows}, max(${sp(ROW_MIN)}, calc((100svh - ${sp(350)}) / ${rows})))` } as CSSProperties}
        role="grid" aria-label={`${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`}>
        {list.map((date) => {
          if (date.slice(0, 7) !== m) {
            const mm = MONTHS[Number(date.slice(5, 7)) - 1];
            return (
              <button
                key={date}
                type="button"
                onClick={() => onMonth(date)}
                title={`Go to ${mm}`}
                aria-label={`${dayNum(date)} ${mm}, go to ${mm}`}
                className={cn(CELL, tight && TIGHT, "items-start bg-muted/30 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
              >
                {days ? (
                  <>
                    <span className={cn("text-[calc(var(--aw-px)*22)] leading-none font-semibold tracking-[-0.04em] text-muted-foreground/50 tabular-nums max-md:text-[calc(var(--aw-px)*15)]", tight && "text-[calc(var(--aw-px)*18)]", isSunday(date) && "awc-sun opacity-45")}>{dayNum(date)}</span>
                    <small className={cn("text-[calc(var(--aw-px)*10.5)] font-medium tracking-[0.04em] text-muted-foreground/70 uppercase max-md:hidden", tight && "hidden")}>{mm.slice(0, 3)}</small>
                  </>
                ) : (
                  <Bone w={24} h={20} r={5} />
                )}
              </button>
            );
          }
          const d = days?.get(date);
          if (!d) return <SkeletonCell key={date} tight={tight} />;
          return <DayCell key={date} d={d} today={today} input={input} tight={tight} />;
        })}
      </div>
    </div>
  );
}

function SkeletonCell({ tight }: { tight?: boolean }) {
  return (
    <div className={cn(CELL, tight && TIGHT, "awc-top ks-sk")} aria-hidden>
      <div className="flex items-start gap-1">
        <Bone w={34} h={tight ? 20 : 26} r={6} className="max-md:h-4 max-md:w-5" />
        <span className="ml-auto flex flex-col items-end gap-1.5 max-md:hidden">
          <Bone w={46} h={tight ? 18 : 22} r={5} />
          <Bone w={28} h={11} />
        </span>
      </div>
      <div className="mt-auto max-md:hidden">
        <Bone w={36} h={10} />
      </div>
    </div>
  );
}

function DayCell({ d, today, input, tight }: { d: CalendarDay; today: string; input: DayInput; tight: boolean }) {
  const st = dayStatus(d, today);
  const past = d.date < today;
  const isToday = d.date === today;
  const multi = input.sel.has(d.date);
  const ahead = useAhead()(d.date);
  return (
    <div
      role="gridcell"
      tabIndex={0}
      aria-label={dayLabel(d, today)}
      aria-selected={multi || input.picked === d.date}
      {...input.bind(d.date)}
      className={cn(
        CELL,
        tight && TIGHT,
        "awc-cell awc-top cursor-pointer outline-none focus-visible:shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--ring)]",
        ks(d, today),
        past && "past awc-dim",
        !d.active && "awc-hatch",
        ahead && "awc-ahead",
        input.picked === d.date && !multi && "sel",
        multi && "msel"
      )}
    >
      <div className="flex min-w-0 items-start gap-1">
        <span
          className={cn(
            "text-[calc(var(--aw-px)*28)] leading-none font-bold tracking-[-0.045em] tabular-nums max-md:text-[calc(var(--aw-px)*17)]",
            tight && "text-[calc(var(--aw-px)*22)]",
            past && "text-muted-foreground",
            isSunday(d.date) && !isToday && "awc-sun",
            isSunday(d.date) && !isToday && past && "opacity-60",
            isToday && "awc-acc-bg -mt-0.5 -ml-[calc(var(--aw-px)*3)] rounded-lg px-1.5 pt-0.5 pb-[calc(var(--aw-px)*3)] max-md:rounded-md max-md:px-1"
          )}
        >
          {dayNum(d.date)}
        </span>
        {d.active && (
          <span className="ml-auto flex min-w-0 flex-col items-end gap-1 max-md:hidden">
            {/* Short rows: the new price only (its tag shows it changed); the bookings go to the bottom line. */}
            <DayPrice d={d} small={tight} noOld={tight} />
            {!tight && <Bookings n={d.bookings} />}
          </span>
        )}
      </div>
      <div className={cn("mt-auto flex min-h-[calc(var(--aw-px)*22)] min-w-0 items-center gap-1.5 max-md:min-h-0", tight && "min-h-5")}>
        {d.active ? (
          <>
            <Seats d={d} today={today} className="max-md:text-[calc(var(--aw-px)*10)]" />
            {tight && <Bookings n={d.bookings} className="max-md:hidden" />}
          </>
        ) : (
          <span className="flex min-w-0 flex-col items-start gap-1 max-md:hidden">
            <InactiveTag />
            <small hidden={tight} className="max-w-full truncate text-[calc(var(--aw-px)*11)] text-muted-foreground" title="Not offered on the form">
              Not on the form
            </small>
          </span>
        )}
        {multi ? (
          <IconTickSquare strong className="ml-auto size-4 text-primary" />
        ) : (
          isCustom(d) && <Ring className="awc-hide-hover ml-auto max-md:hidden" />
        )}
        {!multi && (
          <button
            type="button"
            aria-label={`Actions for ${d.date}`}
            onClick={(e) => {
              e.stopPropagation();
              input.more(d.date, e.currentTarget);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="awc-more absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"
          >
            <IconMore className="size-3.5" />
          </button>
        )}
      </div>
      {st === "full" && <span className="sr-only">Full</span>}
    </div>
  );
}
