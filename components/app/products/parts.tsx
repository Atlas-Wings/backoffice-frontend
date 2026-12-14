"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Truncate } from "@/components/app/data-table/truncate";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { errorMessage } from "@/lib/api";
import { discountOf, euro, pathText, productsApi, walkOptions, type CategoryOption } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconArrowRight, IconImage } from "./icons";
import { sp } from "@/lib/px";

/** Load once on the client (the mock and the real API go through lib/products). `reload` asks again. */
/** initial: data already known (a cache) shows at once, with no skeleton; it is still asked again. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = [], initial?: T | null) {
  const [n, setN] = useState(0);
  const key = JSON.stringify([n, ...deps]);
  const [res, setRes] = useState<{ key: string; data: T | null; error: string | null; raw?: unknown }>(() => (initial != null ? { key, data: initial, error: null } : { key: "", data: null, error: null }));
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setRes({ key, data, error: null }),
      (e) => live && setRes({ key, data: null, error: errorMessage(e), raw: e })
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = res.key === key;
  const data = fresh ? res.data : null;
  const error = fresh ? res.error : null;
  const setData = useCallback((next: T | null | ((v: T | null) => T | null)) => {
    setRes((r) => ({ ...r, data: typeof next === "function" ? (next as (v: T | null) => T | null)(r.data) : next }));
  }, []);
  const reload = useCallback(() => setN((x) => x + 1), []);
  /** Ask again but keep the rows on screen meanwhile (the Reload button). A failure shows like a first load's. */
  const refresh = () =>
    load().then(
      (data) => setRes((r) => (r.key === key ? { key, data, error: null } : r)),
      (e) => setRes((r) => (r.key === key ? { key, data: null, error: errorMessage(e), raw: e } : r))
    );
  return { data, setData, error, loadError: fresh ? res.raw : undefined, reload, refresh, loading: !fresh };
}

/** "Tours › Day trips › Ourika valley": the last part stronger, cut with "…" + the full path in a tooltip. */
export function CategoryPath({ parts, className }: { parts: string[]; className?: string }) {
  if (!parts.length) return <span className="text-muted-foreground">—</span>;
  return (
    <Truncate text={pathText(parts)} className={className}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <IconArrowRight aria-hidden className="mx-1 inline size-2.5 align-[-1px] text-muted-foreground/70" />}
          <span className={i === parts.length - 1 ? "font-medium text-foreground" : "text-muted-foreground"}>{p}</span>
        </Fragment>
      ))}
    </Truncate>
  );
}

/** The product's main image (or a grey icon when there is none). */
export function Thumb({ url, size = 40, className }: { url: string | null | undefined; size?: number; className?: string }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-[calc(var(--radius)*0.8)] border bg-muted text-muted-foreground/70", className)}
      style={{ width: sp(size), height: sp(size) }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <IconImage className="size-[42%]" />
      )}
    </span>
  );
}

type CatItem = { value: string; label: string; depth: number; off: boolean; path: string[] };

/** The category tree as one searchable list (the same picker as Categories › Parent). Any level; only visible ones (the saved one stays). */
export function CategoryPicker({
  id,
  roots,
  value,
  onChange,
  invalid,
  describedBy,
  changed,
}: {
  id: string;
  roots: CategoryOption[];
  value: string;
  onChange: (id: string) => void;
  invalid?: boolean;
  describedBy?: string;
  changed?: boolean;
}) {
  const items = useMemo<CatItem[]>(() => {
    const out: CatItem[] = [];
    walkOptions(roots, (c, depth, path) => out.push({ value: c.id, label: c.name, depth, off: !c.visible, path }));
    return out;
  }, [roots]);
  const picked = items.find((i) => i.value === value) ?? null;
  return (
    <Combobox<CatItem>
      items={items}
      value={picked}
      onValueChange={(item) => item && onChange(item.value)}
      itemToStringLabel={(item) => pathText(item.path)}
      isItemEqualToValue={(a, b) => a.value === b.value}
      filter={(item, q) => !q.trim() || pathText(item.path).toLowerCase().includes(q.trim().toLowerCase())}
    >
      <ComboboxInput
        id={id}
        placeholder="Search categories"
        invalid={invalid}
        aria-describedby={describedBy}
        className={cn(changed && "border-amber-500/70 ring-3 ring-amber-500/15")}
      />
      <ComboboxContent>
        <ComboboxEmpty>No category matches.</ComboboxEmpty>
        <ComboboxList>
          {(item: CatItem) => (
            <ComboboxItem key={item.value} value={item} disabled={item.off && item.value !== value} style={{ paddingLeft: sp(8 + item.depth * 16) }}>
              {item.depth > 0 && <span aria-hidden className="h-3.5 w-2 shrink-0 -translate-y-1 rounded-bl-[calc(var(--aw-px)*4)] border-b border-l border-muted-foreground/50" />}
              <span className={item.depth === 0 ? "truncate font-medium" : "truncate"}>{item.label}</span>
              {item.off && <span className="shrink-0 text-xs text-muted-foreground">· Off</span>}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

/** The category options for a filter: every level, shown as its path. */
export function categoryOptions(roots: CategoryOption[]) {
  const out: { value: string; label: string }[] = [];
  walkOptions(roots, (c, _d, path) => out.push({ value: c.id, label: pathText(path) }));
  return out;
}

/** The ids of a category and everything inside it. */
export function insideIds(roots: CategoryOption[], id: string): Set<string> {
  const ids = new Set<string>();
  const add = (c: CategoryOption) => {
    ids.add(c.id);
    c.children.forEach(add);
  };
  walkOptions(roots, (c) => c.id === id && add(c));
  return ids;
}

/** GET /products/options (categories, vehicle classes, infantsCountTowardMax). */
export const useOptions = () => useLoad(() => productsApi.options());

/**
 * A price as the booking form shows it (owner, like book.tours-marrakesh.com): with an
 * old price, the old one crossed out + a green tag "€20 · 17% off"; without, just the
 * price (0 = Free). One line, never wider than its cell.
 */
export function PriceTag({ price, old, prefix, className }: { price: number | null | undefined; old?: number | null; prefix?: string; className?: string }) {
  if (price == null || Number.isNaN(price)) return <span className="text-muted-foreground">—</span>;
  if (price === 0) return <b className={cn("font-semibold text-emerald-700 dark:text-emerald-400", className)}>Free</b>;
  const off = discountOf(price, old ?? null);
  if (off === null)
    return (
      <span className={cn("truncate tabular-nums", className)}>
        {prefix && <span className="text-muted-foreground">{prefix} </span>}
        <b className="font-semibold">{euro(price)}</b>
      </span>
    );
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5 whitespace-nowrap", className)} title={`${euro(old)} → ${euro(price)}, ${off}% off`}>
      <s className="shrink-0 text-muted-foreground tabular-nums">{euro(old)}</s>
      <span className="inline-flex min-w-0 items-center gap-1 overflow-hidden rounded-md bg-emerald-500/15 px-1.5 py-px text-[0.92em] font-semibold text-emerald-800 dark:text-emerald-300">
        <span className="tabular-nums">{euro(price)}</span>
        <span aria-hidden className="opacity-50">
          ·
        </span>
        <span className="truncate">{off}% off</span>
      </span>
    </span>
  );
}
