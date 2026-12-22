"use client";

import "@/components/app/products/calendar/calendar.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useBookingActions } from "@/components/app/bookings/actions";
import { BookingDetails, DetailsSkeleton } from "@/components/app/bookings/booking-details";
import { IconLoadError, IconRefresh } from "@/components/app/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { ReloadButton, useReloadUntilLoaded } from "@/components/app/reload-button";
import { bookingsApi, type Booking, type BookingLists } from "@/lib/bookings";
import { calApi, calError, rangeText, raiseText, scopeLabel, type CalRule, type DayBooking, type ProductCell, type Raise } from "@/lib/calendar";
import { addDays, addMonths, casablancaToday, mondayOf, monthEnd, monthStart } from "@/lib/product-calendar";
import { cn } from "@/lib/utils";
import { IconAddSquare, IconCalendarB, IconMouse, IconTickSquare } from "@/components/app/products/icons";
import { useLoad } from "@/components/app/products/parts";
import { daysText } from "@/components/app/products/calendar/cal-actions";
import { useDayInput } from "@/components/app/products/calendar/cal-input";
import { LegendButton, MiniMonth, PrevNext, WD, YearLegend, dayNum, longDay, monthName, shortDay } from "@/components/app/products/calendar/cal-kit";
import { weekTitle } from "@/components/app/products/calendar/cal-agenda";
import { GcSelectionBar, PriceChangeDialog, StopDialog } from "./gc-actions";
import { DayCards, DayList, SeatsPanel, dayTitle } from "./gc-day";
import { BookingPeek, RulePrices, bookingsBy, daysBy, miniDays, pricesOf, useCal, type Peek } from "./gc-kit";
import { MonthGrid, PhoneMonthGrid, monthRange } from "./gc-month";
import { FiltersForm, GcLegend, RulesList, START, filterCount, type Filters } from "./gc-rail";
import { WeekGrid } from "./gc-week";
import { AheadNote, BookAheadContext, useBookAhead } from "@/components/app/products/calendar/book-ahead";
import { YearGrid, YearScroll, yearRange, yearTitle } from "@/components/app/products/calendar/cal-year";

// ---------------- the view, remembered per user ----------------

