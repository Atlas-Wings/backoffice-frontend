"use client";

import Link from "next/link";
import { useRef } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Assigned } from "@/components/app/bookings/parts";
import { timeShort, timeText } from "@/lib/bookings";
import { lineName, seatsLoad, type CalDay, type DayBooking } from "@/lib/calendar";
import { limitText } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { Bar, shortDay, useFitRows } from "@/components/app/products/calendar/cal-kit";
import { LINE, StatusDot, Thumb, bookingsWord, peopleText } from "./gc-kit";
import { DayTags } from "./gc-month";

const ROW = "grid grid-cols-[calc(var(--aw-px)*72)_minmax(0,1.6fr)_minmax(0,1fr)_calc(var(--aw-px)*104)] items-center gap-3 border-b border-l-[calc(var(--aw-px)*3)] px-4 py-3 last:border-b-0";
/** A day with a time slot booking: the time column fits "18:00–03:00 +1" (one width for the whole list, so the rows line up). */
const WIDE = "grid-cols-[calc(var(--aw-px)*132)_minmax(0,1.6fr)_minmax(0,1fr)_calc(var(--aw-px)*104)]";
/** True when a booking shows its time-slot hours (wider than a start time). */
const hasHours = (list: DayBooking[] | null) => !!list?.some((b) => !b.startTime && b.scheduleMode === "open" && !!b.scheduleWindows?.length);

/**
 * Day (design v1 §3): one row per booking (time · product + customer + people ·
 * driver or car · status), and on the right the seats per product that day.
 */
export function DayList({ date, day, list, imageOf, today, onPeek }: { date: string; day: CalDay | null; list: DayBooking[] | null; imageOf: (productId: string) => string | null; today: string; onPeek: (b: DayBooking, el: HTMLElement) => void }) {
  // Fill the screen like Week and Month (owner): the box is at least as tall as the space
  // left under the toolbar; a long day just makes it taller. The wrapper is what gets
  // measured, so the box itself is the "row" and has no head.
  const ref = useRef<HTMLDivElement>(null);
  const h = useFitRows(ref, 1, 360);
  return (
    <div ref={ref}>
    <div style={h ? { minHeight: h } : undefined} className="grid min-h-[calc(var(--aw-px)*360)] grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*280)] overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card max-xl:grid-cols-1 max-xl:grid-rows-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col border-r max-xl:border-r-0 max-xl:border-b">
        {!list ? (
          Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={cn(ROW, "border-l-transparent")} aria-hidden>
              <Bone w={48} h={18} />
              <span className="flex items-center gap-3">
                <Bone w={34} h={34} r={8} />
                <span className="flex flex-col gap-1.5">
                  <Bone w={150} h={11} />
                  <Bone w={110} h={9} />
                </span>
              </span>
              <Bone w={90} h={11} />
              <Bone w={70} h={11} />
            </div>
          ))
        ) : list.length ? (
          list.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={(e) => onPeek(b, e.currentTarget)}
              className={cn(ROW, hasHours(list) && WIDE, "w-full text-left outline-none hover:bg-muted/50 focus-visible:bg-muted/60", LINE[b.status])}
            >
              <b title={timeText(b)} className={cn("truncate text-[calc(var(--aw-px)*17)] font-semibold tabular-nums", b.status === "CANCELLED" && "text-muted-foreground line-through")}>{timeShort(b)}</b>
              <span className="flex min-w-0 items-center gap-3">
                <Thumb url={b.imageUrl} size={34} className="rounded-lg" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[calc(var(--aw-px)*13)] font-semibold">{b.productName}</span>
                  <span className="truncate text-[calc(var(--aw-px)*12)] text-muted-foreground">
                    {b.customerName} · {peopleText(b.peopleCount)}
                  </span>
                </span>
              </span>
              <span className="min-w-0 text-[calc(var(--aw-px)*12.5)]">
                <Assigned fleet={b.assignedTo} />
              </span>
              <StatusDot status={b.status} />
            </button>
          ))
        ) : (
          <p className="my-auto px-4 py-10 text-center text-[calc(var(--aw-px)*13)] text-muted-foreground">{day?.stopped ? "Reservations are stopped this day. No bookings." : "No bookings this day."}</p>
        )}
      </div>
      <SeatsPanel date={date} day={day} imageOf={imageOf} today={today} />
    </div>
    </div>
  );
}

