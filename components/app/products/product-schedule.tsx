"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Tip } from "@/components/app/tip";
import { Switch } from "@/components/ui/switch";
import { TICKET_RANGES_MAX, VEHICLE_PRICE_RANGES_MAX, VEHICLE_ROWS_MAX, productsApi, type VehicleClass, EVERY_MINUTES, OPTION_PEOPLE_TYPES, TRAVELER, WEEKDAYS, WINDOWS_MAX, type PeopleCode, type PeopleMode, type ScheduleMode, type Weekday, repeatingStarts, windowEnd } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconClock, IconCross, IconPeople, IconPlus, IconTrash } from "./icons";
import { BlockTitle, Err, MoneyBox, NOTE, NumberBox, OutsideSlots, TimeChips, TimeSelect } from "./product-fields";
import { PriceTag } from "./parts";
import { Segmented } from "./product-option-more";
import { inRange, inSlots, slotTimes, useOptionNotice, useTimeSlots } from "./time-slots";
import { NoticeField } from "@/app/(app)/configuration/form-settings/notice-field";
import { noticeFromHours, noticeHours } from "@/lib/notice";
import { cardStart, generatedTimes, newKey, newSeatRange, newVehicleCard, num, seatFroms, type AgeRow, type OptionRow, type PriceCell, type SeatRangeRow, type VehicleCard } from "./product-model";

// design/option-schedule-people-info: each option's start times (weekdays + fixed times or repeating
// windows) and how it prices people (Travelers, or By age type).

const MODES: { value: ScheduleMode; label: string }[] = [
  // Owner 2026-12-30 (option-times A): a date only, the days stay. First, and the default of a new option.
  { value: "none", label: "No time" },
  { value: "fixed", label: "Fixed times" },
  { value: "repeating", label: "Repeating" },
  // batch-6 §4: a time slot ("open"; owner: shown as "Time slot"), no start time (the customer comes any time in the window).
  { value: "open", label: "Time slot" },
];
const EVERY = EVERY_MINUTES.map((m) => ({ value: String(m), label: `${m} min` }));
/** How many generated times the preview shows before "+ N more". */
const PREVIEW_N = 12;

/** Form settings › Booking form › Time slots (where the range is changed). */
function SlotsLink() {
  return (
    <Link href="/configuration/form-settings?tab=booking" className="self-start text-xs font-medium underline underline-offset-2 hover:no-underline">
      Open Form settings › Time slots
    </Link>
  );
}

function Head({ icon, title, sub, aside }: { icon: ReactNode; title: string; sub?: string; aside?: ReactNode }) {
  return <BlockTitle icon={icon} title={title} sub={sub} aside={aside} />;
}

