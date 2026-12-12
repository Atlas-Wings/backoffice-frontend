"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { addDays, calendarApi, calendarError, dayTimes, daysBetween, isCustom, weekday, type CalendarDay } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconMore, IconTickSquare } from "../icons";
import type { DayInput } from "./cal-input";
import { Bar, Bookings, DayPrice, InactiveTag, Ring, Seats, WD, dayLabel, dayNum, ks } from "./cal-kit";
import { sp } from "@/lib/px";

const CHUNK = 28;
const MAX_DAYS = 182;

/** The agenda's days: 4 weeks from `start`, then 4 more each time the list end comes into view. */
export function useAgenda(id: string, start: string, ver: number, off = false, optionId: string | null = null) {
  const [st, setSt] = useState<{ key: string; days: CalendarDay[]; end: string; error: string | null }>({ key: "", days: [], end: "", error: null });
  const [busy, setBusy] = useState(false);
  const span = useRef<{ start: string; end: string } | null>(null);
  const [tries, setTries] = useState(0);
  const key = `${id}|${optionId ?? ""}|${start}|${ver}|${tries}`;
  useEffect(() => {
    if (off) return;
    let live = true;
    // After a change: load the same span again (the list keeps its length and scroll).
    const end = span.current?.start === start ? span.current.end : addDays(start, CHUNK - 1);
    calendarApi.range(id, start, end, optionId).then(
      (r) => {
        if (!live) return;
        span.current = { start, end };
        setSt({ key, days: r.days, end, error: null });
      },
      (e) => live && setSt({ key, days: [], end: "", error: calendarError(e) })
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, off]);
  const fresh = st.key === key;
  const sameStart = st.key.startsWith(`${id}|${optionId ?? ""}|${start}|`);
  const days = fresh || sameStart ? st.days : null;
  const canMore = !!days && !!st.end && daysBetween(start, st.end) + 1 < MAX_DAYS;
  const more = useCallback(() => {
    const s = span.current;
    if (busy || !s || s.start !== start || daysBetween(start, s.end) + 1 >= MAX_DAYS) return;
    setBusy(true);
    const from = addDays(s.end, 1);
    const to = addDays(s.end, CHUNK);
    calendarApi.range(id, from, to, optionId).then(
      (r) => {
        if (span.current?.start !== start) return;
        span.current = { start, end: to };
        setSt((x) => ({ ...x, days: [...x.days, ...r.days], end: to }));
        setBusy(false);
      },
      () => setBusy(false)
    );
  }, [busy, id, start, optionId]);
  const retry = useCallback(() => setTries((n) => n + 1), []);
  return { days, error: fresh ? st.error : null, more, busy, canMore, retry, loading: !off && !fresh };
}

/** Calls `onSeen` when the element scrolls into view (the agenda's "load more"). */
function useSeen(onSeen: () => void, on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && onSeen(), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [onSeen, on]);
  return ref;
}

function MoreRow({ busy, canMore, onMore }: { busy: boolean; canMore: boolean; onMore: () => void }) {
  const ref = useSeen(onMore, canMore && !busy);
  if (!canMore) return <p className="py-4 text-center text-[calc(var(--aw-px)*12.5)] text-muted-foreground">The next 6 months are on the list. Use › or the Month view for later days.</p>;
  return (
    <div ref={ref} className="flex items-center justify-center gap-2 py-3.5 text-[calc(var(--aw-px)*12.5)] text-muted-foreground" role="status">
      <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-border border-t-muted-foreground motion-reduce:animate-none" />
      Loading the next days…
    </div>
  );
}

const ROW = "grid items-center gap-3.5 pr-3 pl-[calc(var(--aw-px)*18)]";
const cols = (n: number) => ({ gridTemplateColumns: `${sp(110)} ${sp(90)} repeat(${Math.max(1, n)}, minmax(0, 1fr)) ${sp(70)} ${sp(120)} ${sp(30)}` });

