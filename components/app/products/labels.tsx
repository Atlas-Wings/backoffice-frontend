"use client";

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactElement } from "react";
import { Check } from "lucide-react";
import { Bone } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { IconChevronDown, IconSearch } from "@/components/app/icons";
import { useCan } from "@/components/app/permissions";
import { ApiError, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { byName, colourName, colourOf, DEFAULT_LABEL_COLOUR, isHexColour, LABEL_COLOURS, TAG_KINDS, tagApi, type LabelColour, type LabelItem, type ProductLabel, type TagColour, type TagKind } from "@/lib/labels";
import { parseHex } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { IconCross, IconPlus } from "./icons";
import { useLoad } from "./parts";
import { CHIP_ADD, ChipField, Field, type SectionProps } from "./product-fields";

// Product labels (design/labels): the coloured chip, the chips of a table cell
// (one line, "+2", the full list in a tooltip), the colour dots of the sheet and
// the multi-select of the product page.

/** One shade per colour, light and dark (static classes for Tailwind). */
const TONES: Record<LabelColour, { chip: string; dot: string }> = {
  gray: { chip: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300", dot: "bg-zinc-500" },
  red: { chip: "bg-red-500/15 text-red-800 dark:text-red-300", dot: "bg-red-500" },
  orange: { chip: "bg-orange-500/15 text-orange-800 dark:text-orange-300", dot: "bg-orange-500" },
  amber: { chip: "bg-amber-500/20 text-amber-800 dark:text-amber-300", dot: "bg-amber-500" },
  green: { chip: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300", dot: "bg-emerald-500" },
  teal: { chip: "bg-teal-500/15 text-teal-800 dark:text-teal-300", dot: "bg-teal-500" },
  blue: { chip: "bg-blue-500/15 text-blue-800 dark:text-blue-300", dot: "bg-blue-500" },
  violet: { chip: "bg-violet-500/15 text-violet-800 dark:text-violet-300", dot: "bg-violet-500" },
  pink: { chip: "bg-pink-500/15 text-pink-800 dark:text-pink-300", dot: "bg-pink-500" },
};

/** The small round colour mark (filters, the Colour column). */
export function ColourDot({ colour, className }: { colour: string; className?: string }) {
  const c = colourOf(colour);
  return isHexColour(c) ? (
    <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full bg-(--tc)", className)} style={{ "--tc": c } as CSSProperties} />
  ) : (
    <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", TONES[c].dot, className)} />
  );
}
/**
 * A chip's colours: the named shades, or for a custom hex (batch-5 §3) the same idea computed:
 * the colour as text (darker in light mode, lighter in dark mode) on a light tint of it.
 */
function chipTone(colour: string): { className: string; style?: CSSProperties } {
  const c = colourOf(colour);
  if (!isHexColour(c)) return { className: TONES[c].chip };
  return {
    className: "bg-[color-mix(in_oklab,var(--tc)_16%,transparent)] text-[color-mix(in_oklab,var(--tc)_62%,black)] dark:bg-[color-mix(in_oklab,var(--tc)_22%,transparent)] dark:text-[color-mix(in_oklab,var(--tc)_55%,white)]",
    style: { "--tc": c } as CSSProperties,
  };
}

/** A label as a coloured chip: one line, cut with "…" (never wider than `max-w`). */
export function LabelChip({ label, className, off, onRemove }: { label: Pick<ProductLabel, "name" | "colour">; className?: string; off?: boolean; /** The product page: a × that removes it (same colours). */ onRemove?: () => void }) {
  const tone = chipTone(label.colour);
  return (
    <span
      style={tone.style}
      className={cn(
        "inline-flex h-5 max-w-[calc(var(--aw-px)*160)] min-w-0 shrink-0 items-center rounded-md px-1.5 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] leading-none font-medium whitespace-nowrap",
        tone.className,
        off && "opacity-60",
        onRemove && "pr-0.5",
        className
      )}
    >
      <span className="truncate leading-normal" title={label.name}>
        {label.name}
      </span>
      {onRemove && (
        <button type="button" aria-label={`Remove ${label.name}`} onClick={onRemove} className="ml-0.5 grid size-4 shrink-0 place-items-center rounded-sm opacity-70 outline-none hover:bg-current/15 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring max-md:size-7">
          <IconCross className="size-3" />
        </button>
      )}
    </span>
  );
}

/**
 * A product's labels in a table cell or a card: one line, never taller or wider.
 * The first `max` chips, then "+N"; the full list in a tooltip.
 */
export function LabelChips({ labels, max = 2, className }: { labels: ProductLabel[] | null | undefined; max?: number; className?: string }) {
  if (!labels?.length) return <span className="text-muted-foreground">—</span>;
  const sorted = [...labels].sort(byName);
  const shown = sorted.slice(0, max);
  const more = sorted.length - shown.length;
  const row: ReactElement = (
    <span className={cn("flex min-w-0 items-center gap-1 overflow-hidden", className)} aria-label={`Labels: ${sorted.map((l) => l.name).join(", ")}`}>
      {shown.map((l) => (
        <LabelChip key={l.id} label={l} className="shrink" />
      ))}
      {more > 0 && <span className="shrink-0 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-medium text-muted-foreground tabular-nums">+{more}</span>}
    </span>
  );
  return (
    <TableTip
      side="top"
      label={
        <span className="flex max-w-[calc(var(--aw-px)*280)] flex-wrap gap-1">
          {sorted.map((l) => (
            <LabelChip key={l.id} label={l} className="max-w-[calc(var(--aw-px)*260)]" />
          ))}
        </span>
      }
    >
      {row}
    </TableTip>
  );
}

/** The colour dots of the New / Edit sheet (a radio group). */
export function ColourPicker({ id, value, onChange, disabled }: { id?: string; value: TagColour; onChange: (c: TagColour) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + LABEL_COLOURS.length) % LABEL_COLOURS.length;
    onChange(LABEL_COLOURS[next]);
    refs.current[next]?.focus();
  };
  return (
    <div id={id} role="radiogroup" aria-label="Colour" aria-describedby={id ? `${id}-help` : undefined} className="flex flex-wrap gap-2">
      {LABEL_COLOURS.map((c, i) => {
        const on = c === value;
        return (
          <TableTip key={c} label={colourName(c)} side="top">
            <button
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={colourName(c)}
              tabIndex={on ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(c)}
              onKeyDown={onKey(i)}
              className={cn(
                "grid size-8 place-items-center rounded-full border outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 max-md:size-10",
                on ? "border-foreground" : "border-transparent hover:border-foreground/30"
              )}
            >
              <span className={cn("size-5 rounded-full", TONES[c].dot)} />
            </button>
          </TableTip>
        );
      })}
      <CustomColour value={value} onChange={onChange} disabled={disabled} />
    </div>
  );
}

/**
 * The "+" custom colour (batch-5 §3): the same tiny popover as the accent colour in Settings ›
 * General: a hex field with its swatch and a check button (Enter applies, Esc closes). A custom
 * colour in use shows as a filled swatch (click it to change the code).
 */
function CustomColour({ value, onChange, disabled }: { value: TagColour; onChange: (c: TagColour) => void; disabled?: boolean }) {
  const custom = isHexColour(value) ? value : null;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(custom ?? "");
  const [bad, setBad] = useState(false);
  const typed = parseHex(text);
  const apply = () => {
    if (!typed) {
      setBad(true);
      return false;
    }
    onChange(typed);
    return true;
  };
  return (
    <ToolbarPopover
      label="Custom colour"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setText(custom ?? "");
          setBad(false);
        }
      }}
      className="w-[calc(var(--aw-px)*212)] max-w-[calc(100vw-2rem)] p-2"
      trigger={
        <button
          type="button"
          role="radio"
          aria-checked={Boolean(custom)}
          aria-label={custom ? `Custom colour ${custom}` : "Add a custom colour"}
          disabled={disabled}
          className={cn(
            "grid size-8 place-items-center rounded-full border outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 max-md:size-10",
            custom ? "border-foreground" : "border-transparent hover:border-foreground/30"
          )}
        >
          {custom ? (
            <span className="size-5 rounded-full bg-(--tc)" style={{ "--tc": custom } as CSSProperties} />
          ) : (
            <span className="grid size-5 place-items-center rounded-full border-[calc(var(--aw-px)*1.5)] border-dashed border-muted-foreground/55 text-muted-foreground">
              <IconPlus className="size-3" />
            </span>
          )}
        </button>
      }
    >
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2">
            {typed ? (
              <span className="block size-3.5 rounded-full bg-(--tc) shadow-sm" style={{ "--tc": typed } as CSSProperties} />
            ) : (
              <span className="block size-3.5 rounded-full border border-dashed border-muted-foreground/60" />
            )}
          </span>
          <Input
            autoFocus
            aria-label="Hex code"
            aria-invalid={bad || undefined}
            placeholder="#1e90ff"
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setBad(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (apply()) setOpen(false);
              }
            }}
            className="h-7 rounded-md pr-1.5 pl-7 font-mono text-xs max-md:h-8 md:text-xs"
          />
        </div>
        <Button type="button" size="icon-sm" aria-label="Apply" className="size-7 max-md:size-8" onClick={() => apply() && setOpen(false)}>
          <Check className="size-3.5" strokeWidth={3} />
        </Button>
      </div>
      {bad && <p className="px-0.5 pt-1.5 text-xs text-destructive">Type a colour like #1e90ff.</p>}
    </ToolbarPopover>
  );
}

