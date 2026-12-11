"use client";

import type { MouseEvent } from "react";
import { addMonths, dayList, dayStatus, monthEnd, weekday, type CalendarDay } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import type { DayInput } from "./cal-input";
import { MONTHS, WD, dayNum, dayLabel, monthName } from "./cal-kit";

/** The 12 months from `start` (owner: rolling, from this month). */
export const yearMonths = (start: string) => Array.from({ length: 12 }, (_, i) => addMonths(start, i));
export const yearRange = (start: string) => ({ from: start, to: monthEnd(addMonths(start, 11)) });
/** "December 2026 – November 2027". */
export const yearTitle = (start: string) => `${monthName(start)} – ${monthName(addMonths(start, 11))}`;

type Sq = "none" | "ok" | "warn" | "full" | "past" | "off" | "sk";
function squareOf(d: CalendarDay | undefined, today: string): Sq {
  if (!d) return "sk";
  const st = dayStatus(d, today);
  if (st === "ok" && d.seatsTaken === 0) return "none";
  return st;
}

/**
 * Year: each day a small square tinted by seats (grey = no bookings yet, green, amber,
 * red, hatched = inactive, faded = past), a dot = price changed, a ring = today.
 * Click a month name = that month in the Month view; Shift-click it = select the whole month.
 */
export function YearGrid({
  start,
  days,
  today,
  input,
  onOpenMonth,
  onSelectMonth,
}: {
  start: string;
  days: Map<string, CalendarDay> | null;
  today: string;
  input: DayInput;
  onOpenMonth: (month: string) => void;
  onSelectMonth: (dates: string[]) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-x-[calc(var(--aw-px)*26)] gap-y-[calc(var(--aw-px)*22)] select-none max-lg:grid-cols-3 max-md:grid-cols-2 max-md:gap-3">
      {yearMonths(start).map((m) => {
        const list = dayList(m, monthEnd(m));
        const open = list.filter((d) => d >= today);
        const whole = open.length > 0 && open.every((d) => input.sel.has(d));
        const y = m.slice(0, 4);
        const first = m === start || m.slice(5, 7) === "01";
        const name = MONTHS[Number(m.slice(5, 7)) - 1];
        const clickName = (e: MouseEvent) => {
          if (e.shiftKey) onSelectMonth(open);
          else onOpenMonth(m);
        };
        return (
          <section key={m} className={cn("ky-m flex flex-col gap-1.5 rounded-[var(--radius)] p-1.5 max-md:border max-md:bg-card max-md:p-2", whole && "msel")} aria-label={`${name} ${y}`}>
            <button
              type="button"
              onClick={clickName}
              title={`Open ${name} ${y} in the Month view (Shift-click: select the whole month)`}
              className="self-start rounded-sm px-0.5 text-left text-[calc(var(--aw-px)*13.5)] font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {name}
              {first && <small className="font-semibold text-muted-foreground tabular-nums"> {y}</small>}
            </button>
            <div className="grid grid-cols-7 gap-[calc(var(--aw-px)*3)] max-md:gap-0.5">
              {WD.map((w) => (
                <span key={w} className="text-center text-[calc(var(--aw-px)*9.5)] font-semibold text-muted-foreground" aria-hidden>
                  {w[0]}
                </span>
              ))}
              {Array.from({ length: weekday(m) }, (_, i) => (
                <span key={`e${i}`} />
              ))}
              {list.map((date) => {
                const d = days?.get(date);
                const sq = squareOf(d, today);
                const changed = !!d && d.price != null && d.basePrice != null && d.price !== d.basePrice;
                if (!d)
                  return (
                    <span key={date} className="ky-d ks-sk" aria-hidden>
                      {dayNum(date)}
                    </span>
                  );
                return (
                  <span
                    key={date}
                    role="button"
                    tabIndex={0}
                    aria-label={`${dayLabel(d, today)}${changed ? ", price changed" : ""}`}
                    aria-pressed={input.sel.has(date)}
                    {...input.bind(date)}
                    className={cn("ky-d", `ks-${sq}`, changed && "ch", date === today && "today", input.sel.has(date) && "msel", input.picked === date && !input.sel.has(date) && "sel")}
                  >
                    {dayNum(date)}
                  </span>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
