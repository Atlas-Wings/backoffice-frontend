"use client";

import type { ReactNode } from "react";
import { Tip } from "@/components/app/tip";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EVERY_MINUTES, OPTION_PEOPLE_TYPES, TRAVELER, WEEKDAYS, WINDOWS_MAX, type PeopleCode, type PeopleMode, type ScheduleMode, type Weekday } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconClock, IconPeople, IconPlus, IconTrash } from "./icons";
import { Err, MoneyBox, NOTE, NumberBox, TimeChips } from "./product-fields";
import { PriceTag } from "./parts";
import { Segmented } from "./product-option-more";
import { generatedTimes, newKey, num, type AgeRow, type OptionRow, type PriceCell } from "./product-model";

// design/option-schedule-people-info: each option's start times (weekdays + fixed times or repeating
// windows) and how it prices people (Travelers, or By age type).

const MODES: { value: ScheduleMode; label: string }[] = [
  { value: "fixed", label: "Fixed times" },
  { value: "repeating", label: "Repeating" },
];
const EVERY = EVERY_MINUTES.map((m) => ({ value: String(m), label: `${m} min` }));
/** How many generated times the preview shows before "+ N more". */
const PREVIEW_N = 12;

function Head({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="flex items-center gap-1.5 text-sm font-medium">
        {icon}
        {title}
      </span>
      {sub && <p className={NOTE}>{sub}</p>}
    </div>
  );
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
      <Segmented label="Start time type" value={o.schedMode} options={MODES} onChange={(schedMode) => onChange({ schedMode, ...(schedMode === "repeating" && !o.windows.length ? { windows: [{ key: newKey(), from: "09:00", to: "12:00" }] } : {}) })} className="self-start max-md:self-stretch" />
      {o.schedMode === "fixed" ? (
        <div className="flex flex-col gap-1">
          <p className={NOTE}>The customer chooses one of these times.</p>
          <TimeChips value={o.startTimes} onChange={(startTimes) => onChange({ startTimes })} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className={NOTE}>A start every few minutes inside each window, from “From” up to and including “To”.</p>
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
            <span className="flex items-center gap-2 max-md:w-full">
              <span className="text-xs text-muted-foreground">Every</span>
              <Segmented label="Every" value={String(o.every)} options={EVERY} onChange={(v) => onChange({ every: Number(v) })} className="max-md:flex-1" />
            </span>
          </div>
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
        </div>
      )}
      {e("times") && <Err text={e("times")!} />}
    </div>
  );
}

const PEOPLE_MODES: { value: PeopleMode; label: string }[] = [
  { value: "travelers", label: "Travelers" },
  { value: "byType", label: "By age type" },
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
  // Toggle · name · ages · price · old price · what the form shows. Phones: stacked in 2 columns.
  const GRID = "grid grid-cols-[calc(var(--aw-px)*36)_calc(var(--aw-px)*72)_calc(var(--aw-px)*168)_calc(var(--aw-px)*116)_calc(var(--aw-px)*116)_minmax(0,1fr)] items-center gap-x-3 max-lg:grid-cols-[calc(var(--aw-px)*36)_calc(var(--aw-px)*64)_calc(var(--aw-px)*156)_calc(var(--aw-px)*108)_calc(var(--aw-px)*108)] max-md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] max-md:gap-y-2";
  const priceCells = (code: string, label: string) => {
    const c = cell(code);
    const ep = e(`price:${code}`);
    const eo = e(`old:${code}`);
    const price = num(c.price);
    return (
      <>
        <span className="flex min-w-0 flex-col gap-1 max-md:col-start-2">
          <MoneyBox value={c.price} onChange={(v) => setCell(code, { price: v })} label={`${label} price`} placeholder="0" invalid={Boolean(ep)} />
          {ep && <Err text={ep} />}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <MoneyBox value={c.old} onChange={(v) => setCell(code, { old: v })} label={`${label} old price (optional)`} placeholder="Old —" invalid={Boolean(eo)} />
          {eo && <Err text={eo} />}
        </span>
        <span className="flex h-8 min-w-0 items-center max-lg:hidden">
          <PriceTag price={price >= 0 ? price : null} old={c.old.trim() ? num(c.old) : null} />
        </span>
      </>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Head icon={<IconPeople className="size-4 text-muted-foreground" />} title="How do you price people?" />
        <Segmented label="How do you price people?" value={o.peopleMode} options={PEOPLE_MODES} onChange={(peopleMode) => onChange({ peopleMode })} />
      </div>
      <p className={NOTE}>{byType ? "Turn on the types you sell (Adult is always on). Ages must not overlap. Old price = a crossed-out price; empty = no discount. 0 = Free." : "One price per traveler, whatever the age. Old price = a crossed-out price; empty = no discount. 0 = Free."}</p>
      <div className="flex flex-col">
        <div className={cn(GRID, "pb-1 text-[calc(var(--aw-px)*12)] text-muted-foreground max-md:hidden")}>
          <span />
          <span>{byType ? "Type" : "Who"}</span>
          <span>{byType ? "Ages" : ""}</span>
          <span>Price</span>
          <span>
            Old price <span className="text-muted-foreground/70">Optional</span>
          </span>
          <span className="max-lg:hidden">The form shows</span>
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
                    <span className="flex items-center gap-1.5 max-md:col-span-1">
                      <NumberBox value={v.minAge} label={`${t.label} from age`} onChange={(x) => setAge(t.code, { minAge: digits(x) })} invalid={Boolean(err)} className="w-[calc(var(--aw-px)*56)]" />
                      <span className="text-xs text-muted-foreground">–</span>
                      <NumberBox value={v.maxAge} label={`${t.label} to age`} onChange={(x) => setAge(t.code, { maxAge: digits(x) })} invalid={Boolean(err)} className="w-[calc(var(--aw-px)*56)]" />
                      <span className="text-xs text-muted-foreground">yrs</span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground max-md:col-span-1">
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
            <span className="text-xs text-muted-foreground max-md:hidden">All ages</span>
            {priceCells(TRAVELER, "Traveler")}
          </div>
        )}
      </div>
      {e("people") && <Err text={e("people")!} />}
    </div>
  );
}