/**
 * The product page's Labels: the "+ Add a label" control of a chip field (Start times
 * style) with the count chosen. The chips themselves show in their own row under the
 * Category | Labels row (LabelChipRow). Backspace on "Add a label" (or in the empty
 * search) removes the last one. "+ Add a label" opens the list of the
 * active labels not chosen yet; type to search, pick as many as you like (it stays
 * open). A turned-off label is not offered, but stays when the product has it.
 * Typing a new name offers "Create label" (with `canCreate`): made gray and added.
 */
export function LabelPicker({
  kind = "labels",
  id,
  all,
  value,
  onChange,
  onCreated,
  canCreate,
  invalid,
  changed,
  describedBy,
  addText,
  searchText,
}: {
  /** Labels, or Destinations (batch-5 §4: the same picker). */
  kind?: TagKind;
  id: string;
  /** Every label (null = loading). */
  all: LabelItem[] | null;
  value: ProductLabel[];
  onChange: (next: ProductLabel[]) => void;
  /** A label made here (add it to `all`). */
  onCreated: (label: LabelItem) => void;
  canCreate: boolean;
  invalid?: boolean;
  changed?: boolean;
  describedBy?: string;
  /** The add button's text (default "Add a label" / "Add a destination"). */
  addText?: string;
  /** The search box's placeholder (default "Search or create a label"…). */
  searchText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hover, setHover] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = useMemo(() => new Set(value.map((l) => l.id)), [value]);
  const needle = q.trim().toLowerCase();
  // Offered (like Start times: only the free ones): active and not chosen yet.
  const offered = useMemo(
    () => (all ?? []).filter((l) => l.active && !picked.has(l.id) && (!needle || l.name.toLowerCase().includes(needle))).sort(byName),
    [all, picked, needle]
  );
  const exact = (all ?? []).some((l) => l.name.trim().toLowerCase() === needle);
  const name = q.trim().replace(/\s+/g, " ");
  const K = TAG_KINDS[kind];
  const canMake = canCreate && Boolean(all) && name.length > 0 && name.length <= K.nameMax && !exact;
  const rows = offered.length + (canMake ? 1 : 0);
  const at = Math.min(hover, Math.max(0, rows - 1));

  const add = (l: LabelItem) => {
    setError(null);
    onChange([...value, { id: l.id, name: l.name, colour: l.colour, active: l.active }].sort(byName));
  };
  const removeLast = () => value.length > 0 && onChange(value.slice(0, -1));
  const create = async () => {
    if (!canMake || creating) return;
    setCreating(true);
    setError(null);
    try {
      const made = await tagApi(kind).create({ name, colour: DEFAULT_LABEL_COLOUR });
      onCreated(made);
      onChange([...value, { id: made.id, name: made.name, colour: made.colour, active: made.active }].sort(byName));
      setQ("");
      setHover(0);
    } catch (err) {
      setError(err instanceof ApiError && err.code === K.taken ? `A ${K.one} with this name already exists.` : errorMessage(err));
    }
    setCreating(false);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setHover(Math.min(rows - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (at < offered.length) add(offered[at]);
      else void create();
    } else if (e.key === "Backspace" && q === "") removeLast();
  };
  const row = "flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] outline-none max-md:min-h-11";

  // The add button: the same look as Start times' "+ Add a time" (a dashed select trigger).
  const trigger = (
    <button
      id={id}
      type="button"
      aria-describedby={describedBy}
      data-invalid={invalid || undefined}
      data-aw-control
      onKeyDown={(e) => {
        if (e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
          removeLast();
        }
      }}
      className={cn(
        "flex min-w-0 items-center border border-input bg-transparent py-1 whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:border-ring dark:bg-input/30 dark:hover:bg-input/50",
        "data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20",
        CHIP_ADD,
        // Owner: the Labels box fills its cell.
        "w-full"
      )}
    >
      <IconPlus className="size-3.5" />
      {addText ?? `Add a ${K.one}`}
      {value.length > 0 && <span className="rounded-full bg-muted px-1.5 text-[calc(var(--aw-px)*11)] font-medium text-foreground tabular-nums">{value.length} selected</span>}
      <IconChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" />
    </button>
  );

  return (
    <ChipField changed={changed && !invalid && value.length === 0}>
      <ToolbarPopover
        label={K.Many}
        trigger={trigger}
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setQ("");
            setHover(0);
            setError(null);
          }
        }}
        className="w-[calc(var(--aw-px)*280)] max-md:w-[calc(100vw-2rem)]"
      >
        <div className="mx-1 mb-1 flex h-8 items-center gap-1.5 rounded-[calc(var(--radius)*0.7)] border px-2 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/50 max-md:h-11">
          <IconSearch className="size-3.5" />
          <input
            autoFocus
            value={q}
            maxLength={K.nameMax + 20}
            onChange={(e) => {
              setQ(e.target.value);
              setHover(0);
              setError(null);
            }}
            onKeyDown={onKey}
            placeholder={searchText ?? (canCreate ? `Search or create a ${K.one}` : `Search ${K.many}`)}
            aria-label={`Search ${K.many}`}
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground max-md:text-base"
          />
        </div>
        <ul className="max-h-64 overflow-y-auto" role="listbox" aria-label={K.Many}>
          {all === null && <li className="px-2 py-2 text-xs text-muted-foreground">Loading {K.many}…</li>}
          {offered.map((l, i) => (
            <li key={l.id} role="option" aria-selected={false}>
              <button type="button" onClick={() => add(l)} onPointerMove={() => setHover(i)} className={cn(row, i === at ? "bg-muted" : "hover:bg-muted")}>
                {/* Owner: the options look like the Labels table's chips. */}
                <LabelChip label={l} className="max-w-full" />
              </button>
            </li>
          ))}
          {all !== null && offered.length === 0 && !canMake && (
            <li className="px-2 py-2 text-xs text-muted-foreground">{needle ? `No ${K.one} matches.` : picked.size ? `All ${K.many} are added.` : `No ${K.many} yet.`}</li>
          )}
          {canMake && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                disabled={creating}
                onClick={() => void create()}
                onPointerMove={() => setHover(offered.length)}
                className={cn(row, "font-medium", at === offered.length ? "bg-muted" : "hover:bg-muted")}
              >
                <IconPlus className="size-3.5 shrink-0" />
                <span className="min-w-0 truncate">{creating ? "Creating…" : `Create ${K.one} “${name}”`}</span>
              </button>
            </li>
          )}
        </ul>
        {canCreate && name.length > K.nameMax && <p className="px-2 pt-1 text-xs text-destructive">{K.nameMax} characters at most.</p>}
        {error && (
          <p role="alert" className="px-2 pt-1 text-xs text-destructive">
            {error}
          </p>
        )}
      </ToolbarPopover>
    </ChipField>
  );
}

