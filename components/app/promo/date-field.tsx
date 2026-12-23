"use client";

import { Popover } from "@base-ui/react/popover";
import { useState } from "react";
import { IconCalendar, IconNext, IconPrev } from "@/components/app/data-table/dt-icons";
import { Button } from "@/components/ui/button";
import { promoDay } from "@/lib/promo-codes";
import { cn } from "@/lib/utils";

const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const WD = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const first = (d: string) => `${d.slice(0, 7)}-01`;
function addMonths(d: string, n: number) {
  const x = new Date(`${first(d)}T00:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
}
const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());

/**
 * An optional day ("Valid from / until"): looks like the sheet's inputs ("Pick a date" when
 * empty, the calendar icon on the right); a click opens a small month to pick a day, and Clear.
 */
export function DateField({ id, value, onChange, invalid, describedBy, disabled }: { id: string; value: string | null; onChange: (d: string | null) => void; invalid?: boolean; describedBy?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => first(value ?? todayKey()));
  const lead = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const n = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: n }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, "0")}`)];
  const today = todayKey();
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setMonth(first(value ?? todayKey()));
      }}
    >
      <Popover.Trigger
        id={id}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(
          "flex h-[calc(var(--aw-px)*38)] w-full min-w-0 items-center justify-between gap-2 rounded-(--radius-control) border bg-transparent px-3 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30",
          invalid && "border-destructive ring-3 ring-destructive/20 dark:ring-destructive/40"
        )}
      >
        <span className={cn("truncate", !value && "text-muted-foreground")}>{value ? promoDay(value) : "Pick a date"}</span>
        <IconCalendar className="size-3.5 shrink-0 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={12} className="isolate z-50 outline-none">
          <Popover.Popup className="aw-layer w-[calc(var(--aw-px)*264)] origin-(--transform-origin) rounded-[calc(var(--radius)*1.1)] border bg-popover p-3 text-popover-foreground shadow-lg outline-none data-ending-style:opacity-0 data-starting-style:opacity-0">
            <div className="mb-2 flex items-center justify-between">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                <IconPrev />
              </Button>
              <b className="text-[calc(var(--aw-px)*13)] font-semibold">{monthFmt.format(new Date(`${month}T00:00:00Z`))}</b>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
                <IconNext />
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center" role="grid" aria-label={monthFmt.format(new Date(`${month}T00:00:00Z`))}>
              {WD.map((w) => (
                <span key={w} aria-hidden className="pb-1 text-[calc(var(--aw-px)*11)] font-medium text-muted-foreground">
                  {w}
                </span>
              ))}
              {cells.map((d, i) =>
                d ? (
                  <button
                    key={d}
                    type="button"
                    aria-label={promoDay(d)}
                    aria-pressed={d === value}
                    onClick={() => {
                      onChange(d);
                      setOpen(false);
                    }}
                    className={cn(
                      "grid h-8 place-items-center rounded-md text-[calc(var(--aw-px)*12.5)] tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                      d === today && "font-bold underline underline-offset-2",
                      d === value && "bg-primary text-primary-foreground hover:bg-primary"
                    )}
                  >
                    {Number(d.slice(8))}
                  </button>
                ) : (
                  <span key={`e${i}`} />
                )
              )}
            </div>
            <div className="mt-2 flex justify-between border-t pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange(today);
                  setOpen(false);
                }}
              >
                Today
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!value}
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                Clear
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
