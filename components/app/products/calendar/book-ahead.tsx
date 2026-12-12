"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";

// Form settings › "Book up to" (dates.maxMonthsAhead): days after today + N months are not open for
// bookings yet. Both calendars still show them, muted and hatched ("awc-ahead" in calendar.css).

export type BookAhead = { months: number; last: string } | null;

/** today + N months, same day (the end of a shorter month when it has no such day). */
export function lastBookable(today: string, months: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const t = new Date(Date.UTC(y, m - 1 + months, Math.min(d, end)));
  return t.toISOString().slice(0, 10);
}

/** Reads the setting once (GET /config/form-settings). No access or no answer: no limit. */
export function useBookAhead(today: string, skip?: boolean): BookAhead {
  const [months, setMonths] = useState<number | null>(null);
  useEffect(() => {
    if (skip) return;
    let live = true;
    api<{ dates?: { maxMonthsAhead?: number } }>("/config/form-settings").then(
      (s) => live && setMonths(typeof s?.dates?.maxMonthsAhead === "number" ? s.dates.maxMonthsAhead : null),
      () => live && setMonths(null)
    );
    return () => {
      live = false;
    };
  }, [skip]);
  return months ? { months, last: lastBookable(today, months) } : null;
}

export const BookAheadContext = createContext<BookAhead>(null);
/** True when the day is after the "book up to" limit (shown muted, not open for new bookings). */
export function useAhead() {
  const b = useContext(BookAheadContext);
  return (date: string) => Boolean(b && date > b.last);
}
/** "Not open yet — bookings open up to 6 months ahead." */
export const aheadNote = (months: number) => `Not open yet — bookings open up to ${months} ${months === 1 ? "month" : "months"} ahead.`;

/** The note above a view, when some of its days `to` are after the limit (nothing otherwise). */
export function AheadNote({ to, className }: { to: string; className?: string }) {
  const b = useContext(BookAheadContext);
  if (!b || to <= b.last) return null;
  return <p className={cn("mb-3 inline-flex items-center gap-2 rounded-md bg-muted/60 px-2.5 py-1.5 text-[calc(var(--aw-px)*12.5)] text-muted-foreground", className)}>{aheadNote(b.months)}</p>;
}
