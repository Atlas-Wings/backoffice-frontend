"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { IconDanger } from "@/components/app/icons";
import { Truncate } from "@/components/app/data-table/truncate";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ITEM_MAX } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconActivity, IconAddSquare, IconDocText, IconInfoCircle, IconBadge, IconClock, IconCross, IconFaq, IconGallery, IconLayer, IconMenu, IconPlus, IconShield, IconStar, IconTickSquare, IconCard } from "./icons";
import { newKey, type Draft, type Problems, type SectionId, type TextItem } from "./product-model";
import { clearSelection } from "./row-drag";
import { ALL_DAY, inRange, inSlots, slotTimes, slotsText, type TimeSlots } from "./time-slots";

// The product page's building blocks: the section card, a field, number and money
// boxes, the start-time chips, and the short-list editor (type + ↵, drag, ×).

export const AREA =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-2 text-base leading-normal transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";
export const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15";
export const NOTE = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground";

export type SetDraft = <K extends keyof Draft>(key: K, value: Draft[K] | ((v: Draft[K]) => Draft[K])) => void;
export type SectionProps = { draft: Draft; set: SetDraft; issues: Problems; changed: Set<string> };

// ---------------- frame ----------------

export type SectionIcon = typeof IconGallery;

/** One Iconsax icon per section: on the card titles and in the section menu. */
export const SECTION_ICONS: Record<SectionId, SectionIcon> = {
  info: IconGallery,
  access: IconActivity,
  highlights: IconStar,
  options: IconLayer,
  included: IconTickSquare,
  faq: IconFaq,
  trust: IconBadge,
  cancel: IconShield,
  additional: IconDocText,
  deposit: IconCard,
  extras: IconAddSquare,
};

/** One card of the long page. `bad`: "N to fix" (red border). */
export function Card({ id, title, icon, sub, bad, todo, soon, error, children, className }: { id?: string; title: string; icon?: SectionIcon; sub?: string; bad?: number; /** Questions not answered yet ("N to answer"). */ todo?: number; soon?: boolean; error?: string; children: ReactNode; className?: string }) {
  const Icon = icon ?? (id ? SECTION_ICONS[id as SectionId] : undefined);
  // No card (owner): a plain section like the Settings pages. The title row ends in a
  // line; the line turns red when the section has problems.
  return (
    <section
      id={id ? `sec-${id}` : undefined}
      data-section={id}
      aria-labelledby={id ? `sec-${id}-title` : undefined}
      className={cn("min-w-0 scroll-mt-(--sec-offset)", className)}
    >
      <header className="mb-4">
        <div className="flex items-center gap-3">
          <h2 id={id ? `sec-${id}-title` : undefined} className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*15)] font-semibold">
            {Icon && <Icon className="size-4 text-muted-foreground" />}
            {title}
            {soon && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 px-2 py-0.5 text-[calc(var(--aw-px)*11)] font-medium text-blue-700 dark:text-blue-300">
                <IconClock className="size-3" />
                Coming soon
              </span>
            )}
            {bad ? (
              <span className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*11.5)] font-medium text-destructive">
                <IconDanger className="size-3.5" />
                {bad} to fix
              </span>
            ) : null}
            {!bad && todo ? (
              <span className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*11.5)] font-medium text-amber-700 dark:text-amber-400">
                <IconInfoCircle className="size-3.5" />
                {todo} to answer
              </span>
            ) : null}
          </h2>
          <span aria-hidden className={cn("h-px min-w-6 flex-1", bad ? "bg-destructive/50" : "bg-border")} />
        </div>
        {sub && <p className="mt-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">{sub}</p>}
      </header>
      <div className="flex flex-col gap-4">
        {children}
        {error && <Err text={error} />}
      </div>
    </section>
  );
}

