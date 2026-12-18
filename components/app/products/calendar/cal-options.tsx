"use client";

import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { fold } from "@/components/app/product-combobox";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { Truncate } from "@/components/app/data-table/truncate";
import { Tip } from "@/components/app/tip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Seats and day changes are per option (design/option-capacity-guide-dropoff, V34): the option
// switcher at the top of the product calendar, and "Apply to" for every day change.

export type CalOption = { id: string; name: string };
/** Which options a day change goes to: the one shown (default), some, or all of them. */
export type ApplyTo = { kind: "this" | "some" | "all"; ids: string[] };
export const APPLY_THIS: ApplyTo = { kind: "this", ids: [] };

/** The option ids a change is sent for (`optionIds`). */
export function applyIds(a: ApplyTo, current: string | null, options: CalOption[]): string[] {
  if (a.kind === "all") return options.map((o) => o.id);
  if (a.kind === "some") return a.ids.length ? a.ids : current ? [current] : [];
  return current ? [current] : [];
}
/** "Shared tour", "2 options", "all 3 options" (toasts and notes). */
export function applyText(a: ApplyTo, current: string | null, options: CalOption[]): string {
  const ids = applyIds(a, current, options);
  if (a.kind === "all" || (ids.length === options.length && options.length > 1)) return `all ${options.length} options`;
  if (ids.length === 1) return options.find((o) => o.id === ids[0])?.name ?? "this option";
  return `${ids.length} options`;
}

/**
 * The option shown (owner): one name, centred, with ‹ previous / › next. The name (or its chevron)
 * opens a list of every option to jump to one. ←/→ on the switcher move too. In the rail (phones: on top).
 */
