"use client";

import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { NOTICE_UNIT_OPTIONS, type NoticeUnit } from "@/lib/notice";
import { cn } from "@/lib/utils";
import { BONE } from "../../settings/general/parts";

/** A changed control: amber ring until it is saved or discarded (same as the rest of the page). */
const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";

/** Minimum notice: the number, then a small Hours | Days select (Booking form and Transfer form tabs). */
export function NoticeField({
  id,
  label,
  value,
  unit,
  onValue,
  onUnit,
  changed,
  invalid,
  bones,
}: {
  id: string;
  label: string;
  value: string;
  unit: NoticeUnit;
  onValue: (v: string) => void;
  onUnit: (u: NoticeUnit) => void;
  changed?: boolean;
  invalid?: boolean;
  bones?: boolean;
}) {
  if (bones)
    return (
      <span className="flex items-center gap-1.5 max-md:w-full">
        <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*64)] rounded-(--radius-control) max-md:h-11 max-md:flex-1")} />
        <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*88)] rounded-(--radius-control) max-md:h-11")} />
      </span>
    );
  return (
    <span className="flex items-center gap-1.5 max-md:w-full">
      <Input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(e) => onValue(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
        aria-invalid={invalid || undefined}
        aria-label={`${label} (${unit})`}
        className={cn("w-[calc(var(--aw-px)*64)] tabular-nums max-md:flex-1", changed && CHANGED)}
      />
      <OptionSelect
        id={`${id}-unit`}
        label={`${label}: unit`}
        value={unit}
        onChange={(v) => onUnit(v as NoticeUnit)}
        // "1 Day" / "1 Hour"; any other number: "Days" / "Hours". At least the usual width; a big font makes it wider.
        options={Number(value) === 1 ? NOTICE_UNIT_OPTIONS.map((o) => ({ ...o, label: o.label.slice(0, -1) })) : NOTICE_UNIT_OPTIONS}
        className={cn("w-auto min-w-[calc(var(--aw-px)*88)] max-md:min-w-[calc(var(--aw-px)*110)]", changed && CHANGED)}
      />
    </span>
  );
}
