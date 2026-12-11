"use client";

import { useMemo, useState } from "react";
import { CommandPalette, type PaletteGroup, type PaletteItem } from "@/components/app/command-palette";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconChevronRight } from "@/components/app/icons";
import { errorMessage } from "@/lib/api";
import type { Category } from "@/lib/config";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { subtreeIds, walk } from "./category-tree";

const TOP = "__top__";
type Row = { c: Category; depth: number; path: string[]; tag: "itself" | "child" | "now" | null; muted: boolean };

/**
 * "Move to…" (Categories, owner-approved design E), on the shared CommandPalette.
 * "Make it a main category" pinned (hidden while typing); the categories as a
 * TREE (main ones in bold, each level 20px further right with └). The item
 * itself and its children can't be chosen; the current parent says "Now here".
 * Searching keeps the matching rows plus their parents (muted) and highlights
 * the match. ↑ ↓ choose, ↵ moves it to the END of the chosen parent, Esc or the
 * X closes. Phones: a bottom sheet with a preview and Move here.
 */
export function MoveSheet({
  open,
  onOpenChange,
  item,
  roots,
  onMove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: Category;
  roots: Category[];
  /** parentId null = top level; index undefined = last. */
  onMove: (parentId: string | null, index: number | undefined) => Promise<void>;
}) {
  const phone = useIsMobile();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocked = useMemo(() => subtreeIds(item), [item]);
  const nowParent = item.parentId ?? TOP;

  // The whole tree, with each row's path (for the tooltip and the "New place" line).
  const all = useMemo(() => {
    const list: Row[] = [];
    const paths = new Map<string, string[]>();
    walk(roots, (c, depth, parent) => {
      const path = [...(parent ? (paths.get(parent.id) ?? []) : []), c.name];
      paths.set(c.id, path);
      list.push({ c, depth, path, tag: c.id === item.id ? "itself" : blocked.has(c.id) ? "child" : c.id === nowParent ? "now" : null, muted: false });
    });
    return list;
  }, [roots, item.id, blocked, nowParent]);

  // Searching: the matching rows, plus their parents (muted) so the indent still makes sense.
  const rowsFor = (query: string): Row[] => {
    if (!query) return all;
    const keep = new Map<string, boolean>(); // id → is a match
    all.forEach((r, i) => {
      if (!r.c.name.toLowerCase().includes(query)) return;
      keep.set(r.c.id, true);
      for (let j = i - 1, d = r.depth; j >= 0 && d > 0; j--) {
        if (all[j].depth === d - 1) {
          if (!keep.has(all[j].c.id)) keep.set(all[j].c.id, false);
          d -= 1;
        }
      }
    });
    return all.filter((r) => keep.has(r.c.id)).map((r) => ({ ...r, muted: !keep.get(r.c.id) }));
  };

  const groups = (query: string): PaletteGroup[] => [
    {
      key: "quick",
      label: "Quick",
      hideOnSearch: true,
      items: [
        {
          key: TOP,
          label: "Make it a main category",
          strong: true,
          noEnter: true,
          skipDefault: nowParent === TOP,
          leading: (
            <span aria-hidden className="w-4 shrink-0 text-center text-muted-foreground">
              ↑
            </span>
          ),
          sub: <span className="text-xs text-muted-foreground">Top level, no parent</span>,
          trailing: nowParent === TOP ? <NowHere /> : undefined,
        },
      ],
    },
    {
      key: "categories",
      label: "Categories",
      keepWhenEmpty: true,
      items: rowsFor(query).map(
        (r): PaletteItem => ({
          key: r.c.id,
          label: r.c.name,
          depth: r.depth,
          strong: r.depth === 0 && !r.muted,
          muted: r.muted,
          disabled: r.tag === "itself" || r.tag === "child",
          skipDefault: r.tag === "now",
          title: r.path.join(" › "),
          trailing:
            r.tag === "now" ? (
              <NowHere />
            ) : r.tag === "itself" ? (
              <span className="shrink-0 text-xs text-muted-foreground">Itself</span>
            ) : r.tag === "child" ? (
              <span className="shrink-0 text-xs text-muted-foreground">Its child</span>
            ) : undefined,
        })
      ),
    },
  ];

  const pathOf = (id: string | null) => (!id || id === TOP ? [] : (all.find((r) => r.c.id === id)?.path ?? []));
  const inside = blocked.size - 1;

  async function go(target: string | null) {
    if (!target || pending) return;
    if (target === nowParent) return setError(`${item.name} is already there.`);
    setPending(true);
    setError(null);
    try {
      // ↵ / Move here: the end of the chosen parent's list.
      await onMove(target === TOP ? null : target, undefined);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const crumbs = (parts: string[]) => (
    <span className="flex min-w-0 items-center gap-1" title={parts.join(" › ")}>
      {parts.map((p, i) => (
        <span key={`${p}${i}`} className="flex min-w-0 items-center gap-1">
          {i > 0 && <IconChevronRight className="size-2.5 shrink-0 text-muted-foreground" />}
          <Truncate text={p} className={cn("max-w-40", i === parts.length - 1 ? "font-semibold" : "text-muted-foreground")} />
        </span>
      ))}
    </span>
  );

  if (!open) return null;
  return (
    <CommandPalette
      onClose={() => onOpenChange(false)}
      title={`Move “${item.name}”`}
      description={phone ? "Search a new parent." : "Choose its new parent. Enter moves it to the end of that list."}
      placeholder={`Move “${item.name}” to… type a category`}
      phonePlaceholder="Type a category"
      searchLabel={`Move ${item.name} to`}
      listLabel="New place"
      groups={groups}
      emptyText={(q) => `No category matches “${q}”.`}
      phonePicksFirst
      onPick={(key) => void go(key)}
      pending={pending}
      error={error}
      onErrorClear={() => setError(null)}
      enterHint="move to the end"
      pendingHint="moving…"
      footer={({ active }) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New place</span>
          <span className="min-w-0 flex-1">{active ? crumbs([...pathOf(active), item.name]) : <span className="text-muted-foreground">Choose one</span>}</span>
        </span>
      )}
      phonePreview={({ active }) => (
        <div className="space-y-1.5 rounded-(--radius) bg-muted/60 px-3 py-2.5 text-xs">
          <p className="flex min-w-0 items-center gap-2">
            <span className="w-20 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">Now</span>
            {crumbs([...pathOf(nowParent), item.name])}
          </p>
          <p className="flex min-w-0 items-center gap-2">
            <span className="w-20 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New place</span>
            {active ? crumbs([...pathOf(active), item.name]) : <span className="text-muted-foreground">Choose one</span>}
          </p>
          {inside > 0 && <p className="text-muted-foreground">{inside === 1 ? "1 category" : `${inside} categories`} inside it move with it.</p>}
        </div>
      )}
      phoneAction={{
        label: () => "Move here",
        pendingLabel: "Moving…",
        onClick: ({ active }) => (active ? void go(active) : setError("Choose the new place first.")),
      }}
    />
  );
}

function NowHere() {
  return <span className="ml-auto shrink-0 rounded-[calc(var(--aw-px)*5)] border bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium text-muted-foreground">Now here</span>;
}