export function ScheduleBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const e = (f: string) => issues[`opt:${o.key}:${f}`];
  const toggleDay = (d: Weekday) => onChange({ weekdays: o.weekdays.includes(d) ? o.weekdays.filter((x) => x !== d) : [...o.weekdays, d] });
  // Form settings › Time slots: the times offered here (null = the whole day, every 15 min).
  const slots = useTimeSlots();
  /** A default time moved onto the nearest slot time (unchanged without slots). */
  const fit = (t: string) => {
    if (!slots || inSlots(t, slots)) return t;
    const list = slotTimes(slots);
    return list.find((x) => x >= t) ?? list[list.length - 1];
  };
  const setWin = (key: string, change: { from?: string; to?: string }) => onChange({ windows: o.windows.map((w) => (w.key === key ? { ...w, ...change } : w)) });
  const addWin = () => {
    const last = o.windows[o.windows.length - 1];
    const from = fit(last?.to && last.to < "22:00" ? `${String(Math.min(23, Number(last.to.slice(0, 2)) + 1)).padStart(2, "0")}:00` : "09:00");
    const to = fit(`${String(Math.min(23, Number(from.slice(0, 2)) + 3)).padStart(2, "0")}:00`);
    onChange({ windows: [...o.windows, { key: newKey(), from, to }] });
  };
  const times = o.schedMode === "repeating" ? generatedTimes(o) : [];
  // The preview's chips: evening first, then the starts after midnight, marked "next day".
  const starts = o.schedMode === "repeating" ? repeatingStarts(o.windows, o.every) : [];
  // In order (evening, then after midnight); "+ N more" opens the full list. "until 03:00 next day" when a window passes midnight.
  const [allStarts, setAllStarts] = useState(false);
  const shown = allStarts ? starts : starts.slice(0, PREVIEW_N);
  const lastEnd = o.windows.filter((w) => windowEnd(w.from, w.to) === "nextDay").map((w) => w.to).sort().pop();
  // Saved times outside the range only (kept by the server); new ones are an error at their window.
  const timesOutside = slots ? times.filter((t) => !inSlots(t, slots) && o.savedStarts.includes(t)).length : 0;
  return (
    <div className="flex flex-col gap-3">
      <Head icon={<IconClock className="size-4 text-muted-foreground" />} title="Start times" sub="The same times on every ticked day. Unticked days are closed for this option." />
      <div className="flex flex-col gap-1.5">
        <span className="text-[calc(var(--aw-px)*13)] font-medium">Days</span>
        <div role="group" aria-label="Open days" className="flex flex-wrap gap-1.5">
          {(() => {
            const all = o.weekdays.length === WEEKDAYS.length;
            return (
              <button
                type="button"
                aria-pressed={all}
                onClick={() => onChange({ weekdays: all ? [] : WEEKDAYS.map((w) => w.value) })}
                className={cn(
                  "h-8 rounded-full border px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10 max-md:w-full max-md:text-sm",
                  all ? "border-primary bg-primary text-primary-foreground" : "border-dashed text-muted-foreground hover:bg-muted"
                )}
              >
                All week
              </button>
            );
          })()}
          <span aria-hidden className="mx-0.5 h-8 w-px bg-border max-md:hidden" />
          {WEEKDAYS.map((d) => {
            const on = o.weekdays.includes(d.value);
            return (
              <button
                key={d.value}
                type="button"
                aria-pressed={on}
                onClick={() => toggleDay(d.value)}
                className={cn(
                  "h-8 min-w-12 rounded-full border px-3 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10 max-md:min-w-0 max-md:flex-1 max-md:px-0 max-md:text-sm",
                  on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                )}
              >
                {d.label}
              </button>
            );
          })}
        </div>
        {e("days") && <Err text={e("days")!} />}
      </div>
      <Segmented label="Start time type" value={o.schedMode} options={MODES} onChange={(schedMode) => onChange({ schedMode, ...((schedMode === "repeating" || schedMode === "open") && !o.windows.length ? { windows: [{ key: newKey(), from: fit("09:00"), to: fit(schedMode === "open" ? "17:00" : "12:00") }] } : {}) })} className="self-start max-xl:grid max-xl:w-full max-xl:max-w-[calc(var(--aw-px)*420)] max-xl:grid-cols-2 max-md:max-w-none max-md:self-stretch [&>button]:min-w-0" />
      {o.schedMode === "none" ? (
        <p className={NOTE}>The customer chooses a date only.</p>
      ) : o.schedMode === "fixed" ? (
        <div className="flex flex-col gap-1">
          <p className={NOTE}>The customer chooses one of these times.</p>
          <TimeChips value={o.startTimes} slots={slots} onChange={(startTimes) => onChange({ startTimes })} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className={NOTE}>{o.schedMode === "open" ? "A time slot from “From” to “To”: no start time, the customer comes any time in the slot. Bookings show “Time slot 09:00–17:00”. A “To” earlier than “From” ends the next day." : "A start every few minutes inside each window, from “From” up to and including “To”. A “To” earlier than “From” ends the next day."}</p>
          {o.windows.map((w, i) => {
            const we = e(`win:${w.key}`);
            return (
              <div key={w.key} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-[calc(var(--aw-px)*72)] text-xs text-muted-foreground max-md:w-full">Window {i + 1}</span>
                  <TimeSelect value={w.from} slots={slots} rangeOnly={o.schedMode === "open"} onChange={(from) => setWin(w.key, { from })} label={`Window ${i + 1} from`} invalid={Boolean(we)} className="w-[calc(var(--aw-px)*116)] max-md:flex-1" />
                  <span className="text-xs text-muted-foreground">to</span>
                  <TimeSelect value={w.to} slots={slots} fullDay onChange={(to) => setWin(w.key, { to })} label={`Window ${i + 1} to`} invalid={Boolean(we)} className="w-[calc(var(--aw-px)*116)] max-md:flex-1" />
                  <Tip label="Remove this window">
                    <button type="button" aria-label={`Remove window ${i + 1}`} onClick={() => onChange({ windows: o.windows.filter((x) => x.key !== w.key) })} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
                      <IconTrash className="size-4" />
                    </button>
                  </Tip>
                </div>
                {we && <Err text={we} />}
                {we && /Form settings/.test(we) && <SlotsLink />}
                {/* Past midnight (Backend 7927b10): the window belongs to the day it starts. */}
                {!we && windowEnd(w.from, w.to) && (
                  <span className={cn(NOTE, "pl-[calc(var(--aw-px)*80)] max-md:pl-0")}>{windowEnd(w.from, w.to) === "nextDay" ? `Ends the next day at ${w.to}.` : "Until midnight."}</span>
                )}
                {/* Time slot ("open"): the range only. Repeating: the times it makes (the note under the list). */}
                {!we && slots && o.schedMode === "open" && ((!inRange(w.from, slots) && o.savedWindowTimes.includes(w.from)) || (!windowEnd(w.from, w.to) && !inRange(w.to, slots) && o.savedWindowTimes.includes(w.to))) && <OutsideSlots slots={slots} />}
              </div>
            );
          })}
          {o.schedMode === "repeating" && slots && timesOutside > 0 && <OutsideSlots slots={slots} count={timesOutside} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {o.windows.length < WINDOWS_MAX ? (
              <button type="button" onClick={addWin} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground max-md:h-10">
                <IconPlus className="size-3.5" />
                Add window
              </button>
            ) : (
              <small className={NOTE}>{WINDOWS_MAX} windows at most.</small>
            )}
            {o.schedMode === "repeating" && (
            <span className="flex min-w-0 items-center gap-2 max-xl:w-full">
              <span className="shrink-0 text-xs text-muted-foreground">Every</span>
              {/* Never wider than the content (owner): four equal parts below 1280 px. */}
              <Segmented label="Every" value={String(o.every)} options={EVERY} onChange={(v) => onChange({ every: Number(v) })} className="max-xl:grid max-xl:min-w-0 max-xl:flex-1 max-xl:grid-cols-4 [&>button]:min-w-0 max-xl:[&>button]:px-1" />
            </span>
            )}
          </div>
          {o.schedMode === "open" ? (
            <div className="rounded-lg bg-muted/40 px-3 py-2.5 text-xs">
              <span className="font-medium">The form shows: </span>
              <span className="tabular-nums">{o.windows.filter((w) => w.from && w.to).map((w) => `Time slot ${w.from}–${w.to}${windowEnd(w.from, w.to) === "nextDay" ? " (next day)" : ""}`).join(" · ") || "—"}</span>
            </div>
          ) : (
          <div className="flex flex-col gap-1.5 rounded-lg bg-muted/40 px-3 py-2.5">
            <span className="text-xs font-medium">
              {times.length} start {times.length === 1 ? "time" : "times"} a day
              {lastEnd && <span className="font-normal text-muted-foreground">, until {lastEnd} next day</span>}
            </span>
            {times.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {shown.map((t) => (
                  <span key={t.time} className="rounded-md border bg-background px-1.5 py-0.5 text-xs tabular-nums">
                    {t.time}
                    {t.nextDay && <span className="ml-1 text-muted-foreground">next day</span>}
                  </span>
                ))}
                {starts.length > PREVIEW_N && (
                  <button type="button" onClick={() => setAllStarts((v) => !v)} title={allStarts ? undefined : starts.map((x) => `${x.time}${x.nextDay ? " (next day)" : ""}`).join(", ")} className="rounded-md px-1.5 py-0.5 text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {allStarts ? "Show less" : `+ ${starts.length - PREVIEW_N} more`}
                  </button>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      )}
      {e("times") && <Err text={e("times")!} />}
      {e("times") && /Form settings/.test(e("times")!) && <SlotsLink />}
      <OptionNotice option={o} error={e("notice")} onChange={onChange} />
    </div>
  );
}

/** "24 hours" / "2 days" / "1 hour" (saved hours, in the unit the field would show). */
const noticeText = (hours: number) => {
  const { value, unit } = noticeFromHours(hours);
  return `${value} ${Number(value) === 1 ? unit.slice(0, -1) : unit}`;
};

/**
 * The option's own minimum notice (owner 2026-12-30): empty = the general one from Form settings; filled
 * overrides it (0 = until the last minute; empty and 0 are never the same). The ✕ goes back to the general one.
 */
function OptionNotice({ option: o, error, onChange }: { option: OptionRow; error?: string; onChange: (c: Partial<OptionRow>) => void }) {
  const { known, hours } = useOptionNotice();
  if (!known) return null;
  const id = `o-notice-${o.key}`;
  const empty = o.notice.trim() === "";
  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <label htmlFor={id} className="text-[calc(var(--aw-px)*13)] font-medium">
        Minimum notice
        <span className="ml-1.5 text-[calc(var(--aw-px)*11.5)] font-normal text-muted-foreground">Optional</span>
      </label>
      <span className="flex items-center gap-1.5 max-md:w-full">
        <NoticeField id={id} label="Minimum notice" value={o.notice} unit={o.noticeUnit} onValue={(v) => onChange({ notice: v })} onUnit={(u) => onChange({ noticeUnit: u })} invalid={Boolean(error)} />
        {!empty && (
          <Tip label="Use the general notice">
            <button type="button" aria-label="Clear: use the general notice from Form settings" onClick={() => onChange({ notice: "", noticeUnit: "hours" })} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
              <IconCross className="size-3.5" />
            </button>
          </Tip>
        )}
      </span>
      {error ? (
        <Err text={error} />
      ) : empty ? (
        <p className={NOTE}>
          Empty: {hours != null ? noticeText(hours) : "the general notice"}, from{" "}
          <Link href="/configuration/form-settings?tab=booking" className="underline underline-offset-2 hover:no-underline">
            Form settings
          </Link>
          .
        </p>
      ) : (
        <p className={NOTE}>How long before the start a customer can still book this option.{noticeHours(o.notice, o.noticeUnit) === 0 ? " 0 = until the last minute." : ""}</p>
      )}
    </div>
  );
}

const PEOPLE_MODES: { value: PeopleMode; label: string }[] = [
  { value: "travelers", label: "Travelers" },
  { value: "byType", label: "By age type" },
  // Batch 18: one "By vehicle" (By seat is gone): per vehicle, people ranges with a price for the whole vehicle.
  { value: "byVehicle", label: "By vehicle" },
];

/** "How do you price people?" Travelers (one price row, no ages) or By age type: one row per type with
 * its toggle · name · ages · price · old price (owner: no boxes around them). */
export function PeopleBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const e = (f: string) => issues[`opt:${o.key}:${f}`];
  const setAge = (code: PeopleCode, change: Partial<AgeRow>) => onChange({ ptypes: { ...o.ptypes, [code]: { ...o.ptypes[code], ...change } } });
  const cell = (code: string) => o.prices[code] ?? { price: "", old: "" };
  const setCell = (code: string, change: Partial<PriceCell>) => onChange({ prices: { ...o.prices, [code]: { ...cell(code), ...change } } });
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 2);
  const byType = o.peopleMode === "byType";
  // Toggle · name · ages · price · old price · what the form shows. It follows the list's own width (container
  // queries), not the screen's: all 6 columns, then without "The form shows", then stacked, so it never sticks out.
  const GRID = "grid grid-cols-[calc(var(--aw-px)*36)_calc(var(--aw-px)*72)_calc(var(--aw-px)*168)_calc(var(--aw-px)*116)_calc(var(--aw-px)*116)_minmax(0,1fr)] items-center gap-x-3 @max-[44rem]:grid-cols-[calc(var(--aw-px)*36)_calc(var(--aw-px)*64)_calc(var(--aw-px)*156)_calc(var(--aw-px)*108)_calc(var(--aw-px)*108)] @max-[33rem]:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] @max-[33rem]:gap-y-2";
  const priceCells = (code: string, label: string) => {
    const c = cell(code);
    const ep = e(`price:${code}`);
    const eo = e(`old:${code}`);
    const price = num(c.price);
    return (
      <>
        <span className="flex min-w-0 flex-col gap-1 @max-[33rem]:col-start-2">
          <MoneyBox value={c.price} onChange={(v) => setCell(code, { price: v })} label={`${label} price`} placeholder="0" invalid={Boolean(ep)} />
          {ep && <Err text={ep} />}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <MoneyBox value={c.old} onChange={(v) => setCell(code, { old: v })} label={`${label} old price (optional)`} placeholder="Old —" invalid={Boolean(eo)} />
          {eo && <Err text={eo} />}
        </span>
        <span className="flex h-8 min-w-0 items-center @max-[44rem]:hidden">
          <PriceTag price={price >= 0 ? price : null} old={c.old.trim() ? num(c.old) : null} />
        </span>
      </>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <Head icon={<IconPeople className="size-4 text-muted-foreground" />} title="How do you price people?" aside={<Segmented label="How do you price people?" value={o.peopleMode} options={PEOPLE_MODES} onChange={(peopleMode) => onChange({ peopleMode, ...(peopleMode === "byVehicle" && !o.vcards.length ? { vcards: [newVehicleCard()] } : {}) })} />} />
      {o.peopleMode === "byVehicle" ? (
        <VehicleCards option={o} issues={issues} onChange={onChange} />
      ) : !byType && o.tranges.length ? (
        <TicketRanges option={o} issues={issues} onChange={onChange} />
      ) : (
      <>
      <p className={NOTE}>{byType ? "Turn on the types you sell (Adult is always on). Ages must not overlap. Old price = a crossed-out price; empty = no discount. 0 = Free." : "One price per traveler, whatever the age. Old price = a crossed-out price; empty = no discount. 0 = Free."}</p>
      <div className="@container flex flex-col">
        <div className={cn(GRID, "pb-1 text-[calc(var(--aw-px)*12)] text-muted-foreground @max-[33rem]:hidden")}>
          <span />
          <span>{byType ? "Type" : "Who"}</span>
          <span>{byType ? "Ages" : ""}</span>
          <span>Price</span>
          <span>
            Old price <span className="text-muted-foreground/70">Optional</span>
          </span>
          <span className="@max-[44rem]:hidden">The form shows</span>
        </div>
        {byType ? (
          OPTION_PEOPLE_TYPES.map((t) => {
            const v = o.ptypes[t.code];
            const adult = t.code === "adult";
            const on = adult || v.on;
            const err = on ? e(`age:${t.code}`) : undefined;
            return (
              <div key={t.code} className="flex flex-col gap-1 border-b border-dashed py-2 last:border-b-0">
                <div className={GRID}>
                  <Switch checked={on} disabled={adult} aria-label={adult ? "Adult (always on)" : `Sell ${t.label}`} onCheckedChange={(c) => setAge(t.code, { on: c })} />
                  <span className={cn("text-sm font-semibold", !on && "text-muted-foreground")}>{t.label}</span>
                  {on ? (
                    <span className="flex items-center gap-1.5 @max-[33rem]:col-span-1">
                      <NumberBox value={v.minAge} label={`${t.label} from age`} onChange={(x) => setAge(t.code, { minAge: digits(x) })} invalid={Boolean(err)} className="w-[calc(var(--aw-px)*56)]" />
                      <span className="text-xs text-muted-foreground">–</span>
                      <NumberBox value={v.maxAge} label={`${t.label} to age`} onChange={(x) => setAge(t.code, { maxAge: digits(x) })} invalid={Boolean(err)} className="w-[calc(var(--aw-px)*56)]" />
                      <span className="text-xs text-muted-foreground">yrs</span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground @max-[33rem]:col-span-1">
                      Off · {t.minAge}–{t.maxAge} yrs
                    </span>
                  )}
                  {on && priceCells(t.code, t.label)}
                </div>
                {err && <Err text={err} />}
              </div>
            );
          })
        ) : (
          <div className={cn(GRID, "py-2")}>
            <span />
            <span className="text-sm font-semibold">Traveler</span>
            <span className="text-xs text-muted-foreground @max-[33rem]:hidden">All ages</span>
            {priceCells(TRAVELER, "Traveler")}
          </div>
        )}
      </div>
      {/* Batch 15 (owner): a price by group size instead of one price. */}
      {!byType && (
        <button
          type="button"
          onClick={() => {
            const one = o.prices[TRAVELER] ?? { price: "", old: "" };
            onChange({ tranges: [{ ...newSeatRange("2"), price: one.price, old: one.old }, newSeatRange(o.maxPeople.trim() && Number(o.maxPeople) > 2 ? o.maxPeople.trim() : "")] });
          }}
          className="inline-flex h-8 items-center gap-1.5 self-start rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <IconPlus className="size-3.5" />
          Price by group size
        </button>
      )}
      </>
      )}
      {e("people") && <Err text={e("people")!} />}
    </div>
  );
}

// ---------------- By vehicle (batch-6 §2) ----------------

// The vehicle classes, asked once for the page.
let classesAsk: Promise<VehicleClass[]> | null = null;
function useVehicleClasses(): VehicleClass[] | null {
  const [list, setList] = useState<VehicleClass[] | null>(null);
  useEffect(() => {
    let live = true;
    classesAsk ??= productsApi.classes().catch((e) => {
      classesAsk = null;
      throw e;
    });
    classesAsk.then(
      (l) => live && setList(l),
      () => live && setList([])
    );
    return () => {
      live = false;
    };
  }, []);
  return list;
}

// ---------------- By vehicle (batch 18) ----------------

const euro = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
const seatWord = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;
const peopleWord = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
/** Long tables (a migrated by-seat option has one row per group size): the rows scroll inside the card. */
const ROWS_SCROLL = 8;

/** "Example: 1–4 people pay €100 for the whole vehicle.", from the first card's first filled-in row. */
function vehicleExample(card: VehicleCard | undefined): string {
  if (card) {
    const froms = seatFroms(card.ranges, cardStart(card));
    const rows = card.ranges.map((x, i) => ({ from: froms[i], to: Number(x.to), price: num(x.price) }));
    const r = rows.find((x) => x.from >= 1 && x.to >= x.from && x.price > 0);
    if (r) return r.from === r.to ? `Example: ${peopleWord(r.from)} ${r.from === 1 ? "pays" : "pay"} ${euro(r.price)} for the whole vehicle.` : `Example: ${r.from}–${r.to} people pay ${euro(r.price)} for the whole vehicle.`;
  }
  return "Example: 1–4 people €100, 5–7 people €130 for the whole vehicle.";
}

/**
 * By vehicle (design/batch-18/vehicle-ranges-contract.md): 1..10 vehicle cards. A card = a vehicle class (its capacity
 * shown) and 1..60 rows: From (the first one typed, 1 or more; the next = the previous To + 1, read-only) · To · Price
 * for the whole vehicle · Old price. A group size with no row = that vehicle isn't offered for it. Long tables scroll
 * inside the card; it follows the card's own width (container queries), so it never sticks out of the column.
 */
function VehicleCards({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const classes = useVehicleClasses();
  const k = `opt:${o.key}`;
  const capOf = (c: VehicleCard) => classes?.find((x) => x.id === c.vehicleClassId)?.capacity ?? c.capacity;
  const setCard = (key: string, change: Partial<VehicleCard>) => onChange({ vcards: o.vcards.map((c) => (c.key === key ? { ...c, ...change } : c)) });
  const setRange = (c: VehicleCard, key: string, change: Partial<SeatRangeRow>) => setCard(c.key, { ranges: c.ranges.map((x) => (x.key === key ? { ...x, ...change } : x)) });
  const setFirst = (
    <Link href="/products/vehicle-classes" className="font-medium text-foreground underline underline-offset-2 hover:no-underline">
      Vehicle classes
    </Link>
  );
  // Wide: From · To · Price (whole vehicle) · Old price · bin. Narrow (container): the old price goes under the price.
  const GRID =
    "grid grid-cols-[calc(var(--aw-px)*56)_calc(var(--aw-px)*76)_minmax(0,1fr)_minmax(0,1fr)_calc(var(--aw-px)*32)] items-start gap-x-3 gap-y-1.5 @max-[30rem]:grid-cols-[calc(var(--aw-px)*48)_calc(var(--aw-px)*64)_minmax(0,1fr)_calc(var(--aw-px)*32)] @max-[22rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_calc(var(--aw-px)*32)]";
  const pickClass = (c: VehicleCard, id: string) => {
    const cap = classes?.find((x) => x.id === id)?.capacity ?? null;
    // A new card's single empty row runs to the class capacity.
    const ranges = c.ranges.length === 1 && !c.ranges[0].to.trim() && cap ? [{ ...c.ranges[0], to: String(cap) }] : c.ranges;
    setCard(c.key, { vehicleClassId: id, capacity: cap, ranges });
  };
  const addRange = (c: VehicleCard) => {
    const cap = capOf(c);
    const last = Number(c.ranges[c.ranges.length - 1]?.to);
    setCard(c.key, { ranges: [...c.ranges, newSeatRange(cap && last >= 1 && last < cap ? String(cap) : "")] });
  };
  return (
    <div className="flex flex-col gap-3">
      <p className={NOTE}>A price for the whole vehicle, by group size. The form shows the vehicles that fit the group and have a row for its size. {vehicleExample(o.vcards[0])}</p>
      {o.vcards.map((c, ci) => {
        const ck = `${k}:veh:${c.key}`;
        const cap = capOf(c);
        // Min passengers of the class (owner 2026-12-31): information only, set in Vehicle classes.
        const min = classes?.find((x) => x.id === c.vehicleClassId)?.minCapacity ?? null;
        const used = new Set(o.vcards.filter((x) => x.key !== c.key).map((x) => x.vehicleClassId));
        const froms = seatFroms(c.ranges, cardStart(c));
        const chosenNoCap = Boolean(c.vehicleClassId) && classes !== null && !cap;
        const long = c.ranges.length > ROWS_SCROLL;
        return (
          <div key={c.key} className="@container flex flex-col gap-2.5 rounded-[calc(var(--radius)*1.1)] border bg-muted/15 p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_calc(var(--aw-px)*32)] items-center gap-x-3">
              <OptionSelect
                value={c.vehicleClassId}
                onChange={(id) => pickClass(c, id)}
                options={[
                  { value: "", label: classes ? "Choose a vehicle class" : "Loading…" },
                  ...(classes ?? [])
                    .filter((x) => x.active || x.id === c.vehicleClassId)
                    .map((x) => ({ value: x.id, label: x.capacity ? x.name : `${x.name} · set Max passengers first`, disabled: !x.capacity || used.has(x.id) })),
                ]}
                label={`Vehicle ${ci + 1}`}
                className="w-full"
                invalid={Boolean(issues[ck])}
              />
              <span className="text-[calc(var(--aw-px)*12.5)] whitespace-nowrap text-muted-foreground tabular-nums">
                {cap ? seatWord(cap) : "— seats"}
                {min != null && <span title="Min passengers, set in Vehicle classes: the form shows this vehicle from this many people."> · from {min} people</span>}
              </span>
              <Tip label="Remove this vehicle">
                <button type="button" aria-label={`Remove vehicle ${ci + 1}`} onClick={() => onChange({ vcards: o.vcards.filter((x) => x.key !== c.key) })} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <IconTrash className="size-4" />
                </button>
              </Tip>
            </div>
            {issues[ck] && <Err text={issues[ck]} />}
            {chosenNoCap && <small className={NOTE}>This class has no Max passengers: set it first in {setFirst}.</small>}
            <div className="flex flex-col gap-1.5">
              <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground", long && "pr-2")}>
                <span>From</span>
                <span>To people</span>
                <span className="@max-[22rem]:hidden">Price (whole vehicle)</span>
                <span className="@max-[30rem]:hidden">
                  Old price <span className="text-muted-foreground/70">Optional</span>
                </span>
                <span />
              </div>
              <div className={cn("flex flex-col gap-1.5", long && "max-h-[calc(var(--aw-px)*380)] overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable]")}>
                {c.ranges.map((x, i) => {
                  const rk = `${ck}:r:${x.key}`;
                  const err = (i === 0 ? issues[`${ck}:start`] : undefined) ?? issues[`${rk}:to`] ?? issues[`${rk}:price`] ?? issues[`${rk}:old`];
                  return (
                    <div key={x.key} className="flex flex-col gap-1">
                      <div className={GRID}>
                        {i === 0 ? (
                          <NumberBox value={c.start} onChange={(start) => setCard(c.key, { start: start.replace(/\D/g, "").slice(0, 3) })} label={`Vehicle ${ci + 1}, first range from (people)`} placeholder="1" invalid={Boolean(issues[`${ck}:start`])} />
                        ) : (
                          <span aria-label={`Range ${i + 1} from (people)`} className="flex h-8 items-center rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground tabular-nums">
                            {froms[i] >= 1 ? froms[i] : "—"}
                          </span>
                        )}
                        <NumberBox value={x.to} onChange={(to) => setRange(c, x.key, { to: to.replace(/\D/g, "").slice(0, 3) })} label={`Range ${i + 1} to (people)`} placeholder={cap ? String(cap) : ""} invalid={Boolean(issues[`${rk}:to`]) || (i === c.ranges.length - 1 && Boolean(issues[`${ck}:ranges`]))} />
                        <MoneyBox value={x.price} onChange={(price) => setRange(c, x.key, { price })} label={`Range ${i + 1} price for the whole vehicle`} placeholder="0" className="@max-[22rem]:col-start-1 @max-[22rem]:row-start-2" invalid={Boolean(issues[`${rk}:price`])} />
                        <span className="min-w-0 @max-[30rem]:order-last @max-[30rem]:col-start-3 @max-[22rem]:col-start-2 @max-[22rem]:row-start-2">
                          <MoneyBox value={x.old} onChange={(old) => setRange(c, x.key, { old })} label={`Range ${i + 1} old price (optional)`} placeholder="Old —" invalid={Boolean(issues[`${rk}:old`])} />
                        </span>
                        {c.ranges.length > 1 ? (
                          <Tip label="Remove this range">
                            <button type="button" aria-label={`Remove range ${i + 1}`} onClick={() => setCard(c.key, { ranges: c.ranges.filter((y) => y.key !== x.key) })} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                              <IconTrash className="size-4" />
                            </button>
                          </Tip>
                        ) : (
                          <span />
                        )}
                      </div>
                      {err && <Err text={err} />}
                    </div>
                  );
                })}
              </div>
              {issues[`${ck}:ranges`] && <Err text={issues[`${ck}:ranges`]} />}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {c.ranges.length < VEHICLE_PRICE_RANGES_MAX && (
                <button
                  type="button"
                  onClick={() => addRange(c)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <IconPlus className="size-3.5" />
                  Add a range
                </button>
              )}
              {long && <span className="text-xs text-muted-foreground tabular-nums">{c.ranges.length} ranges · scroll to see them all</span>}
            </div>
          </div>
        );
      })}
      {o.vcards.length < VEHICLE_ROWS_MAX && (
        <button
          type="button"
          onClick={() => onChange({ vcards: [...o.vcards, newVehicleCard()] })}
          className="inline-flex h-8 items-center gap-1.5 self-start rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <IconPlus className="size-3.5" />
          Add a vehicle
        </button>
      )}
    </div>
  );
}

// ---------------- Travelers by group size (batch 15) ----------------

const ticketWord = (n: number) => `${n} ${n === 1 ? "ticket" : "tickets"}`;

/** "Example, 3 tickets: 3 × €90 = €270" (two tickets into the second range), from the ranges when filled in. */
function ticketExample(ranges: SeatRangeRow[]): string | null {
  const froms = seatFroms(ranges);
  const r = ranges.map((x, i) => ({ from: froms[i], to: Number(x.to), price: num(x.price) }));
  if (r.length < 2 || !r.every((x) => x.from >= 1 && x.to >= x.from && x.price >= 0)) return null;
  const n = Math.min(r[1].to, r[1].from);
  return `Example, ${ticketWord(n)}: ${n} × ${euro(r[1].price)} = ${euro(n * r[1].price)}; ${ticketWord(r[0].to)}: ${r[0].to} × ${euro(r[0].price)} = ${euro(r[0].to * r[0].price)}.`;
}

/**
 * Travelers priced by group size (owner, batch 15): the range that holds the number of tickets sets the price of
 * every ticket. From (1, then the previous To + 1, read-only) · To · Price per ticket · Old price. The last range
 * ends at the option's max people at most. "Use one price" goes back to the single Traveler price (the first range's).
 */
function TicketRanges({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const k = `opt:${o.key}`;
  const froms = seatFroms(o.tranges);
  const setRange = (key: string, change: Partial<SeatRangeRow>) => onChange({ tranges: o.tranges.map((x) => (x.key === key ? { ...x, ...change } : x)) });
  const GRID =
    "grid grid-cols-[calc(var(--aw-px)*56)_calc(var(--aw-px)*76)_minmax(0,1fr)_minmax(0,1fr)_calc(var(--aw-px)*32)] items-start gap-x-3 gap-y-1.5 @max-[30rem]:grid-cols-[calc(var(--aw-px)*48)_calc(var(--aw-px)*64)_minmax(0,1fr)_calc(var(--aw-px)*32)] @max-[22rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_calc(var(--aw-px)*32)]";
  const example = ticketExample(o.tranges);
  const max = Number(o.maxPeople);
  return (
    <div className="@container flex flex-col gap-2.5">
      <p className={NOTE}>
        Price by group size: the range that holds the number of tickets sets the price of every ticket. Old price = a crossed-out price; empty = no discount. {example}
      </p>
      <div className="flex flex-col gap-1.5 rounded-[calc(var(--radius)*1.1)] border bg-muted/15 p-3">
        <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground")}>
          <span>From</span>
          <span>To</span>
          <span className="@max-[22rem]:hidden">Price per ticket</span>
          <span className="@max-[30rem]:hidden">
            Old price <span className="text-muted-foreground/70">Optional</span>
          </span>
          <span />
        </div>
        {o.tranges.map((x, i) => {
          const rk = `${k}:tr:${x.key}`;
          const err = issues[`${rk}:to`] ?? issues[`${rk}:price`] ?? issues[`${rk}:old`];
          return (
            <div key={x.key} className="flex flex-col gap-1">
              <div className={GRID}>
                <span aria-label={`Range ${i + 1} from ticket`} className="flex h-8 items-center rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground tabular-nums">
                  {froms[i] >= 1 ? froms[i] : "—"}
                </span>
                <NumberBox value={x.to} onChange={(to) => setRange(x.key, { to: to.replace(/\D/g, "").slice(0, 3) })} label={`Range ${i + 1} to ticket`} placeholder={max > 0 ? String(max) : ""} invalid={Boolean(issues[`${rk}:to`]) || (i === o.tranges.length - 1 && Boolean(issues[`${k}:tranges`]))} />
                <MoneyBox value={x.price} onChange={(price) => setRange(x.key, { price })} label={`Range ${i + 1} price per ticket`} placeholder="0" className="@max-[22rem]:col-start-1 @max-[22rem]:row-start-2" invalid={Boolean(issues[`${rk}:price`])} />
                <span className="min-w-0 @max-[30rem]:order-last @max-[30rem]:col-start-3 @max-[22rem]:col-start-2 @max-[22rem]:row-start-2">
                  <MoneyBox value={x.old} onChange={(old) => setRange(x.key, { old })} label={`Range ${i + 1} old price (optional)`} placeholder="Old —" invalid={Boolean(issues[`${rk}:old`])} />
                </span>
                {o.tranges.length > 1 ? (
                  <Tip label="Remove this range">
                    <button type="button" aria-label={`Remove range ${i + 1}`} onClick={() => onChange({ tranges: o.tranges.filter((y) => y.key !== x.key) })} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                      <IconTrash className="size-4" />
                    </button>
                  </Tip>
                ) : (
                  <span />
                )}
              </div>
              {err && <Err text={err} />}
            </div>
          );
        })}
        {issues[`${k}:tranges`] && <Err text={issues[`${k}:tranges`]} />}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {o.tranges.length < TICKET_RANGES_MAX && (
            <button
              type="button"
              onClick={() => onChange({ tranges: [...o.tranges, newSeatRange()] })}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <IconPlus className="size-3.5" />
              Add range
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const first = o.tranges[0];
              onChange({ tranges: [], prices: { ...o.prices, [TRAVELER]: { price: first?.price ?? "", old: first?.old ?? "" } } });
            }}
            className="h-8 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Use one price
          </button>
        </div>
      </div>
    </div>
  );
}