export type GcView = "day" | "week" | "month" | "year";
const VIEWS: [GcView, string][] = [
  ["day", "Day"],
  ["week", "Week"],
  ["month", "Month"],
  ["year", "Year"],
];
const viewKey = (userId: string) => `aw.calendar.view.${userId}`;
const VIEW_EVENT = "aw-global-calendar-view";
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
        return VIEWS.some(([k]) => k === v) ? (v as GcView) : null;
      } catch {
        return null;
      }
    },
    () => null
  );
  const save = useCallback(
    (v: GcView) => {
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

function ViewSwitch({ view, onChange, className }: { view: GcView; onChange: (v: GcView) => void; className?: string }) {
  return (
    <span role="tablist" aria-label="View" className={cn("inline-flex rounded-lg border bg-muted/50 p-0.5", className)}>
      {VIEWS.map(([k, t]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={view === k}
          onClick={() => onChange(k)}
          className={cn("flex-1 rounded-md px-3.5 py-1.5 text-[calc(var(--aw-px)*12.5)] outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:py-2.5 max-md:text-[calc(var(--aw-px)*14)]", view === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {t}
        </button>
      ))}
    </span>
  );
}

const HINT: Record<GcView, string> = {
  month: "Click a booking to see it · click a day number for the Day view · drag across days or Shift-click to select several · New bookings have an amber line",
  week: "Click a booking to see it · click a day number for the Day view · Ctrl-click or Shift-click the day heads to select several",
  day: "Click a booking to see it · New bookings have an amber left line",
  year: "Click a month name for the Month view · Shift-click it to select the whole month · drag or Shift-click days to select several",
};

type Dlg = { kind: "stop" | "raise"; dates: string[] } | null;
type Toast = { id: number; text: string; bad?: boolean } | null;

/**
 * Workspace › Calendar (Module 5, design/calendar/v1): every booking of every product,
 * Day · Week · Month, filters, a booking → Open booking (the Bookings side panel), and
 * on selected days: Stop reservations / Change the price (raise or lower) (the rules, listed in the rail).
 */
export function GlobalCalendarView({ userId, skeleton }: { userId: string; skeleton?: boolean }) {
  const router = useRouter();
  const phone = useIsMobile();
  const [stored, saveView] = useStoredView(userId);
  const view: GcView = stored ?? (phone ? "day" : "month");
  const [localToday] = useState(casablancaToday);
  const [cursor, setCursor] = useState(localToday);
  const [railMonth, setRailMonth] = useState(() => monthStart(localToday));
  const [f, setF] = useState<Filters>(START);
  const [ver, setVer] = useState(0);
  const [peek, setPeek] = useState<Peek>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Booking | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [phoneFilters, setPhoneFilters] = useState(false);

  // Categories, brands, products, drivers and cars: the Bookings lists (Module 4).
  const lists = useLoad<BookingLists>(() => (skeleton ? new Promise<never>(() => {}) : bookingsApi.lists(localToday)), []);
  const [rules, setRules] = useState<CalRule[] | null>(null);
  useEffect(() => {
    if (skeleton) return;
    let live = true;
    calApi.rules().then(
      (r) => live && setRules(r),
      () => live && setRules([])
    );
    return () => {
      live = false;
    };
  }, [ver, skeleton]);
  // The value of each price rule: the day tags of a product / category / option raise (see RulePrices).
  const prices = useMemo(() => pricesOf(rules), [rules]);

  // ---- the range of the view (Day loads its week: the phone strip shows it) ----
  // Year (owner): 12 months from the cursor's month, like the product calendar's year.
  const range = view === "year" ? yearRange(monthStart(cursor)) : view === "month" ? monthRange(cursor) : { from: mondayOf(cursor), to: addDays(mondayOf(cursor), 6) };
  const filt = { categoryId: f.categoryId || undefined, brandId: f.brandId || undefined, productId: f.productId || undefined, assignedTo: f.assignedTo || undefined, statuses: f.statuses };
  const main = useCal({ ...range, ...filt }, ver, skeleton);
  const rail = useCal({ from: railMonth, to: monthEnd(railMonth), ...filt }, ver, skeleton || phone);
  const today = main.data?.today ?? localToday;
  // Form settings › "Book up to": later days are muted in every view.
  const bookAhead = useBookAhead(localToday, skeleton);
  // Reload (owner): the bookings of the current range and filters again; date, view and filters stay.
  const bump = useCallback(() => setVer((v) => v + 1), []);
  const reload = useReloadUntilLoaded(main.loading, bump);
  const days = useMemo(() => (main.data ? daysBy(main.data) : null), [main.data]);
  const imageOf = useCallback((id: string) => lists.data?.products.find((p) => p.id === id)?.imageUrl ?? null, [lists.data]);
  const byDay = useMemo(() => bookingsBy(main.data, imageOf), [main.data, imageOf]);
  // One product filtered: the cells of its own calendar (price tag, seats).
  const [cells, setCells] = useState<{ key: string; map: Map<string, ProductCell> } | null>(null);
  const cellsKey = f.productId && view === "month" ? `${f.productId}|${range.from}|${range.to}|${ver}` : "";
  useEffect(() => {
    if (!cellsKey || skeleton) return;
    let live = true;
    calApi.productCells(f.productId, range.from, range.to).then(
      (list) => live && setCells({ key: cellsKey, map: new Map(list.map((c) => [c.date, c])) }),
      () => live && setCells({ key: cellsKey, map: new Map() })
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cellsKey]);
  const oneCells = cellsKey ? (cells?.key === cellsKey ? cells.map : new Map<string, ProductCell>()) : null;

  const say = useCallback((text: string, bad?: boolean) => setToast({ id: Date.now(), text, bad }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- days: click = Day view; select (drag, Shift / Ctrl-click, "Select days") ----
  const goDay = useCallback(
    (date: string) => {
      setCursor(date);
      saveView("day");
    },
    [saveView]
  );
  const onMenu = useCallback(() => {}, []);
  const pick = useDayInput({ today, onOpen: goDay, onMenu });
  const { input, sel, setSel, clear } = pick;
  useEffect(() => {
    if (!sel.size) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog],[role=menu]") && clear();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel.size, clear]);
  const selDates = useMemo(() => [...sel].sort(), [sel]);

  // ---- navigation ----
  const move = (to: string) => {
    setCursor(to);
    setRailMonth(monthStart(to));
    clear();
  };
  const step = (by: number) => move(view === "year" ? addMonths(cursor, 12 * by) : view === "month" ? addMonths(cursor, by) : view === "week" ? addDays(cursor, 7 * by) : addDays(cursor, by));
  const setView = (v: GcView) => {
    saveView(v);
    clear();
  };
  const set = (p: Partial<Filters>) => {
    setF((x) => ({ ...x, ...p }));
    clear();
  };
  const monday = mondayOf(cursor);
  const title = view === "year" ? yearTitle(monthStart(cursor)) : view === "month" ? monthName(cursor) : view === "week" ? `${weekTitle(monday)} ${addDays(monday, 6).slice(0, 4)}` : longDay(cursor);
  const stepWord = view === "year" ? "year" : view === "month" ? "month" : view === "week" ? "week" : "day";

  // ---- a booking: peek → Open booking (desktop: the Bookings side panel; phone: its page) ----
  const onPeek = useCallback((b: DayBooking, el: HTMLElement) => setPeek({ booking: b, el }), []);
  const sample = useCallback((b: DayBooking) => {
    if (!b.sample) return false;
    say("This is a sample booking of the test data: it has no page.");
    return true;
  }, [say]);
  const openBooking = useCallback(
    (b: DayBooking) => {
      setPeek(null);
      if (sample(b)) return;
      if (phone) return router.push(`/bookings/${b.id}`);
      setDetails(null);
      setOpen(b.id);
      bookingsApi.get(b.id).then(setDetails, (e) => {
        setOpen(null);
        say(calError(e), true);
      });
    },
    [phone, router, sample, say]
  );
  const changed = useCallback((b: Booking) => {
    setDetails((d) => (d && d.id === b.id ? b : d));
    setVer((v) => v + 1);
  }, []);
  const actions = useBookingActions(changed, lists.data?.vehicleClasses ?? []);
  const assign = useCallback(
    (b: DayBooking) => {
      setPeek(null);
      if (sample(b)) return;
      bookingsApi.get(b.id).then(actions.assign, (e) => say(calError(e), true));
    },
    [actions.assign, sample, say]
  );

  // ---- rules: Reopen / Remove deletes the whole rule (v1), after a confirm ----
  const done = useCallback(
    (text: string) => {
      setDlg(null);
      setVer((v) => v + 1);
      clear();
      say(text);
    },
    [clear, say]
  );
  const [undo, setUndo] = useState<CalRule[] | null>(null);
  const removeRules = async (list: CalRule[]) => {
    try {
      for (const r of list) await calApi.removeRule(r.id);
      const stop = list.every((r) => r.kind === "STOP");
      done(list.length > 1 ? `${list.length} rules removed.` : stop ? "Reservations are open again." : "The price rise is removed: prices are back to normal.");
    } catch (e) {
      setVer((v) => v + 1);
      say(calError(e), true);
    }
  };
  const live = (rules ?? []).filter((r) => r.to >= today);
  const selRules = live.filter((r) => selDates.some((d) => r.from <= d && d <= r.to));
  const selStops = selRules.filter((r) => r.kind === "STOP");
  const selRaiseRules = selRules.filter((r) => r.kind === "RAISE" && r.priceChange);
  const selRaises = [...new Map(selRaiseRules.map((r) => [raiseText(r.priceChange!), r.priceChange as Raise])).values()];

  const failed = lists.error || main.error;
  if (failed)
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-20 text-center text-[calc(var(--aw-px)*12.5)]">
        <IconLoadError className="mb-1 size-10 text-destructive" />
        <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the calendar</b>
        <p className="mb-2 text-muted-foreground">{lists.error ?? main.error}</p>
        <Button
          variant="outline"
          onClick={() => {
            lists.reload();
            main.retry();
          }}
        >
          <IconRefresh />
          Try again
        </Button>
      </div>
    );

  // ---- header ----
  const oneProduct = f.productId ? lists.data?.products.find((p) => p.id === f.productId) : null;
  const oneSeats = oneProduct ? (oneCells?.values().next().value?.seatsLimit ?? null) : null;
  const fc = filterCount(f);
  const head = (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 max-md:mb-4 max-md:items-center">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-semibold tracking-tight max-md:text-[calc(var(--aw-px)*26)]">Calendar</h1>
        <p className="mt-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:hidden">
          {oneProduct ? (
            <>
              Filtered: <b className="font-semibold text-foreground">{oneProduct.name}</b>{oneSeats ? ` · seats limit ${oneSeats} a day` : ""}
            </>
          ) : (
            "All bookings of all products. Select days to stop reservations or change prices."
          )}
        </p>
      </div>
      {phone ? (
        <span className="flex items-center gap-1.5">
          <Button variant="outline" className="h-10" onClick={() => setPhoneFilters(true)}>
            Filters
            {fc > 0 && <span className="rounded-full bg-foreground px-1.5 text-[calc(var(--aw-px)*11)] text-background tabular-nums">{fc}</span>}
          </Button>
          {/* Phones: Reload next to Filters (every view; the toolbar isn't shown in Day). */}
          <ReloadButton phone action={reload} disabled={skeleton} />
        </span>
      ) : oneProduct ? (
        <Link href={`/products/${oneProduct.id}/calendar`} className={buttonVariants({ variant: "outline" })}>
          <IconCalendarB />
          Open the product calendar
        </Link>
      ) : (
        <Link href="/bookings/new" className={buttonVariants()}>
          <IconAddSquare />
          New booking
        </Link>
      )}
    </div>
  );

  const selectBtn = (
    <Button variant={pick.selecting ? "default" : "outline"} size="sm" aria-pressed={pick.selecting} onClick={() => (pick.selecting ? clear() : pick.setSelecting(true))} className="max-md:h-9">
      <IconTickSquare />
      Select days
    </Button>
  );

  const toolbar = (
    <div className="mb-3 flex flex-wrap items-center gap-2.5">
      <Button variant="outline" size="sm" onClick={() => move(localToday)} className="max-md:h-9">
        Today
      </Button>
      <PrevNext onPrev={() => step(-1)} onNext={() => step(1)} prev={`Last ${stepWord}`} next={`Next ${stepWord}`} size={phone ? "icon" : "icon-sm"} />
      <span className="flex items-center gap-1 max-md:order-first max-md:w-full">
        <h2 className="text-[calc(var(--aw-px)*19)] font-semibold tracking-[-0.01em] tabular-nums max-md:text-[calc(var(--aw-px)*17)]" aria-live="polite">
          {title}
        </h2>
        <LegendButton>
          <GcLegend />
        </LegendButton>
      </span>
      <span className="ml-auto flex items-center gap-2.5">
        {selectBtn}
        {!phone && <ViewSwitch view={view} onChange={setView} />}
        {!phone && <ReloadButton action={reload} disabled={skeleton} />}
      </span>
    </div>
  );

  const dayList = days ? (byDay.get(cursor) ?? []) : null;

  // ---- year (desktop and phones): the product calendar's year grid, never taller than the screen ----
  const yearBody = (
    <YearScroll
      fill
      gapRem={phone ? (selDates.length > 0 ? 10 : 1.5) : 3.25}
      top={<AheadNote to={yearRange(monthStart(cursor)).to} />}
      bottom={<YearLegend />}
      className="rounded-[calc(var(--radius)*1.3)] border bg-card p-[calc(var(--aw-px)*18)] max-md:border-0 max-md:bg-transparent max-md:p-0"
    >
      <YearGrid
        start={monthStart(cursor)}
        days={miniDays(main.data)}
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

  // ---- phone ----
  const phoneBody = (() => {
    if (view === "day") {
      const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
      return (
        <>
          <div className="mb-4 flex flex-col gap-2 rounded-[calc(var(--radius)*1.3)] border bg-card px-3 py-3">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => move(localToday)} className="h-9 text-[calc(var(--aw-px)*14)]">
                Today
              </Button>
              <b className="text-[calc(var(--aw-px)*16)] font-semibold">{monthName(cursor)}</b>
              <span className="ml-auto">
                <PrevNext onPrev={() => move(addDays(cursor, -7))} onNext={() => move(addDays(cursor, 7))} prev="Last week" next="Next week" />
              </span>
            </div>
            <div className="grid grid-cols-7 justify-items-center">
              {week.map((date, i) => {
                const d = days?.get(date);
                const on = date === cursor;
                const full = !!d && d.fullProducts > 0 && !d.stopped && date >= today;
                return (
                  <button
                    key={date}
                    type="button"
                    aria-label={`${shortDay(date)}${d ? `, ${d.bookingCount} bookings` : ""}`}
                    aria-pressed={on}
                    onClick={() => setCursor(date)}
                    className={cn("relative flex h-[calc(var(--aw-px)*58)] w-10 flex-col items-center gap-0.5 rounded-xl pt-1.5 text-[calc(var(--aw-px)*15)] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring", on && "bg-foreground text-background", date < today && !on && "text-muted-foreground")}
                  >
                    <small className={cn("text-[calc(var(--aw-px)*11)]", on ? "text-background/80" : "text-muted-foreground")}>{WD[i][0]}</small>
                    {dayNum(date)}
                    {d && d.bookingCount > 0 && <i className={cn("absolute bottom-[calc(var(--aw-px)*7)] size-1 rounded-full", full ? "bg-destructive" : on ? "bg-background" : "bg-foreground/45")} />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mb-2 flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-[calc(var(--aw-px)*19)] font-semibold">{shortDay(cursor)}</h2>
            <span className="text-[calc(var(--aw-px)*13)] text-muted-foreground">{dayTitle(dayList)}</span>
          </div>
          <DayCards list={dayList} onOpen={openBooking} />
          {/* Seats per option (V34), like the desktop panel. */}
          <div className="mt-4 rounded-[calc(var(--radius)*1.3)] border bg-card">
            <SeatsPanel date={cursor} day={days?.get(cursor) ?? null} imageOf={imageOf} today={today} />
          </div>
        </>
      );
    }
    if (view === "week")
      return (
        <>
          {toolbar}
          <div className="flex flex-col gap-4">
            {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((date) => {
              const l = days ? (byDay.get(date) ?? []) : null;
              return (
                <section key={date} className="flex flex-col gap-2">
                  <button type="button" onClick={() => goDay(date)} className="flex items-baseline justify-between gap-2 px-0.5 text-left">
                    <b className={cn("text-[calc(var(--aw-px)*16)] font-semibold", date === today && "underline underline-offset-4")}>{shortDay(date)}</b>
                    <span className="text-[calc(var(--aw-px)*13)] text-muted-foreground">{dayTitle(l)}</span>
                  </button>
                  {l && !l.length ? <p className="px-0.5 text-[calc(var(--aw-px)*13.5)] text-muted-foreground">No bookings.</p> : <DayCards list={l} onOpen={openBooking} />}
                </section>
              );
            })}
          </div>
        </>
      );
    return (
      <>
        {toolbar}
        {pick.selecting && <p className="mb-2 rounded-md bg-muted/60 px-3 py-2 text-[calc(var(--aw-px)*13)]">Tap days to select them.</p>}
        {view === "year" ? yearBody : <PhoneMonthGrid month={cursor} days={days} today={today} input={input} />}
      </>
    );
  })();

  // ---- desktop ----
  const body =
    view === "year" ? (
      yearBody
    ) : view === "month" ? (
      <>
      <AheadNote to={monthEnd(cursor)} />
      <MonthGrid month={cursor} days={days} bookings={byDay} cells={oneCells} today={today} input={input} onPeek={onPeek} onDay={goDay} onMonth={move} />
      </>
    ) : view === "week" ? (
      <>
      <AheadNote to={addDays(monday, 6)} />
      <WeekGrid monday={monday} days={days} bookings={byDay} today={today} input={input} onPeek={onPeek} onDay={goDay} />
      </>
    ) : (
      <DayList date={cursor} day={days?.get(cursor) ?? null} list={dayList} imageOf={imageOf} today={today} onPeek={onPeek} />
    );

  const selBar =
    selDates.length > 0 ? (
      <GcSelectionBar
        dates={selDates}
        today={today}
        stops={selStops.length}
        raises={selRaises}
        onStop={() => setDlg({ kind: "stop", dates: selDates })}
        onRaise={() => setDlg({ kind: "raise", dates: selDates })}
        onReopen={() => setUndo(selStops)}
        onRemoveRaise={() => setUndo(selRaiseRules)}
        onClear={clear}
      />
    ) : null;

  return (
    <BookAheadContext.Provider value={bookAhead}>
    <RulePrices.Provider value={prices}>
    {/* Owner: the page never scrolls (FillPage); only the calendar / list area (and the rail) scroll. */}
    <div className={cn("awc flex min-h-0 flex-1 flex-col [&>*]:shrink-0", phone && selDates.length > 0 && "pb-40")}>
      {head}
      {phone ? (
        <>
          <ViewSwitch view={view} onChange={setView} className="mb-4 flex w-full" />
          {/* Phones: the lists scroll here; the first block (toolbar or the week strip) stays on top. */}
          <div className="flex min-h-0 flex-1 shrink! flex-col overflow-y-auto overscroll-contain [&>*:first-child]:sticky [&>*:first-child]:top-0 [&>*:first-child]:z-10 [&>*:first-child]:bg-background">{phoneBody}</div>
          {selBar}
        </>
      ) : (
        <div className="grid min-h-0 flex-1 shrink! grid-cols-[calc(var(--aw-px)*248)_minmax(0,1fr)] items-stretch gap-6 [--hint-h:calc(var(--aw-px)*30)] max-lg:grid-cols-1">
          {/* Owner: the rail lines up with the calendar, top and bottom, and stops above the hint
              line (--hint-h = its 10px margin + 20px). The small month is never cut: it is in the
              flow, so the row is at least as tall as it. Only the parts under it (filters, stops)
              sit in an absolute box: they never make the row taller and scroll inside when the
              screen is really small, with a gap before the scrollbar. */}
          <aside className="flex min-h-0 flex-col gap-3.5 pb-(--hint-h) max-lg:hidden">
          <div className="shrink-0 overflow-hidden pr-2 [scrollbar-gutter:stable]">
            <MiniMonth
              month={railMonth}
              days={miniDays(rail.data)}
              today={today}
              picked={view === "day" ? cursor : null}
              onMonth={(by) => setRailMonth(addMonths(railMonth, by))}
              onPick={(d) => {
                setCursor(d);
                clear();
              }}
            />
          </div>
          <div className="relative min-h-24 flex-1">
          <div className="absolute inset-0 flex flex-col gap-3.5 overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable]">
            <section className="rounded-[calc(var(--radius)*1.2)] border bg-card p-3.5">
              <h4 className="mb-2.5 flex items-center justify-between text-[calc(var(--aw-px)*12.5)] font-semibold text-muted-foreground">
                Filters
                {fc > 0 && (
                  <button type="button" onClick={() => set(START)} className="rounded-sm text-[calc(var(--aw-px)*12)] font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    Clear
                  </button>
                )}
              </h4>
              <FiltersForm f={f} set={set} lists={lists.data} />
            </section>
            <section className="rounded-[calc(var(--radius)*1.2)] border bg-card p-3.5">
              <h4 className="mb-2.5 text-[calc(var(--aw-px)*12.5)] font-semibold text-muted-foreground">Stops and price changes{rules ? ` · ${live.length}` : ""}</h4>
              <RulesList rules={rules} today={today} busy={null} onUndo={(r) => setUndo([r])} />
            </section>
          </div>
          </div>
          </aside>
          <section className="relative flex min-h-0 min-w-0 flex-col">
            <div className="shrink-0">{toolbar}</div>
            {/* Only this area scrolls (a long day list); the month, week and year fit it. */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{body}</div>
            <p className="mt-2.5 flex h-5 shrink-0 items-start gap-1.5 overflow-hidden text-[calc(var(--aw-px)*12)] text-muted-foreground">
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

      <BookingPeek peek={peek} onClose={() => setPeek(null)} onOpen={openBooking} onAssign={assign} />
      <Sheet open={Boolean(open) && !phone} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="right" className="gap-0 p-0">
          <SheetTitle className="sr-only">Booking {details?.reference ?? ""}</SheetTitle>
          <SheetDescription className="sr-only">The booking details.</SheetDescription>
          {details && details.id === open ? <BookingDetails key={details.id} b={details} actions={actions} onChanged={changed} /> : <DetailsSkeleton />}
        </SheetContent>
      </Sheet>
      {actions.dialogs}

      <Sheet open={phoneFilters} onOpenChange={setPhoneFilters}>
        <SheetContent side="bottom" className="awc max-h-[90svh] gap-4 overflow-y-auto rounded-t-[calc(var(--radius)*1.8)] px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <span aria-hidden className="mx-auto mt-1 h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className="pr-12">
            <SheetTitle className="text-base font-semibold">Filters</SheetTitle>
            <SheetDescription className="text-[calc(var(--aw-px)*13)]">Choose which bookings to show.</SheetDescription>
          </div>
          <FiltersForm f={f} set={set} lists={lists.data} phone />
          {/* Filter sheets (design/dialogs.md): Clear all left, Show results right. */}
          <div className="flex gap-2 pt-1 [&>*]:h-11 [&>*]:flex-1">
            <Button variant="outline" size="lg" onClick={() => set(START)}>
              Clear all
            </Button>
            <Button size="lg" onClick={() => setPhoneFilters(false)}>
              Show results
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {dlg?.kind === "stop" && <StopDialog dates={dlg.dates} today={today} lists={lists.data} onClose={() => setDlg(null)} onDone={(n) => done(`Reservations stopped for ${daysText(n)}.`)} />}
      {dlg?.kind === "raise" && <PriceChangeDialog dates={dlg.dates} today={today} lists={lists.data} onClose={() => setDlg(null)} onDone={(r, n) => done(`Price ${r.value < 0 ? "lowered" : "raised"} ${raiseText(r)} for ${daysText(n)}.`)} />}
      {undo && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setUndo(null)}
          // Reopen (stops only) has its own title; a price change (or a mix) is "Remove".
          title={undo.every((r) => r.kind === "STOP") ? (undo.length > 1 ? `Reopen these ${undo.length} stops?` : "Reopen these days?") : undo.length > 1 ? `Remove these ${undo.length} rules?` : "Remove this price change?"}
          description={
            <span className="flex flex-col gap-1.5">
              {undo.map((r) => (
                <span key={r.id}>
                  <b className="font-semibold">{r.kind === "STOP" ? "Stopped" : raiseText(r.priceChange!)}</b> · {rangeText(r.from, r.to)} · {scopeLabel(r.scope, r.scopeName)}
                </span>
              ))}
              <span className="text-muted-foreground">{undo.every((r) => r.kind === "STOP") ? "The forms show these days again." : "Prices go back to normal."} Bookings already received don&apos;t change.</span>
            </span>
          }
          confirmLabel={undo.every((r) => r.kind === "STOP") ? "Reopen" : "Remove"}
          // Owner: Remove (a price change) is red; Reopen gives the days back, so it stays dark.
          destructive={!undo.every((r) => r.kind === "STOP")}
          pendingLabel={undo.every((r) => r.kind === "STOP") ? "Reopening…" : "Removing…"}
          onConfirm={async () => {
            const list = undo;
            await removeRules(list);
            setUndo(null);
          }}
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
    </RulePrices.Provider>
    </BookAheadContext.Provider>
  );
}


