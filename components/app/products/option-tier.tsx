"use client";

import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEFAULT_LABEL_COLOUR } from "@/lib/labels";
import { OPTION_TIERS, type OptionTier } from "@/lib/products";
import { LabelChip } from "./labels";
import { cn } from "@/lib/utils";

// Option tiers (design/option-tiers, owner): a "Tier" select beside the option name and a chip in the
// option's header. No icons; the chip is the Labels badge (owner), no tier colours or level dots.
// The tier is optional (owner): "No tier" is the first item and a new option's default; no tier = no chip.

const NONE = "NONE";

export const tierLabel = (t: OptionTier) => OPTION_TIERS.find((x) => x.value === t)?.label ?? t;

/** The tier as the same badge the other tables use (Labels & destinations), in the default label colour (owner). */
export function TierChip({ tier, className }: { tier: OptionTier; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0", className)}>
      <span className="sr-only">Tier: </span>
      <LabelChip label={{ name: tierLabel(tier), colour: DEFAULT_LABEL_COLOUR }} />
    </span>
  );
}

export function TierSelect({ id, value, onChange, invalid }: { id?: string; value: OptionTier | null; onChange: (t: OptionTier | null) => void; invalid?: boolean }) {
  const items = [{ value: NONE, label: "No tier" }, ...OPTION_TIERS];
  return (
    <Select<string> value={value ?? NONE} items={items} onValueChange={(v) => onChange(!v || v === NONE ? null : (v as OptionTier))}>
      <SelectTrigger id={id} aria-label="Tier" aria-invalid={invalid || undefined} className="w-full">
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
              {t.value === "MOST_POPULAR" && <span className="text-[calc(var(--aw-px)*11)] text-muted-foreground">Highlighted</span>}
            </span>
          </SelectItem>
        ))}
        <SelectSeparator />
        <p className="max-w-[calc(var(--aw-px)*260)] px-2 py-1.5 text-[calc(var(--aw-px)*11.5)] leading-snug whitespace-normal text-muted-foreground">Two options can share a tier. “No tier” shows the plain ticket.</p>
      </SelectContent>
    </Select>
  );
}