/** Desktop agenda (owner: layout A, compact rows): one 54px row per day, a week line between weeks. */
export function AgendaRows({
  days,
  today,
  times,
  input,
  busy,
  canMore,
  onMore,
}: {
  days: CalendarDay[] | null;
  today: string;
  times: string[];
  input: DayInput;
  busy: boolean;
  canMore: boolean;
  onMore: () => void;
}) {
  const n = times.length;
  return (
    <div className="overflow-hidden rounded-[calc(var(--radius)*1.2)] border bg-card select-none" role="table" aria-label="Days">
      <div className={cn(ROW, "h-9 border-b bg-muted/40 text-[calc(var(--aw-px)*11)] font-semibold tracking-[0.04em] text-muted-foreground uppercase")} style={cols(n)} role="row">
        <span role="columnheader">Day</span>
        <span role="columnheader">Seats</span>
        {(n ? times : [""]).map((t) => (
          <span key={t} role="columnheader" className="tabular-nums">
            {t}
          </span>
        ))}
        <span role="columnheader">Bookings</span>
        <span role="columnheader" className="text-right">
          Price
        </span>
        <span />
      </div>
      {!days
        ? Array.from({ length: 10 }, (_, i) => (
            <div key={i} className={cn(ROW, "awc-left ks-sk min-h-[calc(var(--aw-px)*54)] border-b")} style={cols(n)} aria-hidden>
              <Bone w={56} h={20} r={5} />
              <Bone w={40} h={11} />
              {(n ? times : [""]).map((t) => (
                <Bone key={t} w="80%" h={8} />
              ))}
              <Bone w={28} h={11} />
              <Bone w={46} h={22} r={5} className="ml-auto" />
              <span />
            </div>
          ))
        : days.map((d, i) => {
            const monday = weekday(d.date) === 0;
            const weekEnd = days.slice(i, i + 7).filter((x) => daysBetween(d.date, x.date) < 7);
            return (
              <Fragment key={d.date}>
                {monday && (
                  <div className="border-b bg-muted/25 px-[calc(var(--aw-px)*18)] py-[calc(var(--aw-px)*7)] text-[calc(var(--aw-px)*12)] font-semibold">
                    {weekTitle(d.date)}
                    <small className="font-normal text-muted-foreground tabular-nums"> · {weekEnd.reduce((a, x) => a + x.seatsTaken, 0)} seats taken</small>
                  </div>
                )}
                <AgendaRow d={d} today={today} times={times} input={input} />
              </Fragment>
            );
          })}
      {days && <MoreRow busy={busy} canMore={canMore} onMore={onMore} />}
    </div>
  );
}