export function OptionSwitcher({ options, value, onChange, className }: { options: CalOption[]; value: string | null; onChange: (id: string) => void; className?: string }) {
  if (options.length < 2) return null;
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  const cur = options[i];
  const go = (by: number) => onChange(options[(i + by + options.length) % options.length].id);
  const BTN = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-10";
  return (
    <div
      role="group"
      aria-label={`Option ${i + 1} of ${options.length}`}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          go(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          go(1);
        }
      }}
      className={cn("flex items-center gap-1 rounded-[calc(var(--radius)*1.2)] border bg-card p-1", className)}
    >
      <Tip label="Previous option">
        <button type="button" aria-label="Previous option" onClick={() => go(-1)} className={BTN}>
          <ChevronLeft className="size-4" />
        </button>
      </Tip>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Option: ${cur.name}. Choose another option`}
          className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted max-md:h-10"
        >
          <Truncate text={cur.name} className="min-w-0" />
          <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
            {i + 1}/{options.length}
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-[min(calc(var(--aw-px)*280),calc(100vw-2rem))]">
          <DropdownMenuRadioGroup value={cur.id} onValueChange={(v) => onChange(String(v))}>
            {options.map((o) => (
              <DropdownMenuRadioItem key={o.id} value={o.id} className="min-h-9">
                <span className="min-w-0 truncate" title={o.name}>
                  {o.name}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Tip label="Next option">
        <button type="button" aria-label="Next option" onClick={() => go(1)} className={BTN}>
          <ChevronRight className="size-4" />
        </button>
      </Tip>
    </div>
  );
}

/** The options ticked for a value (This option = the one shown). */
const tickedIds = (a: ApplyTo, current: string | null, options: CalOption[]) => (a.kind === "all" ? options.map((o) => o.id) : a.kind === "some" ? a.ids : current ? [current] : []);
/** Ticks → the value: every option = all; only the shown one = this; else some. */
function fromTicks(ids: string[], current: string | null, options: CalOption[]): ApplyTo {
  if (ids.length === options.length) return { kind: "all", ids: [] };
  if (ids.length === 1 && ids[0] === current) return APPLY_THIS;
  return { kind: "some", ids };
}

/**
 * Owner: "Apply to" as checkboxes, one per option (one line, … + tooltip), with "All options" on top
 * (mixed when some are ticked). Used in the selection dock and in the day-change dialogs.
 */
function ApplyChecks({ options, current, value, onChange, search }: { options: CalOption[]; current: string | null; value: ApplyTo; onChange: (a: ApplyTo) => void; /** Batch 12 §5: type to filter the options (the dialogs). */ search?: boolean }) {
  const ids = tickedIds(value, current, options);
  const [q, setQ] = useState("");
  const shown = q.trim() ? options.filter((o) => fold(o.name).includes(fold(q.trim()))) : options;
  const all = ids.length === options.length;
  const some = ids.length > 0 && !all;
  const row = "flex min-h-8 min-w-0 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-muted max-md:min-h-11";
  return (
    <div role="group" aria-label="Apply to" className="flex min-w-0 flex-col gap-0.5">
      <label className={cn(row, "font-medium")}>
        <input
          type="checkbox"
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = some;
          }}
          aria-checked={some ? "mixed" : all}
          onChange={() => onChange(all ? APPLY_THIS : { kind: "all", ids: [] })}
          className="size-4 shrink-0 accent-primary"
        />
        All options
      </label>
      {search && (
        <label className="relative mx-1.5 my-1 block">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search an option"
            aria-label="Search an option"
            className="h-8 w-full rounded-lg border border-input bg-background pr-2.5 pl-8 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-11 max-md:text-base"
          />
        </label>
      )}
      <div className="ml-3 flex min-w-0 flex-col gap-0.5 border-l pl-2">
        {shown.length === 0 && <span className="px-1.5 py-1.5 text-sm text-muted-foreground">No option matches.</span>}
        {shown.map((o) => {
          const on = ids.includes(o.id);
          return (
            <label key={o.id} className={row}>
              <input type="checkbox" checked={on} onChange={() => onChange(fromTicks(on ? ids.filter((x) => x !== o.id) : options.map((x) => x.id).filter((x) => x === o.id || ids.includes(x)), current, options))} className="size-4 shrink-0 accent-primary" />
              <Truncate text={o.name} className="min-w-0 flex-1" />
              {o.id === current && <span className="shrink-0 text-xs text-muted-foreground">shown</span>}
            </label>
          );
        })}
      </div>
      {ids.length === 0 && <span className="px-1.5 text-xs text-destructive">Pick at least 1 option.</span>}
    </div>
  );
}

/** "Apply to" inside the selection dock (owner: no separate card): a compact button; the ticks in a small popover. */
export function ApplyToDock({ options, current, value, onChange }: { options: CalOption[]; current: string | null; value: ApplyTo; onChange: (a: ApplyTo) => void }) {
  if (options.length < 2) return null;
  const ids = tickedIds(value, current, options);
  const short = value.kind === "all" ? "All options" : value.kind === "this" ? "This option" : `${ids.length} ${ids.length === 1 ? "option" : "options"}`;
  return (
    <ToolbarPopover
      label="Apply to"
      className="w-[min(calc(var(--aw-px)*280),calc(100vw-2rem))] p-2"
      trigger={
        <button
          type="button"
          aria-label={`Apply to: ${short}`}
          className="inline-flex h-8 max-w-[calc(var(--aw-px)*170)] shrink-0 items-center gap-1 rounded-md border px-2 text-[calc(var(--aw-px)*12)] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted max-md:h-10"
        >
          <span className="shrink-0 text-muted-foreground">Apply to</span>
          <b className="min-w-0 truncate font-semibold">{short}</b>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      }
    >
      <ApplyChecks options={options} current={current} value={value} onChange={onChange} />
    </ToolbarPopover>
  );
}

/** "Apply to" in the day-change dialogs: the same checkboxes. */
export function ApplyToControl({ options, current, value, onChange }: { options: CalOption[]; current: string | null; value: ApplyTo; onChange: (a: ApplyTo) => void }) {
  if (options.length < 2) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-muted/30 p-2.5">
      <span className="px-1.5 text-sm font-medium">Apply to</span>
      <ApplyChecks options={options} current={current} value={value} onChange={onChange} search />
    </div>
  );
}
