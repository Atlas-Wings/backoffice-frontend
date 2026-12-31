"use client";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DEPOSIT_CHOICES, type DepositType, type RuleDraft } from "@/lib/payment-rule";
import { cn } from "@/lib/utils";

// Batch 11: one control for a deposit rule (the booking form's default, a product, the transfer form).
// Choices in a row (Use the default · No deposit · Amount · Percent), the value under it, then
// "Allow full payment". Phones: the choices wrap, the box is full width.

const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";

export function PaymentRuleField({
  id,
  value,
  onChange,
  withDefault,
  defaultNote,
  changed,
  invalid,
  disabled,
  bones,
  className,
}: {
  id: string;
  value: RuleDraft;
  onChange: (next: RuleDraft) => void;
  /** Booking products: "Use the default" first (the booking form's rule). */
  withDefault?: boolean;
  /** Under "Use the default": what the default is now (e.g. "30% now, or the full price"). */
  defaultNote?: string;
  changed?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  bones?: boolean;
  className?: string;
}) {
  const choices = DEPOSIT_CHOICES.filter((c) => withDefault || c.value !== "default");
  const set = (patch: Partial<RuleDraft>) => onChange({ ...value, ...patch });
  const pick = (type: DepositType) => set({ type, value: type === value.type ? value.value : type === "percent" ? "30" : type === "fixed" ? "20" : value.value });
  const bone = "animate-pulse bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)] motion-reduce:animate-none";
  // The loading shape of a rule with a value (the usual case): the choices, then the value and "Allow full payment".
  if (bones)
    return (
      <div aria-hidden className={cn("flex flex-col items-end gap-2.5 max-md:items-stretch", className)}>
        <span className={cn(bone, "block h-[calc(var(--aw-px)*26+6px)] w-[calc(var(--aw-px)*223)] rounded-(--radius-control) max-md:h-[calc(var(--spacing)*10+6px)] max-md:w-full")} />
        <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 max-md:justify-start">
          <span className={cn(bone, "block h-8 w-[calc(var(--aw-px)*130)] rounded-(--radius-control) max-md:h-11 max-md:w-full")} />
          <span className={cn(bone, "block h-[calc(var(--aw-px)*18)] w-[calc(var(--aw-px)*150)] rounded-[calc(var(--aw-px)*6)]")} />
        </span>
      </div>
    );
  const uses = value.type === "fixed" || value.type === "percent";
  return (
    <div className={cn("flex flex-col items-end gap-2.5 max-md:items-stretch", className)}>
      <span role="radiogroup" aria-label="Deposit" className={cn("inline-flex flex-wrap gap-0.5 rounded-(--radius-control) border p-0.5", changed && "border-amber-500/70 ring-3 ring-amber-500/15", disabled && "opacity-50")}>
        {choices.map((c) => (
          <button
            key={c.value}
            id={c.value === value.type ? id : undefined}
            type="button"
            role="radio"
            aria-checked={value.type === c.value}
            disabled={disabled}
            onClick={() => pick(c.value)}
            className={cn(
              "h-[calc(var(--aw-px)*26)] rounded-[calc(var(--radius-control)-calc(var(--aw-px)*2))] px-2.5 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10 max-md:flex-1",
              value.type === c.value && "bg-muted font-medium text-foreground"
            )}
          >
            {c.label}
          </button>
        ))}
      </span>
      {value.type === "default" && defaultNote && <span className="max-w-[calc(var(--aw-px)*360)] text-right text-[calc(var(--aw-px)*11.5)] text-muted-foreground max-md:max-w-full max-md:text-left">Default: {defaultNote}.</span>}
      {uses && (
        <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 max-md:justify-start">
          <span className="relative block w-[calc(var(--aw-px)*130)] max-md:w-full">
            {value.type === "fixed" && <span aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*12)] text-muted-foreground">€</span>}
            <Input
              aria-label={value.type === "fixed" ? "Deposit amount (euros)" : "Deposit percent"}
              inputMode={value.type === "fixed" ? "decimal" : "numeric"}
              value={value.value}
              disabled={disabled}
              onChange={(e) => set({ value: value.type === "fixed" ? e.target.value.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 8) : e.target.value.replace(/\D/g, "").slice(0, 3) })}
              aria-invalid={invalid || undefined}
              className={cn("tabular-nums", value.type === "fixed" ? "pl-6" : "pr-8", changed && CHANGED)}
            />
            {value.type === "percent" && <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*12)] text-muted-foreground">%</span>}
          </span>
          <label className="flex items-center gap-2 text-[calc(var(--aw-px)*12.5)]">
            <Switch checked={value.full} onCheckedChange={(full) => set({ full })} disabled={disabled} aria-label="Allow full payment" />
            Allow full payment
          </label>
        </span>
      )}
    </div>
  );
}
