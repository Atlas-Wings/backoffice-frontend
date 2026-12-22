"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Tip } from "@/components/app/tip";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SEAT_RANGES_MAX, TICKET_RANGES_MAX, VEHICLE_ROWS_MAX, productsApi, type VehicleClass, EVERY_MINUTES, OPTION_PEOPLE_TYPES, TRAVELER, WEEKDAYS, WINDOWS_MAX, type PeopleCode, type PeopleMode, type ScheduleMode, type Weekday } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconClock, IconPeople, IconPlus, IconTrash } from "./icons";
import { BlockTitle, Err, MoneyBox, NOTE, NumberBox, TimeChips } from "./product-fields";
import { PriceTag } from "./parts";
import { Segmented } from "./product-option-more";
import { generatedTimes, newKey, newSeatCard, newSeatRange, num, seatFroms, type AgeRow, type OptionRow, type SeatCard, type SeatRangeRow, type VehicleRow, type PriceCell } from "./product-model";

// design/option-schedule-people-info: each option's start times (weekdays + fixed times or repeating
// windows) and how it prices people (Travelers, or By age type).

const MODES: { value: ScheduleMode; label: string }[] = [
  { value: "fixed", label: "Fixed times" },
  { value: "repeating", label: "Repeating" },
  // batch-6 §4: opening hours, no start time (the customer comes any time in the window).
  { value: "open", label: "Open hours" },
];
const EVERY = EVERY_MINUTES.map((m) => ({ value: String(m), label: `${m} min` }));
/** How many generated times the preview shows before "+ N more". */
const PREVIEW_N = 12;

function Head({ icon, title, sub, aside }: { icon: ReactNode; title: string; sub?: string; aside?: ReactNode }) {
  return <BlockTitle icon={icon} title={title} sub={sub} aside={aside} />;
}

export function ScheduleBlock({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const e = (f: string) => issues[`opt:${o.key}:${f}`];
  const toggleDay = (d: Weekday) => onChange({ weekdays: o.weekdays.includes(d) ? o.weekdays.filter((x) => x !== d) : [...o.weekdays, d] });
  const setWin = (key: string, change: { from?: string; to?: string }) => onChange({ windows: o.windows.map((w) => (w.key === key ? { ...w, ...change } : w)) });
  const addWin = () => {
    const last = o.windows[o.windows.length - 1];
    const from = last?.to && last.to < "22:00" ? `${String(Math.min(23, Number(last.to.slice(0, 2)) + 1)).padStart(2, "0")}:00` : "09:00";
    const to = `${String(Math.min(23, Number(from.slice(0, 2)) + 3)).padStart(2, "0")}:00`;
    onChange({ windows: [...o.windows, { key: newKey(), from, to }] });
  };
  const times = o.schedMode === "repeating" ? generatedTimes(o) : [];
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
      <Segmented label="Start time type" value={o.schedMode} options={MODES} onChange={(schedMode) => onChange({ schedMode, ...(schedMode !== "fixed" && !o.windows.length ? { windows: [{ key: newKey(), from: "09:00", to: schedMode === "open" ? "17:00" : "12:00" }] } : {}) })} className="self-start max-md:self-stretch" />
      {o.schedMode === "fixed" ? (
        <div className="flex flex-col gap-1">
          <p className={NOTE}>The customer chooses one of these times.</p>
          <TimeChips value={o.startTimes} onChange={(startTimes) => onChange({ startTimes })} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className={NOTE}>{o.schedMode === "open" ? "Open from “From” to “To”: no start time, the customer comes any time in a window. Bookings show “Open 09:00–17:00”." : "A start every few minutes inside each window, from “From” up to and including “To”."}</p>
          {o.windows.map((w, i) => {
            const we = e(`win:${w.key}`);
            return (
              <div key={w.key} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-[calc(var(--aw-px)*72)] text-xs text-muted-foreground max-md:w-full">Window {i + 1}</span>
                  <Input type="time" step={900} value={w.from} onChange={(ev) => setWin(w.key, { from: ev.target.value })} aria-label={`Window ${i + 1} from`} aria-invalid={we ? true : undefined} className="w-[calc(var(--aw-px)*116)] tabular-nums max-md:flex-1" />
                  <span className="text-xs text-muted-foreground">to</span>
                  <Input type="time" step={900} value={w.to} onChange={(ev) => setWin(w.key, { to: ev.target.value })} aria-label={`Window ${i + 1} to`} aria-invalid={we ? true : undefined} className="w-[calc(var(--aw-px)*116)] tabular-nums max-md:flex-1" />
                  <Tip label="Delete this window">
                    <button type="button" aria-label={`Delete window ${i + 1}`} onClick={() => onChange({ windows: o.windows.filter((x) => x.key !== w.key) })} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
                      <IconTrash className="size-4" />
                    </button>
                  </Tip>
                </div>
                {we && <Err text={we} />}
              </div>
            );
          })}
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
            <span className="flex items-center gap-2 max-md:w-full">
              <span className="text-xs text-muted-foreground">Every</span>
              <Segmented label="Every" value={String(o.every)} options={EVERY} onChange={(v) => onChange({ every: Number(v) })} className="max-md:flex-1" />
            </span>
            )}
          </div>
          {o.schedMode === "open" ? (
            <div className="rounded-lg bg-muted/40 px-3 py-2.5 text-xs">
              <span className="font-medium">The form shows: </span>
              <span className="tabular-nums">{o.windows.filter((w) => w.from && w.to).map((w) => `Open ${w.from}–${w.to}`).join(" · ") || "—"}</span>
            </div>
          ) : (
          <div className="flex flex-col gap-1.5 rounded-lg bg-muted/40 px-3 py-2.5">
            <span className="text-xs font-medium">
              {times.length} start {times.length === 1 ? "time" : "times"} a day
            </span>
            {times.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {times.slice(0, PREVIEW_N).map((t) => (
                  <span key={t} className="rounded-md border bg-background px-1.5 py-0.5 text-xs tabular-nums">
                    {t}
                  </span>
                ))}
                {times.length > PREVIEW_N && <span className="px-1 py-0.5 text-xs text-muted-foreground">+ {times.length - PREVIEW_N} more</span>}
              </div>
            )}
          </div>
          )}
        </div>
      )}
      {e("times") && <Err text={e("times")!} />}
    </div>
  );
}

