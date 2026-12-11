"use client";

import { cn } from "@/lib/utils";
import { Seg } from "./cal-actions";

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

/** The options as chips (scroll sideways on phones). The calendar shows one option at a time. */
export function OptionSwitcher({ options, value, onChange }: { options: CalOption[]; value: string | null; onChange: (id: string) => void }) {
  if (options.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Option" className="-mx-1 mb-3 no-scrollbar flex items-center gap-1.5 overflow-x-auto px-1 pb-1 max-md:-mx-4 max-md:px-4">
      <span className="mr-1 shrink-0 text-xs text-muted-foreground">Option</span>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            title={o.name}
            className={cn(
              "h-8 max-w-64 shrink-0 truncate rounded-full border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10",
              on ? "border-foreground bg-foreground font-medium text-background" : "bg-background text-muted-foreground hover:text-foreground"
            )}
          >
            {o.name}
          </button>
        );
      })}
    </div>
  );
}

/** "Apply to": this option (default) / choose options / all options. Shown in every day change. */
export function ApplyToControl({ options, current, value, onChange }: { options: CalOption[]; current: string | null; value: ApplyTo; onChange: (a: ApplyTo) => void }) {
  if (options.length < 2) return null;
  const picked = value.kind === "some" ? value.ids : current ? [current] : [];
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">Apply to</span>
        <Seg
          label="Apply to"
          value={value.kind}
          options={[
            ["this", "This option"],
            ["some", "Choose options"],
            ["all", "All options"],
          ]}
          onChange={(kind) => onChange({ kind, ids: kind === "some" ? picked : [] })}
        />
      </span>
      {value.kind === "some" && (
        <div role="group" aria-label="Options" className="flex flex-col gap-1">
          {options.map((o) => {
            const on = picked.includes(o.id);
            return (
              <label key={o.id} className="flex min-h-8 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-muted max-md:min-h-11">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => onChange({ kind: "some", ids: on ? picked.filter((x) => x !== o.id) : [...picked, o.id] })}
                  className="size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 truncate">{o.name}</span>
                {o.id === current && <span className="shrink-0 text-xs text-muted-foreground">shown</span>}
              </label>
            );
          })}
          {picked.length === 0 && <span className="text-xs text-destructive">Pick at least 1 option.</span>}
        </div>
      )}
      <span className="text-xs text-muted-foreground">
        {value.kind === "this" ? "Only the option shown in the calendar." : value.kind === "all" ? "Every option of this product, each with its own seats." : "Each picked option gets the same change."}
      </span>
    </div>
  );
}
