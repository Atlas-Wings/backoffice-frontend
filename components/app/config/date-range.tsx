"use client";

import { useState } from "react";
import { IconCalendar, IconDone, IconNext, IconPrev, IconRemove } from "@/components/app/data-table/dt-icons";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { IconChevronDown } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  addDays,
  DAILY_MAX_DAYS,
  daysBetween,
  DEFAULT_RANGE,
  longDay,
  presetMonths,
  presetRange,
  RANGE_PRESETS,
  rangeLabel,
  rangeProblem,
  shortDay,
  todayKey,
  type DateRange,
} from "@/lib/config";
import { cn } from "@/lib/utils";

const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const firstOfMonth = (k: string) => `${k.slice(0, 7)}-01`;
const addMonths = (k: string, n: number) => {
  const d = new Date(`${firstOfMonth(k)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const pointsText = (from: string, to: string) => {
  const days = daysBetween(from, to);
  return `${days} ${days === 1 ? "day" : "days"} · one point per ${days > DAILY_MAX_DAYS ? "week" : "day"}`;
};

/** The chip text: "Last 30 days", or "From 1 Oct to 15 Nov 2026". */
function ChipText({ range }: { range: DateRange }) {
  if (range.key !== "custom") return <b className="font-semibold text-foreground">{rangeLabel(range)}</b>;
  return (
    <>
      From <b className="font-semibold text-foreground">{range.from.slice(0, 4) === range.to.slice(0, 4) ? shortDay(range.from) : longDay(range.from)}</b> to{" "}
      <b className="font-semibold text-foreground">{longDay(range.to)}</b>
    </>
  );
}

/** One month, Monday first. Range filled with the accent at 12%, the ends solid, today has a dot, future days are off. */
function Month({ month, from, to, today, onPick }: { month: string; from: string; to: string; today: string; onPick: (day: string) => void }) {
  const first = new Date(`${month}T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(month, i))] as (string | null)[];
  return (
    <div className="w-[calc(var(--aw-px)*224)]">
      <div className="grid grid-cols-7 text-center text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const future = d > today;
          const end = d === from || d === to;
          const inside = Boolean(from && to && d > from && d < to);
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              onClick={() => onPick(d)}
              aria-pressed={end || inside}
              aria-label={longDay(d)}
              className={cn(
                "relative h-8 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35",
                inside && "bg-primary/12",
                end ? "rounded-[calc(var(--radius-control)*0.8)] bg-primary font-semibold text-primary-foreground" : !future && "rounded-[calc(var(--radius-control)*0.8)] hover:bg-muted",
                inside && "rounded-none hover:bg-primary/20"
              )}
            >
              {Number(d.slice(8))}
              {d === today && <i aria-hidden className={cn("absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full", end ? "bg-primary-foreground" : "bg-primary")} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Presets (left) + From / To + 2 months (right) + "46 days · one point per day", Cancel / Apply. */
function RangeForm({ range, onApply, onCancel }: { range: DateRange; onApply: (r: DateRange) => void; onCancel: () => void }) {
  const today = todayKey();
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const [custom, setCustom] = useState(range.key === "custom");
  const [month, setMonth] = useState(addMonths(range.to, -1));
  const problem = to ? rangeProblem(from, to, today) : "Pick the end day.";
  const pickDay = (d: string) => {
    setCustom(true);
    if (!from || to) {
      setFrom(d);
      setTo("");
    } else if (d < from) {
      setTo(from);
      setFrom(d);
    } else setTo(d);
  };
  const chosen = custom ? "custom" : range.key;
  return (
    <div className="flex">
      <ul className="w-[calc(var(--aw-px)*160)] shrink-0 space-y-0.5 border-r py-1 pr-1.5">
        {RANGE_PRESETS.map((p) => {
          const on = chosen === p.key;
          return (
            <li key={p.key}>
              <button
                type="button"
                onClick={() => onApply(presetRange(p.key, today))}
                className={cn("flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:bg-muted", on && "bg-muted font-medium")}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">{p.label}</span>
                  {(p.key === "tq" || p.key === "lq" || p.key === "ty") && (
                    <span className="block text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] text-muted-foreground">{presetMonths(p.key, today)}</span>
                  )}
                </span>
                {p.key === DEFAULT_RANGE && !on && <span className="text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] text-muted-foreground">Default</span>}
                {on && <IconDone className="mt-0.5 size-3.5 text-primary" />}
              </button>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => setCustom(true)}
            className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none hover:bg-muted focus-visible:bg-muted", chosen === "custom" && "bg-muted font-medium")}
          >
            <span className="flex-1">Custom range</span>
            {chosen === "custom" && <IconDone className="size-3.5 text-primary" />}
          </button>
        </li>
      </ul>
      <form
        className="space-y-2.5 py-1 pl-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!problem) onApply({ key: "custom", from, to });
        }}
      >
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1">
            <Label htmlFor="dr-from" className="text-xs">
              From
            </Label>
            <Input id="dr-from" type="date" value={from} max={today} onChange={(e) => (setCustom(true), setFrom(e.target.value))} className="h-[calc(var(--aw-px)*34)]" />
          </div>
          <span aria-hidden className="pb-2 text-muted-foreground">
            →
          </span>
          <div className="flex-1 space-y-1">
            <Label htmlFor="dr-to" className="text-xs">
              To
            </Label>
            <Input id="dr-to" type="date" value={to} min={from || undefined} max={today} onChange={(e) => (setCustom(true), setTo(e.target.value))} className="h-[calc(var(--aw-px)*34)]" />
          </div>
        </div>
        <div className="flex gap-5">
          {[0, 1].map((i) => {
            const m = addMonths(month, i);
            return (
              <div key={m}>
                <div className="mb-1 flex h-7 items-center justify-between">
                  {i === 0 ? (
                    <Tip label="Earlier months">
                      <Button type="button" variant="outline" size="icon-sm" aria-label="Earlier months" onClick={() => setMonth(addMonths(month, -1))}>
                        <IconPrev />
                      </Button>
                    </Tip>
                  ) : (
                    <span />
                  )}
                  <span className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-semibold">{monthFmt.format(new Date(`${m}T00:00:00Z`))}</span>
                  {i === 1 ? (
                    <Tip label="Later months">
                      <Button type="button" variant="outline" size="icon-sm" aria-label="Later months" disabled={m >= firstOfMonth(today)} onClick={() => setMonth(addMonths(month, 1))}>
                        <IconNext />
                      </Button>
                    </Tip>
                  ) : (
                    <span />
                  )}
                </div>
                <Month month={m} from={from} to={to} today={today} onPick={pickDay} />
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-2 border-t pt-2.5">
          <span role="status" className={cn("flex-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]", problem && to ? "text-destructive" : "text-muted-foreground")}>
            {problem ? (to ? problem : "Pick the end day.") : pointsText(from, to)}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={Boolean(problem)}>
            Apply
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Desktop toolbar: the first chip ("Dates" style, calendar icon). */
export function DateRangeChip({ range, onChange }: { range: DateRange; onChange: (r: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  const custom = range.key === "custom";
  return (
    <span
      data-aw-control
      className={cn(
        "inline-flex h-[calc(var(--aw-px)*30)] items-center rounded-(--radius-control) border text-xs whitespace-nowrap text-muted-foreground",
        custom ? "border-primary/45 bg-primary-soft" : "border-dashed border-foreground/22 hover:bg-muted"
      )}
    >
      <ToolbarPopover
        label="Dates"
        open={open}
        onOpenChange={setOpen}
        className="w-auto"
        trigger={
          <button type="button" aria-label={`Dates: ${rangeLabel(range)}`} className="flex h-full items-center gap-[calc(var(--aw-px)*5)] rounded-(--radius-control) pr-1 pl-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <IconCalendar className="size-3.5" />
            <span>
              <ChipText range={range} />
            </span>
            {!custom && <IconChevronDown className="size-3" />}
          </button>
        }
      >
        <RangeForm
          key={`${range.from}${range.to}${open}`}
          range={range}
          onCancel={() => setOpen(false)}
          onApply={(r) => {
            setOpen(false);
            onChange(r);
          }}
        />
      </ToolbarPopover>
      {custom ? (
        <Tip label="Back to Last 30 days">
          <button
            type="button"
            aria-label="Back to Last 30 days"
            onClick={() => onChange(presetRange(DEFAULT_RANGE))}
            className="mr-1 grid size-5 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <IconRemove className="size-3.5" />
          </button>
        </Tip>
      ) : (
        <span className="w-1.5" />
      )}
    </span>
  );
}

/** Phone: a small chip next to the count; the presets open in a bottom sheet (custom: two day fields). */
export function DateRangePhone({ range, onChange }: { range: DateRange; onChange: (r: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-(--radius-control) border border-primary/30 bg-primary-soft px-2.5 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconCalendar className="size-3.5 text-muted-foreground" />
        <span className="truncate">{rangeLabel(range)}</span>
        <IconChevronDown className="size-3 text-muted-foreground" />
      </button>
      <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto rounded-t-[calc(var(--radius)*1.6)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="px-0">
          <SheetTitle>Dates</SheetTitle>
        </SheetHeader>
        {open && (
          <PhoneRangeBody
            range={range}
            onApply={(r) => {
              setOpen(false);
              onChange(r);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Only mounted while the sheet is open: it reads today's date. */
function PhoneRangeBody({ range, onApply }: { range: DateRange; onApply: (r: DateRange) => void }) {
  const today = todayKey();
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const problem = rangeProblem(from, to, today);
  return (
    <>
      <ul className="space-y-1">
        {RANGE_PRESETS.map((p) => (
          <li key={p.key}>
            <button
              type="button"
              onClick={() => onApply(presetRange(p.key, today))}
              className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left outline-none hover:bg-muted focus-visible:bg-muted", range.key === p.key && "bg-muted font-medium")}
            >
              <span className="flex-1">
                {p.label}
                {(p.key === "tq" || p.key === "lq" || p.key === "ty") && <span className="block text-xs text-muted-foreground">{presetMonths(p.key, today)}</span>}
              </span>
              {range.key === p.key && <IconDone className="size-4 text-primary" />}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 space-y-3 border-t pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!problem) onApply({ key: "custom", from, to });
        }}
      >
        <p className="text-sm font-medium">Custom range</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="drp-from">From</Label>
            <Input id="drp-from" type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className="h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="drp-to">To</Label>
            <Input id="drp-to" type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} className="h-11" />
          </div>
        </div>
        <p className={cn("text-xs", problem ? "text-destructive" : "text-muted-foreground")}>{problem ?? pointsText(from, to)}</p>
        <Button type="submit" size="lg" className="h-11 w-full" disabled={Boolean(problem)}>
          Show this range
        </Button>
      </form>
    </>
  );
}