/** Seats per option of a day (desktop: beside the list; phones: under the cards). */
export function SeatsPanel({ date, day, imageOf, today }: { date: string; day: CalDay | null; imageOf: (productId: string) => string | null; today: string }) {
  return (
    <aside className="flex flex-col gap-3 p-4">
      <h3 className="text-[calc(var(--aw-px)*12.5)] font-semibold text-muted-foreground">Seats on {shortDay(date)}</h3>
      {day && <DayTags d={day} />}
      <ul className="flex flex-col gap-2.5">
        {!day
          ? [0, 1, 2, 3].map((i) => (
              <li key={i} className="flex items-center gap-2">
                <Bone w={14} h={14} r={4} />
                <Bone w={100} h={10} />
                <Bone w={50} h={4} className="ml-auto" />
              </li>
            ))
          : day.products.map((p) => {
              const st = date < today ? "ks-past" : `ks-${seatsLoad(p)}`;
              return (
                <li key={`${p.productId}:${p.optionId ?? ""}`} className={cn("grid grid-cols-[calc(var(--aw-px)*14)_minmax(0,1fr)_calc(var(--aw-px)*56)_calc(var(--aw-px)*44)] items-center gap-2 text-[calc(var(--aw-px)*12.5)]", st)}>
                  <Thumb url={imageOf(p.productId)} />
                  <Link href={`/products/${p.productId}/calendar`} className="min-w-0 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" title={`Open the calendar of ${lineName(p)}`}>
                    {/* The option first (its own seats), the product under it. */}
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="truncate font-medium">{p.optionName ?? p.productName}</span>
                      {p.optionName && <span className="truncate text-[calc(var(--aw-px)*11)] text-muted-foreground">{p.productName}</span>}
                    </span>
                  </Link>
                  {!p.open ? <span className="col-span-2 text-right text-[calc(var(--aw-px)*11.5)] text-muted-foreground">Stopped</span> : (
                    <>
                      <Bar value={p.seatsTaken} max={p.seatsLimit} />
                      <span className={cn("text-right text-muted-foreground tabular-nums", seatsLoad(p) === "full" && date >= today && "awc-bad font-semibold")}>
                        {p.seatsTaken}/{limitText(p.seatsLimit)}
                      </span>
                    </>
                  )}
                </li>
              );
            })}
      </ul>
      <p className="text-[calc(var(--aw-px)*12)] text-muted-foreground">One line per option (each has its own seats). Click one to open its product calendar.</p>
    </aside>
  );
}

/** Phone: the bookings of the day as two-line cards. */
export function DayCards({ list, onOpen }: { list: DayBooking[] | null; onOpen: (b: DayBooking) => void }) {
  if (!list)
    return (
      <div className="flex flex-col overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex gap-3 border-b px-4 py-4 last:border-b-0" aria-hidden>
            <Bone w={52} h={20} />
            <span className="flex flex-1 flex-col gap-2">
              <Bone w="80%" h={12} />
              <Bone w="55%" h={10} />
            </span>
          </div>
        ))}
      </div>
    );
  if (!list.length) return <p className="rounded-[calc(var(--radius)*1.3)] border bg-card px-4 py-8 text-center text-[calc(var(--aw-px)*14)] text-muted-foreground">No bookings this day.</p>;
  return (
    <div className="flex flex-col overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card">
      {list.map((b) => (
        <button
          key={b.id}
          type="button"
          onClick={() => onOpen(b)}
          className={cn("grid grid-cols-[calc(var(--aw-px)*64)_minmax(0,1fr)] gap-x-3", hasHours(list) && "grid-cols-[calc(var(--aw-px)*144)_minmax(0,1fr)]", "gap-y-1.5 border-b border-l-4 px-4 py-3.5 text-left outline-none last:border-b-0 focus-visible:bg-muted/60", LINE[b.status])}
        >
          <b title={timeText(b)} className={cn("row-span-3 truncate pt-0.5 text-[calc(var(--aw-px)*18)] font-semibold tabular-nums", b.status === "CANCELLED" && "text-muted-foreground line-through")}>{timeShort(b)}</b>
          <span className="flex min-w-0 items-start justify-between gap-2">
            <span className="truncate text-[calc(var(--aw-px)*15)] font-semibold">{b.productName}</span>
            <StatusDot status={b.status} className="text-[calc(var(--aw-px)*13.5)]" />
          </span>
          <span className="truncate text-[calc(var(--aw-px)*13.5)] text-muted-foreground">
            {b.customerName} · {peopleText(b.peopleCount)}
          </span>
          <span className="text-[calc(var(--aw-px)*13.5)]">
            <Assigned fleet={b.assignedTo} />
          </span>
        </button>
      ))}
    </div>
  );
}

export const dayTitle = (bookings: DayBooking[] | null) => (bookings ? `${bookingsWord(bookings.length)} · ${peopleText(bookings.reduce((n, b) => n + b.peopleCount, 0))}` : "");