/** Label, the control, then the help line or the error. */
export function Field({ id, label, help, error, optional, children, className }: { id?: string; label?: string; help?: string; error?: string; optional?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={id} className="text-[calc(var(--aw-px)*13)] font-medium">
          {label}
          {optional && <span className="ml-1.5 text-[calc(var(--aw-px)*11.5)] font-normal text-muted-foreground">Optional</span>}
        </label>
      )}
      {children}
      {/* Owner: a help line is ONE line on every device: cut with … and the full text in a tooltip. */}
      {error ? (
        <Err id={id ? `${id}-error` : undefined} text={error} />
      ) : help ? (
        <p id={id ? `${id}-help` : undefined} className={cn(NOTE, "min-w-0")}>
          <Truncate text={help} />
        </p>
      ) : null}
    </div>
  );
}
export function Err({ text, id }: { text: string; id?: string }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-destructive">
      <IconDanger className="mt-px size-3 shrink-0" />
      {text}
    </p>
  );
}

/** A number box with its unit inside ("18 years", "8 h"). */
export function NumberBox({ id, value, onChange, unit, invalid, changed, label, placeholder, disabled, className }: { id?: string; value: string; onChange: (v: string) => void; unit?: string; invalid?: boolean; changed?: boolean; label?: string; placeholder?: string; disabled?: boolean; className?: string }) {
  return (
    <span className={cn("relative block min-w-0", className)}>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 9))}
        className={cn("tabular-nums", unit && "pr-14", changed && !invalid && CHANGED)}
      />
      {unit && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[calc(var(--aw-px)*12)] text-muted-foreground">{unit}</span>}
    </span>
  );
}

/**
 * Drag to change the order (mouse); the list's buttons stay usable without it. The drag picture is always the row
 * (the nearest `data-drag-row`, else the dragged element), never selected page text: a selection is dropped on press,
 * and the browser's selection data is cleared, so only the row moves under the mouse.
 */
export function useReorder<T>(list: T[], onChange: (next: T[]) => void) {
  const from = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return {
    over,
    handlers: (i: number) => ({
      draggable: true,
      onMouseDown: clearSelection,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        from.current = i;
        clearSelection();
        e.dataTransfer.clearData();
        e.dataTransfer.setData("text/plain", "");
        e.dataTransfer.effectAllowed = "move";
        const row = e.currentTarget.closest<HTMLElement>("[data-drag-row]") ?? e.currentTarget;
        const r = row.getBoundingClientRect();
        e.dataTransfer.setDragImage(row, e.clientX - r.left, e.clientY - r.top);
      },
      onDragOver: (e: DragEvent) => {
        if (from.current === null) return;
        e.preventDefault();
        setOver(i);
      },
      onDragLeave: () => setOver((o) => (o === i ? null : o)),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        const a = from.current;
        from.current = null;
        setOver(null);
        if (a === null || a === i) return;
        const next = [...list];
        const [moved] = next.splice(a, 1);
        next.splice(i, 0, moved);
        onChange(next);
      },
      onDragEnd: () => {
        from.current = null;
        setOver(null);
      },
    }),
  };
}


/** A money box: the € in a grey cell on the left (as the design), the amount on the right. */
/**
 * A block's title inside an option card (owner): the title, then a dashed line on the SAME row to the
 * right edge (the Settings section-header look); `aside` = a control at the end of the row (a choice, a count).
 */
export function BlockTitle({ icon, title, aside, sub }: { icon?: ReactNode; title: string; aside?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold [&>svg]:shrink-0">
          {icon}
          {title}
        </h3>
        <span aria-hidden className="h-0 min-w-6 flex-1 border-t border-dashed border-foreground/18" />
        {aside}
      </div>
      {sub && <p className={NOTE}>{sub}</p>}
    </div>
  );
}

