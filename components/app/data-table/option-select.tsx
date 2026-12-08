"use client";

import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type SelectOption = { value: string; label: string; disabled?: boolean };

/**
 * A simple form select (the ui Select, never the browser's own): a short list of
 * string options. `""` is a normal value (e.g. "All"). The trigger takes the
 * `id`, so a <Label htmlFor> points at it; `invalid` / `describedBy` work like
 * on inputs. `item` draws an option differently in the list (the label stays
 * the text shown in the trigger). `placeholder`: muted text in the trigger while
 * the value is "" (the "" option, e.g. "None", stays in the list to clear it).
 */
export function OptionSelect({
  id,
  name,
  value,
  onChange,
  options,
  disabled,
  invalid,
  describedBy,
  className,
  item,
  label,
  placeholder,
}: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  item?: (option: SelectOption) => ReactNode;
  /** Accessible name when there is no visible label. */
  label?: string;
  /** Shown (muted) while the value is "". */
  placeholder?: string;
}) {
  return (
    <Select
      name={name}
      value={value}
      items={options.map((o) => ({ value: o.value, label: o.label }))}
      onValueChange={(v) => onChange(v ?? "")}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={label} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={className}>
        {placeholder ? (
          <SelectValue>{(v: string) => (v ? options.find((o) => o.value === v)?.label : <span className="text-muted-foreground">{placeholder}</span>)}</SelectValue>
        ) : (
          <SelectValue />
        )}
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value || "__empty"} value={o.value} disabled={o.disabled}>
            {item ? item(o) : o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
