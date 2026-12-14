"use client";

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import type { ReactNode } from "react";
import { Thumb } from "@/components/app/bookings/parts";
import { cn } from "@/lib/utils";

// One searchable product list (batch-6 §3) for every long product list: the calendar filters, the
// bookings filter and the booking editor. Type to filter by name (accent-insensitive: "rejouissance"
// finds "Réjouissance"), arrow keys + Enter, or open it as a list.

/** "Réjouissance" → "rejouissance" (no accents, lower case) for matching. */
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Also used for any long filter list (calendar: category, brand, driver or car): icon = a small logo; pinned = a fixed row
 * like "Not assigned" that always stays in the list. */
export type ProductChoice = { id: string; name: string; path?: string; imageUrl?: string | null; icon?: ReactNode; pinned?: boolean };
type Item = { value: string; label: string; path: string; image: string | null | undefined; icon?: ReactNode; all?: boolean; pinned?: boolean };

export function ProductCombobox({
  id,
  products,
  value,
  onChange,
  allLabel,
  placeholder = "Search a product",
  invalid,
  thumbs = false,
  noMatch = "No product matches.",
  className,
}: {
  id: string;
  products: ProductChoice[];
  /** The chosen id ("" = none / all). */
  value: string;
  onChange: (id: string) => void;
  /** A filter: the first row, e.g. "All products" (value ""). */
  allLabel?: string;
  placeholder?: string;
  invalid?: boolean;
  /** The product picture in each row (the booking editor). */
  thumbs?: boolean;
  /** The empty-search text. */
  noMatch?: string;
  className?: string;
}) {
  const items: Item[] = [
    ...(allLabel ? [{ value: "", label: allLabel, path: "", image: null, all: true }] : []),
    ...products.map((p) => ({ value: p.id, label: p.name, path: p.path ?? "", image: p.imageUrl, icon: p.icon, pinned: p.pinned })),
  ];
  const chosen = items.find((i) => i.value === value) ?? null;
  return (
    <Combobox<Item>
      items={items}
      value={chosen}
      onValueChange={(i) => onChange(i ? i.value : "")}
      // "All products" leaves the box empty (its placeholder says it), so typing starts a fresh search.
      itemToStringLabel={(i) => (i.all ? "" : i.label)}
      isItemEqualToValue={(a, b) => a.value === b.value}
      // Accent-insensitive, anywhere in the name (or the category path); "All products" always stays.
      filter={(i: Item, query: string) => !query.trim() || Boolean(i.all) || Boolean(i.pinned) || fold(`${i.label} ${i.path}`).includes(fold(query.trim()))}
    >
      <ComboboxInput id={id} placeholder={chosen?.all ? allLabel : placeholder} invalid={invalid} className={cn("h-9 max-md:h-11", className)}
        // A chosen product's name is selected on focus, so typing replaces it instead of adding to it.
        onFocus={(e) => {
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
      />
      {/* At least as wide as the field; grows for long names (a narrow rail field cut them). */}
      <ComboboxContent className="w-max max-w-[min(calc(var(--aw-px)*360),calc(100vw-2rem))] min-w-(--anchor-width)">
        <ComboboxEmpty>{noMatch}</ComboboxEmpty>
        <ComboboxList>
          {(i: Item) => (
            <ComboboxItem key={i.value || "all"} value={i} className="gap-2.5">
              {thumbs && !i.all && <Thumb url={i.image ?? null} size={24} />}
              {i.icon}
              <span className={cn("min-w-0 flex-1 truncate", (i.all || i.pinned) && "text-muted-foreground")} title={i.label}>
                {i.label}
              </span>
              {i.path && <span className="max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">{i.path}</span>}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
