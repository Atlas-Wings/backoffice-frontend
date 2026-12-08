"use client";

import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** `icon`: a small leading element (16px, e.g. <BrandLogo size={16} />), in the list and in the trigger. */
export type SelectOption = { value: string; label: string; disabled?: boolean; icon?: ReactNode };

/** The 16px icon slot: options without an icon keep an empty slot, so every label starts at the same place. */
const Slot = ({ icon }: { icon?: ReactNode }) => <span className="grid size-4 shrink-0 place-items-center [&>*]:max-h-4 [&>*]:max-w-4">{icon}</span>;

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
  const icons = options.some((o) => o.icon);
  const shown = (v: string) => {
    const o = options.find((x) => x.value === v);
    if (!v && placeholder) return <span className="text-muted-foreground">{placeholder}</span>;
    return o?.icon ? (
      <span className="flex min-w-0 items-center gap-1.5">
        <Slot icon={o.icon} />
        <span className="truncate">{o.label}</span>
      </span>
    ) : (
      o?.label
    );
  };
  return (
    <Select
      name={name}
      value={value}
      items={options.map((o) => ({ value: o.value, label: o.label }))}
      onValueChange={(v) => onChange(v ?? "")}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={label} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={className}>
        {placeholder || icons ? <SelectValue>{(v: string) => shown(v ?? "")}</SelectValue> : <SelectValue />}
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value || "__empty"} value={o.value} disabled={o.disabled}>
            {item ? (
              item(o)
            ) : icons ? (
              <>
                <Slot icon={o.icon} />
                <span className="truncate">{o.label}</span>
              </>
            ) : (
              o.label
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
