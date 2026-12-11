"use client";

import { useState, type ReactElement, type ReactNode } from "react";
import { IconChevronDown, IconSearch } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";
import { IconRemove } from "./dt-icons";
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
          <b className="max-w-[calc(var(--aw-px)*180)] truncate font-medium">{value}</b>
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

/** A list with a search box (when long). Picking closes the popover. */
export function OptionList({ options, value, onPick, placeholder }: { options: Option[]; value: string; onPick: (value: string) => void; placeholder: string }) {
  const [query, setQuery] = useState("");
  const icons = options.some((o) => o.icon);
  const shown = options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()));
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

