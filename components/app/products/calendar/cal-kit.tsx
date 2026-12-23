"use client";

import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { Popover } from "@base-ui/react/popover";
import { Bone } from "@/components/app/data-table/parts";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { calendarApi, calendarError, dayStatus, isCustom, STATUS_TEXT, utc, weekday, type CalendarDay, type CalendarRange, type DayStatus } from "@/lib/product-calendar";
import { euro } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowLeft, IconArrowRight, IconInfoCircle, IconTicket } from "../icons";

// ---------------- text ----------------

export const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Sunday = the last column (owner: shown in red, class "awc-sun" in calendar.css). */
export const SUN = 6;
export const isSunday = (date: string) => weekday(date) === SUN;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o });
const F = {
  long: fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  dayMonth: fmt({ weekday: "long", day: "numeric", month: "long" }),
  short: fmt({ weekday: "short", day: "numeric", month: "short" }),
  month: fmt({ month: "long", year: "numeric" }),
};
/** "Thursday 24 December 2026". */
export const longDay = (d: string) => F.long.format(utc(d)).replace(",", "");
/** "Saturday 12 December". */
export const dayMonth = (d: string) => F.dayMonth.format(utc(d)).replace(",", "");
/** "Sat 12 Dec". */
export const shortDay = (d: string) => F.short.format(utc(d)).replace(",", "");
/** "December 2026". */
export const monthName = (d: string) => F.month.format(utc(d));
export const dayNum = (d: string) => Number(d.slice(8, 10));
export const bookingsText = (n: number) => `${n} booking${n === 1 ? "" : "s"}`;
export const seatsText = (n: number) => `${n} seat${n === 1 ? "" : "s"}`;

/** "Saturday 12 December, 26 of 30 seats, filling up, €24 (product price €20), 7 bookings". */
export function dayLabel(d: CalendarDay, today: string) {
  const st = dayStatus(d, today);
  if (!d.active) return `${dayMonth(d.date)}, inactive, not on the form`;
  const changed = d.price != null && d.basePrice != null && d.price !== d.basePrice;
  const price = d.price == null ? "" : `, ${euro(d.price)}${changed ? ` (product price ${euro(d.basePrice)})` : ""}`;
  return `${dayMonth(d.date)}, ${d.seatsTaken} of ${d.seatsLimit} seats, ${STATUS_TEXT[st]}${price}, ${bookingsText(d.bookings)}${isCustom(d) ? ", custom day" : ""}`;
}

/** The class for the status colour (--st). */
export const ks = (d: CalendarDay, today: string): `ks-${DayStatus}` => `ks-${dayStatus(d, today)}`;

// ---------------- small parts ----------------

/** The day price as a tag; changed = the product price crossed out above + the new price in an accent tag. */
export function DayPrice({ d, small, row, noOld }: { d: CalendarDay; small?: boolean; row?: boolean; noOld?: boolean }) {
  if (d.price == null) return null;
  const changed = d.basePrice != null && d.price !== d.basePrice;
  return (
    <span
      className={cn("awc-pt", row && "flex-row items-center gap-1.5")}
      title={changed ? `Price changed for this day: ${euro(d.price)} (product price ${euro(d.basePrice)})` : `Day price ${euro(d.price)} (adult, cheapest option)`}
    >
      {changed && !noOld && <s className="awc-old">{euro(d.basePrice)}</s>}
      <span className={cn("awc-tg", changed && "ch", changed && (d.price! > d.basePrice! ? "up" : "down"), small && "sm")}>{euro(d.price)}</span>
    </span>
  );
}

/** Bookings: the ticket icon + the number. */
export function Bookings({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("awc-bk inline-flex items-center gap-[calc(var(--aw-px)*3)] text-[calc(var(--aw-px)*11.5)] font-semibold text-muted-foreground tabular-nums", className)} title={bookingsText(n)}>
      <IconTicket className="size-[calc(var(--aw-px)*13)]" />
      {n}
    </span>
  );
}

export function Seats({ d, today, suffix, className }: { d: CalendarDay; today: string; suffix?: string; className?: string }) {
  const full = dayStatus(d, today) === "full";
  return (
    <span className={cn("text-[calc(var(--aw-px)*11.5)] text-muted-foreground tabular-nums", full && "awc-bad font-semibold", className)} title={`${d.seatsTaken} of ${d.seatsLimit} seats taken`}>
      {d.seatsTaken}/{d.seatsLimit}
      {suffix}
    </span>
  );
}

export const Ring = ({ className }: { className?: string }) => <span className={cn("awc-ring", className)} title="Custom for this day" aria-hidden />;

