"use client";

import "./busy.css";
import { BUSY_BAR, useSlow } from "./use-busy";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { IconChevronRight } from "@/components/app/icons";
import { usePrefs } from "@/components/app/preferences-provider";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ReloadButton, type ReloadAction } from "@/components/app/reload-button";
import { ColumnsMenu } from "./columns-menu";
import { HeadTip, TableTip } from "./table-tip";
import { IconComfortable, IconCompact, IconDown, IconKeyboard, IconLock, IconUp } from "./dt-icons";
import { moveTo, sameOrder } from "./order";
import { Bone, GripDots, Kbd } from "./parts";
import { TableToast, type ToastData } from "./toast";
import type { CellContext, DataTableColumn, Density } from "./types";
import { useTablePrefs } from "./use-table-prefs";
import { sp, spCss } from "@/lib/px";

/**
 * Loading: skeleton rows fill about the top HALF of the table body (whole rows);
 * the lower half stays empty, with the column lines down to the pager. The rows
 * are counted in the browser: a script in the loader HTML (never hydrated) and a
 * layout effect after that. Until then, enough rows for the tallest card.
 */
const SKELETON_MAX_ROWS = 40;
/** A full-width row's content: stays in the visible part when the table scrolls sideways. */
const VIEW = "sticky left-0 w-(--dt-view,100%) max-w-full";
const halfRows = (bodyHeight: number, rowHeight: number) => Math.max(1, Math.round(bodyHeight / 2 / Math.max(1, rowHeight)));

export type DataTableProps<T> = {
  /** Saved settings key: "action-log", "users", "bookings"… */
  tableId: string;
  /** Accessible name of the table. */
  label: string;
  columns: DataTableColumn<T>[];
  /** null = loading: skeleton rows with the real row height. */
  rows: T[] | null;
  rowKey: (row: T) => string;
  /** Empty, no results or error: shown under the real header instead of rows. */
  message?: ReactNode;
  /** Adds the pinned ▸ column; the panel opens under the row. */
  renderDetails?: (row: T) => ReactNode;
  /**
   * Instead of (or with) a details panel: the opened row shows its child rows as
   * real rows with the same columns (lines line up), on a grey band. `before` /
   * `after` are full-width lines (a note, "+ Add…"). One opened row at a time.
   */
  subRows?: {
    rows: (row: T) => T[];
    key: (sub: T) => string;
    before?: (row: T) => ReactNode;
    after?: (row: T) => ReactNode;
  };
  /**
   * The same pinned ▸ column, run by the page (a tree whose rows open to their own rows,
   * many at a time). Rows that cannot open keep an empty cell, so the columns line up.
   */
  rowToggle?: {
    canOpen: (row: T) => boolean;
    open: (row: T) => boolean;
    onToggle: (row: T) => void;
    /** The button's name, e.g. "Open Transport" (default "Show details" / "Hide details"). */
    label?: (row: T, open: boolean) => string;
  };
  /** A click anywhere on the row (not on a button or link) opens / closes its details. */
  rowClickOpens?: boolean;
  /** A click on the row (not on a button, link or menu) does something else, e.g. opens a side panel. */
  onRowClick?: (row: T) => void;
  /** The row shown in a side panel right now (stays highlighted). */
  rowSelected?: (row: T) => boolean;
  /** Extra classes for a row's cells, e.g. a soft amber tint for new bookings. */
  rowClassName?: (row: T) => string | undefined;
  /** Pinned right column (48px): the row's ⋯ menu. */
  renderRowActions?: (row: T) => ReactNode;
  /** Extra classes for a row, e.g. faded disabled users. Use rowFaded for the standard 55% fade. */
  rowFaded?: (row: T) => boolean;
  /** A soft accent tint, e.g. a row that was just added. */
  rowTint?: (row: T) => boolean;
  /** Header click on a sortable column. The page sorts (server side) and passes `sort` back. */
  onSort?: (columnId: string) => void;
  /**
   * A row to open once, from an incoming link (?open=… / #e-…). The page then
   * removes it from the URL; the opened row lives in local state only.
   */
  defaultOpen?: string | null;
  /** Opens this row whenever the value changes (e.g. a search that matches a sub-row). */
  openRow?: string | null;
  /**
   * Row selection: a checkbox column on the left (the header box = every row on this page), and
   * "N selected · Clear" in the toolbar. The page keeps the keys, so they can span pages.
   * A click on a checkbox never opens the row.
   */
  selection?: { selected: ReadonlySet<string>; onChange: (next: Set<string>) => void };
  /** Toolbar, left: filter chips. */
  filters?: ReactNode;
  /** Toolbar, right end: e.g. Download. */
  actions?: ReactNode;
  /** Toolbar, last item: the Reload button (loads the rows again, not the page). */
  onReload?: ReloadAction;
  /** Under the rows, inside the card: the pager. */
  footer?: ReactNode;
  /** Fixed row heights in px. Standard: 44 / 34. */
  rowHeight?: { comfortable: number; compact: number };
  /**
   * The rows load again (a filter, search, sort or page change; owner): after 300 ms a thin bar slides at
   * the top of the card and the old rows fade; the frame, header and height stay (no flash when quick).
   */
  busy?: boolean;
  className?: string;
};

type DragGeo = { id: string; left: number; right: number; mid: number };
type Drag = {
  id: string;
  pointerId: number;
  startX: number;
  active: boolean;
  grabDX: number;
  geo: DragGeo[];
  width: number;
  height: number;
};
type DragView = { id: string; x: number; insert: number; geo: DragGeo[]; grabDX: number; width: number; height: number };


