"use client";

import { useState, type ReactElement, type ReactNode } from "react";
import { IconChevronDown, IconSearch } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";
import { IconRemove } from "./dt-icons";
import { Truncate } from "./truncate";
import { ToolbarPopover } from "./popover";

/** `icon`: a small leading element (16px, e.g. <BrandLogo size={16} />). */
export type Option = { value: string; label: string; icon?: ReactNode };

/** The 16px icon slot: options without an icon keep an empty slot, so every label starts at the same place. */
const Slot = ({ icon }: { icon?: ReactNode }) => <span className="grid size-4 shrink-0 place-items-center [&>*]:max-h-4 [&>*]:max-w-4">{icon}</span>;

/** Off = dashed + muted; on = solid, tinted, shows the value and an × to remove it. `valueIcon`: a small (16px) element before the value, e.g. the brand logo. */
export function Chip({
  label,
  icon,
  value,
  valueIcon,
  onRemove,
  popover,
  open,
  onOpenChange,
}: {
  label: string;
  icon?: ReactNode;
  value?: ReactNode;
  valueIcon?: ReactNode;
  onRemove: () => void;
  popover: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const on = value !== undefined;
  const trigger: ReactElement = (
    <button
      type="button"
      className="flex h-full items-center gap-[calc(var(--aw-px)*5)] rounded-(--radius-control) pr-1 pl-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-3.5"
    >
      {icon}
      {on ? (
        <>
          {label}: {valueIcon && <Slot icon={valueIcon} />}
          {/* Long values: cut with … and the full text in a tooltip (truncate rule). */}
          {typeof value === "string" ? <Truncate text={value} className="max-w-[calc(var(--aw-px)*180)] font-medium" /> : <b className="max-w-[calc(var(--aw-px)*180)] truncate font-medium">{value}</b>}
        </>
      ) : (
        <>
          {label}
          <IconChevronDown className="size-3!" />
        </>
      )}
    </button>
  );
  return (
    <span
      data-aw-control
      className={cn(
        "inline-flex h-[calc(var(--aw-px)*30)] items-center rounded-(--radius-control) border text-xs whitespace-nowrap",
        on
          ? "border-primary/45 bg-primary-soft text-foreground"
          : "border-dashed border-foreground/22 text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      <ToolbarPopover label={`${label} filter`} trigger={trigger} open={open} onOpenChange={onOpenChange} className="w-[calc(var(--aw-px)*248)]">
        {popover}
      </ToolbarPopover>
      {on ? (
        <Tip label={`Remove the ${label.toLowerCase()} filter`}>
          <button
            type="button"
            aria-label={`Remove the ${label.toLowerCase()} filter`}
            onClick={onRemove}
            className="mr-1 grid size-5 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <IconRemove className="size-3.5" />
          </button>
        </Tip>
      ) : (
        <span className="w-1.5" />
      )}
    </span>
  );
}

/** Several values (batch-7 §B, e.g. destinations): a search box and a tick per row; the popover stays open. */
export function CheckList({ options, values, onChange, placeholder }: { options: Option[]; values: string[]; onChange: (values: string[]) => void; placeholder: string }) {
  const [query, setQuery] = useState("");
  const icons = options.some((o) => o.icon);
  const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = options.filter((o) => fold(o.label).includes(fold(query.trim())));
  const toggle = (v: string) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  return (
    <div>
      <div className="mx-1 mb-1 flex h-7 items-center gap-1.5 rounded-[calc(var(--radius)*0.7)] border px-2 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/50">
        <IconSearch className="size-3.5" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${placeholder.toLowerCase()}`}
          aria-label={`Search ${placeholder.toLowerCase()}`}
          className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <ul className="max-h-64 overflow-y-auto" role="listbox" aria-multiselectable aria-label={placeholder}>
        {shown.map((o) => {
          const on = values.includes(o.value);
          return (
            <li key={o.value} role="option" aria-selected={on}>
              <button
                type="button"
                onClick={() => toggle(o.value)}
                className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none hover:bg-muted focus-visible:bg-muted"
              >
                <span aria-hidden className={cn("grid size-3.5 shrink-0 place-items-center rounded-[calc(var(--aw-px)*4)] border", on ? "border-primary bg-primary text-primary-foreground" : "border-foreground/30")}>
                  {on && (
                    <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M2.5 6.2 5 8.5l4.5-5" />
                    </svg>
                  )}
                </span>
                {icons && <Slot icon={o.icon} />}
                <span className={cn("truncate", on && "font-medium")} title={o.label}>
                  {o.label}
                </span>
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-2 py-2 text-xs text-muted-foreground">Nothing found.</li>}
      </ul>
      {values.length > 0 && (
        <div className="mt-1 border-t px-1 pt-1">
          <button type="button" onClick={() => onChange([])} className="h-7 w-full rounded-md px-2 text-left text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:bg-muted">
            Clear ({values.length})
          </button>
        </div>
      )}
    </div>
  );
}

/** A list with a search box (when long). Picking closes the popover. */
export function OptionList({ options, value, onPick, placeholder }: { options: Option[]; value: string; onPick: (value: string) => void; placeholder: string }) {
  const [query, setQuery] = useState("");
  const icons = options.some((o) => o.icon);
  // Accent-insensitive ("rejouissance" finds "Réjouissance"), batch-6 §3.
  const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = options.filter((o) => fold(o.label).includes(fold(query.trim())));
  return (
    <div>
      {options.length > 8 && (
        <div className="mx-1 mb-1 flex h-7 items-center gap-1.5 rounded-[calc(var(--radius)*0.7)] border px-2 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/50">
          <IconSearch className="size-3.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
      )}
      <ul className="max-h-64 overflow-y-auto" role="listbox" aria-label={placeholder}>
        {shown.map((o) => (
          <li key={o.value} role="option" aria-selected={o.value === value}>
            <button
              type="button"
              onClick={() => onPick(o.value)}
              className={cn(
                "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none hover:bg-muted focus-visible:bg-muted",
                o.value === value && "font-medium text-primary"
              )}
            >
              {icons && <Slot icon={o.icon} />}
              <span className="truncate">{o.label}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-2 text-xs text-muted-foreground">Nothing found.</li>}
      </ul>
    </div>
  );
}

