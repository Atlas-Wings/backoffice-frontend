"use client";

import { useAhead } from "@/components/app/products/calendar/book-ahead";
import { Popover } from "@base-ui/react/popover";
import { Fragment, useContext, useRef, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { timeShort, timeText } from "@/lib/bookings";
import { dayLoad, isLower, lineName, raiseText, seatsLoad, shortName, type CalDay, type DayBooking, type ProductCell, type Raise } from "@/lib/calendar";
import { addDays, mondayOf, monthEnd, monthStart } from "@/lib/product-calendar";
import { euro } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconTickSquare } from "@/components/app/products/icons";
import type { DayInput } from "@/components/app/products/calendar/cal-input";
import { MONTHS, SUN, WD, dayMonth, dayNum, isSunday, useFitRows } from "@/components/app/products/calendar/cal-kit";
import { Counts, FullTag, LINE, NEW_TINT, RaiseTag, RulePrices, StopTag, bookingsWord, peopleText } from "./gc-kit";
import { sp } from "@/lib/px";

export function monthRange(month: string) {
  const from = mondayOf(monthStart(month));
  return { from, to: addDays(mondayOf(monthEnd(month)), 6) };
}
const MON3 = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3);

/** One tag of a day. `key` = what it says: the same key on days in a row = one badge over them. */
export type DayTag = { key: string; tip: string; node: (className?: string) => ReactNode };

/**
 * The day's tags: "Stopped" (+ scope), "↑ +20%" / "↓ −20%" (+ scope), "2 full". Every rule
 * on the day shows (as the stops always did); a price rule's value comes from the rules list
 * (`prices`), or from `day.raise` for the filtered scope. One price tag per scope: the newest
 * (the API lists the rules newest first). A stopped day shows no price.
 */
export function tagsOf(d: CalDay, one: boolean | undefined, prices: ReadonlyMap<string, Raise> | null): DayTag[] {
  const out: DayTag[] = [];
  for (const r of d.rules) {
    if (r.kind !== "STOP") continue;
    const scope = r.scope === "ALL" ? (one ? "All" : null) : r.scopeName;
    const text = `Stopped${scope ? ` · ${scope}` : ""}`;
    out.push({ key: `stop|${text}`, tip: r.scope === "ALL" ? "Stopped · all products" : text, node: (c) => <StopTag scope={scope} className={c} /> });
  }
  if (!d.stopped) {
    const seen = new Set<string>();
    const add = (raise: Raise, scope: string | null) => {
      const text = `${raiseText(raise)}${scope ? ` · ${scope}` : ""}`;
      out.push({ key: `price|${text}`, tip: `${isLower(raise) ? "Lowered price" : "Raised price"} ${text}`, node: (c) => <RaiseTag raise={raise} scope={scope} className={c} /> });
    };
    for (const r of d.rules) {
      if (r.kind !== "RAISE") continue;
      const value = prices?.get(r.id) ?? (d.raise?.ruleId === r.id ? d.raise : null);
      const where = `${r.scope}|${r.scopeName ?? ""}|${r.optionId ?? ""}`;
      if (!value || seen.has(where)) continue;
      seen.add(where);
      add(value, r.scope === "ALL" ? null : r.scopeName);
    }
    // Older answers: a raise that is not in the day's rules.
    if (d.raise && !d.rules.some((r) => r.id === d.raise?.ruleId)) add(d.raise, null);
  }
  const full = d.past ? 0 : d.fullProducts;
  if (!one && full > 0 && !d.stopped) out.push({ key: `full|${full}`, tip: `${full} full`, node: (c) => <FullTag n={full} className={c} /> });
  return out;
}

/** Owner: a day shows at most 2 change tags (stops first, then prices, then the rest); the others go to "+N". */
export const TAGS_MAX = 2;

/**
 * "+3": the day's other changes. Hover (or a tap on phones) opens a small popover with ALL the day's
 * changes and their values. It never opens the day (the click stops here); the day still opens on its own click.
 */