/** The row checkbox: a native box (keyboard and screen readers for free), in the accent colour. */
function CheckBox({ label, checked, mixed, disabled, onChange }: { label: string; checked: boolean; mixed?: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = Boolean(mixed);
      }}
      onChange={(e) => onChange(e.target.checked)}
      className="size-4 cursor-pointer rounded-[calc(var(--aw-px)*4)] accent-primary disabled:cursor-default disabled:opacity-40"
    />
  );
}

function reduceMotion() {
  return (
    document.documentElement.getAttribute("data-reduce-motion") === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The standard table (design/tables/SPEC.md + action-log/SPEC.md §3–4):
 * column separators, drag-to-reorder headers (mouse, touch and keyboard),
 * Columns menu, saved order, sticky header, both densities with fixed row
 * heights, expandable rows, loading / empty / no-results / error states.
 * Desktop only (≥ 768px): on phones the page shows cards instead.
 */
export function DataTable<T>({
  tableId,
  label,
  columns,
  rows,
  rowKey,
  message,
  renderDetails,
  subRows,
  rowToggle,
  rowClickOpens,
  onRowClick,
  selection,
  rowSelected,
  rowClassName,
  renderRowActions,
  rowFaded,
  rowTint,
  onSort,
  defaultOpen,
  openRow,
  filters,
  actions,
  onReload,
  footer,
  rowHeight = { comfortable: 44, compact: 34 },
  busy = false,
  className,
}: DataTableProps<T>) {
  const slow = useSlow(busy && rows !== null);
  const defaultOrder = columns.map((c) => c.id);
  const byId = new Map(columns.map((c) => [c.id, c]));
  // Order, hidden columns and density: this browser only (localStorage). `ready` is false
  // until it is read (server render, hydration): the table content waits, so nothing jumps.
  const { ready, order, hidden, density: savedDensity, update, reset } = useTablePrefs(
    tableId,
    defaultOrder,
    columns.filter((c) => c.hiddenByDefault).map((c) => c.id)
  );
  const visible = order.filter((id) => !hidden.includes(id) && byId.has(id));
  const visibleCols = visible.map((id) => byId.get(id)!);
  const custom = !sameOrder(order, defaultOrder);

  // Density: starts from Settings › General; the toolbar button switches it for this table.
  const { prefs } = usePrefs();
  const density: Density = savedDensity ?? prefs.density;
  const compact = density === "compact";
  const ctx: CellContext = { compact };

  // One opened row at a time, in local state only (never in the URL or history).
  const [openKey, setOpenKey] = useState<string | null>(defaultOpen ?? openRow ?? null);
  // openRow changed: open it (state adjusted during render, no effect).
  const [seenOpenRow, setSeenOpenRow] = useState(openRow);
  if (openRow !== seenOpenRow) {
    setSeenOpenRow(openRow);
    if (openRow) setOpenKey(openRow);
  }
  // An incoming link opens its row once (React's "adjust state while rendering").
  const [linkSeen, setLinkSeen] = useState<string | null>(defaultOpen ?? null);
  if (defaultOpen && defaultOpen !== linkSeen) {
    setLinkSeen(defaultOpen);
    setOpenKey(defaultOpen);
  }
  // Leaving the page closes it: Next keeps left pages alive (hidden), and the
  // browser's back-forward cache may restore this page; both come back closed.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setOpenKey(null);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pageshow", onShow);
      setOpenKey(null);
      // A still-fresh incoming link reopens its row once when the page shows again.
      setLinkSeen(null);
    };
  }, []);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [justMoved, setJustMoved] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ id: string; from: string[] } | null>(null);
  const [drag, setDrag] = useState<DragView | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [skeletonCount, setSkeletonCount] = useState<number | null>(null);
  const thRefs = useRef(new Map<string, HTMLTableCellElement>());
  const gripRefs = useRef(new Map<string, HTMLButtonElement>());
  const dragRef = useRef<Drag | null>(null);
  const flipRef = useRef<Map<string, number> | null>(null);
  const refocusRef = useRef<string | null>(null);
  const toastSeq = useRef(0);

  const closeToast = useCallback(() => setToast(null), []);

  // The visible width of the rows box (--dt-view): full-width rows (details, notes) and the
  // empty / no results message stay in view when the table scrolls sideways.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const set = () => box.style.setProperty("--dt-view", `${box.clientWidth}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(box);
    if (tableRef.current) watch.observe(tableRef.current);
    return () => watch.disconnect();
  }, []);

  // Loading: count the skeleton rows that fill the top half of the body (again when the size changes).
  const loadingRows = rows === null;
  useLayoutEffect(() => {
    if (!loadingRows) return;
    const box = scrollRef.current;
    const table = tableRef.current;
    if (!box || !table) return;
    const count = () => {
      const row = table.querySelector<HTMLElement>("tbody tr[data-skel]");
      if (row) setSkeletonCount(halfRows(box.clientHeight - (table.tHead?.offsetHeight ?? 0), row.offsetHeight));
    };
    count();
    const watch = new ResizeObserver(count);
    watch.observe(box);
    return () => watch.disconnect();
  }, [loadingRows]);
  const name = (id: string) => byId.get(id)?.label ?? id;

  // ---------- moving columns (shared by drag, keyboard and Undo) ----------

  /** Remember where every header is, so the move can slide (150 ms). */
  const rememberPositions = () => {
    const map = new Map<string, number>();
    thRefs.current.forEach((th, id) => map.set(id, th.getBoundingClientRect().left));
    flipRef.current = map;
  };

  useLayoutEffect(() => {
    if (refocusRef.current) {
      gripRefs.current.get(refocusRef.current)?.focus();
      refocusRef.current = null;
    }
    const before = flipRef.current;
    flipRef.current = null;
    const table = tableRef.current;
    if (!before || !table || reduceMotion()) return;
    const moved: HTMLElement[] = [];
    before.forEach((left, id) => {
      const th = thRefs.current.get(id);
      if (!th) return;
      const dx = left - th.getBoundingClientRect().left;
      if (Math.abs(dx) < 1) return;
      table.querySelectorAll<HTMLElement>(`[data-col="${CSS.escape(id)}"]`).forEach((el) => {
        el.style.transition = "none";
        el.style.transform = `translateX(${dx}px)`;
        moved.push(el);
      });
    });
    if (!moved.length) return;
    const frame = requestAnimationFrame(() =>
      moved.forEach((el) => {
        el.style.transition = "transform 150ms ease-out";
        el.style.transform = "";
      })
    );
    const done = setTimeout(() => moved.forEach((el) => (el.style.transition = "")), 220);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [order]);

  useEffect(() => {
    if (!justMoved) return;
    const t = setTimeout(() => setJustMoved(null), 2000);
    return () => clearTimeout(t);
  }, [justMoved]);

  /** After a finished move: highlight 2 s + "Saved for you. Undo". */
  const finishMove = (id: string, next: string[], before: string[], saved: Promise<boolean>) => {
    const vis = next.filter((v) => !hidden.includes(v));
    const index = vis.indexOf(id);
    const where = index === 0 ? <>before <b>{name(vis[1])}</b></> : <>after <b>{name(vis[index - 1])}</b></>;
    const toastId = ++toastSeq.current;
    setJustMoved(id);
    setToast({
      id: toastId,
      text: <>Moved <b>{name(id)}</b> {where}. Saved for you.</>,
      undo: () => {
        rememberPositions();
        void update({ order: before });
        setAnnouncement(`Move undone. ${name(id)} column back to position ${before.filter((v) => !hidden.includes(v)).indexOf(id) + 1}.`);
      },
    });
    void saved.then((ok) => {
      if (ok) return;
      setToast((t) =>
        t?.id === toastId ? { ...t, text: <>Moved <b>{name(id)}</b> {where}. Could not save it: it stays for this visit only.</> } : t
      );
    });
  };

  // ---------- drag with the mouse / pen / finger ----------

  const insertAt = (d: { id: string; geo: DragGeo[] }, x: number) =>
    d.geo.filter((g) => g.id !== d.id && g.mid < x).length;

  const onHeaderPointerDown = (id: string) => (event: PointerEvent<HTMLTableCellElement>) => {
    if (event.button !== 0 || picked) return;
    const target = event.target as HTMLElement;
    if (target.closest("a, input, button:not([data-grip])")) return;
    const card = cardRef.current?.getBoundingClientRect();
    const th = thRefs.current.get(id)?.getBoundingClientRect();
    if (!card || !th) return;
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      active: false,
      grabDX: event.clientX - th.left,
      geo: [],
      width: th.width,
      // The drop line runs from the header to the bottom of the visible rows.
      height: (scrollRef.current?.offsetTop ?? 0) + (scrollRef.current?.clientHeight ?? 0),
    };
  };

  useEffect(() => {
    const cancel = () => {
      dragRef.current = null;
      setDrag(null);
      document.body.style.removeProperty("user-select");
      document.body.style.removeProperty("cursor");
    };
    const onMove = (event: globalThis.PointerEvent) => {
      const d = dragRef.current;
      if (!d || event.pointerId !== d.pointerId) return;
      const card = cardRef.current?.getBoundingClientRect();
      if (!card) return;
      if (!d.active) {
        if (Math.abs(event.clientX - d.startX) < 4) return;
        d.active = true;
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
      }
      event.preventDefault();
      const x = event.clientX - card.left;
      // Near the left / right edge of a wide table: scroll sideways.
      const box = scrollRef.current;
      if (box && box.scrollWidth > box.clientWidth) {
        if (x < 40) box.scrollLeft -= 16;
        else if (x > card.width - 40) box.scrollLeft += 16;
      }
      d.geo = visible.map((id) => {
        const r = thRefs.current.get(id)!.getBoundingClientRect();
        return { id, left: r.left - card.left, right: r.right - card.left, mid: r.left - card.left + r.width / 2 };
      });
      setDrag({ id: d.id, x, insert: insertAt(d, x), geo: d.geo, grabDX: d.grabDX, width: d.width, height: d.height });
    };
    const onUp = (event: globalThis.PointerEvent) => {
      const d = dragRef.current;
      if (!d || event.pointerId !== d.pointerId) return;
      const card = cardRef.current?.getBoundingClientRect();
      if (d.active && card) {
        const next = moveTo(order, visible, d.id, insertAt(d, event.clientX - card.left));
        if (!sameOrder(next, order)) {
          const before = order;
          rememberPositions();
          finishMove(d.id, next, before, update({ order: next }));
        }
      }
      cancel();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && dragRef.current?.active) {
        event.preventDefault();
        cancel();
        setAnnouncement("Move cancelled.");
      }
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", onKey);
    };
  });

  // ---------- keyboard: Space pick up, ← → Home End move, Space drop, Esc cancel ----------

  const onGripKey = (id: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const n = visible.length;
    const pos = visible.indexOf(id) + 1;
    const key = event.key;
    if (!picked) {
      if (key === " " || key === "Enter") {
        event.preventDefault();
        setPicked({ id, from: order });
        setAnnouncement(
          `${name(id)} column, picked up. Position ${pos} of ${n}. Press left or right arrow to move, space to drop, escape to cancel.`
        );
      }
      return;
    }
    if (picked.id !== id) return;
    const target =
      key === "ArrowLeft" ? pos - 2 : key === "ArrowRight" ? pos : key === "Home" ? 0 : key === "End" ? n - 1 : null;
    if (target !== null) {
      event.preventDefault();
      if (target < 0 || target >= n || target === pos - 1) return;
      const next = moveTo(order, visible, id, target);
      const nextVisible = next.filter((v) => !hidden.includes(v));
      const at = nextVisible.indexOf(id);
      rememberPositions();
      refocusRef.current = id;
      void update({ order: next });
      setAnnouncement(
        `${name(id)} column. Moved to position ${at + 1} of ${n}, ${at === 0 ? `before ${name(nextVisible[1])}` : `after ${name(nextVisible[at - 1])}`}.`
      );
    } else if (key === " " || key === "Enter") {
      event.preventDefault();
      setPicked(null);
      setAnnouncement(`${name(id)} column dropped. Position ${pos} of ${n}.`);
      if (!sameOrder(order, picked.from)) finishMove(id, order, picked.from, update({ order }));
    } else if (key === "Escape") {
      event.preventDefault();
      const back = picked.from.filter((v) => !hidden.includes(v)).indexOf(id) + 1;
      rememberPositions();
      refocusRef.current = id;
      void update({ order: picked.from });
      setPicked(null);
      setAnnouncement(`Move cancelled. ${name(id)} column back to position ${back} of ${n}.`);
    } else if (key === "Tab") {
      setPicked(null);
    }
  };

  // ---------- rendering ----------

  const rowH = compact ? rowHeight.compact : rowHeight.comfortable;
  const cardStyle = {
    // Design sizes follow the app scale (lib/px.ts).
    "--dt-row": sp(rowH),
    "--dt-head": sp(compact ? 32 : 36),
    // Owner: text never touches the row's edges. A cell's height includes this padding, so
    // one-line rows keep their height; a taller cell (two stacked badges) grows the row a bit.
    "--dt-cell-py": sp(4),
  } as CSSProperties;

  const cellState = (id: string, head: boolean) =>
    cn(
      drag?.id === id &&
        "bg-[image:repeating-linear-gradient(135deg,transparent_0_calc(var(--aw-px)*6),color-mix(in_oklab,var(--foreground)_5%,transparent)_calc(var(--aw-px)*6)_calc(var(--aw-px)*7))] *:opacity-30",
      drag?.id === id && head && "outline outline-1 -outline-offset-1 outline-primary",
      picked?.id === id &&
        (head
          ? "text-foreground [--aw-sticky-head-bg:color-mix(in_oklab,var(--primary)_14%,var(--card))] before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-primary"
          : "bg-primary/5"),
      picked?.id === id && "border-x border-x-primary",
      justMoved === id &&
        !picked &&
        (head
          ? "text-foreground [--aw-sticky-head-bg:color-mix(in_oklab,var(--primary)_10%,var(--card))] before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-primary"
          : "bg-primary/8")
    );

  // Never squeeze a column: below this width the table scrolls sideways (fixed px widths,
  // a minimum for the flexible and % columns, the pinned ▸ and ⋯).
  const minTableWidth = visibleCols.reduce((sum, c) => {
    const px = c.width?.endsWith("px") ? Number.parseFloat(c.width) : NaN;
    return sum + (Number.isFinite(px) ? px : (c.minWidth ?? (c.width ? 120 : 240)));
  }, 0) + (renderDetails || subRows || rowToggle ? 40 : 0) + (selection ? 40 : 0) + (renderRowActions ? 48 : 0);
  // The pinned ▸ column: rows open to a details panel and / or their child rows.
  const expandable = Boolean(renderDetails || subRows || rowToggle);
  const colSpan = visible.length + (expandable ? 1 : 0) + (selection ? 1 : 0) + (renderRowActions ? 1 : 0);
  // Selection: the header box covers the rows on this page.
  const pageKeys = rows?.map(rowKey) ?? [];
  const pagePicked = selection ? pageKeys.filter((k) => selection.selected.has(k)).length : 0;
  const pickRows = (keys: string[], on: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const k of keys) {
      if (on) next.add(k);
      else next.delete(k);
    }
    selection.onChange(next);
  };
  const checkCell = (children: ReactNode) => (
    // The whole cell is the click target; the click never reaches the row (no open).
    <label onClick={(e) => e.stopPropagation()} className="grid h-full w-full cursor-pointer place-items-center">
      {children}
    </label>
  );
  /** Opening a row closes the one that was open. */
  const toggle = (key: string) => setOpenKey(openKey === key ? null : key);
  const PIN_TH = "h-(--dt-head) bg-(--aw-sticky-head-bg) p-0 text-center shadow-[inset_0_-1px_0_var(--border)]";
  const lockHead = (
    <TableTip label="Pinned: cannot move" side="bottom">
      <span className="inline-grid place-items-center text-muted-foreground/60" aria-hidden>
        <IconLock className="size-3" />
      </span>
    </TableTip>
  );
  const others = drag ? drag.geo.filter((g) => g.id !== drag.id) : [];
  const lineX = drag
    ? drag.insert === 0
      ? (others[0]?.left ?? 0)
      : (others[drag.insert - 1]?.right ?? 0)
    : 0;

  return (
    <div className={cn("min-h-0 flex-1 flex-col max-md:hidden md:flex", className)}>
      {/* Toolbar */}
      <div className="mb-2.5 flex min-h-[calc(var(--aw-px)*34)] flex-wrap items-center gap-1.5">
        {filters}
        <div className="ml-auto flex items-center gap-1.5">
          {selection && selection.selected.size > 0 && (
            <span role="status" className="mr-1 inline-flex items-center gap-2 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] whitespace-nowrap">
              <b className="font-semibold tabular-nums">{selection.selected.size} selected</b>
              <button type="button" onClick={() => selection.onChange(new Set())} className="rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                Clear
              </button>
            </span>
          )}
          {ready && custom && (
            <span className="mr-1 inline-flex items-center gap-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">
              <i className="size-1.5 rounded-full bg-primary" aria-hidden />
              Custom column order
            </span>
          )}
          <Tip label={compact ? "Comfortable rows" : "Compact rows"}>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={compact ? "Show comfortable rows" : "Show compact rows"}
              onClick={() => void update({ density: compact ? "comfortable" : "compact" })}
            >
              {compact ? <IconCompact /> : <IconComfortable />}
            </Button>
          </Tip>
          <ColumnsMenu
            columns={columns}
            pinned={[...(selection ? ["Select"] : []), ...(expandable ? ["Details arrow"] : []), ...(renderRowActions ? ["Row actions"] : [])]}
            order={order}
            hidden={hidden}
            defaultOrder={defaultOrder}
            onOrder={(next) => void update({ order: next })}
            onHidden={(next) => void update({ hidden: next })}
            onReset={reset}
          />
          {actions}
          {onReload && <ReloadButton action={onReload} disabled={rows === null} />}
        </div>
      </div>

      {picked && (
        <div className="mb-2.5 flex flex-wrap items-center gap-3.5 rounded-(--radius) bg-muted px-3 py-1.5 text-xs text-muted-foreground" aria-hidden>
          <IconKeyboard className="size-3.5" />
          <span className="inline-flex items-center gap-1"><Kbd>Space</Kbd> pick up</span>
          <span className="inline-flex items-center gap-1"><Kbd>←</Kbd><Kbd>→</Kbd> move</span>
          <span className="inline-flex items-center gap-1"><Kbd>Space</Kbd> drop</span>
          <span className="inline-flex items-center gap-1"><Kbd>Esc</Kbd> cancel</span>
        </div>
      )}

      {/*
        Card: fills the rest of the page height (FillPage). Only the rows scroll,
        inside it, under the sticky header; the pager stays at the bottom.
      */}
      <div
        ref={cardRef}
        data-density={density}
        style={cardStyle}
        // Until this browser's saved order is read, the table is laid out but not shown (no column jump).
        // The script below shows it at once when nothing is saved (it may run before React does).
        data-dt-wait={ready ? undefined : ""}
        suppressHydrationWarning
        aria-busy={slow || undefined}
        className={cn(
          "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[calc(var(--radius)*1.2)] border bg-card",
          slow && "[&_tbody]:pointer-events-none [&_tbody]:opacity-55 [&_tbody]:transition-opacity [&_[data-dt-message]]:opacity-55",
          "data-dt-wait:[&_table]:invisible data-dt-wait:[&_[data-dt-message]]:invisible",
          "[--aw-sticky-head-bg:color-mix(in_oklab,var(--muted)_70%,var(--card))] [--dt-sep:color-mix(in_oklab,var(--border)_85%,transparent)]"
        )}
      >
        {slow && (
          <span aria-hidden className={BUSY_BAR}>
            <i className="aw-dt-busy-bar block h-full w-2/5 rounded-full bg-primary" />
          </span>
        )}
        {!ready && (
          // A loader (loading.tsx) is never hydrated while the page loads, so React can't read the
          // saved settings there: this runs in the HTML. Nothing saved (order, hidden columns, density) =
          // the default layout is right, show it now.
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{var c=document.currentScript.parentElement,v=localStorage.getItem(${JSON.stringify(`aw-table:${tableId}`)}),s=v?JSON.parse(v):{};if(!(s.order&&s.order.length)&&!s.hidden&&!s.density)c.removeAttribute("data-dt-wait")}catch(e){}})()`,
            }}
          />
        )}
        {/* Loading: the skeleton rows fill the top half (see halfRows); no scroll. Otherwise rows scroll, and sideways below minTableWidth. */}
        {/* Sideways scroll made obvious (owner): a thin bar that is always there, and the pinned ⋯
            column stays at the right (fill.css). No edge shade (owner): only the 1px column lines. */}
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={scrollRef} data-dt-scroll className={cn("-mb-px flex min-h-0 flex-1 flex-col overscroll-contain [--aw-sticky-top:0px]", rows === null && !message ? "overflow-hidden" : "overflow-auto")}>
        <table
          ref={tableRef}
          aria-busy={rows === null || undefined}
          className={cn(
            "w-full table-fixed border-separate border-spacing-0 text-left text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]",
            // 1px column separators, header and body.
            "[&_tr>*+*]:border-l [&_tr>*+*]:border-l-(--dt-sep)",
            // With rows, the table is at least as tall as the card: the filler row
            // below the last row carries the column lines down to the pager.
            !message && "h-full"
          )}
          style={{ minWidth: sp(minTableWidth) }}
        >
          <caption className="sr-only">{label}</caption>
          <colgroup>
            {selection && <col style={{ width: sp(40) }} />}
            {expandable && <col style={{ width: sp(40) }} />}
            {visibleCols.map((c) => (
              <col key={c.id} style={c.width ? { width: spCss(c.width) } : undefined} />
            ))}
            {renderRowActions && <col style={{ width: sp(48) }} />}
          </colgroup>
          <thead>
            <tr>
              {selection && (
                <th scope="col" data-pin className={cn(PIN_TH, "w-10")}>
                  {checkCell(
                    <CheckBox
                      label={pagePicked === pageKeys.length && pageKeys.length > 0 ? "Unselect all rows on this page" : "Select all rows on this page"}
                      checked={pageKeys.length > 0 && pagePicked === pageKeys.length}
                      mixed={pagePicked > 0 && pagePicked < pageKeys.length}
                      disabled={!rows || rows.length === 0}
                      onChange={(on) => pickRows(pageKeys, on)}
                    />
                  )}
                </th>
              )}
              {expandable && (
                <th scope="col" className={cn(PIN_TH, "w-10")}>
                  <span className="sr-only">Details</span>
                  {lockHead}
                </th>
              )}
              {visibleCols.map((c, i) => (
                <th
                  key={c.id}
                  ref={(el) => {
                    if (el) thRefs.current.set(c.id, el);
                    else thRefs.current.delete(c.id);
                  }}
                  scope="col"
                  data-col={c.id}
                  aria-sort={c.sort}
                  onPointerDown={onHeaderPointerDown(c.id)}
                  onPointerDownCapture={() => window.getSelection()?.removeAllRanges()}
                  onDragStart={(e) => e.preventDefault()}
                  className={cn(
                    "group/th relative h-(--dt-head) touch-pan-y bg-(--aw-sticky-head-bg) pr-2.5 pl-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium whitespace-nowrap text-muted-foreground shadow-[inset_0_-1px_0_var(--border)] select-none",
                    "hover:text-foreground hover:[--aw-sticky-head-bg:var(--muted)]",
                    c.sort && "font-semibold text-foreground",
                    cellState(c.id, true)
                  )}
                >
                  <HeadTip label={c.label} hidden={Boolean(drag) || picked?.id === c.id} measure={() => thRefs.current.get(c.id)?.querySelector<HTMLElement>("[data-head-label]")}>
                  <span className="flex min-w-0 items-center gap-1">
                    <button
                      ref={(el) => {
                        if (el) gripRefs.current.set(c.id, el);
                        else gripRefs.current.delete(c.id);
                      }}
                      type="button"
                      data-grip
                      aria-roledescription="sortable column"
                      aria-label={`Move column ${c.label}. Position ${i + 1} of ${visible.length}.`}
                      aria-pressed={picked?.id === c.id}
                      onKeyDown={onGripKey(c.id)}
                      onBlur={() => {
                        // Moving re-orders the DOM and may blur the grip: only a real Tab-away drops.
                        if (picked?.id === c.id && !refocusRef.current) setTimeout(() => {
                          if (document.activeElement !== gripRefs.current.get(c.id)) setPicked(null);
                        }, 0);
                      }}
                      className={cn(
                        "grid h-[calc(var(--aw-px)*22)] w-4 shrink-0 cursor-grab touch-none place-items-center rounded-[calc(var(--aw-px)*5)] text-muted-foreground opacity-35 outline-none transition-[opacity,background-color] duration-100",
                        "group-hover/th:opacity-80 hover:bg-foreground/10 hover:text-foreground hover:opacity-100 pointer-coarse:opacity-70",
                        "focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        (picked?.id === c.id || drag?.id === c.id) && "text-primary opacity-100"
                      )}
                    >
                      <GripDots />
                    </button>
                    {c.sortable && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(c.id)}
                        aria-label={`Sort by ${c.label}${c.sort ? (c.sort === "ascending" ? ", now A to Z" : ", now Z to A") : ""}`}
                        className="group/sort flex min-w-0 items-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span data-head-label className="truncate">{c.label}</span>
                        <SortChevron sort={c.sort} />
                      </button>
                    ) : (
                      <>
                        <span data-head-label className="truncate">{c.label}</span>
                        {c.sort && <SortChevron sort={c.sort} />}
                      </>
                    )}
                  </span>
                  </HeadTip>
                </th>
              ))}
              {renderRowActions && (
                <th scope="col" data-pin-end className={cn(PIN_TH, "w-12")}>
                  <span className="sr-only">Actions</span>
                  {lockHead}
                </th>
              )}
            </tr>
          </thead>
          {!message && (
            <tbody>
              {rows === null
                ? Array.from({ length: skeletonCount ?? SKELETON_MAX_ROWS }, (_, i) => (
                    // The loader's script may hide rows past the half (hidden): no hydration warning for that.
                    <tr key={i} data-skel suppressHydrationWarning>
                      {selection && (
                        <td className="h-(--dt-row) border-b border-b-border/60 p-0 text-center">
                          <Bone w={14} h={14} r={4} className="mx-auto" />
                        </td>
                      )}
                      {expandable && (
                        <td className="h-(--dt-row) border-b border-b-border/60 p-0 text-center">
                          <Bone w={14} h={14} className="mx-auto" />
                        </td>
                      )}
                      {visibleCols.map((c) => (
                        <td key={c.id} data-col={c.id} className="h-(--dt-row) overflow-hidden border-b border-b-border/60 px-3 py-(--dt-cell-py) align-middle">
                          {c.skeleton?.(i, ctx) ?? <Bone w={`${55 + ((i * 17) % 35)}%`} />}
                        </td>
                      ))}
                      {renderRowActions && (
                        <td data-pin-end className="h-(--dt-row) border-b border-b-border/60 p-0 text-center">
                          <Bone w={16} h={4} r={2} className="mx-auto" />
                        </td>
                      )}
                    </tr>
                  ))
                : rows.map((row) => {
                    const key = rowKey(row);
                    const isOpen = rowToggle ? rowToggle.open(row) : openKey === key;
                    // A page-run tree opens many rows: no grey band for them.
                    const openBand = isOpen && !rowToggle;
                    const arrowLabel = rowToggle?.label?.(row, isOpen) ?? (isOpen ? "Hide details" : "Show details");
                    const checked = selection?.selected.has(key) ?? false;
                    const detailsId = `dt-${tableId}-${key}`;
                    return (
                      <Fragment key={key}>
                        <tr
                          id={`e-${key}`}
                          onClick={
                            (rowClickOpens && expandable) || onRowClick
                              ? (event) => {
                                  const t = event.target as HTMLElement;
                                  // Buttons, links, menus and text selection keep their own job.
                                  if (t.closest("button, a, input, [role=menu], [role=menuitem]") || window.getSelection()?.toString()) return;
                                  if (onRowClick) onRowClick(row);
                                  else toggle(key);
                                }
                              : undefined
                          }
                          data-open={openBand || rowSelected?.(row) || undefined}
                          data-tint={rowTint?.(row) || undefined}
                          data-checked={checked || undefined}
                          className={cn(
                            "group/row",
                            ((rowClickOpens && expandable) || onRowClick) && "cursor-pointer",
                            openBand || rowSelected?.(row) ? "[&>td]:bg-muted/55" : checked ? "[&>td]:bg-primary-soft" : "hover:[&>td]:bg-muted/40",
                            !rowSelected?.(row) && !checked && rowClassName?.(row),
                            rowFaded?.(row) && "[&>td:not([data-pin])>*]:opacity-55",
                            rowTint?.(row) && "[&>td]:bg-primary-soft [&>td]:transition-colors [&>td]:duration-700"
                          )}
                        >
                          {selection && (
                            <td data-pin className="h-(--dt-row) border-b p-0 text-center align-middle">
                              {checkCell(<CheckBox label={`Select row ${key}`} checked={checked} onChange={(on) => pickRows([key], on)} />)}
                            </td>
                          )}
                          {expandable && (
                            <td data-pin className="h-(--dt-row) border-b p-0 text-center align-middle">
                              {rowToggle && !rowToggle.canOpen(row) ? null : (
                              <TableTip label={arrowLabel}>
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  aria-controls={isOpen && !rowToggle ? detailsId : undefined}
                                  aria-label={arrowLabel}
                                  onClick={() => (rowToggle ? rowToggle.onToggle(row) : toggle(key))}
                                  className={cn(
                                    "inline-grid size-6 place-items-center rounded-[calc(var(--radius-control)*0.8)] text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11",
                                    isOpen && "bg-muted text-foreground"
                                  )}
                                >
                                  <IconChevronRight className={cn("size-3.5 transition-transform motion-reduce:transition-none", isOpen && "rotate-90")} />
                                </button>
                              </TableTip>
                              )}
                            </td>
                          )}
                          {visibleCols.map((c) => (
                            <td
                              key={c.id}
                              data-col={c.id}
                              className={cn("h-(--dt-row) max-w-0 overflow-hidden border-b px-3 py-(--dt-cell-py) align-middle", cellState(c.id, false))}
                            >
                              {c.cell(row, ctx)}
                            </td>
                          ))}
                          {renderRowActions && (
                            <td data-pin data-pin-end className="h-(--dt-row) border-b p-0 text-center align-middle">
                              {renderRowActions(row)}
                            </td>
                          )}
                        </tr>
                        {isOpen && subRows && (
                          <>
                            {subRows.before?.(row) && (
                              <tr>
                                <td colSpan={colSpan} className="border-b p-0">
                                  <div className={VIEW}>{subRows.before(row)}</div>
                                </td>
                              </tr>
                            )}
                            {subRows.rows(row).map((sub) => {
                              const subKey = subRows.key(sub);
                              return (
                                <tr
                                  key={subKey}
                                  id={`s-${subKey}`}
                                  data-sub-of={key}
                                  data-tint={rowTint?.(sub) || undefined}
                                  className={cn(
                                    "[&>td]:bg-muted/45",
                                    rowFaded?.(sub) && "[&>td:not([data-pin])>*]:opacity-55",
                                    rowTint?.(sub) && "[&>td]:bg-primary-soft"
                                  )}
                                >
                                  {selection && <td data-pin className="h-(--dt-row) border-b p-0" />}
                                  {expandable && <td data-pin className="h-(--dt-row) border-b p-0" />}
                                  {visibleCols.map((c) => (
                                    <td key={c.id} data-col={c.id} className={cn("h-(--dt-row) max-w-0 overflow-hidden border-b px-3 py-(--dt-cell-py) align-middle", cellState(c.id, false))}>
                                      {c.cell(sub, ctx)}
                                    </td>
                                  ))}
                                  {renderRowActions && (
                                    <td data-pin data-pin-end className="h-(--dt-row) border-b p-0 text-center align-middle">
                                      {renderRowActions(sub)}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                            {subRows.after?.(row) && (
                              <tr>
                                <td colSpan={colSpan} className="border-b bg-muted/45 p-0">
                                  <div className={VIEW}>{subRows.after(row)}</div>
                                </td>
                              </tr>
                            )}
                          </>
                        )}
                        {isOpen && renderDetails && (
                          <tr id={detailsId}>
                            <td colSpan={colSpan} className="border-b bg-muted/55 p-0">
                              <div className={VIEW}>{renderDetails(row)}</div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
              {/* Filler: takes the free space under the last row, so the column lines reach the pager. */}
              {/* height 100%: the table gives its free space to this row only, never to an opened details row. */}
              <tr aria-hidden style={{ height: "100%" }}>
                {selection && <td className="p-0" />}
                {expandable && <td className="p-0" />}
                {visibleCols.map((c) => (
                  <td key={c.id} data-col={c.id} className={cn("p-0", cellState(c.id, false))} />
                ))}
                {renderRowActions && <td data-pin-end className="p-0" />}
              </tr>
            </tbody>
          )}
        </table>
        {/* Empty / no results / error: centered in the VISIBLE part, whatever the sideways scroll (VIEW). */}
        {message && <div data-dt-message className={cn("flex flex-1 items-center justify-center", VIEW)}>{message}</div>}
        </div>
        </div>
        {footer}
        {!ready && rows === null && !message && (
          // Server HTML only (like the script above): the loader (loading.tsx) is never hydrated, so count
          // the half-height rows here. In the browser the layout effect does it.
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{var c=document.currentScript.parentElement,s=c.querySelector("[data-dt-scroll]"),t=s.querySelector("table"),r=t.querySelectorAll("tbody tr[data-skel]");if(!r.length)return;var n=Math.max(1,Math.round((s.clientHeight-(t.tHead?t.tHead.offsetHeight:0))/2/Math.max(1,r[0].offsetHeight)));for(var i=n;i<r.length;i++)r[i].hidden=true}catch(e){}})()`,
            }}
          />
        )}

        {/* Drag: drop line + tip + the lifted ghost of the column. */}
        {drag && (
          <>
            <span aria-hidden className="pointer-events-none absolute top-0 z-20 w-0.5 rounded-[1px] bg-primary" style={{ left: lineX - 1, height: drag.height }}>
              <i className="absolute -top-px -left-[calc(var(--aw-px)*3)] size-2 rounded-full bg-primary shadow-[0_0_0_calc(var(--aw-px)*2)_var(--card)]" />
              <i className="absolute -bottom-px -left-[calc(var(--aw-px)*3)] size-2 rounded-full bg-primary shadow-[0_0_0_calc(var(--aw-px)*2)_var(--card)]" />
            </span>
            {others.length > 0 && (
              <span
                aria-hidden
                className="pointer-events-none absolute top-[calc(var(--dt-head)+calc(var(--aw-px)*6))] z-40 inline-flex h-[calc(var(--aw-px)*22)] items-center gap-1 rounded-md bg-foreground px-2 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] whitespace-nowrap text-background shadow-lg"
                style={{ left: lineX + 10 }}
              >
                Drop here · {drag.insert === 0 ? "before" : "after"} <b className="font-semibold">{name(drag.insert === 0 ? others[0].id : others[drag.insert - 1].id)}</b>
              </span>
            )}
            {/* The ghost: only the header cell being moved, lifted (no rows). No tilt with Reduce motion. */}
            <div
              aria-hidden
              className="pointer-events-none absolute top-1.5 z-30 flex h-(--dt-head) -rotate-2 cursor-grabbing items-center gap-1 overflow-hidden rounded-[calc(var(--radius)*0.9)] border border-primary bg-(--aw-sticky-head-bg) pr-2.5 pl-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-semibold whitespace-nowrap text-foreground shadow-[0_calc(var(--aw-px)*14)_calc(var(--aw-px)*28)_calc(var(--aw-px)*-10)_rgb(0_0_0/0.45),0_0_0_calc(var(--aw-px)*4)_var(--ring)] motion-reduce:rotate-0 [:root[data-reduce-motion=true]_&]:rotate-0"
              style={{ left: drag.x - drag.grabDX, width: drag.width }}
            >
              <span className="grid h-[calc(var(--aw-px)*22)] w-4 shrink-0 place-items-center text-primary">
                <GripDots />
              </span>
              <span className="truncate">{name(drag.id)}</span>
            </div>
          </>
        )}
      </div>

      <div aria-live="polite" aria-atomic className="sr-only">
        {announcement}
      </div>
      <TableToast toast={toast} onClose={closeToast} />
    </div>
  );
}

/**
 * The sort mark (owner): both chevrons, up over down, about 10px each, the same
 * Iconsax Arrow…2 Bulk chevron as the sidebar. A→Z = the up one in full colour,
 * Z→A = the down one; the other one and an unsorted column stay muted. Hovering
 * an unsorted header makes both a little brighter.
 */
function SortChevron({ sort }: { sort?: "ascending" | "descending" }) {
  const muted = cn("opacity-30", !sort && "group-hover/th:opacity-60 group-focus-visible/sort:opacity-60");
  return (
    <span aria-hidden className="inline-flex shrink-0 flex-col items-center leading-none [&>svg]:-my-[calc(var(--aw-px)*3)]">
      <IconUp className={cn("size-3", sort === "ascending" ? "text-foreground" : muted)} />
      <IconDown className={cn("size-3", sort === "descending" ? "text-foreground" : muted)} />
    </span>
  );
}