const PEOPLE_MODES: { value: PeopleMode; label: string }[] = [
  { value: "travelers", label: "Travelers" },
  { value: "byType", label: "By age type" },
  // batch-6 §2: a price per whole vehicle (the customer picks a vehicle that fits the people).
  { value: "byVehicle", label: "By vehicle" },
  // batch 13: vehicle cards with seat ranges and a price per seat.
  { value: "bySeat", label: "By seat" },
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
      <Head icon={<IconPeople className="size-4 text-muted-foreground" />} title="How do you price people?" aside={<Segmented label="How do you price people?" value={o.peopleMode} options={PEOPLE_MODES} onChange={(peopleMode) => onChange({ peopleMode, ...(peopleMode === "bySeat" && !o.scards.length ? { scards: [newSeatCard()] } : {}) })} />} />
      {o.peopleMode === "byVehicle" ? (
        <VehicleRows option={o} issues={issues} onChange={onChange} />
      ) : o.peopleMode === "bySeat" ? (
        <SeatCards option={o} issues={issues} onChange={onChange} />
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

/** Rows of vehicle class · max people (defaults to and capped at the class capacity) · price per vehicle. */
function VehicleRows({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const classes = useVehicleClasses();
  const cap = (id: string) => classes?.find((c) => c.id === id)?.capacity ?? null;
  const setRow = (key: string, change: Partial<VehicleRow>) => onChange({ vrows: o.vrows.map((r) => (r.key === key ? { ...r, ...change } : r)) });
  // Owner: a row is a vehicle class + a price; the class's Max passengers is the limit (no field here).
  const GRID = "grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*150)_calc(var(--aw-px)*36)] items-start gap-x-3 gap-y-1.5 max-md:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*44)]";
  const noCapacity = (classes ?? []).filter((c) => c.active && !c.capacity);
  // Batch 13: whole vehicle only (a price per seat is the "By seat" mode).
  const unit = "Price per vehicle";
  const setFirst = (
    <Link href="/products/vehicle-classes" className="font-medium text-foreground underline underline-offset-2 hover:no-underline">
      Vehicle classes
    </Link>
  );
  return (
    <div className="flex flex-col gap-2">
      <p className={NOTE}>A price per whole vehicle. The customer gives the number of people and picks one of the vehicles that fit (cheapest first); too many people for every vehicle = “Contact us on WhatsApp”. For a price per seat, use “By seat”.</p>
      {o.vrows.length > 0 && (
        <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden")}>
          <span>Vehicle class</span>
          <span>{unit}</span>
          <span />
        </div>
      )}
      {o.vrows.map((r) => {
        const err = issues[`opt:${o.key}:veh:${r.key}`];
        const chosenNoCap = Boolean(r.vehicleClassId) && classes !== null && !cap(r.vehicleClassId);
        const used = new Set(o.vrows.filter((x) => x.key !== r.key).map((x) => x.vehicleClassId));
        return (
          <div key={r.key} className="flex flex-col gap-1 border-b border-dashed pb-2 last:border-b-0">
            <div className={GRID}>
              <span className="min-w-0">
                <OptionSelect
                  value={r.vehicleClassId}
                  onChange={(id) => setRow(r.key, { vehicleClassId: id })}
                  options={[
                    { value: "", label: classes ? "Choose a vehicle class" : "Loading…" },
                    ...(classes ?? [])
                      .filter((c) => c.active || c.id === r.vehicleClassId)
                      .map((c) => ({ value: c.id, label: c.capacity ? `${c.name} · ${c.capacity} ${c.capacity === 1 ? "seat" : "seats"}` : `${c.name} · set Max passengers first`, disabled: !c.capacity || used.has(c.id) })),
                  ]}
                  label="Vehicle class"
                  className="w-full"
                />
              </span>
              <span className="min-w-0 max-md:order-3 max-md:col-span-2">
                <MoneyBox value={r.price} onChange={(price) => setRow(r.key, { price })} label={unit} placeholder="0" invalid={Boolean(err)} />
              </span>
              <Tip label="Remove this vehicle">
                <button type="button" aria-label="Remove this vehicle" onClick={() => onChange({ vrows: o.vrows.filter((x) => x.key !== r.key) })} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11">
                  <IconTrash className="size-4" />
                </button>
              </Tip>
            </div>
            {chosenNoCap && <small className={NOTE}>This class has no Max passengers: set it first in {setFirst}.</small>}
            {err && <Err text={err} />}
          </div>
        );
      })}
      {noCapacity.length > 0 && (
        <small className={NOTE}>
          {noCapacity.map((c) => c.name).join(", ")}: set Max passengers first in {setFirst}.
        </small>
      )}
      {o.vrows.length < VEHICLE_ROWS_MAX && (
        <button
          type="button"
          onClick={() => onChange({ vrows: [...o.vrows, { key: newKey(), vehicleClassId: "", price: "" }] })}
          className="inline-flex h-8 items-center gap-1.5 self-start rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground max-md:h-10"
        >
          <IconPlus className="size-3.5" />
          Add a vehicle
        </button>
      )}
    </div>
  );
}

// ---------------- By seat (batch 13) ----------------

const euro = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
const seatWord = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;

/**
 * The one-line example, from the first card's ranges when they are filled in (2 ranges or more),
 * else 1–4 at €15 and 5–8 at €12: a seat count two seats into the second range.
 */
function seatExample(card: SeatCard | undefined): string {
  const froms = card ? seatFroms(card.ranges) : [];
  const mine = (card?.ranges ?? []).map((x, i) => ({ from: froms[i], to: Number(x.to), price: num(x.price) }));
  const ok = mine.length >= 2 && mine.every((x) => x.from >= 1 && x.to >= x.from && x.price >= 0);
  const ranges = ok ? mine : [{ from: 1, to: 4, price: 15 }, { from: 5, to: 8, price: 12 }];
  const n = Math.min(ranges[1].to, ranges[1].from + 1);
  const r = ranges.find((x) => n >= x.from && n <= x.to) ?? ranges[1];
  return `Example, ${seatWord(n)}: ${n} × ${euro(r.price)} = ${euro(n * r.price)}`;
}

/**
 * By seat (design/batch-13/by-seat-contract.md): the rule for the option, then 1..10 vehicle cards. A card = a
 * vehicle class (its capacity shown) and 1..10 ranges: From (1, then the previous To + 1, read-only) · To · Price
 * per seat · Old price. It follows the card's own width (container queries), so it never sticks out of the column.
 */
function SeatCards({ option: o, issues, onChange }: { option: OptionRow; issues: Record<string, string>; onChange: (c: Partial<OptionRow>) => void }) {
  const classes = useVehicleClasses();
  const k = `opt:${o.key}`;
  const capOf = (c: SeatCard) => classes?.find((x) => x.id === c.vehicleClassId)?.capacity ?? c.capacity;
  const setCard = (key: string, change: Partial<SeatCard>) => onChange({ scards: o.scards.map((c) => (c.key === key ? { ...c, ...change } : c)) });
  const setRange = (c: SeatCard, key: string, change: Partial<SeatRangeRow>) => setCard(c.key, { ranges: c.ranges.map((x) => (x.key === key ? { ...x, ...change } : x)) });
  const setFirst = (
    <Link href="/products/vehicle-classes" className="font-medium text-foreground underline underline-offset-2 hover:no-underline">
      Vehicle classes
    </Link>
  );
  // Wide: From · To · Price per seat · Old price · bin. Narrow (container): the old price goes under the price.
  const GRID =
    "grid grid-cols-[calc(var(--aw-px)*56)_calc(var(--aw-px)*76)_minmax(0,1fr)_minmax(0,1fr)_calc(var(--aw-px)*32)] items-start gap-x-3 gap-y-1.5 @max-[30rem]:grid-cols-[calc(var(--aw-px)*48)_calc(var(--aw-px)*64)_minmax(0,1fr)_calc(var(--aw-px)*32)] @max-[22rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_calc(var(--aw-px)*32)]";
  const pickClass = (c: SeatCard, id: string) => {
    const cap = classes?.find((x) => x.id === id)?.capacity ?? null;
    // A new card's single empty range runs to the class capacity.
    const ranges = c.ranges.length === 1 && !c.ranges[0].to.trim() && cap ? [{ ...c.ranges[0], to: String(cap) }] : c.ranges;
    setCard(c.key, { vehicleClassId: id, capacity: cap, ranges });
  };
  return (
    <div className="flex flex-col gap-3">
      {/* Owner (batch 15): one rule only, "All seats at one price" (Step by step is gone, so no picker). */}
      <p className={NOTE}>All seats at one price: the range that holds the number of seats gives the price for every seat. {seatExample(o.scards[0])}</p>
      {o.scards.map((c, ci) => {
        const ck = `${k}:seat:${c.key}`;
        const cap = capOf(c);
        const used = new Set(o.scards.filter((x) => x.key !== c.key).map((x) => x.vehicleClassId));
        const froms = seatFroms(c.ranges);
        const chosenNoCap = Boolean(c.vehicleClassId) && classes !== null && !cap;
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
              <span className="text-[calc(var(--aw-px)*12.5)] whitespace-nowrap text-muted-foreground tabular-nums">{cap ? seatWord(cap) : "— seats"}</span>
              <Tip label="Remove this vehicle">
                <button type="button" aria-label={`Remove vehicle ${ci + 1}`} onClick={() => onChange({ scards: o.scards.filter((x) => x.key !== c.key) })} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <IconTrash className="size-4" />
                </button>
              </Tip>
            </div>
            {issues[ck] && <Err text={issues[ck]} />}
            {chosenNoCap && <small className={NOTE}>This class has no Max passengers: set it first in {setFirst}.</small>}
            <div className="flex flex-col gap-1.5">
              <div className={cn(GRID, "text-[calc(var(--aw-px)*12)] text-muted-foreground")}>
                <span>From</span>
                <span>To</span>
                <span className="@max-[22rem]:hidden">Price per seat</span>
                <span className="@max-[30rem]:hidden">
                  Old price <span className="text-muted-foreground/70">Optional</span>
                </span>
                <span />
              </div>
              {c.ranges.map((x, i) => {
                const rk = `${ck}:r:${x.key}`;
                const err = issues[`${rk}:to`] ?? issues[`${rk}:price`] ?? issues[`${rk}:old`];
                return (
                  <div key={x.key} className="flex flex-col gap-1">
                    <div className={GRID}>
                      <span aria-label={`Range ${i + 1} from seat`} className="flex h-8 items-center rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground tabular-nums">
                        {froms[i] >= 1 ? froms[i] : "—"}
                      </span>
                      <NumberBox value={x.to} onChange={(to) => setRange(c, x.key, { to: to.replace(/\D/g, "").slice(0, 3) })} label={`Range ${i + 1} to seat`} placeholder={cap ? String(cap) : ""} invalid={Boolean(issues[`${rk}:to`]) || (i === c.ranges.length - 1 && Boolean(issues[`${ck}:ranges`]))} />
                      <MoneyBox value={x.price} onChange={(price) => setRange(c, x.key, { price })} label={`Range ${i + 1} price per seat`} placeholder="0" className="@max-[22rem]:col-start-1 @max-[22rem]:row-start-2" invalid={Boolean(issues[`${rk}:price`])} />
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
              {issues[`${ck}:ranges`] && <Err text={issues[`${ck}:ranges`]} />}
            </div>
            {c.ranges.length < SEAT_RANGES_MAX && (
              <button
                type="button"
                onClick={() => setCard(c.key, { ranges: [...c.ranges, newSeatRange()] })}
                className="inline-flex h-8 items-center gap-1.5 self-start rounded-md border border-dashed px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <IconPlus className="size-3.5" />
                Add range
              </button>
            )}
          </div>
        );
      })}
      {o.scards.length < VEHICLE_ROWS_MAX && (
        <button
          type="button"
          onClick={() => onChange({ scards: [...o.scards, newSeatCard()] })}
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
