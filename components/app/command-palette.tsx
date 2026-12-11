"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Bone, Kbd } from "@/components/app/data-table/parts";
import { IconSearchLine } from "@/components/app/users/user-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

/**
 * The one command palette (design/dialogs.md, "Palettes"): Categories › Move to…,
 * Users › Change role, Bookings › Assign, Calendar › Stop reservations.
 *
 * Desktop: an lg dialog near the top. One search field (icon, h-14, room for the
 * shared X), the list in groups (labels, match count while typing, the typed
 * text highlighted), ↑ ↓ choose, ↵ / a click acts, an error line, a bottom bar
 * (your text on the left, the key hints, optional buttons).
 * Phone: a bottom sheet: title, the search + list in a box, your preview, the
 * main button on top and Cancel below. A tap only chooses; the button acts.
 *
 * mode "instant" (default): on desktop a click or ↵ calls onPick at once (Move,
 * Role, Assign). mode "pick": a click or ↵ only marks the row (a radio dot) and
 * your own buttons act (Stop reservations).
 */

export type PaletteItem = {
  /** Unique in the palette. */
  key: string;
  /** Shown, searched and highlighted. */
  label: string;
  /** A second line under the label (your own styling). */
  sub?: ReactNode;
  /** Before the label: an avatar, a logo, "↑"… */
  leading?: ReactNode;
  /** After the label: a tag ("Now", "Current"), a status… */
  trailing?: ReactNode;
  /** Tree indent (20px a level, with └). */
  depth?: number;
  /** Bold label. */
  strong?: boolean;
  /** Shown faded and not chosen by ↑ ↓ (e.g. a parent kept for the tree while searching). Not counted. */
  muted?: boolean;
  /** Can't be chosen (e.g. the item itself). Counted. */
  disabled?: boolean;
  /** Never the row highlighted when the palette opens (e.g. where it is now). */
  skipDefault?: boolean;
  /** No ↵ hint on this row (e.g. its current value, or a pinned quick row). */
  noEnter?: boolean;
  /** Tooltip (e.g. the full path). */
  title?: string;
};
export type PaletteGroup = {
  key: string;
  /** "Categories", "Roles", "Drivers"… (left out = no label). */
  label?: string;
  items: PaletteItem[];
  /** Hidden while typing (e.g. a pinned "Quick" row). */
  hideOnSearch?: boolean;
  /** Keep the label (and the "No … matches" line) when nothing matches. */
  keepWhenEmpty?: boolean;
};
/** What your slots get: the highlighted row (desktop) or the tapped one (phone), the picked one (mode "pick"), the search text. */
export type PaletteState = { active: string | null; picked: string | null; query: string; phone: boolean };

const GROUP = "px-2.5 pt-2.5 pb-1 text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-semibold tracking-[0.06em] text-muted-foreground uppercase";

