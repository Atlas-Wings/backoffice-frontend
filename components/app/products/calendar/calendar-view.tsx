"use client";

import "./calendar.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { IconLoadError, IconRefresh } from "@/components/app/icons";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { ReloadButton, useReloadUntilLoaded } from "@/components/app/reload-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { addDays, addMonths, calendarApi, calendarError, casablancaToday, mondayOf, monthEnd, monthStart, productTimes, type CalendarDay, type DaysChange } from "@/lib/product-calendar";
import { productsApi } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowDown, IconArrowLeft, IconArrowUp, IconEdit, IconLock, IconMouse, IconTickSquare } from "../icons";
import { useLoad } from "../parts";
import { InactiveDialog, PriceDialog, SeatsDialog, SelectionBar, daysText } from "./cal-actions";
import { APPLY_THIS, ApplyToControl, ApplyToDock, OptionSwitcher, applyIds, applyText, type ApplyTo, type CalOption } from "./cal-options";
import { AgendaCards, AgendaRows, useAgenda, weekTitle } from "./cal-agenda";
import { DayMenu, DayPanel, type DayActions, type MenuState } from "./cal-day";
import { useDayInput, type Anchor } from "./cal-input";
import { Legend, LegendButton, MiniMonth, PrevNext, WD, WeekSummary, YearLegend, byDate, dayMonth, dayNum, monthName, useRange } from "./cal-kit";
import { MonthGrid, monthGrid } from "./cal-month";
import { WeekGrid } from "./cal-week";
import { YearGrid, YearScroll, yearRange, yearTitle } from "./cal-year";
import { AheadNote, BookAheadContext, useBookAhead } from "./book-ahead";

// ---------------- the view, remembered per user ----------------

export type CalView = "agenda" | "week" | "month" | "year";
const VIEWS: [CalView, string][] = [
  ["agenda", "Agenda"],
  ["week", "Week"],
  ["month", "Month"],
  ["year", "Year"],
];
const viewKey = (userId: string) => `aw.productCalendar.view.${userId}`;
const VIEW_EVENT = "aw-calendar-view";
function useStoredView(userId: string) {
  const subscribe = useCallback((cb: () => void) => {
    window.addEventListener("storage", cb);
    window.addEventListener(VIEW_EVENT, cb);
    return () => {
      window.removeEventListener("storage", cb);
      window.removeEventListener(VIEW_EVENT, cb);
    };
  }, []);
  const stored = useSyncExternalStore(
    subscribe,
    () => {
      try {
        const v = localStorage.getItem(viewKey(userId));
        return VIEWS.some(([k]) => k === v) ? (v as CalView) : null;
      } catch {
        return null;
      }
    },
    () => null
  );
  const save = useCallback(
    (v: CalView) => {
      try {
        localStorage.setItem(viewKey(userId), v);
      } catch {
        // Private mode: the view is not remembered.
      }
      window.dispatchEvent(new Event(VIEW_EVENT));
    },
    [userId]
  );
  return [stored, save] as const;
}

const HINT: Record<CalView, string> = {
  month: "Click a day to open it · right-click (or ⋯) for actions · drag across days or Shift-click to select several",
  week: "Click a day to open it · right-click for actions · Ctrl-click or Shift-click to select several",
  agenda: "Scroll for the next days · click a day to open it · right-click (or ⋯) for actions",
  year: "Click a day to open it · click a month name to open it in Month · drag, Shift-click or Ctrl-click to select days (Shift-click a month name selects the whole month)",
};

