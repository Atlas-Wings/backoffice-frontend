"use client";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RIBBON_MAX } from "@/lib/products";
import { cn } from "@/lib/utils";
import { Err, NOTE } from "./product-fields";

/**
 * The option's ribbon (owner 2026-12-26, in place of the tiers): a switch; on = the words on the strip of this
 * option's card on the booking form (24 characters, one line). Off = no ribbon (null).
 */
export function RibbonRow({ id, value, onChange, error, className }: { id: string; value: string | null; onChange: (v: string | null) => void; error?: string; className?: string }) {
  const on = value !== null;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[calc(var(--radius)*1.1)] border px-3.5 py-2.5">
        <span className="flex min-w-0 flex-1 basis-[calc(var(--aw-px)*220)] items-center gap-3">
          <Switch checked={on} onCheckedChange={(v) => onChange(v ? (value ?? "") : null)} aria-label="Ribbon" />
          <span className="flex min-w-0 flex-col leading-tight">
            <label htmlFor={on ? id : undefined} className="text-[calc(var(--aw-px)*13)] font-semibold">
              Ribbon
            </label>
            <span className={NOTE}>{on ? "The words on the strip of this option's card on the form." : "Off: no strip on this option's card."}</span>
          </span>
        </span>
        {on && (
          <span className="flex min-w-0 flex-wrap items-center gap-3 max-md:w-full">
            <span className="relative w-[calc(var(--aw-px)*220)] max-md:w-full">
              <Input id={id} value={value ?? ""} maxLength={RIBBON_MAX} placeholder="Most popular" aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value.replace(/[\r\n]/g, " "))} className="pr-14" />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*11)] text-muted-foreground tabular-nums">
                {(value ?? "").length} / {RIBBON_MAX}
              </span>
            </span>
          </span>
        )}
      </div>
      {error && <Err text={error} />}
    </div>
  );
}