export function MoneyBox({ value, onChange, invalid, changed, label, placeholder, disabled, className }: { value: string; onChange: (v: string) => void; invalid?: boolean; changed?: boolean; label?: string; placeholder?: string; disabled?: boolean; className?: string }) {
  return (
    <span
      data-invalid={invalid || undefined}
      className={cn(
        "flex h-8 min-w-0 items-stretch overflow-hidden rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 max-md:h-11 dark:bg-input/30",
        invalid && "border-destructive ring-3 ring-destructive/20",
        changed && !invalid && CHANGED,
        disabled && "opacity-50",
        className
      )}
    >
      <span aria-hidden className="grid w-9 shrink-0 place-items-center border-r bg-muted/60 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
        €
      </span>
      <input
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 10))}
        className="min-w-0 flex-1 bg-transparent px-2.5 text-sm tabular-nums outline-none placeholder:text-muted-foreground max-md:text-base"
      />
    </span>
  );
}

/** Small amber line under a time field: some times are outside Form settings › Time slots. */
export function OutsideSlots({ slots, count }: { slots: TimeSlots; count?: number }) {
  return (
    <p role="note" className="inline-flex items-center gap-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-amber-700 dark:text-amber-400">
      <IconDanger className="size-3.5 shrink-0" />
      {count === undefined ? "Outside" : count === 1 ? "1 time is outside" : `${count} times are outside`} the booking time slots ({slotsText(slots)}). Saving still works.
    </p>
  );
}

/**
 * One time from the slot list (`slots`, or the whole day every 15 min). A saved time that is
 * not in the list stays shown and picked, in amber.
 */