function ViewSwitch({ view, onChange, className }: { view: CalView; onChange: (v: CalView) => void; className?: string }) {
  return (
    <span role="tablist" aria-label="View" className={cn("inline-flex rounded-lg border bg-muted/50 p-0.5", className)}>
      {VIEWS.map(([k, t]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={view === k}
          onClick={() => onChange(k)}
          className={cn(
            "flex-1 rounded-md px-3.5 py-1.5 text-[calc(var(--aw-px)*12.5)] outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:py-2.5 max-md:text-[calc(var(--aw-px)*14)]",
            view === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {t}
        </button>
      ))}
    </span>
  );
}

// ---------------- page ----------------

type Dlg = { kind: "price" | "seats" | "inactive"; dates: string[]; bookings?: number } | null;
type Toast = { id: number; text: string; bad?: boolean } | null;

/**
 * Products › {name} › Calendar (design/products/calendar-v3, owner approved).
 * Agenda · Week · Month · Year; per day: price, seats, bookings, active. One day or
 * several (drag, Shift / Ctrl-click, "Select days"): change price, make inactive /
 * active, seats limit, reset.
 */
export function ProductCalendarView({ id, userId, skeleton }: { id: string; userId: string; skeleton?: boolean }) {
  const phone = useIsMobile();
  const [stored, saveView] = useStoredView(userId);
  const view: CalView = stored ?? (phone ? "agenda" : "month");
  const [localToday] = useState(casablancaToday);
  const [cursor, setCursor] = useState(localToday);
  const [railMonth, setRailMonth] = useState(() => monthStart(localToday));
  const [stripOpen, setStripOpen] = useState(false);
  const [ver, setVer] = useState(0);
  const [panel, setPanel] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState<Toast>(null);

  const product = useLoad(() => (skeleton ? new Promise<never>(() => {}) : productsApi.get(id)), [id]);
  // Seats and day changes are per option (V34): the option shown (default: the first), and
  // which options a day change goes to.
  const options: CalOption[] = useMemo(() => (product.data?.options ?? []).flatMap((o) => (o.id ? [{ id: o.id, name: o.name }] : [])), [product.data]);
  const [picked, setPicked] = useState<string | null>(null);
  const optionId = picked && options.some((o) => o.id === picked) ? picked : (options[0]?.id ?? null);
  const [applyTo, setApplyTo] = useState<ApplyTo>(APPLY_THIS);
  const targets = applyIds(applyTo, optionId, options);

  // The main range of the view.
  const range =
    view === "month"
      ? monthGrid(cursor)
      : view === "week"
        ? { from: mondayOf(cursor), to: addDays(mondayOf(cursor), 6) }
        : view === "year"
          ? yearRange(monthStart(cursor))
          : { from: cursor, to: cursor };
  // Wait for the product (its options) so the first answer is already the right option.
  const noOption = !product.data;
  const main = useRange(id, range.from, range.to, ver, skeleton || noOption || view === "agenda", optionId);
  const agenda = useAgenda(id, cursor, ver, skeleton || noOption || view !== "agenda", optionId);
  const today = main.data?.today ?? localToday;
  // Form settings › "Book up to": later days are muted in every view.
  const bookAhead = useBookAhead(localToday, skeleton);
  const thisWeek = useRange(id, mondayOf(localToday), addDays(mondayOf(localToday), 6), ver, skeleton || noOption, optionId);
  const rail = useRange(id, railMonth, monthEnd(railMonth), ver, skeleton || noOption || phone, optionId);
  const stripWeek = mondayOf(cursor < localToday ? localToday : cursor);
  const strip = useRange(id, stripWeek, addDays(stripWeek, 6), ver, skeleton || noOption || !phone || view !== "agenda", optionId);

  // Reload (owner): the days of the current range again; the date, view and selection stay.
  const bump = useCallback(() => setVer((v) => v + 1), []);
  const reloadDays = useReloadUntilLoaded(view === "agenda" ? agenda.loading : main.loading, bump);
  const reload = useCallback(() => Promise.all([reloadDays(), product.refresh()]), [reloadDays, product]);

  const mainDays = useMemo(() => (view === "agenda" ? new Map((agenda.days ?? []).map((d) => [d.date, d])) : byDate(main.data)), [view, agenda.days, main.data]);
  const dayOf = useCallback((d: string) => mainDays.get(d) ?? null, [mainDays]);

  const say = useCallback((text: string, bad?: boolean) => setToast({ id: Date.now(), text, bad }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const onOpen = useCallback((date: string) => setPanel(date), []);
  // Right-click on a selected day: the menu acts on the whole selection.
  const onMenu = useCallback((date: string, at: Anchor, s: Set<string>) => setMenu({ date, at, dates: s.has(date) && s.size > 1 ? [...s].sort() : [date] }), []);
  const pick = useDayInput({ today, onOpen, onMenu });
  const { input, sel, setSel, clear } = pick;

  // Esc clears the selection.
  useEffect(() => {
    if (!sel.size) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog],[role=menu]") && clear();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel.size, clear]);

  const name = product.data?.name;
  usePageCrumbs(name ? [{ label: name, href: `/products/${id}` }, { label: "Calendar" }] : null);
  const times = product.data ? productTimes(product.data) : null;
  // The option's seats per day (the calendar answer), else the option's own capacity.
  const seatsPerDay = main.data?.seatsPerDay ?? product.data?.options.find((o) => o.id === optionId)?.capacity?.seatsPerDay ?? null;

  // ---- navigation ----
  const move = (to: string) => {
    setCursor(to);
    setRailMonth(monthStart(to));
    clear();
  };
  const step = (by: number) => move(view === "month" ? addMonths(cursor, by) : view === "year" ? addMonths(monthStart(cursor), 12 * by) : addDays(cursor, 7 * by));
  const setView = (v: CalView) => {
    saveView(v);
    clear();
  };
  const title =
    view === "month" ? monthName(cursor) : view === "week" ? `${weekTitle(mondayOf(cursor))} ${addDays(mondayOf(cursor), 6).slice(0, 4)}` : view === "year" ? yearTitle(monthStart(cursor)) : `From ${dayMonth(cursor)}`;
  const stepWord = view === "month" ? "month" : view === "year" ? "year" : "week";

  // ---- actions ----
  const run = useCallback(
    async (job: () => Promise<unknown>, done: string, keepSel = false) => {
      await job();
      setVer((v) => v + 1);
      if (!keepSel) clear();
      say(done);
    },
    [clear, say]
  );
  const targetsKey = targets.join(",");
  const forWhom = applyText(applyTo, optionId, options);
  const change = useCallback(
    (body: DaysChange, done: string) => run(() => calendarApi.change(id, { ...body, optionIds: targetsKey ? targetsKey.split(",") : undefined }), options.length > 1 ? `${done.replace(/\.$/, "")} · ${forWhom}.` : done),
    [id, run, targetsKey, forWhom, options.length]
  );
  const daysOf = useCallback((dates: string[]) => dates.map((d) => mainDays.get(d)).filter((d): d is CalendarDay => !!d), [mainDays]);
  const actions: DayActions = useMemo(
    () => ({
      price: (dates) => setDlg({ kind: "price", dates }),
      seats: (dates) => setDlg({ kind: "seats", dates }),
      active: (dates, on) => {
        const bookings = daysOf(dates).reduce((n, d) => n + d.bookings, 0);
        if (!on && bookings > 0) return setDlg({ kind: "inactive", dates, bookings });
        change({ dates, active: on }, `${daysText(dates.length)} ${on ? "active again" : "made inactive"}.`).catch((e) => say(calendarError(e), true));
      },
      reset: (dates) => {
        run(() => calendarApi.reset(id, dates, targetsKey ? targetsKey.split(",") : undefined), `${daysText(dates.length)} back to the product settings${options.length > 1 ? ` · ${forWhom}` : ""}.`).catch((e) => say(calendarError(e), true));
      },
    }),
    [change, daysOf, id, run, say, targetsKey, forWhom, options.length]
  );

  const selDates = useMemo(() => [...sel].sort(), [sel]);
  const dlgDays = dlg ? daysOf(dlg.dates) : [];

  const failed = product.error || main.error || agenda.error;
  if (failed)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-destructive" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the calendar</b>
        <p className="mb-2 text-muted-foreground">{product.error ?? main.error ?? agenda.error}</p>
        <Button
          variant="outline"
          onClick={() => {
            product.reload();
            main.retry();
            agenda.retry();
          }}
        >
          <IconRefresh />
          Try again
        </Button>
      </div>
    );

  const applyBox = <ApplyToControl options={options} current={optionId} value={applyTo} onChange={setApplyTo} />;
  const limits = seatsPerDay != null && times ? `Seats limit ${seatsPerDay} a day · start times ${times.join(", ") || "none"}` : null;
  const head = (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 max-md:mb-4">
      <div className="min-w-0 flex-1">
        <Link href={`/products/${id}`} className="mb-1.5 inline-flex max-w-full items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9 max-md:text-[calc(var(--aw-px)*14)]">
          <IconArrowLeft className="size-3.5 shrink-0" />
          {name ? <span className="truncate">{name}</span> : <Bone w={140} h={10} />}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
        <p className="mt-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:text-[calc(var(--aw-px)*14)]">{limits ?? <Bone w={320} h={10} className="mt-1" />}</p>
      </div>
      <Link href={`/products/${id}`} className={cn(buttonVariants({ variant: "outline" }), "max-md:hidden")}>
        <IconEdit />
        Edit product
      </Link>
      {/* Phones: Reload in the head (the toolbar is hidden in Agenda). */}
      {phone && <ReloadButton phone action={reload} disabled={skeleton} />}
    </div>
  );

  const selectBtn = (
    <Button variant={pick.selecting ? "default" : "outline"} size="sm" aria-pressed={pick.selecting} onClick={() => (pick.selecting ? clear() : pick.setSelecting(true))}>
      <IconTickSquare />
      Select days
    </Button>
  );

  const stripDays = byDate(strip.data);
  const weekTotal = thisWeek.data ? thisWeek.data.days.filter((d) => d.active) : null;

  const body = (() => {
    if (view === "agenda")
      return phone ? (
        <>
          <div className="sticky top-0 z-10 mb-3 flex flex-col gap-2 rounded-[calc(var(--radius)*1.2)] border bg-card px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => move(localToday)} className="h-9">
                Today
              </Button>
              <button type="button" onClick={() => setStripOpen((o) => !o)} aria-expanded={stripOpen} className="inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*15)] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {monthName(railMonth)}
                {stripOpen ? <IconArrowUp className="size-3.5" /> : <IconArrowDown className="size-3.5" />}
              </button>
              <span className="ml-auto text-[calc(var(--aw-px)*12)] text-muted-foreground tabular-nums">
                {weekTotal ? `${weekTotal.reduce((n, d) => n + d.seatsTaken, 0)}/${weekTotal.some((d) => d.seatsLimit == null) ? "∞" : weekTotal.reduce((n, d) => n + (d.seatsLimit ?? 0), 0)} this week` : ""}
              </span>
            </div>
            {stripOpen ? (
              <PhoneMonth month={railMonth} today={today} picked={input.picked} id={id} optionId={optionId} ver={ver} onMonth={(by) => setRailMonth(addMonths(railMonth, by))} onPick={(d) => {
                move(d < localToday ? localToday : d);
                pick.setPicked(d);
                setStripOpen(false);
              }} />
            ) : (
              <div className="grid grid-cols-7 justify-items-center">
                {Array.from({ length: 7 }, (_, i) => addDays(stripWeek, i)).map((date, i) => {
                  const d = stripDays.get(date);
                  const on = input.picked === date;
                  const dot = !d ? null : !d.active ? "cl" : d.seatsLimit != null && d.seatsTaken >= d.seatsLimit ? "fu" : d.seatsTaken > 0 ? "bk" : null;
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-label={dayMonth(date)}
                      onClick={() => {
                        pick.setPicked(date);
                        document.getElementById(`ag-${date}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className={cn("relative flex h-[calc(var(--aw-px)*52)] w-10 flex-col items-center gap-0.5 rounded-xl pt-1 text-[calc(var(--aw-px)*14)] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring", on && "awc-acc-bg", date < today && !on && "text-muted-foreground")}
                    >
                      <small className={cn("text-[calc(var(--aw-px)*10.5)]", on ? "text-primary-foreground" : "text-muted-foreground")}>{WD[i][0]}</small>
                      {dayNum(date)}
                      {dot && <i className={cn("absolute bottom-[calc(var(--aw-px)*5)]", dot === "cl" ? "h-0.5 w-2 rounded-[1px] bg-muted-foreground" : "size-1 rounded-full", dot === "fu" && "bg-destructive", dot === "bk" && (on ? "bg-primary-foreground" : "bg-foreground/45"))} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <AgendaCards days={agenda.days} today={today} times={times ?? []} input={input} busy={agenda.busy} canMore={agenda.canMore} onMore={agenda.more} />
        </>
      ) : (
        <AgendaRows days={agenda.days} today={today} times={times ?? []} input={input} busy={agenda.busy} canMore={agenda.canMore} onMore={agenda.more} />
      );
    if (view === "week")
      return (
        <>
          <AheadNote to={addDays(mondayOf(cursor), 6)} />
          <WeekGrid monday={mondayOf(cursor)} days={main.data ? mainDays : null} today={today} times={times} seatsPerDay={seatsPerDay} input={input} />
        </>
      );
    if (view === "year")
      return (
        <YearScroll
          fill
          gapRem={phone ? (selDates.length > 0 ? 10 : 1.5) : 3.25}
          top={<AheadNote to={yearRange(monthStart(cursor)).to} />}
          bottom={<YearLegend />}
          className="rounded-[calc(var(--radius)*1.3)] border bg-card p-[calc(var(--aw-px)*18)] max-md:border-0 max-md:bg-transparent max-md:p-0"
        >
          <YearGrid
            start={monthStart(cursor)}
            days={main.data ? mainDays : null}
            today={today}
            input={input}
            onOpenMonth={(m) => {
              move(m);
              saveView("month");
            }}
            onSelectMonth={(dates) => setSel(new Set(dates))}
          />
        </YearScroll>
      );
    return (
      <>
        <AheadNote to={monthEnd(cursor)} />
        <MonthGrid month={cursor} days={main.data ? mainDays : null} today={today} input={input} onMonth={move} />
      </>
    );
  })();

  const toolbar = (
    <div className={cn("mb-3 flex flex-wrap items-center gap-2.5", phone && view === "agenda" && "hidden")}>
      <Button variant="outline" size="sm" onClick={() => move(localToday)} className="max-md:h-9">
        Today
      </Button>
      <PrevNext onPrev={() => step(-1)} onNext={() => step(1)} prev={`Last ${stepWord}`} next={`Next ${stepWord}`} size={phone ? "icon" : "icon-sm"} />
      <span className="flex items-center gap-1 max-md:w-full">
        <h2 className="text-[calc(var(--aw-px)*19)] font-semibold tracking-[-0.01em] tabular-nums max-md:text-[calc(var(--aw-px)*16)]" aria-live="polite">
          {title}
        </h2>
        {view !== "year" && (
          <LegendButton>
            <Legend />
          </LegendButton>
        )}
      </span>
      {!phone && (
        <span className="ml-auto flex items-center gap-2.5">
          {selectBtn}
          <ViewSwitch view={view} onChange={setView} />
          <ReloadButton action={reload} disabled={skeleton} />
        </span>
      )}
    </div>
  );

  const selBar =
    selDates.length > 0 ? (
      <SelectionBar
        dates={selDates}
        days={daysOf(selDates)}
        today={today}
        onPrice={() => actions.price(selDates)}
        onActive={(on) => actions.active(selDates, on)}
        onSeats={() => actions.seats(selDates)}
        onReset={() => actions.reset(selDates)}
        onClear={clear}
        lead={<ApplyToDock options={options} current={optionId} value={applyTo} onChange={setApplyTo} />}
      />
    ) : null;

  // Owner: the option switcher sits at the top of the rail (phones: at the top, where the rail goes).
  const switcher = (cls?: string) => (
    <OptionSwitcher
      options={options}
      value={optionId}
      className={cls}
      onChange={(o) => {
        setPicked(o);
        setApplyTo(APPLY_THIS);
        clear();
      }}
    />
  );

  return (
    <BookAheadContext.Provider value={bookAhead}>
    {/* Owner: the page never scrolls (like the main Calendar): it fills the screen (FillPage), the
        header, toolbar, switcher, note and legend stay put; only the grid and the rail scroll. */}
    <div className={cn("awc flex min-h-0 flex-1 flex-col [&>*]:shrink-0", phone && selDates.length > 0 && "pb-36")}>
      {head}
      {/* Days selected: the changes from the bar or the menu go to these options. */}
      {(main.data?.productActive === false || product.data?.active === false) && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-[var(--radius)] border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-[calc(var(--aw-px)*12.5)]">
          <IconLock className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            This product is off, so no day is on the form. Turn it on in the product to offer these days.
          </span>
        </p>
      )}
      {phone ? (
        <>
          {switcher("mb-3")}
          <ViewSwitch view={view} onChange={setView} className="mb-3 flex w-full" />
          {pick.selecting && (
            <p className="mb-2 flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-[calc(var(--aw-px)*12.5)]">
              Tap days to select them.
              <button type="button" onClick={clear} className="font-semibold underline underline-offset-2">
                Done
              </button>
            </p>
          )}
          {toolbar}
          <div className="flex min-h-0 flex-1 shrink! flex-col overflow-y-auto overscroll-contain">{body}</div>
          {selBar}
        </>
      ) : (
        <div className="grid min-h-0 flex-1 shrink! grid-cols-[calc(var(--aw-px)*248)_minmax(0,1fr)] items-stretch gap-6 max-lg:grid-cols-1">
          {/* The rail: the switcher stays put; the small month and "This week" scroll on their own when too tall. */}
          <aside className="flex min-h-0 flex-col gap-3.5 max-lg:hidden">
            {switcher("shrink-0")}
            <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable]">
            <MiniMonth
              month={railMonth}
              days={rail.data ? byDate(rail.data) : null}
              today={today}
              picked={input.picked}
              onMonth={(by) => setRailMonth(addMonths(railMonth, by))}
              onPick={(d) => {
                setCursor(d);
                pick.setPicked(d);
                clear();
              }}
            />
            <section className="rounded-[calc(var(--radius)*1.2)] border bg-card p-3.5">
              <h4 className="mb-2 text-[calc(var(--aw-px)*12.5)] font-semibold text-muted-foreground">This week</h4>
              <WeekSummary days={thisWeek.data?.days ?? null} today={today} />
            </section>
            </div>
          </aside>
          <section className="relative flex min-h-0 min-w-0 flex-col">
            <div className="shrink-0">{toolbar}</div>
            {/* Only this area scrolls (the views that are taller than the screen). */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{body}</div>
            <p className="mt-2.5 flex shrink-0 items-start gap-1.5 text-[calc(var(--aw-px)*12)] text-muted-foreground">
              <IconMouse className="mt-px size-[calc(var(--aw-px)*13)]" />
              {HINT[view]}
            </p>
            {/* The dock floats over the calendar (owner): a 0-height sticky holder, so opening or
                closing it never moves or shrinks the calendar. It sits over the hint line and the
                page's bottom space, and stays on screen when a tall view scrolls. */}
            <div className="absolute inset-x-0 bottom-7 z-30 h-0">{selBar}</div>
          </section>
        </div>
      )}

      <DayPanel day={panel ? dayOf(panel) : null} product={product.data} today={today} onClose={() => setPanel(null)} actions={actions} />
      <DayMenu
        menu={menu}
        onClose={() => setMenu(null)}
        day={menu ? dayOf(menu.date) : null}
        today={today}
        allDays={menu ? daysOf(menu.dates) : []}
        onOpen={(d) => {
          pick.setPicked(d);
          setPanel(d);
        }}
        onSelectMore={(d) => {
          pick.setSelecting(true);
          setSel((s) => new Set([...s, d]));
        }}
        onCopy={(d) => {
          const text = menu && menu.dates.length > 1 ? menu.dates.join(", ") : d;
          navigator.clipboard?.writeText(text).then(
            () => say(`Copied ${text}`),
            () => say("Could not copy", true)
          );
        }}
        actions={actions}
      />
      {dlg?.kind === "price" && (
        <PriceDialog
          open
          onOpenChange={(o) => !o && setDlg(null)}
          dates={dlg.dates}
          days={dlgDays}
          today={today}
          product={product.data}
          optionIds={targets}
          applyTo={applyBox}
          onApply={(priceChange) => change({ dates: dlg.dates, priceChange }, `Price changed for ${daysText(dlg.dates.length)}.`)}
        />
      )}
      {dlg?.kind === "seats" && (
        <SeatsDialog
          open
          onOpenChange={(o) => !o && setDlg(null)}
          dates={dlg.dates}
          days={dlgDays}
          today={today}
          seatsPerDay={seatsPerDay}
          applyTo={applyBox}
          onApply={(seatsLimit) => change({ dates: dlg.dates, seatsLimit }, `Seats limit ${seatsLimit} for ${daysText(dlg.dates.length)}.`)}
        />
      )}
      {dlg?.kind === "inactive" && (
        <InactiveDialog
          open
          onOpenChange={(o) => !o && setDlg(null)}
          dates={dlg.dates}
          bookings={dlg.bookings ?? 0}
          today={today}
          applyTo={applyBox}
          onApply={() => change({ dates: dlg.dates, active: false }, `${daysText(dlg.dates.length)} made inactive.`)}
        />
      )}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
        {toast && (
          <div key={toast.id} className={cn("pointer-events-auto rounded-[calc(var(--radius)*1.1)] px-3.5 py-2 text-[calc(var(--aw-px)*12.5)] shadow-lg animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none", toast.bad ? "bg-destructive text-white" : "bg-foreground text-background")}>
            {toast.text}
          </div>
        )}
      </div>
    </div>
    </BookAheadContext.Provider>
  );
}

/** Phone: the month strip opened (the small month). */
function PhoneMonth({ month, today, picked, id, optionId, ver, onMonth, onPick }: { month: string; today: string; picked: string | null; id: string; optionId: string | null; ver: number; onMonth: (by: number) => void; onPick: (d: string) => void }) {
  const r = useRange(id, month, monthEnd(month), ver, false, optionId);
  return (
    <div className="flex flex-col gap-1">
      <span className="flex justify-end">
        <PrevNext onPrev={() => onMonth(-1)} onNext={() => onMonth(1)} prev="Last month" next="Next month" />
      </span>
      <MiniMonth month={month} days={r.data ? byDate(r.data) : null} today={today} picked={picked} onPick={onPick} strip />
    </div>
  );
}

