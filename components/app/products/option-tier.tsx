"use client";

import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OPTION_TIERS, type OptionTier } from "@/lib/products";
import { cn } from "@/lib/utils";

// Option tiers (design/option-tiers, owner): a "Tier" select beside the option name and a chip in the
// option's header. No icons (owner); level dots show where a tier sits (1 to 5). Most popular = highlighted.

const NONE = "NONE";
const level = (t: OptionTier) => OPTION_TIERS.findIndex((x) => x.value === t) + 1;
export const tierLabel = (t: OptionTier) => OPTION_TIERS.find((x) => x.value === t)?.label ?? t;

/** The tier as a small chip; Most popular is the strong (filled) one. */
export function TierChip({ tier, className }: { tier: OptionTier; className?: string }) {
  const hero = tier === "MOST_POPULAR";
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[calc(var(--aw-px)*11)] leading-none font-semibold whitespace-nowrap",
        hero ? "bg-emerald-700 text-white dark:bg-emerald-600" : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
        className
      )}
    >
      <span className="sr-only">Tier: </span>
      {tierLabel(tier)}
    </span>
  );
}

/** ●●●○○ = level 3 of 5. */
function Dots({ tier }: { tier: OptionTier }) {
  const n = level(tier);
  return (
    <span aria-label={`Level ${n} of 5`} className="inline-flex gap-0.5">
      {OPTION_TIERS.map((_, i) => (
        <span key={i} aria-hidden className={cn("size-1.5 rounded-full", i < n ? "bg-foreground/70" : "border border-foreground/35")} />
      ))}
    </span>
  );
}

export function TierSelect({ id, value, onChange }: { id?: string; value: OptionTier | null; onChange: (t: OptionTier | null) => void }) {
  const items = [{ value: NONE, label: "No tier" }, ...OPTION_TIERS];
  return (
    <Select<string> value={value ?? NONE} items={items} onValueChange={(v) => onChange(!v || v === NONE ? null : (v as OptionTier))}>
      <SelectTrigger id={id} aria-label="Tier" className="w-full">
        <SelectValue>{(v: string) => (v && v !== NONE ? <TierChip tier={v as OptionTier} /> : <span className="text-muted-foreground">No tier</span>)}</SelectValue>
      </SelectTrigger>
      <SelectContent className="min-w-[calc(var(--aw-px)*260)]">
        <SelectItem value={NONE}>
          <span className="text-muted-foreground">No tier</span>
        </SelectItem>
        {OPTION_TIERS.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            <span className="flex w-full min-w-0 items-center gap-3">
              <TierChip tier={t.value} />
              <span className="flex-1" />
              {t.value === "MOST_POPULAR" && <span className="text-[calc(var(--aw-px)*11)] font-medium text-emerald-700 dark:text-emerald-400">Highlighted</span>}
              <Dots tier={t.value} />
            </span>
          </SelectItem>
        ))}
        <SelectSeparator />
        <p className="max-w-[calc(var(--aw-px)*260)] px-2 py-1.5 text-[calc(var(--aw-px)*11.5)] leading-snug whitespace-normal text-muted-foreground">Two options can share a tier. “No tier” shows the plain ticket.</p>
      </SelectContent>
    </Select>
  );
}