export function MoreTags({ date, tags, className }: { date: string; tags: DayTag[]; className?: string }) {
  const extra = tags.length - TAGS_MAX;
  if (extra <= 0) return null;
  const stopIt = (e: MouseEvent | PointerEvent) => e.stopPropagation();
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        onPointerDown={stopIt}
        onClick={stopIt}
        aria-label={`${extra} more ${extra === 1 ? "change" : "changes"} on ${dayMonth(date)}`}
        className={cn(
          "inline-flex h-[calc(var(--aw-px)*19)] shrink-0 items-center rounded-full border bg-card px-1.5 text-[calc(var(--aw-px)*10.5)] font-semibold text-muted-foreground tabular-nums outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:text-foreground",
          className
        )}
      >
        +{extra}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="isolate z-50 outline-none">
          <Popover.Popup
            onPointerDown={stopIt}
            onClick={stopIt}
            className="aw-layer z-50 w-max max-w-[calc(var(--aw-px)*280)] origin-(--transform-origin) rounded-[calc(var(--radius)*1.1)] bg-popover p-2.5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0"
          >
            <p className="mb-1.5 text-[calc(var(--aw-px)*11.5)] font-semibold text-muted-foreground">
              {dayMonth(date)} · {tags.length} changes
            </p>
            <ul className="flex flex-col gap-1.5">
              {tags.map((t) => (
                <li key={t.key} className="flex min-w-0 flex-col items-start gap-0.5">
                  {t.node()}
                  <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{t.tip}</span>
                </li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The rules of a day as tags (Week and Day views; the Month joins days in a row, see MonthGrid): 2 at most, then "+N". */
export function DayTags({ d, one, className }: { d: CalDay; one?: boolean; className?: string }) {
  const tags = tagsOf(d, one, useContext(RulePrices));
  if (!tags.length) return null;
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-1", className)} title={tags.length > TAGS_MAX ? undefined : tags.map((t) => t.tip).join(", ")}>
      {tags.slice(0, TAGS_MAX).map((t) => (
        <Fragment key={t.key}>{t.node()}</Fragment>
      ))}
      <MoreTags date={d.date} tags={tags} />
    </span>
  );
}

/** A run of days in one week row with the same tag: one badge over those cells. */
type Span = { tag: DayTag; row: number; col: number; n: number; lane: number; fromPrev: boolean; toNext: boolean };
/**
 * The badges of the month: days next to each other with the same tag share one badge; a run
 * breaks at the end of a week row (and goes on in the next row, with flat ends). In a row,
 * badges that overlap go on separate lines (lanes, from the bottom). `lanes[i]` = the lines
 * the cell i keeps free at its bottom.
 */
function spansOf(list: string[], tags: (DayTag[] | null)[]) {
  const spans: Span[] = [];
  const lanes = list.map(() => 0);
  const has = (i: number, key: string) => i >= 0 && i < list.length && !!tags[i]?.some((t) => t.key === key);
  for (let row = 0; row < list.length / 7; row++) {
    const inRow: Span[] = [];
    for (let col = 0; col < 7; col++) {
      const i = row * 7 + col;
      for (const tag of tags[i] ?? []) {
        const open = inRow.find((s) => s.tag.key === tag.key && s.col + s.n === col);
        if (open) open.n++;
        else inRow.push({ tag, row, col, n: 1, lane: 0, fromPrev: col === 0 && has(i - 1, tag.key), toNext: false });
      }
    }
    // Lanes: the first free line (from the bottom), in order of start (then the day's tag order).
    const ends: number[] = [];
    for (const s of inRow) {
      s.toNext = s.col + s.n === 7 && has(row * 7 + 7, s.tag.key);
      let lane = ends.findIndex((end) => end < s.col);
      if (lane < 0) lane = ends.length;
      ends[lane] = s.col + s.n - 1;
      s.lane = lane;
      for (let k = 0; k < s.n; k++) lanes[row * 7 + s.col + k] = Math.max(lanes[row * 7 + s.col + k], lane + 1);
    }
    spans.push(...inRow);
  }
  return { spans, lanes };
}

// The row height comes from the window (useFitRows): a cell never grows with its content.
const CELL = "relative flex min-w-0 flex-col gap-1.5 overflow-hidden border-r border-b px-2 pt-3 pb-2";
/** Short rows (laptops): smaller number, tighter padding. */
const TIGHT = "gap-1 pt-2 pb-1.5";
const ROW_TIGHT = 104;
const ROW_MIN = 64;
/** A tag line (badge height) and the space between lines; the seats line ("26/30", one product). */
const TAG_H = 19;
const TAG_GAP = 4;
const SEATS_H = 16;
/** The grid place of the cell i (all cells are placed: the badges over them are grid items too). */
const place = (i: number): CSSProperties => ({ gridRow: Math.floor(i / 7) + 1, gridColumn: (i % 7) + 1 });
/** The last column and the last row have no outer border. */
const edges = (i: number, n: number) => cn(i % 7 === 6 && "border-r-0", i >= n - 7 && "border-b-0");
/** How many booking chips fit in a row of `h` px (null = not measured: 2). */
function chipsFit(h: number | null, lanes: number, seats: boolean) {
  if (h === null) return 2;
  const tight = h < ROW_TIGHT;
  const gap = tight ? 4 : 6;
  const room = h - (tight ? 14 : 20) - (tight ? 22 : 28) - gap - (lanes ? lanes * TAG_H + (lanes - 1) * TAG_GAP + gap : 0) - (seats ? SEATS_H + gap : 0);
  return Math.max(0, Math.floor((room + 4) / 25));
}
const stop = (e: MouseEvent | PointerEvent) => e.stopPropagation();

/** A booking line in a cell: time · short product name (the left line = status). */
export function Chip({ b, onPeek }: { b: DayBooking; onPeek: (b: DayBooking, el: HTMLElement) => void }) {
  return (
    <button
      type="button"
      onPointerDown={stop}
      onClick={(e) => {
        stop(e);
        onPeek(b, e.currentTarget);
      }}
      title={`${timeText(b)} · ${b.productName} · ${peopleText(b.peopleCount)} · ${b.customerName}`}
      className={cn("flex h-[calc(var(--aw-px)*21)] w-full min-w-0 items-center gap-1.5 rounded-[calc(var(--aw-px)*4)] border border-l-[calc(var(--aw-px)*3)] bg-card px-1.5 text-left text-[calc(var(--aw-px)*11.5)] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", LINE[b.status], b.status === "NEW" && NEW_TINT)}
    >
      <b className="max-w-full shrink-0 truncate font-semibold tabular-nums">{timeShort(b)}</b>
      <span className="min-w-0 truncate">{shortName(b.productName)}</span>
    </button>
  );
}

/**
 * Month (design v1 §2): the top border = the busiest product, the big number, bookings
 * and people top-right, the first 2 bookings, then "+N more"; tags at the bottom.
 * One product in the filter = the product calendar's cell (price tag, seats).
 */
export function MonthGrid({
  month,
  days,
  bookings,
  cells,
  today,
  input,
  onPeek,
  onDay,
  onMonth,
}: {
  month: string;
  days: Map<string, CalDay> | null;
  bookings: Map<string, DayBooking[]>;
  /** One product filtered: its own days (price tag, seats). */
  cells: Map<string, ProductCell> | null;
  today: string;
  input: DayInput;
  onPeek: (b: DayBooking, el: HTMLElement) => void;
  onDay: (date: string) => void;
  onMonth: (date: string) => void;
}) {
  const { from, to } = monthRange(month);
  const list: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) list.push(d);
  const m = month.slice(0, 7);
  const rows = list.length / 7;
  const ref = useRef<HTMLDivElement>(null);
  const rowH = useFitRows(ref, rows, ROW_MIN);
  const tight = rowH !== null && rowH < ROW_TIGHT;
  const one = cells !== null;
  const prices = useContext(RulePrices);
  // The tags of each day of this month (null = another month, or not loaded): runs in a row share a badge.
  // At most TAGS_MAX badges per day (owner); the others are in the cell's "+N".
  const { spans, lanes } = spansOf(list, list.map((date) => (date.slice(0, 7) === m && days?.get(date) ? tagsOf(days.get(date)!, one, prices).slice(0, TAGS_MAX) : null)));
  // The badges sit over the cells, on the cells' tag lines (lane 0 at the bottom; one product: over the seats line).
  const base = (tight ? 6 : 8) + (one ? SEATS_H + TAG_GAP : 0);
  return (
    <div ref={ref} className="overflow-hidden rounded-[calc(var(--radius)*1.3)] border bg-card select-none">
      <div className="grid grid-cols-7 border-b" aria-hidden>
        {WD.map((w, i) => (
          <span key={w} className={cn("px-3 py-2.5 text-[calc(var(--aw-px)*11.5)] font-semibold tracking-[0.04em] text-muted-foreground uppercase", i === SUN && "awc-sun")}>
            {w}
          </span>
        ))}
      </div>
      <div
        className="grid grid-cols-7"
        // Before it is measured (first paint, the loader): a close guess from the window height.
        style={{ gridTemplateRows: rowH ? `repeat(${rows}, ${rowH}px)` : `repeat(${rows}, max(${sp(ROW_MIN)}, calc((100svh - ${sp(320)}) / ${rows})))` }}
        role="grid" aria-label={`${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`}>
        {list.map((date, i) => {
          if (date.slice(0, 7) !== m)
            return (
              <button
                key={date}
                type="button"
                style={place(i)}
                onClick={() => onMonth(date)}
                aria-label={`${dayNum(date)} ${MONTHS[Number(date.slice(5, 7)) - 1]}, go to that month`}
                className={cn(CELL, tight && TIGHT, edges(i, list.length), "items-start bg-muted/30 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
              >
                <span className={cn("text-[calc(var(--aw-px)*22)] leading-none font-semibold tracking-[-0.04em] text-muted-foreground/50 tabular-nums", tight && "text-[calc(var(--aw-px)*18)]", isSunday(date) && "awc-sun opacity-45")}>{dayNum(date)}</span>
                <small className={cn("text-[calc(var(--aw-px)*10.5)] font-medium tracking-[0.04em] text-muted-foreground/70 uppercase", tight && "hidden")}>{MON3(date)}</small>
              </button>
            );
          const d = days?.get(date);
          if (!d) return <SkeletonCell key={date} tight={tight} style={place(i)} className={edges(i, list.length)} />;
          const tags = tagsOf(d, one, prices);
          return <Cell key={date} d={d} tags={tags} lanes={lanes[i]} style={place(i)} className={edges(i, list.length)} list={bookings.get(date) ?? []} cell={cells?.get(date)} one={one} rowH={rowH} today={today} input={input} onPeek={onPeek} onDay={onDay} />;
        })}
        {/* One badge per run of days (the full text: the tooltip of the tag line in each cell). */}
        {spans.map((s) => {
          const flat = s.n > 1 || s.fromPrev || s.toNext;
          return (
            <div
              key={`${s.row}|${s.col}|${s.tag.key}`}
              aria-hidden
              style={{ gridRow: s.row + 1, gridColumn: `${s.col + 1} / span ${s.n}`, marginBottom: sp(base + s.lane * (TAG_H + TAG_GAP)) }}
              className={cn("pointer-events-none relative flex min-w-0 self-end px-2", s.fromPrev && "pl-0", s.toNext && "pr-0")}
            >
              {s.tag.node(cn(flat && "w-full", s.fromPrev && "rounded-l-none border-l-0", s.toNext && "rounded-r-none border-r-0"))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The loading cell: the number left, the counts right (a column), then chips (as many as fit). */
function SkeletonCell({ tight, style, className }: { tight: boolean; style: CSSProperties; className: string }) {
  return (
    <div style={style} className={cn(CELL, tight && TIGHT, className, "awc-top ks-sk")} aria-hidden>
      <div className="flex items-start gap-2">
        <Bone w={tight ? 26 : 34} h={tight ? 20 : 26} r={6} />
        <span className={cn("ml-auto flex flex-col items-end", tight ? "gap-1" : "gap-1.5 pt-0.5")}>
          <Bone w={22} h={10} />
          <Bone w={30} h={9} />
        </span>
      </div>
      <Bone w="100%" h={21} r={4} className="shrink-0" />
      <Bone w="100%" h={21} r={4} className="shrink-0" />
    </div>
  );
}

function Cell({ d, tags, lanes, style, className, list, cell, one, rowH, today, input, onPeek, onDay }: { d: CalDay; tags: DayTag[]; lanes: number; style: CSSProperties; className: string; list: DayBooking[]; cell: ProductCell | undefined; one: boolean; rowH: number | null; today: string; input: DayInput; onPeek: (b: DayBooking, el: HTMLElement) => void; onDay: (date: string) => void }) {
  // One product: the border = that product's seats (as its own calendar).
  const load = one && cell ? (d.past ? "past" : d.stopped || !cell.active ? null : seatsLoad(cell)) : dayLoad(d, today);
  const isToday = d.date === today;
  const multi = input.sel.has(d.date);
  const ahead = useAhead()(d.date);
  const hatched = d.stopped || (one && cell && !cell.active);
  const tight = rowH !== null && rowH < ROW_TIGHT;
  const seats = one && !!cell && !hatched;
  // As many chips as the row has room for; when some don't fit, one line goes to "+N more".
  // One product: the seats line stays (empty when stopped) under the badges, so they line up in the row.
  const seatsLine = seats || (one && lanes > 0);
  const fit = chipsFit(rowH, lanes, seatsLine);
  const shown = list.length <= fit ? list : list.slice(0, Math.max(0, fit - 1));
  const more = fit > 0 ? list.length - shown.length : 0;
  const changed = cell && cell.price != null && cell.basePrice != null && cell.price !== cell.basePrice;
  const label = `${dayMonth(d.date)}, ${bookingsWord(d.bookingCount)}, ${peopleText(d.peopleCount)}${hatched ? ", reservations stopped" : ""}${load === "full" ? ", an option is full" : ""}${d.busiest && !hatched ? `, busiest: ${lineName(d.busiest)} ${d.busiest.seatsTaken}/${d.busiest.seatsLimit}` : ""}${tags.length ? `, ${tags.map((t) => t.tip).join(", ")}` : ""}`;
  return (
    <div
      role="gridcell"
      tabIndex={0}
      aria-label={label}
      title={d.busiest && !hatched ? `Busiest: ${lineName(d.busiest)} · ${d.busiest.seatsTaken}/${d.busiest.seatsLimit} seats` : undefined}
      aria-selected={multi}
      {...input.bind(d.date)}
      style={style}
      className={cn(
        CELL,
        tight && TIGHT,
        className,
        "awc-cell cursor-pointer outline-none focus-visible:shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--ring)]",
        load && !hatched && `awc-top ks-${load}`,
        d.past && "past",
        hatched && "awc-hatch",
        ahead && "awc-ahead",
        multi && "msel"
      )}
    >
      {/* The top row: the day number left, the counts right (tickets over people). */}
      <div className="flex min-w-0 shrink-0 items-start gap-1.5">
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            stop(e);
            if (input.selecting) input.bind(d.date).onClick(e);
            else onDay(d.date);
          }}
          aria-label={`Open ${dayMonth(d.date)} in the Day view`}
          className={cn(
            "shrink-0 rounded-md text-[calc(var(--aw-px)*28)] leading-none font-bold tracking-[-0.045em] tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
            tight && "text-[calc(var(--aw-px)*22)]",
            d.past && "text-muted-foreground",
            isSunday(d.date) && !isToday && "awc-sun",
            isSunday(d.date) && !isToday && d.past && "opacity-60",
            isToday && "awc-acc-bg -mt-0.5 -ml-[calc(var(--aw-px)*3)] rounded-lg px-1.5 pt-0.5 pb-[calc(var(--aw-px)*3)] hover:no-underline"
          )}
        >
          {dayNum(d.date)}
        </button>
        {/* More than 2 changes: "+N" beside the number (the cell never grows); hover / tap lists them all. */}
        <MoreTags date={d.date} tags={tags} className={cn("mt-0.5", tight && "mt-0")} />
        {one ? (
          <span className={cn("ml-auto flex min-w-0 flex-col items-end gap-1", tight && "flex-row-reverse items-center gap-1.5")}>
            {cell && !hatched && cell.price != null && (
              <span className="awc-pt">
                {changed && <s className="awc-old">{euro(cell.basePrice)}</s>}
                <span className={cn("awc-tg", changed && "ch", changed && (cell.price! > cell.basePrice! ? "up" : "down"))}>{euro(cell.price)}</span>
              </span>
            )}
            <Counts d={d} row className="[&>span:last-child]:hidden" />
          </span>
        ) : (
          // Owner: a column on the right, tickets on top, people below. Same height as the number
          // (smaller text in compact rows), so the cell does not grow.
          <Counts d={d} className={cn("ml-auto min-w-0 items-end overflow-hidden text-right whitespace-nowrap [&>span]:max-w-full [&>span:last-child]:truncate", tight && "text-[calc(var(--aw-px)*10.5)] leading-[1.05] [&_svg]:size-[calc(var(--aw-px)*11)]", multi && "invisible")} />
        )}
        {multi && <IconTickSquare strong className="absolute top-2 right-2 size-4 text-primary" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1 [&>*]:shrink-0">
        {shown.map((b) => (
          <Chip key={b.id} b={b} onPeek={onPeek} />
        ))}
        {more > 0 && (
          <button
            type="button"
            onPointerDown={stop}
            onClick={(e) => {
              stop(e);
              onDay(d.date);
            }}
            className="self-start rounded-sm px-0.5 text-[calc(var(--aw-px)*11.5)] font-medium text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            +{more} more
          </button>
        )}
      </div>
      <div className="mt-auto flex min-w-0 shrink-0 flex-col gap-1">
        {/* The tag lines: the badges (MonthGrid) are drawn over them; hover = the full text. */}
        {lanes > 0 && <span className="block" style={{ height: sp(lanes * TAG_H + (lanes - 1) * TAG_GAP) }} title={tags.length > TAGS_MAX ? undefined : tags.map((t) => t.tip).join(", ")} />}
        {seatsLine && !seats && <span className="block h-[calc(var(--aw-px)*16)]" aria-hidden />}
        {one && cell && !hatched && (
          <span className={cn("h-[calc(var(--aw-px)*16)] text-[calc(var(--aw-px)*11.5)] leading-[calc(var(--aw-px)*16)] text-muted-foreground tabular-nums", seatsLoad(cell) === "full" && !d.past && "awc-bad font-semibold")} title={`${cell.seatsTaken} of ${cell.seatsLimit} seats taken`}>
            {cell.seatsTaken}/{cell.seatsLimit}
          </span>
        )}
      </div>
    </div>
  );
}

/** Phone: a small month (number + bookings), top border, a dot = price changed (raised or lowered), hatched = stopped. */
export function PhoneMonthGrid({ month, days, today, input }: { month: string; days: Map<string, CalDay> | null; today: string; input: DayInput }) {
  const first = monthStart(month);
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const n = Number(monthEnd(month).slice(8, 10));
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  const ahead = useAhead();
  return (
    <div className="rounded-[calc(var(--radius)*1.3)] border bg-card p-3">
      <div className="grid grid-cols-7 gap-1.5 select-none">
        {WD.map((w) => (
          <span key={w} className={cn("pb-1 text-center text-[calc(var(--aw-px)*11.5)] font-semibold text-muted-foreground", w === WD[SUN] && "awc-sun")} aria-hidden>
            {w[0]}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={i} />;
          const d = days?.get(date);
          if (!d) return <Bone key={date} w="100%" h={52} r={8} />;
          const load = dayLoad(d, today);
          const on = input.sel.has(date);
          return (
            <button
              key={date}
              type="button"
              {...input.bind(date)}
              aria-label={`${dayMonth(date)}, ${bookingsWord(d.bookingCount)}${d.stopped ? ", stopped" : ""}${d.raise ? (d.raise.value < 0 ? ", lowered price" : ", raised price") : !d.stopped && d.rules.some((r) => r.kind === "RAISE") ? ", price changed" : ""}`}
              aria-pressed={on}
              className={cn(
                "awc-cell relative flex h-[calc(var(--aw-px)*52)] flex-col items-center justify-center overflow-hidden rounded-lg bg-muted/40 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                load && !d.stopped && `awc-top ks-${load}`,
                d.stopped && "awc-hatch",
                ahead(date) && "awc-ahead",
                d.past && "text-muted-foreground",
                on && "shadow-[inset_0_0_0_calc(var(--aw-px)*2)_var(--foreground)]"
              )}
            >
              <b className={cn("text-[calc(var(--aw-px)*16)] leading-none font-bold", date === today && "underline underline-offset-2", isSunday(date) && "awc-sun", isSunday(date) && d.past && "opacity-60")}>{dayNum(date)}</b>
              <small className="mt-1 text-[calc(var(--aw-px)*11)] text-muted-foreground">{d.stopped ? "—" : d.bookingCount}</small>
              {!d.stopped && (d.raise || d.rules.some((r) => r.kind === "RAISE")) && <i className="absolute right-1 bottom-1 size-1.5 rounded-full bg-foreground" />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[calc(var(--aw-px)*12)]">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-1 w-5 rounded-sm bg-destructive" />A product full
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-1.5 rounded-full bg-foreground" />
          Price changed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="awc-hatch size-3 rounded-[calc(var(--aw-px)*3)] border" />
          Stopped
        </span>
        <span className="w-full text-muted-foreground">Number = bookings</span>
      </div>
    </div>
  );
}
