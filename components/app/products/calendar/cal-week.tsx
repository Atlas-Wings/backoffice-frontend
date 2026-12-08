"use client";

import { Bone } from "@/components/app/data-table/parts";
import { IconInfoCircle } from "@/components/app/products/icons";
import { addDays, dayStatus, isCustom, type CalendarDay } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconTickSquare } from "../icons";
import type { DayInput } from "./cal-input";
import { Bookings, DayPrice, InactiveTag, Ring, SUN, Seats, WD, bookingsText, dayLabel, seatsText, dayNum, ks } from "./cal-kit";

const COLS = "grid grid-cols-[70px_repeat(7,minmax(0,1fr))] max-md:grid-cols-[52px_repeat(7,minmax(84px,1fr))]";

/** Week: rows = start times, columns = the 7 days; the day headers use the v3 cell rules. */
export function WeekGrid({ monday, days, today, times, seatsPerDay, input }: { monday: string; days: Map<string, CalendarDay> | null; today: string; times: string[] | null; seatsPerDay: number | null; input: DayInput }) {
  const list = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <div className="overflow-x-auto rounded-[calc(var(--radius)*1.3)] border bg-card select-none">
      <div className="min-w-0 max-md:min-w-[640px]">
        <div className={cn(COLS, "border-b")}>
          <span />
          {list.map((date, i) => {
            const d = days?.get(date);
            if (!d)
              return (
                <div key={date} className="awc-top ks-sk flex flex-col gap-2 border-l px-2.5 pt-3 pb-2" aria-hidden>
                  <span className="flex items-start justify-between">
                    <Bone w={26} h={24} r={5} />
                    <Bone w={44} h={20} r={5} />
                  </span>
                  <Bone w={34} h={10} />
                </div>
              );
            const multi = input.sel.has(date);
            const past = date < today;
            return (
              <div
                key={date}
                role="button"
                tabIndex={0}
                aria-label={dayLabel(d, today)}
                aria-pressed={multi}
                {...input.bind(date)}
                className={cn(
                  "awc-cell awc-top grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-1 gap-y-0.5 border-l px-2.5 pt-3 pb-2 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]",
                  ks(d, today),
                  past && "past awc-dim",
                  !d.active && "awc-hatch",
                  input.picked === date && !multi && "sel",
                  multi && "msel"
                )}
              >
                <span className="flex flex-col">
                  <b className={cn("text-[24px] leading-none font-bold tracking-[-0.045em] tabular-nums", past && "text-muted-foreground", i === SUN && date !== today && "awc-sun", i === SUN && date !== today && past && "opacity-60", date === today && "awc-acc-bg -ml-[3px] self-start rounded-[7px] px-[5px] pt-0.5 pb-[3px]")}>{dayNum(date)}</b>
                  <small className={cn("mt-1 text-[11px] text-muted-foreground", i === SUN && "awc-sun")}>{WD[i]}</small>
                </span>
                {d.active ? (
                  <span className="ml-auto flex min-w-0 flex-col items-end gap-1">
                    <DayPrice d={d} small />
                    <Bookings n={d.bookings} />
                  </span>
                ) : (
                  <InactiveTag className="ml-auto" />
                )}
                <span className="col-span-2 mt-1.5 flex items-center gap-1.5">
                  {d.active ? <Seats d={d} today={today} /> : <small className="text-[11px] text-muted-foreground">Not on the form</small>}
                  {multi ? <IconTickSquare strong className="ml-auto size-4 text-primary" /> : isCustom(d) && <Ring className="ml-auto" />}
                </span>
              </div>
            );
          })}
        </div>
        {(times ?? ["", "", ""]).map((t, ti) => (
          <div key={t || ti} className={cn(COLS, "min-h-[86px] border-b")}>
            <span className="px-3 py-2.5 text-[12px] font-semibold text-muted-foreground tabular-nums max-md:px-2">{t || <Bone w={34} h={10} />}</span>
            {list.map((date) => {
              const d = days?.get(date);
              if (!d || !t) return <span key={date} className="m-1.5 rounded-[calc(var(--radius)*0.8)] bg-muted/50" aria-hidden />;
              const slot = d.startTimes?.find((s) => s.time === t) ?? { time: t, seats: 0, bookings: 0 };
              const full = dayStatus(d, today) === "full";
              if (!d.active || !slot || slot.seats === 0)
                return (
                  <span key={date} className="m-1.5 px-2.5 py-2 text-[12px] text-muted-foreground">
                    —
                  </span>
                );
              return (
                <span
                  key={date}
                  className={cn(
                    "m-1.5 flex flex-col gap-0.5 rounded-[calc(var(--radius)*0.8)] border-l-[3px] px-2.5 py-2 text-[12px]",
                    full ? "border-l-destructive bg-destructive/8" : "border-l-foreground bg-foreground/[0.07]",
                    date < today && "opacity-60"
                  )}
                >
                  <b className="font-semibold tabular-nums">{seatsText(slot.seats)}</b>
                  <small className="text-[11px] text-muted-foreground tabular-nums">{bookingsText(slot.bookings)}</small>
                </span>
              );
            })}
          </div>
        ))}
        <p className="flex items-center gap-1.5 px-3.5 py-3 text-[12px] text-muted-foreground">
          <IconInfoCircle className="size-[13px]" />
          {seatsPerDay != null ? `The seats limit is per day (${seatsPerDay}), so a start time has no limit of its own.` : "The seats limit is per day, so a start time has no limit of its own."}
        </p>
      </div>
    </div>
  );
}