export function TimeSelect({ value, onChange, slots, rangeOnly, fullDay, label, invalid, className }: { value: string; onChange: (v: string) => void; slots: TimeSlots | null; rangeOnly?: boolean; /** A window's end (option times B): any time of the day on the slots' step, as it may end after midnight. */ fullDay?: boolean; label: string; invalid?: boolean; className?: string }) {
  const list = slotTimes(fullDay ? { ...ALL_DAY, step: slots?.step ?? ALL_DAY.step } : (slots ?? ALL_DAY));
  // Open hours: only the range counts (the server checks no grid there). A window's end: never marked.
  const ok = (t: string) => fullDay || !slots || (rangeOnly ? inRange(t, slots) : inSlots(t, slots));
  const outside = Boolean(value && !ok(value));
  const items = (value && !list.includes(value) ? [...list, value].sort() : list).map((t) => ({ value: t, label: t }));
  return (
    <Select<string> value={value || null} items={items} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger aria-label={label} aria-invalid={invalid || undefined} className={cn("tabular-nums", outside && "border-amber-500/70 text-amber-700 dark:text-amber-400", className)}>
        <SelectValue placeholder="--:--" />
      </SelectTrigger>
      <SelectContent>
        {items.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            <span className={cn("tabular-nums", !ok(t.value) && "text-amber-700 dark:text-amber-400")}>{t.value}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------------- chip field (Start times, Labels) ----------------

/** The box of a chip field: the chips, then the add button, wrapping. */
export function ChipField({ changed, children, className }: { changed?: boolean; children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap gap-1.5 rounded-lg", changed && "ring-3 ring-amber-500/15 ring-offset-4 ring-offset-background", className)}>{children}</div>;
}
/** One chip with its × (`lead`: e.g. a colour dot). */
export function RemovableChip({ text, lead, onRemove, className }: { text: string; lead?: ReactNode; onRemove: () => void; className?: string }) {
  return (
    <span className={cn("inline-flex h-8 max-w-full min-w-0 items-center gap-1 rounded-full border bg-background pr-1 pl-3 text-[calc(var(--aw-px)*13)] font-medium tabular-nums max-md:h-10", lead && "pl-2.5", className)}>
      {lead}
      <span title={text} className="min-w-0 truncate">
        {text}
      </span>
      <button type="button" aria-label={`Remove ${text}`} onClick={onRemove} className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-8">
        <IconCross className="size-3.5" />
      </button>
    </span>
  );
}
/** The dashed "+ Add …" button at the end of a chip field. */
export const CHIP_ADD = "h-8 w-auto gap-1.5 rounded-full border-dashed pr-2.5 pl-2.5 text-[calc(var(--aw-px)*13)] text-muted-foreground max-md:h-10";

/**
 * Start times as chips (× removes), "+ Add a time" picks one of the slot times (Form settings ›
 * Time slots; the whole day every 15 min without them). Saved times outside them stay, in amber.
 */
export function TimeChips({ value, onChange, changed, slots = null, label = "Add a start time" }: { value: string[]; onChange: (next: string[]) => void; changed?: boolean; slots?: TimeSlots | null; label?: string }) {
  const free = slotTimes(slots ?? ALL_DAY).filter((t) => !value.includes(t));
  const outside = slots ? value.filter((t) => !inSlots(t, slots)) : [];
  return (
    <div className="flex flex-col gap-1.5">
    <ChipField changed={changed}>
      {value.map((t) => {
        const off = outside.includes(t);
        return <RemovableChip key={t} text={t} onRemove={() => onChange(value.filter((x) => x !== t))} className={off ? "border-amber-500/70 bg-amber-500/10 text-amber-800 dark:text-amber-300" : undefined} />;
      })}
      <Select<string> value={null} items={free.map((t) => ({ value: t, label: t }))} onValueChange={(v) => v && onChange([...value, v].sort())}>
        <SelectTrigger aria-label={label} className={CHIP_ADD}>
          <IconPlus className="size-3.5" />
          <SelectValue placeholder="Add a time" />
        </SelectTrigger>
        <SelectContent>
          {free.map((t) => (
            <SelectItem key={t} value={t}>
              <span className="tabular-nums">{t}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ChipField>
    {slots && outside.length > 0 && <OutsideSlots slots={slots} count={outside.length} />}
    </div>
  );
}

// ---------------- short lists (type + ↵, drag to reorder, × to remove) ----------------


export function ListEditor({ items, onChange, placeholder, icon, label, changed }: { items: TextItem[]; onChange: (next: TextItem[]) => void; placeholder: string; icon: ReactNode; label: string; changed?: boolean }) {
  const [text, setText] = useState("");
  const order = useReorder(items, onChange);
  const add = () => {
    const t = text.trim();
    if (!t) return;
    onChange([...items, { key: newKey(), text: t.slice(0, ITEM_MAX) }]);
    setText("");
  };
  return (
    <div className={cn("overflow-hidden rounded-lg border", changed && CHANGED)}>
      <ul aria-label={label}>
        {items.map((it, i) => (
          <li key={it.key} data-drag-row {...order.handlers(i)} className={cn("flex min-h-10 items-center gap-2 border-b px-2.5 text-[calc(var(--aw-px)*13)] max-md:min-h-11", order.over === i && "bg-primary/5")}>
            <IconMenu aria-hidden className="size-3.5 shrink-0 cursor-grab text-muted-foreground/60" />
            {icon}
            <Tipless text={it.text} />
            <button
              type="button"
              aria-label={`Remove ${it.text}`}
              onClick={() => onChange(items.filter((x) => x.key !== it.key))}
              className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-9"
            >
              <IconCross className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <span className="flex items-center gap-2 bg-muted/40 px-2.5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-label={`${label}: add an item`}
          className="h-10 min-w-0 flex-1 bg-transparent text-[calc(var(--aw-px)*13)] outline-none placeholder:text-muted-foreground max-md:h-11 max-md:text-base"
        />
        <button
          type="button"
          onClick={add}
          aria-label="Add"
          className="grid h-6 min-w-6 place-items-center rounded border bg-background px-1 text-[calc(var(--aw-px)*11)] text-muted-foreground hover:text-foreground"
        >
          ↵
        </button>
      </span>
    </div>
  );
}
/** One line, cut with "…" (the full text in the title). */
function Tipless({ text }: { text: string }) {
  return (
    <span title={text} className="min-w-0 flex-1 truncate">
      {text}
    </span>
  );
}