export function InactiveTag({ className }: { className?: string }) {
  return <span className={cn("inline-flex h-[calc(var(--aw-px)*18)] shrink-0 items-center gap-1 rounded-[calc(var(--aw-px)*5)] border bg-card px-1.5 text-[calc(var(--aw-px)*10.5)] font-semibold text-muted-foreground", className)}>Inactive</span>;
}

export function Bar({ value, max, className }: { value: number; /** null = unlimited (an empty bar). */ max: number | null; className?: string }) {
  return (
    <span className={cn("awc-bar", className)} aria-hidden>
      <i style={{ width: `${Math.min(100, max != null && max > 0 ? (value / max) * 100 : 0)}%` }} />
    </span>
  );
}

/** ‹ › buttons. */
export function PrevNext({ onPrev, onNext, prev, next, size = "icon-sm" }: { onPrev: () => void; onNext: () => void; prev: string; next: string; size?: "icon-sm" | "icon" }) {
  return (
    <span className="inline-flex gap-1">
      <Tip label={prev}>
        <Button variant="outline" size={size} aria-label={prev} onClick={onPrev}>
          <IconArrowLeft />
        </Button>
      </Tip>
      <Tip label={next}>
        <Button variant="outline" size={size} aria-label={next} onClick={onNext}>
          <IconArrowRight />
        </Button>
      </Tip>
    </span>
  );
}

// ---------------- data ----------------

/**
 * One range of days. After a change (`ver` + 1) the old days stay on screen while
 * the new ones load (no skeleton flash); a new range shows the skeleton.
 */
