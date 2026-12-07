"use client";

import { Bone } from "@/components/app/data-table/parts";
import { addDays, dayStatus, isCustom, mondayOf, monthEnd, monthStart, type CalendarDay } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconMore, IconTickSquare } from "../icons";
import type { DayInput } from "./cal-input";
import { Bookings, DayPrice, InactiveTag, MONTHS, Ring, Seats, WD, dayLabel, dayNum, ks } from "./cal-kit";

/** The days the month grid shows: full weeks, Monday first (other months fill the gaps). */
export function monthGrid(month: string) {
  const from = mondayOf(monthStart(month));
  const end = monthEnd(month);
  const to = addDays(mondayOf(end), 6);
  return { from, to };
}

const CELL = "relative flex min-h-[124px] min-w-0 flex-col gap-1.5 border-r border-b px-2.5 pt-3 pb-2 nth-[7n]:border-r-0 max-md:min-h-[64px] max-md:px-1.5 max-md:pt-2.5 max-md:pb-1";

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

  return (
    <div className="overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card select-none">
      <div className="grid grid-cols-7 border-b" aria-hidden>
        {WD.map((w) => (
          <span key={w} className="px-3 py-2.5 text-[11.5px] font-semibold tracking-[0.04em] text-muted-foreground uppercase max-md:px-0 max-md:text-center">
            <span className="max-md:hidden">{w}</span>
            <span className="md:hidden">{w[0]}</span>
          </span>
        ))}
      </div>
      <div className={cn("grid grid-cols-7", rows === 6 ? "[&>*:nth-last-child(-n+7)]:border-b-0" : "[&>*:nth-last-child(-n+7)]:border-b-0")} role="grid" aria-label={`${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`}>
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
                className={cn(CELL, "items-start bg-muted/30 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
              >
                {days ? (
                  <>
                    <span className="text-[22px] leading-none font-semibold tracking-[-0.04em] text-muted-foreground/50 tabular-nums max-md:text-[15px]">{dayNum(date)}</span>
                    <small className="text-[10.5px] font-medium tracking-[0.04em] text-muted-foreground/70 uppercase max-md:hidden">{mm.slice(0, 3)}</small>
                  </>
                ) : (
                  <Bone w={24} h={20} r={5} />
                )}
              </button>
            );
          }
          const d = days?.get(date);
          if (!d) return <SkeletonCell key={date} />;
          return <DayCell key={date} d={d} today={today} input={input} />;
        })}
      </div>
    </div>
  );
}

function SkeletonCell() {
  return (
    <div className={cn(CELL, "awc-top ks-sk")} aria-hidden>
      <div className="flex items-start gap-1">
        <Bone w={34} h={26} r={6} className="max-md:h-4 max-md:w-5" />
        <span className="ml-auto flex flex-col items-end gap-1.5 max-md:hidden">
          <Bone w={46} h={22} r={5} />
          <Bone w={28} h={11} />
        </span>
      </div>
      <div className="mt-auto max-md:hidden">
        <Bone w={36} h={10} />
      </div>
    </div>
  );
}

function DayCell({ d, today, input }: { d: CalendarDay; today: string; input: DayInput }) {
  const st = dayStatus(d, today);
  const past = d.date < today;
  const isToday = d.date === today;
  const multi = input.sel.has(d.date);
  return (
    <div
      role="gridcell"
      tabIndex={0}
      aria-label={dayLabel(d, today)}
      aria-selected={multi || input.picked === d.date}
      {...input.bind(d.date)}
      className={cn(
        CELL,
        "awc-cell awc-top cursor-pointer outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]",
        ks(d, today),
        past && "past awc-dim",
        !d.active && "awc-hatch",
        input.picked === d.date && !multi && "sel",
        multi && "msel"
      )}
    >
      <div className="flex min-w-0 items-start gap-1">
        <span
          className={cn(
            "text-[28px] leading-none font-bold tracking-[-0.045em] tabular-nums max-md:text-[17px]",
            past && "text-muted-foreground",
            isToday && "awc-acc-bg -mt-0.5 -ml-[3px] rounded-lg px-1.5 pt-0.5 pb-[3px] max-md:rounded-md max-md:px-1"
          )}
        >
          {dayNum(d.date)}
        </span>
        {d.active && (
          <span className="ml-auto flex min-w-0 flex-col items-end gap-1 max-md:hidden">
            <DayPrice d={d} />
            <Bookings n={d.bookings} />
          </span>
        )}
      </div>
      <div className="mt-auto flex min-h-[22px] min-w-0 items-center gap-1.5 max-md:min-h-0">
        {d.active ? (
          <Seats d={d} today={today} className="max-md:text-[10px]" />
        ) : (
          <span className="flex min-w-0 flex-col items-start gap-1 max-md:hidden">
            <InactiveTag />
            <small className="max-w-full truncate text-[11px] text-muted-foreground" title="Not offered on the form">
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
