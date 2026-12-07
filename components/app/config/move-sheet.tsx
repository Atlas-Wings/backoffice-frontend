"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Kbd } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconChevronRight } from "@/components/app/icons";
import { IconSearchLine } from "@/components/app/users/user-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { errorMessage } from "@/lib/api";
import type { Category } from "@/lib/config";
import { cn } from "@/lib/utils";
import { subtreeIds, walk } from "./category-tree";

const TOP = "__top__";
type Row = { c: Category; depth: number; path: string[]; tag: "itself" | "child" | "now" | null; muted: boolean };

/**
 * "Move to…" (Categories, owner-approved design E): a command palette. One
 * search field; "Make it a main category" pinned (hidden while typing); the
 * categories as a TREE (main ones flush left in bold, each level 20px further
 * right with └). The item itself and its children can't be chosen; the current
 * parent says "Now here". Searching keeps the matching rows plus their parents
 * (muted) and highlights the match. ↑ ↓ choose, ↵ moves it to the END of the
 * chosen parent, Esc closes. Phones: a bottom sheet with a preview and Move here.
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
  const [q, setQ] = useState("");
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
  const query = q.trim().toLowerCase();
  // Searching: the matching rows, plus their parents (muted) so the indent still makes sense.
  const rows = useMemo(() => {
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
  }, [all, query]);
  const matches = query ? rows.filter((r) => !r.muted).length : 0;
  // What ↑ ↓ walk through: the pinned "main category" (not while typing), then the rows that can be picked.
  const choices = useMemo(() => [...(query ? [] : [TOP]), ...rows.filter((r) => !r.muted && r.tag !== "itself" && r.tag !== "child").map((r) => r.c.id)], [rows, query]);
  const [picked, setPicked] = useState<string | null>(null);
  const active = picked && choices.includes(picked) ? picked : (choices.find((id) => id !== nowParent) ?? choices[0] ?? null);
  const listRef = useRef<HTMLDivElement>(null);

  const pathOf = (id: string | null) => (!id || id === TOP ? [] : (all.find((r) => r.c.id === id)?.path ?? []));
  const newPath = active ? [...pathOf(active), item.name] : [];
  const nowPath = [...pathOf(nowParent), item.name];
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
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const at = active ? choices.indexOf(active) : -1;
      const next = choices[Math.min(choices.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) {
        setPicked(next);
        listRef.current?.querySelector(`[data-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!phone) void go(active);
    }
  };

  const mark = (name: string): ReactNode => {
    if (!query) return name;
    const i = name.toLowerCase().indexOf(query);
    if (i < 0) return name;
    return (
      <>
        {name.slice(0, i)}
        <mark className="rounded-[3px] bg-foreground/12 px-px font-semibold text-foreground">{name.slice(i, i + query.length)}</mark>
        {name.slice(i + query.length)}
      </>
    );
  };
  const rowClass = (on: boolean, off: boolean) =>
    cn(
      "flex min-h-9 w-full min-w-0 items-center gap-2 rounded-(--radius-control) pr-2.5 text-left text-[length:calc(13px*var(--aw-text-scale))] outline-none max-md:min-h-11",
      on && "bg-accent text-accent-foreground",
      off ? "cursor-default" : "cursor-pointer hover:bg-accent/70"
    );
  const GROUP = "px-2.5 pt-2.5 pb-1 text-[length:calc(10.5px*var(--aw-text-scale))] font-semibold tracking-[0.06em] text-muted-foreground uppercase";

  const list = (
    <div ref={listRef} role="listbox" aria-label="New place" className={cn("overflow-y-auto overscroll-contain p-1.5", phone ? "max-h-[46svh]" : "max-h-[min(62svh,560px)]")}>
      {!query && (
        <>
          <p className={GROUP}>Quick</p>
          <button
            type="button"
            role="option"
            data-id={TOP}
            aria-selected={active === TOP}
            disabled={pending}
            onPointerMove={() => setPicked(TOP)}
            onClick={() => (phone ? setPicked(TOP) : void go(TOP))}
            className={cn(rowClass(active === TOP, false), "py-1.5 pl-2.5")}
          >
            <span aria-hidden className="w-4 shrink-0 text-center text-muted-foreground">↑</span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="font-semibold">Make it a main category</span>
              <span className="text-xs text-muted-foreground">Top level, no parent</span>
            </span>
            {nowParent === TOP && <NowHere />}
          </button>
        </>
      )}
      <p className={GROUP}>
        Categories{query && <span className="font-medium tracking-normal normal-case"> · {matches} {matches === 1 ? "match" : "matches"}</span>}
      </p>
      {rows.length === 0 && <p className="px-2.5 py-2 text-[length:calc(12.5px*var(--aw-text-scale))] text-muted-foreground">No category matches “{q.trim()}”.</p>}
      {rows.map((r) => {
        const off = r.muted || r.tag === "itself" || r.tag === "child";
        const on = active === r.c.id;
        return (
          <button
            key={r.c.id}
            type="button"
            role="option"
            data-id={r.c.id}
            aria-selected={on}
            aria-disabled={off || undefined}
            title={r.path.join(" › ")}
            onPointerMove={() => !off && setPicked(r.c.id)}
            onClick={() => !off && (phone ? setPicked(r.c.id) : void go(r.c.id))}
            className={rowClass(on, off)}
            style={{ paddingLeft: 10 + r.depth * 20 }}
          >
            {r.depth > 0 && <span aria-hidden className="h-4 w-2.5 shrink-0 -translate-y-1 rounded-bl-[4px] border-b border-l border-muted-foreground/45" />}
            <span className={cn("min-w-0 flex-1 truncate", r.depth === 0 && !r.muted && "font-semibold", (r.muted || r.tag === "itself" || r.tag === "child") && "text-muted-foreground", (r.tag === "itself" || r.tag === "child") && "opacity-70")}>{mark(r.c.name)}</span>
            {r.tag === "now" && <NowHere />}
            {r.tag === "itself" && <span className="shrink-0 text-xs text-muted-foreground">Itself</span>}
            {r.tag === "child" && <span className="shrink-0 text-xs text-muted-foreground">Its child</span>}
            {on && !phone && <span aria-hidden className="shrink-0 text-xs text-muted-foreground">↵</span>}
          </button>
        );
      })}
    </div>
  );

  const search = (
    <label className={cn("flex min-w-0 items-center gap-2.5", phone ? "h-11 rounded-(--radius-control) border px-3" : "h-14 border-b px-4")} data-aw-control={phone || undefined}>
      <IconSearchLine className="size-4 shrink-0 text-muted-foreground" />
      <input
        autoFocus={!phone}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPicked(null);
          setError(null);
        }}
        onKeyDown={onKey}
        placeholder={phone ? "Type a category" : `Move “${item.name}” to… type a category`}
        aria-label={`Move ${item.name} to`}
        role="combobox"
        aria-expanded
        aria-controls="move-list"
        disabled={pending}
        className="min-w-0 flex-1 bg-transparent text-[length:calc(14px*var(--aw-text-scale))] outline-none placeholder:text-muted-foreground max-md:text-base"
      />
      {!phone && <Kbd>Esc</Kbd>}
    </label>
  );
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
  const errorLine = error && (
    <p role="alert" className="px-4 py-2 text-xs text-destructive">
      {error}
    </p>
  );

  if (phone) {
    return (
      <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
        <SheetContent side="bottom" showCloseButton={false} className="max-h-[94svh] gap-0 rounded-t-[calc(var(--radius)*1.8)] p-0">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className="px-5 pt-4 pb-3">
            <SheetTitle className="text-base font-semibold break-words">Move “{item.name}”</SheetTitle>
            <SheetDescription className="mt-0.5 text-[length:calc(12.5px*var(--aw-text-scale))]">Search a new parent.</SheetDescription>
          </div>
          <div className="mx-4 rounded-(--radius) border p-2">
            {search}
            {list}
          </div>
          <div className="mx-4 mt-3 space-y-1.5 rounded-(--radius) bg-muted/60 px-3 py-2.5 text-xs">
            <p className="flex min-w-0 items-center gap-2">
              <span className="w-20 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">Now</span>
              {crumbs(nowPath)}
            </p>
            <p className="flex min-w-0 items-center gap-2">
              <span className="w-20 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New place</span>
              {active ? crumbs(newPath) : <span className="text-muted-foreground">Choose one</span>}
            </p>
            {inside > 0 && <p className="text-muted-foreground">{inside === 1 ? "1 category" : `${inside} categories`} inside it move with it.</p>}
          </div>
          {errorLine}
          <div className="mt-auto flex flex-col gap-2 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button size="lg" className="h-11 w-full" disabled={pending || !active} onClick={() => void go(active)}>
              {pending ? "Moving…" : "Move here"}
            </Button>
            <SheetClose render={<Button variant="outline" size="lg" className="h-11 w-full" />} disabled={pending}>
              Cancel
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent showCloseButton={false} className="top-[12svh] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[600px]">
        <DialogTitle className="sr-only">Move “{item.name}”</DialogTitle>
        <DialogDescription className="sr-only">Choose its new parent. Enter moves it to the end of that list.</DialogDescription>
        {search}
        <div id="move-list">{list}</div>
        {errorLine}
        <div className="flex min-w-0 items-center gap-3 border-t bg-muted/40 px-4 py-2.5 text-xs">
          <span className="shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New place</span>
          <span className="min-w-0 flex-1">{active ? crumbs(newPath) : <span className="text-muted-foreground">Choose one</span>}</span>
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> choose ·<Kbd>↵</Kbd> {pending ? "moving…" : "move to the end"}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NowHere() {
  return <span className="ml-auto shrink-0 rounded-[5px] border bg-muted px-1.5 py-px text-[length:calc(10.5px*var(--aw-text-scale))] font-medium text-muted-foreground">Now here</span>;
}