/**
 * The chosen labels as removable chips (colour dot + ×), in their own full-width row under
 * Category | Labels (on phones: under the Labels field). Nothing when none are chosen.
 */
export function LabelChipRow({ draft, set, changed, kind = "labels" }: Pick<SectionProps, "draft" | "set" | "changed"> & { kind?: TagKind }) {
  const list = draft[kind];
  if (!list.length) return null;
  return (
    <ChipField changed={changed.has(kind)} className="-mt-1">
      <span className="sr-only">Chosen {TAG_KINDS[kind].many}:</span>
      {/* Owner: exactly the Labels table's chip (colour text on a light shade of it), with a ×. */}
      {list.map((l) => (
        <LabelChip key={l.id} label={l} off={l.active === false} onRemove={() => set(kind, (x) => x.filter((y) => y.id !== l.id))} className="h-6 max-w-[calc(var(--aw-px)*260)] max-md:h-8" />
      ))}
    </ChipField>
  );
}

/** The product page's Labels field (Info section). The list loads here (labels.view or products.view). */
export function ProductLabelsField({ draft, set, issues, changed, kind = "labels" }: SectionProps & { kind?: TagKind }) {
  const K = TAG_KINDS[kind];
  const canCreate = useCan(`${K.perm}.create`);
  const labels = useLoad(() => tagApi(kind).list(), [kind]);
  const id = `p-${kind}`;
  return (
    // Owner: on the product page the destinations list is where the trip starts ("Departs from"); the list keeps
    // its name elsewhere (Labels & destinations, filters) until the owner decides.
    <Field id={id} label={kind === "labels" ? K.Many : "Departs from"} help={kind === "labels" ? "Small tags, like Best seller." : "The city or place the trip starts from, e.g. Marrakech."} error={issues[kind]}>
      {labels.loading ? (
        <Bone w="100%" h={32} r={8} />
      ) : (
        <LabelPicker
          kind={kind}
          id={id}
          all={labels.data ?? (labels.error ? draft[kind].map((l) => ({ ...l, active: l.active ?? true, productCount: 0 })) : null)}
          value={draft[kind]}
          onChange={(next) => set(kind, next)}
          onCreated={(made) => labels.setData((l) => (l ? [...l, made].sort(byName) : l))}
          canCreate={canCreate && !labels.error}
          invalid={Boolean(issues[kind])}
          changed={changed.has(kind)}
          describedBy={issues[kind] ? `${id}-error` : `${id}-help`}
          {...(kind === "destinations" ? { addText: "Add a place", searchText: canCreate ? "Search or create a place, e.g. Marrakech" : "Search places, e.g. Marrakech" } : {})}
        />
      )}
    </Field>
  );
}