export function useRange(id: string, from: string, to: string, ver: number, off = false, optionId: string | null = null) {
  const base = `${id}|${optionId ?? ""}|${from}|${to}`;
  const key = `${base}|${ver}`;
  const [tries, setTries] = useState(0);
  const [res, setRes] = useState<{ key: string; data: CalendarRange | null; error: string | null }>({ key: "", data: null, error: null });
  useEffect(() => {
    if (off) return;
    let live = true;
    calendarApi.range(id, from, to, optionId).then(
      (data) => live && setRes({ key, data, error: null }),
      (e) => live && setRes({ key, data: null, error: calendarError(e) })
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tries, off]);
  const fresh = res.key === key;
  const same = res.key.startsWith(`${base}|`);
  const retry = useCallback(() => setTries((n) => n + 1), []);
  return { data: fresh || same ? res.data : null, error: fresh ? res.error : null, loading: !fresh, retry };
}

/** Days by date. */
export const byDate = (r: CalendarRange | null) => new Map((r?.days ?? []).map((d) => [d.date, d]));

// ---------------- left rail ----------------

/** Small month: today = ring, picked = filled; a dot = bookings (red = full), a dash = inactive. */
export function MiniMonth({
  month,
  days,
  today,
  picked,
  onPick,
  onMonth,
  strip,
}: {
  month: string;
  days: Map<string, CalendarDay> | null;
  today: string;
  picked: string | null;
  onPick: (date: string) => void;
  onMonth?: (by: number) => void;
  strip?: boolean;
}) {
  const lead = weekday(month);
  const n = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: n }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return (
    <div className="flex flex-col gap-2">
      {!strip && onMonth && (
        <div className="flex items-center justify-between pl-1">
          <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">{monthName(month)}</b>
          <span className="inline-flex gap-0.5">
            <Button variant="ghost" size="icon-sm" aria-label="Last month" onClick={() => onMonth(-1)}>
              <IconArrowLeft className="size-3.5" />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => onMonth(1)}>
              <IconArrowRight className="size-3.5" />
            </Button>
          </span>
        </div>
      )}
      <div className="grid grid-cols-7 justify-items-center gap-0.5" role="grid" aria-label={monthName(month)}>
        {WD.map((w, i) => (
          <span key={w} className={cn("grid h-[calc(var(--aw-px)*22)] place-items-center text-[calc(var(--aw-px)*10.5)] font-semibold text-muted-foreground", i === SUN && "awc-sun")} aria-hidden>
            {w[0]}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={i} />;
          const d = days?.get(date);
          if (!days) return <Bone key={i} w={22} h={22} r={11} className="my-1" />;
          const st = d ? dayStatus(d, today) : null;
          const dot = !d ? null : !d.active ? "cl" : st === "full" ? "fu" : d.seatsTaken > 0 ? "bk" : null;
          const isPicked = picked === date;
          return (
            <button
              key={date}
              type="button"
              onClick={() => onPick(date)}
              aria-label={`${dayMonth(date)}${st === "full" ? ", full" : d && !d.active ? ", inactive" : ""}${date === today ? ", today" : ""}`}
              aria-current={date === today ? "date" : undefined}
              className={cn(
                "relative grid size-[calc(var(--aw-px)*30)] place-items-center rounded-full text-[calc(var(--aw-px)*12)] tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                date < today && "text-muted-foreground",
                isSunday(date) && !isPicked && "awc-sun",
                isSunday(date) && !isPicked && date < today && "opacity-60",
                date === today && "font-bold shadow-[inset_0_0_0_calc(var(--aw-px)*1.5)_var(--acc)]",
                isPicked && "awc-acc-bg hover:bg-primary"
              )}
            >
              {dayNum(date)}
              {dot && (
                <i
                  className={cn(
                    "absolute bottom-[calc(var(--aw-px)*3)]",
                    dot === "cl" ? "h-0.5 w-2 rounded-[1px] bg-muted-foreground" : "size-1 rounded-full",
                    dot === "fu" && "bg-destructive",
                    dot === "bk" && (isPicked ? "bg-primary-foreground" : "bg-foreground/45")
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** "This week: 162 / 210 seats · 3 full days · 1 closed day". */
export function WeekSummary({ days, today }: { days: CalendarDay[] | null; today: string }) {
  if (!days)
    return (
      <div className="flex flex-col gap-2">
        <Bone w={110} h={18} />
        <Bone w="100%" h={4} />
        <Bone w={140} h={9} />
      </div>
    );
  const open = days.filter((d) => d.active);
  const taken = open.reduce((n, d) => n + d.seatsTaken, 0);
  // Unlimited days (null) make the total unlimited (Update 3).
  const total = open.some((d) => d.seatsLimit == null) ? null : open.reduce((n, d) => n + (d.seatsLimit ?? 0), 0);
  const full = open.filter((d) => dayStatus(d, today) === "full" || (d.date < today && d.seatsLimit != null && d.seatsTaken >= d.seatsLimit)).length;
  const closed = days.length - open.length;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline gap-1.5">
        <b className="text-xl font-bold tabular-nums">{taken}</b>
        <small className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground tabular-nums">/ {total} seats</small>
      </span>
      <Bar value={taken} max={total} />
      <small className="text-[calc(var(--aw-px)*12)] text-muted-foreground">
        {full} full {full === 1 ? "day" : "days"} · {closed} closed {closed === 1 ? "day" : "days"}
      </small>
    </div>
  );
}

function LegendRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-[calc(var(--aw-px)*12)] leading-snug">
      <i className="inline-flex w-[calc(var(--aw-px)*62)] shrink-0 items-center gap-[calc(var(--aw-px)*3)] not-italic">{icon}</i>
      <span className="min-w-0">{children}</span>
    </span>
  );
}

export function Legend() {
  const st = (k: string) => <i className={cn("block h-1 w-[calc(var(--aw-px)*22)] rounded-sm bg-(--st)", k)} />;
  return (
    <div className="flex flex-col gap-2">
      <b className="text-[calc(var(--aw-px)*11)] font-semibold text-muted-foreground">Top border = seats</b>
      <LegendRow icon={st("ks-ok")}>Space left (under 75%)</LegendRow>
      <LegendRow icon={st("ks-warn")}>Filling up (75% or more)</LegendRow>
      <LegendRow icon={st("ks-full")}>Full</LegendRow>
      <b className="mt-0.5 text-[calc(var(--aw-px)*11)] font-semibold text-muted-foreground">In the day</b>
      <LegendRow icon={<span className="awc-tg sm">€20</span>}>Day price (adult, cheapest option)</LegendRow>
      <LegendRow
        icon={
          <>
            <s className="awc-old text-[calc(var(--aw-px)*10.5)]">€20</s>
            <span className="awc-tg sm ch up">€24</span>
          </>
        }
      >
        Raised price for this day
      </LegendRow>
      <LegendRow
        icon={
          <>
            <s className="awc-old text-[calc(var(--aw-px)*10.5)]">€20</s>
            <span className="awc-tg sm ch down">€16</span>
          </>
        }
      >
        Lowered price (promo)
      </LegendRow>
      <LegendRow icon={<Bookings n={9} />}>Bookings</LegendRow>
      <LegendRow icon={<span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground tabular-nums">26/30</span>}>Seats taken / limit</LegendRow>
      <LegendRow icon={<Ring />}>Custom day (price, seats or status)</LegendRow>
      <LegendRow icon={<i className="awc-hatch block size-3 rounded-[calc(var(--aw-px)*3)] border" />}>Inactive (not on the form)</LegendRow>
      <LegendRow icon={<i className="awc-acc-bg rounded-md px-1.5 py-px text-[calc(var(--aw-px)*13)] font-bold not-italic">6</i>}>Today</LegendRow>
      <LegendRow icon={<i className="text-[calc(var(--aw-px)*15)] font-bold text-muted-foreground not-italic">5</i>}>Past day (grey)</LegendRow>
      <LegendRow icon={<i className="text-[calc(var(--aw-px)*15)] font-semibold text-muted-foreground/50 not-italic">30</i>}>Other month</LegendRow>
    </div>
  );
}

/**
 * The legend behind a small (i) next to the calendar title (owner: no Legend card).
 * Hover opens it; a click, a tap or keyboard focus opens it as a popover.
 */
export function LegendButton({ children, title = "How to read the calendar" }: { children: ReactNode; title?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        openOnHover
        delay={120}
        closeDelay={150}
        aria-label="Legend: how to read the calendar"
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOpen(true)}
        className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:text-foreground"
      >
        <IconInfoCircle className="size-[calc(var(--aw-px)*18)]" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={12} className="isolate z-50 outline-none">
          <Popover.Popup className="aw-layer awc max-h-(--available-height) w-[calc(var(--aw-px)*300)] origin-(--transform-origin) overflow-y-auto rounded-[calc(var(--radius)*1.1)] border bg-popover p-3.5 text-popover-foreground shadow-lg outline-none transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0">
            <Popover.Title className="mb-2.5 text-[calc(var(--aw-px)*13)] font-semibold">{title}</Popover.Title>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The box that scrolls the page (the app shell scrolls an inner box, not the window). */
function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if (y === "auto" || y === "scroll") return p;
  }
  return document.scrollingElement as HTMLElement;
}
const px = (v: string) => parseFloat(v) || 0;

/**
 * Fit the screen (owner, 13-inch laptops): the row height that lets `rows` rows of the
 * element fill the height left in the view, so the whole month shows with no page
 * scroll. Never under `min` (very short windows scroll). null = off (phones) or not
 * measured yet.
 */
export function useFitRows(ref: RefObject<HTMLElement | null>, rows: number, min: number, on = true): number | null {
  const [h, setH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) {
      setH(null);
      return;
    }
    const wide = window.matchMedia("(min-width: 768px)");
    const box = scrollParent(el);
    const fit = () => {
      if (!wide.matches) return setH(null);
      const page = box === document.scrollingElement;
      const view = page ? window.innerHeight : box.clientHeight;
      const r = el.getBoundingClientRect();
      const top = r.top - (page ? 0 : box.getBoundingClientRect().top) + box.scrollTop;
      // What sits under the grid, level by level up to the scroll box: the siblings after
      // it (hint line, empty parts with a gap), then each parent's bottom padding.
      let below = 0;
      for (let p: HTMLElement = el; p.parentElement && p !== box; p = p.parentElement) {
        const parent = p.parentElement;
        const bottom = p.getBoundingClientRect().bottom;
        let end = bottom + px(getComputedStyle(p).marginBottom);
        for (let sib = p.nextElementSibling as HTMLElement | null; sib; sib = sib.nextElementSibling as HTMLElement | null) {
          const cs = getComputedStyle(sib);
          if (cs.position === "absolute" || cs.position === "fixed" || cs.display === "none") continue;
          end = Math.max(end, sib.getBoundingClientRect().bottom + px(cs.marginBottom));
        }
        const ps = getComputedStyle(parent);
        below += end - bottom + px(ps.paddingBottom) + px(ps.borderBottomWidth);
        if (parent === box) break;
      }
      // The grid's own head row and borders.
      // From the grid's position, not from its height: when the rows are too tall, the box clips
      // them and its height minus the grid's would leave out the head (the rows stayed too tall).
      const last = el.lastElementChild as HTMLElement;
      const head = last.getBoundingClientRect().top - r.top + px(getComputedStyle(el).borderBottomWidth);
      const next = Math.max(min, Math.floor((view - top - below - head - 2) / rows));
      setH((p) => (p === next ? p : next));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    // Things above the grid can change height later (the toolbar wraps, a note shows up).
    for (let p = el.parentElement; p && p !== box; p = p.parentElement) ro.observe(p);
    window.addEventListener("resize", fit);
    wide.addEventListener("change", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      wide.removeEventListener("change", fit);
    };
  }, [ref, rows, min, on]);
  return h;
}

export function YearLegend() {
  const sq = (k: string) => <i className={cn("ky-d size-3.5 shrink-0 cursor-default", k)} />;
  const items: [string, string][] = [
    ["ks-none", "No bookings yet"],
    ["ks-ok", "Space left"],
    ["ks-warn", "Filling up (75%+)"],
    ["ks-full", "Full"],
    ["ks-off", "Inactive"],
    ["ks-past", "Past"],
    ["ks-ok ch", "Price changed"],
    ["today", "Today"],
  ];
  return (
    <div className="mt-[calc(var(--aw-px)*18)] flex flex-wrap gap-x-4 gap-y-1.5 border-t pt-3.5 text-[calc(var(--aw-px)*12)] max-md:gap-x-3">
      {items.map(([k, t]) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          {sq(k)}
          {t}
        </span>
      ))}
    </div>
  );
}