function AgendaRow({ d, today, times, input }: { d: CalendarDay; today: string; times: string[]; input: DayInput }) {
  const multi = input.sel.has(d.date);
  const past = d.date < today;
  const isToday = d.date === today;
  return (
    <div
      role="row"
      tabIndex={0}
      aria-label={dayLabel(d, today)}
      aria-selected={multi || input.picked === d.date}
      {...input.bind(d.date)}
      style={cols(times.length)}
      className={cn(
        ROW,
        "awc-cell awc-left min-h-[calc(var(--aw-px)*54)] cursor-pointer border-b outline-none focus-visible:shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--ring)]",
        ks(d, today),
        past && "past awc-dim",
        !d.active && "awc-hatch",
        input.picked === d.date && !multi && "sel",
        multi && "msel"
      )}
    >
      <span className="flex items-baseline gap-[calc(var(--aw-px)*7)]">
        <b className={cn("text-[calc(var(--aw-px)*22)] leading-none font-bold tracking-[-0.045em] tabular-nums", past && "text-muted-foreground", isToday && "awc-acc-bg rounded-lg px-1.5 pt-0.5 pb-[calc(var(--aw-px)*3)]")}>{dayNum(d.date)}</b>
        <small className={cn("text-[calc(var(--aw-px)*12)] text-muted-foreground", isToday && "font-semibold text-foreground")}>{isToday ? "Today" : WD[weekday(d.date)]}</small>
      </span>
      {d.active ? (
        <>
          <span className="flex items-center gap-2">
            <Seats d={d} today={today} className="text-[calc(var(--aw-px)*13)]" />
            {isCustom(d) && <Ring />}
          </span>
          {(times.length ? times : [""]).map((t) => {
            const s = d.startTimes?.find((x) => x.time === t);
            return (
              <span key={t} className="grid grid-cols-[calc(var(--aw-px)*22)_minmax(0,1fr)] items-center gap-1.5 text-[calc(var(--aw-px)*12.5)]">
                <b className="font-semibold tabular-nums">{s?.seats ?? 0}</b>
                <Bar value={s?.seats ?? 0} max={d.seatsLimit == null ? null : d.seatsLimit / Math.max(1, times.length)} />
              </span>
            );
          })}
          <Bookings n={d.bookings} />
          <span className="flex items-center justify-end">
            <DayPrice d={d} row />
          </span>
        </>
      ) : (
        <span className="flex items-center gap-2.5" style={{ gridColumn: `2 / span ${times.length + 3}` }}>
          <InactiveTag />
          <small className="text-[calc(var(--aw-px)*12)] text-muted-foreground">Not offered on the form</small>
          {isCustom(d) && <Ring />}
        </span>
      )}
      {multi ? (
        <IconTickSquare strong className="size-4 text-primary" />
      ) : (
        <button
          type="button"
          aria-label={`Actions for ${d.date}`}
          onClick={(e) => {
            e.stopPropagation();
            input.more(d.date, e.currentTarget);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="awc-more grid size-6 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconMore className="size-3.5" />
        </button>
      )}
    </div>
  );
}

const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
/** "7 – 13 December", "28 December – 3 January". */
export function weekTitle(monday: string) {
  const end = addDays(monday, 6);
  const m1 = shortMonth.format(new Date(`${monday}T00:00:00Z`));
  const m2 = shortMonth.format(new Date(`${end}T00:00:00Z`));
  return m1 === m2 ? `${dayNum(monday)} – ${dayNum(end)} ${m2}` : `${dayNum(monday)} ${m1} – ${dayNum(end)} ${m2}`;
}

/** Phone agenda (owner: layout B): one card per day, the same v3 rules. Tap = the day, long-press = the menu. */
export function AgendaCards({ days, today, times, input, busy, canMore, onMore }: { days: CalendarDay[] | null; today: string; times: string[]; input: DayInput; busy: boolean; canMore: boolean; onMore: () => void }) {
  if (!days)
    return (
      <ul className="flex flex-col gap-2" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="awc-top ks-sk flex items-center gap-3 overflow-hidden rounded-[calc(var(--radius)*1.2)] border bg-card px-3 pt-[calc(var(--aw-px)*15)] pb-3">
            <span className="flex w-[calc(var(--aw-px)*50)] flex-col gap-1.5">
              <Bone w={30} h={22} r={5} />
              <Bone w={26} h={9} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Bone w={90} h={11} />
              <Bone w={160} h={9} />
            </span>
            <span className="flex flex-col items-end gap-1.5">
              <Bone w={48} h={22} r={5} />
              <Bone w={28} h={11} />
            </span>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="flex flex-col gap-2 select-none">
      {days.map((d) => {
        const multi = input.sel.has(d.date);
        const past = d.date < today;
        const isToday = d.date === today;
        return (
          <li
            key={d.date}
            id={`ag-${d.date}`}
            tabIndex={0}
            role="button"
            aria-label={dayLabel(d, today)}
            aria-pressed={multi}
            {...input.bind(d.date)}
            className={cn(
              "awc-cell awc-top flex scroll-mt-28 items-center gap-3 overflow-hidden rounded-[calc(var(--radius)*1.2)] border px-3 pt-[calc(var(--aw-px)*15)] pb-3 outline-none [-webkit-touch-callout:none] focus-visible:shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--ring)]",
              ks(d, today),
              past && "past awc-dim",
              !d.active && "awc-hatch",
              input.picked === d.date && !multi && "sel",
              multi && "msel"
            )}
          >
            <span className="flex min-w-[calc(var(--aw-px)*50)] flex-col items-start gap-[calc(var(--aw-px)*3)]">
              <b className={cn("text-[calc(var(--aw-px)*24)] leading-none font-bold tracking-[-0.045em] tabular-nums", past && "text-muted-foreground", isToday && "awc-acc-bg -ml-0.5 rounded-[calc(var(--aw-px)*7)] px-[calc(var(--aw-px)*5)] pt-0.5 pb-[calc(var(--aw-px)*3)]")}>{dayNum(d.date)}</b>
              <small className={cn("text-[calc(var(--aw-px)*11)] text-muted-foreground", isToday && "font-semibold text-foreground")}>{isToday ? "Today" : WD[weekday(d.date)]}</small>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5 text-[calc(var(--aw-px)*13)]">
              {d.active ? (
                <>
                  <span className="flex items-center gap-2">
                    <Seats d={d} today={today} suffix=" seats" className="text-[calc(var(--aw-px)*13)]" />
                    {isCustom(d) && <Ring />}
                  </span>
                  <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[calc(var(--aw-px)*11.5)] text-muted-foreground tabular-nums">
                    {dayTimes(d, times).map((s) => (
                      <span key={s.time}>
                        {s.time} · {s.seats}
                      </span>
                    ))}
                  </span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-2">
                    <InactiveTag />
                    {isCustom(d) && <Ring />}
                  </span>
                  <small className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">Not offered on the form</small>
                </>
              )}
            </span>
            {multi ? (
              <IconTickSquare strong className="size-5 shrink-0 text-primary" />
            ) : (
              d.active && (
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <DayPrice d={d} />
                  <Bookings n={d.bookings} />
                </span>
              )
            )}
          </li>
        );
      })}
      <li>
        <MoreRow busy={busy} canMore={canMore} onMore={onMore} />
      </li>
    </ul>
  );
}
