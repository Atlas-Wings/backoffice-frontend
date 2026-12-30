"use client";

import { useAhead } from "@/components/app/products/calendar/book-ahead";
import { useRef } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Assigned } from "@/components/app/bookings/parts";
import { timeShort, timeText } from "@/lib/bookings";
import { dayLoad, type CalDay, type DayBooking } from "@/lib/calendar";
import { addDays } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconPeople, IconTickSquare } from "@/components/app/products/icons";
import type { DayInput } from "@/components/app/products/calendar/cal-input";
import { SUN, WD, dayMonth, dayNum, useFitRows } from "@/components/app/products/calendar/cal-kit";
import { Counts, LINE, NEW_TINT, Thumb, bookingsWord, peopleText } from "./gc-kit";
import { DayTags } from "./gc-month";

/** A booking card of the Week: time + people, the product, the driver or car (or amber "Not assigned"). */
export function WeekCard({ b, onPeek }: { b: DayBooking; onPeek: (b: DayBooking, el: HTMLElement) => void }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onPeek(b, e.currentTarget);
      }}
      title={`${timeText(b)} · ${b.productName} · ${peopleText(b.peopleCount)} · ${b.customerName}`}
      className={cn("flex w-full min-w-0 flex-col gap-1 rounded-md border border-l-[calc(var(--aw-px)*3)] bg-card px-2 py-1.5 text-left text-[calc(var(--aw-px)*12)] outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring", LINE[b.status], b.status === "NEW" && NEW_TINT)}
    >
      <span className="flex items-center justify-between gap-1">
        <b className={cn("min-w-0 truncate text-[calc(var(--aw-px)*13)] font-semibold tabular-nums", b.status === "CANCELLED" && "line-through")}>{timeShort(b)}</b>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[calc(var(--aw-px)*11)] text-muted-foreground tabular-nums">
          <IconPeople className="size-3" />
          {b.peopleCount}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5 font-medium">
        <Thumb url={b.imageUrl} size={11} />
        <span className="truncate">{b.productName}</span>
      </span>
      <span className="min-w-0 truncate text-[calc(var(--aw-px)*11.5)] text-muted-foreground [&_.inline-grid]:size-[calc(var(--aw-px)*18)]!">
        <Assigned fleet={b.assignedTo} />
      </span>
    </button>
  );
}

/**
 * Week (design v1 §3): 7 columns. The head = the v3 day head (number, top border,
 * bookings · people, tags); under it the bookings by time (columns, not an hour grid).
 */
export function WeekGrid({ monday, days, bookings, today, input, onPeek, onDay }: { monday: string; days: Map<string, CalDay> | null; bookings: Map<string, DayBooking[]>; today: string; input: DayInput; onPeek: (b: DayBooking, el: HTMLElement) => void; onDay: (date: string) => void }) {
  const list = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const ahead = useAhead();
  // Fit the screen: the columns fill the height left; a long day scrolls inside its column.
  const ref = useRef<HTMLDivElement>(null);
  const h = useFitRows(ref, 1, 300);
  return (
    <div ref={ref} className="grid grid-cols-7 overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card select-none" role="grid">
      {list.map((date, i) => {
        const d = days?.get(date);
        const load = d ? dayLoad(d, today) : null;
        const stopped = !!d?.stopped;
        const multi = input.sel.has(date);
        return (
          <div key={date} style={h ? { height: h } : undefined} className={cn("flex min-h-[calc(var(--aw-px)*300)] min-w-0 flex-col border-r last:border-r-0", stopped && "awc-hatch", date < today && "bg-muted/25")}>
            <div
              role="columnheader"
              tabIndex={0}
              aria-label={d ? `${dayMonth(date)}, ${bookingsWord(d.bookingCount)}, ${peopleText(d.peopleCount)}` : dayMonth(date)}
              aria-selected={multi}
              {...input.bind(date)}
              className={cn("awc-cell relative flex min-h-[calc(var(--aw-px)*78)] cursor-pointer flex-col gap-1.5 border-b px-2.5 pt-3 pb-2 outline-none focus-visible:shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--ring)]", load && !stopped ? `awc-top ks-${load}` : "awc-top ks-sk", stopped && "bg-transparent", ahead(date) && "awc-ahead", multi && "msel")}
            >
              <span className="flex items-start justify-between gap-1">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (input.selecting) input.bind(date).onClick(e);
                    else onDay(date);
                  }}
                  className="flex flex-col items-start rounded-md text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Open ${dayMonth(date)} in the Day view`}
                >
                  <b className={cn("text-[calc(var(--aw-px)*24)] leading-none font-bold tracking-[-0.04em] tabular-nums", date === today && "awc-acc-bg rounded-md px-1", date < today && "text-muted-foreground", i === SUN && date !== today && "awc-sun", i === SUN && date < today && "opacity-60")}>{dayNum(date)}</b>
                  <small className={cn("mt-0.5 text-[calc(var(--aw-px)*11)] text-muted-foreground", i === SUN && "awc-sun")}>{WD[i]}</small>
                </button>
                {d ? <Counts d={d} className="items-end text-right [&>span]:justify-end" /> : <Bone w={28} h={20} />}
              </span>
              {d && <DayTags d={d} />}
              {multi && <IconTickSquare strong className="absolute right-2 bottom-2 size-4 text-primary" />}
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain p-1.5 [&>*]:shrink-0">
              {!d
                ? [0, 1, 2].map((k) => <Bone key={k} w="100%" h={64} r={6} />)
                : (bookings.get(date) ?? []).map((b) => <WeekCard key={b.id} b={b} onPeek={onPeek} />)}
              {d && !(bookings.get(date) ?? []).length && <p className="px-1 py-2 text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{stopped ? "Stopped" : "No bookings"}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