export function CommandPalette({
  onClose,
  title,
  description,
  showTitle = false,
  placeholder,
  phonePlaceholder,
  searchLabel,
  groups,
  emptyText,
  mode = "instant",
  defaultPicked = null,
  phonePicksFirst = false,
  onPick,
  pending = false,
  error,
  onErrorClear,
  above,
  below,
  footer,
  enterHint,
  pendingHint = "saving…",
  actions,
  phonePreview,
  phoneAction,
  rowClassName,
  listLabel,
}: {
  onClose: () => void;
  /** The dialog title (read by screen readers; shown on phones, and on desktop with showTitle). */
  title: string;
  description?: ReactNode;
  /** Desktop: show the title + description above the search (Stop reservations). */
  showTitle?: boolean;
  placeholder: string;
  phonePlaceholder?: string;
  searchLabel: string;
  /** The groups for this search text (filter them yourself; the query is lower-case and trimmed). null = loading. */
  groups: (query: string) => PaletteGroup[] | null;
  /** "No category matches “abc”." (query as typed, trimmed). */
  emptyText: (query: string) => string;
  mode?: "instant" | "pick";
  /** mode "pick": the row picked when it opens. */
  defaultPicked?: string | null;
  /** Phones: the first row counts as chosen before any tap (Move to…). */
  phonePicksFirst?: boolean;
  /**
   * mode "instant": desktop click / ↵, and the phone main button (null = nothing chosen: say so in `error`).
   * mode "pick": called each time a row is picked (click, ↵, tap), so you can keep the picked key.
   */
  onPick: (key: string | null) => void;
  pending?: boolean;
  error?: string | null;
  /** Typing or choosing: clear your error. */
  onErrorClear?: () => void;
  /** Between the search and the list (desktop) / above the box (phone). */
  above?: ReactNode;
  /** Under the list (both). */
  below?: (s: PaletteState) => ReactNode;
  /** Desktop bottom bar, left side ("New place …"). */
  footer?: (s: PaletteState) => ReactNode;
  /** The ↵ hint word: "move to the end", "save", "assign", "pick". */
  enterHint: string;
  /** The hint while it saves (mode "instant"): "moving…". */
  pendingHint?: string;
  /** Desktop bottom bar, right side: your buttons (mode "pick"). A function gets the state (`picked`). */
  actions?: ReactNode | ((s: PaletteState) => ReactNode);
  /** Phones: the box under the list (Now / New …). */
  phonePreview?: (s: PaletteState) => ReactNode;
  /** Phones: the main button (on top, Cancel below). Left out = your own buttons in `below`. */
  phoneAction?: { label: (s: PaletteState) => string; pendingLabel: string; destructive?: boolean; onClick?: (s: PaletteState) => void };
  /** Extra classes for every row (e.g. "gap-2.5 py-2"). */
  rowClassName?: string;
  /** The list's name for screen readers. */
  listLabel: string;
}) {
  const phone = useIsMobile();
  const [q, setQ] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(defaultPicked);
  const listRef = useRef<HTMLDivElement>(null);

  const query = q.trim().toLowerCase();
  const all = groups(query);
  const shown = (all ?? [])
    .filter((g) => !(query && g.hideOnSearch))
    .filter((g) => g.items.length > 0 || g.keepWhenEmpty);
  const flat = shown.flatMap((g) => g.items);
  // What ↑ ↓ walk through, in the order shown.
  const choices = flat.filter((it) => !it.muted && !it.disabled).map((it) => it.key);
  const first = flat.find((it) => !it.muted && !it.disabled && !it.skipDefault)?.key ?? choices[0] ?? null;
  const inList = (k: string | null): k is string => Boolean(k && choices.includes(k));
  const active =
    mode === "pick"
      ? inList(hover)
        ? hover
        : inList(picked)
          ? picked
          : first
      : inList(hover)
        ? hover
        : inList(picked)
          ? picked
          : phone && !phonePicksFirst
            ? null
            : first;
  const state: PaletteState = { active, picked: mode === "pick" ? picked : active, query, phone };

  const choose = (key: string) => {
    setPicked(key);
    onErrorClear?.();
    // mode "pick": tell the caller each time a row is picked (click, ↵ or tap).
    if (mode === "pick") onPick(key);
  };
  const act = (key: string | null) => {
    if (pending) return;
    if (mode === "pick") {
      if (key) choose(key);
    } else onPick(key);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const at = active ? choices.indexOf(active) : -1;
      const next = choices[Math.min(choices.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) {
        if (phone && mode === "instant") choose(next);
        else setHover(next);
        listRef.current?.querySelector(`[data-key="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!phone || mode === "pick") act(active);
    }
  };

  const mark = (text: string): ReactNode => {
    if (!query) return text;
    const i = text.toLowerCase().indexOf(query);
    if (i < 0) return text;
    return (
      <>
        {text.slice(0, i)}
        <mark className="rounded-[calc(var(--aw-px)*3)] bg-foreground/12 px-px font-semibold text-foreground">{text.slice(i, i + query.length)}</mark>
        {text.slice(i + query.length)}
      </>
    );
  };

  const row = (it: PaletteItem) => {
    const off = Boolean(it.muted || it.disabled);
    const on = active === it.key;
    const isPicked = mode === "pick" && picked === it.key;
    const depth = it.depth ?? 0;
    const style: CSSProperties = { paddingLeft: 10 + depth * 20 };
    return (
      <button
        key={it.key}
        type="button"
        role="option"
        data-key={it.key}
        aria-selected={mode === "pick" ? isPicked : on}
        aria-disabled={off || undefined}
        disabled={pending}
        title={it.title}
        onPointerMove={() => !off && !phone && setHover(it.key)}
        onClick={() => {
          if (off) return;
          if (phone || mode === "pick") choose(it.key);
          else act(it.key);
        }}
        className={cn(
          "flex min-h-9 w-full min-w-0 items-center gap-2 rounded-(--radius-control) pr-2.5 text-left text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] outline-none max-md:min-h-11",
          it.sub && "py-1.5",
          on && "bg-accent text-accent-foreground",
          off ? "cursor-default" : "cursor-pointer hover:bg-accent/70",
          rowClassName
        )}
        style={style}
      >
        {depth > 0 && <span aria-hidden className="h-4 w-2.5 shrink-0 -translate-y-1 rounded-bl-[calc(var(--aw-px)*4)] border-b border-l border-muted-foreground/45" />}
        {mode === "pick" && (
          <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-full border-2", isPicked ? "border-foreground" : "border-muted-foreground/40")}>
            {isPicked && <i className="size-2 rounded-full bg-foreground" />}
          </span>
        )}
        {it.leading}
        {it.sub ? (
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className={cn("truncate", it.strong && "font-semibold", off && "text-muted-foreground")}>{mark(it.label)}</span>
            {it.sub}
          </span>
        ) : (
          <span className={cn("min-w-0 flex-1 truncate", it.strong && "font-semibold", off && "text-muted-foreground", it.disabled && "opacity-70")}>{mark(it.label)}</span>
        )}
        {it.trailing}
        {on && !phone && !it.noEnter && <span aria-hidden className="shrink-0 text-xs text-muted-foreground">↵</span>}
      </button>
    );
  };

  const listId = "command-palette-list";
  const list = (
    <div ref={listRef} id={listId} role="listbox" aria-label={listLabel} className={cn("min-h-0 shrink! overflow-y-auto overscroll-contain p-1.5", phone ? "max-h-[46svh]" : "max-h-[min(62svh,calc(var(--aw-px)*560))]")}>
      {all === null ? (
        <div className="flex flex-col gap-1.5 p-1">
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} w="100%" h={30} r={6} />
          ))}
        </div>
      ) : (
        <>
          {shown.map((g) => {
            const count = g.items.filter((it) => !it.muted).length;
            return (
              <div key={g.key} role="group" aria-label={g.label}>
                {g.label && (
                  <p className={GROUP}>
                    {g.label}
                    {query && (
                      <span className="font-medium tracking-normal normal-case">
                        {" "}
                        · {count} {count === 1 ? "match" : "matches"}
                      </span>
                    )}
                  </p>
                )}
                {g.items.length === 0 && <p className="px-2.5 py-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">{emptyText(q.trim())}</p>}
                {g.items.map(row)}
              </div>
            );
          })}
          {shown.length === 0 && <p className="px-2.5 py-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">{emptyText(q.trim())}</p>}
        </>
      )}
    </div>
  );

  const search = (
    <label className={cn("flex min-w-0 items-center gap-2.5", phone ? "h-11 rounded-(--radius-control) border px-3" : cn("h-14 border-b pr-12 pl-4", showTitle && "border-t pr-4"))} data-aw-control={phone || undefined}>
      <IconSearchLine className="size-4 shrink-0 text-muted-foreground" />
      <input
        autoFocus={!phone}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setHover(null);
          if (mode === "instant") setPicked(null);
          onErrorClear?.();
        }}
        onKeyDown={onKey}
        placeholder={phone ? (phonePlaceholder ?? placeholder) : placeholder}
        aria-label={searchLabel}
        role="combobox"
        aria-expanded
        aria-controls={listId}
        disabled={pending}
        className="min-w-0 flex-1 bg-transparent text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] outline-none placeholder:text-muted-foreground max-md:text-base"
      />
    </label>
  );

  const errorLine = error && (
    <p role="alert" className="px-4 py-2 text-xs text-destructive">
      {error}
    </p>
  );

  if (phone) {
    const label = phoneAction ? (pending ? phoneAction.pendingLabel : phoneAction.label(state)) : null;
    return (
      <Sheet open onOpenChange={(o) => !o && !pending && onClose()}>
        <SheetContent side="bottom" closeDisabled={pending} className="max-h-[94svh] gap-0 rounded-t-[calc(var(--radius)*1.8)] p-0 [&>*]:shrink-0">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className="pt-4 pr-12 pb-3 pl-5">
            <SheetTitle className="text-base font-semibold break-words">{title}</SheetTitle>
            {description && <SheetDescription className="mt-0.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">{description}</SheetDescription>}
          </div>
          {above && <div className="px-4 pb-3">{above}</div>}
          <div className="mx-4 flex min-h-0 shrink! flex-col rounded-(--radius) border p-2 [&>label]:shrink-0">
            {search}
            {list}
          </div>
          {phonePreview && <div className="mx-4 mt-3">{phonePreview(state)}</div>}
          {below?.(state)}
          {errorLine}
          {phoneAction && (
            <div className="mt-auto flex flex-col gap-2 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button size="lg" variant={phoneAction.destructive ? "destructive" : "default"} className="h-11 w-full" disabled={pending} onClick={() => (phoneAction.onClick ? phoneAction.onClick(state) : onPick(state.active))}>
                {label}
              </Button>
              <SheetClose render={<Button variant="outline" size="lg" className="h-11 w-full" />} disabled={pending}>
                Cancel
              </SheetClose>
            </div>
          )}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent size="lg" closeDisabled={pending} className="aw-layer top-[12svh] flex max-h-[calc(88svh-1rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 [&>*]:shrink-0 [&>[data-slot=close-x]]:top-3.5">
        <DialogTitle className={showTitle ? "px-4 pt-4 pr-12 text-base leading-snug font-semibold" : "sr-only"}>{title}</DialogTitle>
        {description ? (
          <DialogDescription className={showTitle ? "px-4 pt-1 pb-3 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]" : "sr-only"}>{description}</DialogDescription>
        ) : (
          showTitle && <span className="pb-3" />
        )}
        {search}
        {above}
        {list}
        {below?.(state)}
        {errorLine}
        <div className="flex min-w-0 items-center gap-3 border-t px-4 py-2.5 text-xs">
          <span className="min-w-0 flex-1">{footer?.(state)}</span>
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> choose ·<Kbd>↵</Kbd> {pending && mode === "instant" ? pendingHint : enterHint}
          </span>
          {actions && <span className="flex shrink-0 items-center gap-2">{typeof actions === "function" ? actions(state) : actions}</span>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
