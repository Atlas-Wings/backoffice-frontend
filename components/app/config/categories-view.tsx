"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, GripDots, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableTip } from "@/components/app/data-table/table-tip";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { IconChevronRight } from "@/components/app/icons";
import { PageHeader } from "@/components/app/page-ui";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { useCan } from "@/components/app/permissions";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { actionLogUrl, activePath, categoryMovePath, type Category } from "@/lib/config";
import { formName, useBookingForms, type BookingFormItem } from "@/lib/booking-forms";
import { cn } from "@/lib/utils";
import { CategorySheet } from "./category-sheet";
import { countInside, effectiveForm, flatten, isVisible, kidsOf, locate, searchText, subtreeIds, type TreeRow } from "./category-tree";
import {
  bones2,
  ConfigFilterBar,
  ConfigPhone,
  count,
  IconAdd,
  IconCategory,
  IconCloudCross,
  IconEdit,
  IconForm,
  IconHierarchy,
  IconLogB,
  IconSearchStatus,
  MainButton,
  PAGE_SIZE,
  RowMenu,
  SMALL,
  useClientTable,
  useConfigActions,
  type FilterSpec,
  type MenuItem,
} from "./kit";
import { MoveSheet } from "./move-sheet";
import { sp } from "@/lib/px";

const STEP = 22; // indent per level (px)
/** batch-9: does this main category, or anything inside it, really use this form (own key, else the parent's)? */
const usesForm = (c: Category, key: string, inherited: string | null = null): boolean => {
  const eff = c.bookingFormKey || inherited;
  return eff === key || (c.children ?? []).some((k) => usesForm(k, key, eff));
};
/** The filters; the booking forms come from the Forms list (batch-5 §5); a main category matches when it or anything inside it uses the form. */
const filtersOf = (forms: BookingFormItem[]): FilterSpec<Category>[] => [
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (c) => (c.active ? "on" : "off") },
  { id: "form", label: "Booking form", options: forms.map((f) => ({ value: f.key, label: f.name })), value: (c) => c.bookingFormKey ?? "", match: (c, key) => usesForm(c, key) },
];
const SORTS = { order: (c: Category) => c.displayOrder };
const noun: [string, string] = ["main category", "main categories"];
const kidsText = (n: number) => `${n} ${n === 1 ? "sub-category" : "sub-categories"}`;
/** PUT …/move: the item and everything inside it go to the new parent (null = top level), at `index` (left out = last). */
const sendMove = (id: string, parentId: string | null, index: number | undefined) =>
  api(categoryMovePath(id), { method: "PUT", body: { parentId, ...(index === undefined ? {} : { index }) } });

// Closed branches: remembered in this browser (everything is open by default, owner).
const CLOSED_KEY = "aw-categories-closed";
const CLOSED_EVENT = "aw-categories-closed";
const subscribeClosed = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(CLOSED_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CLOSED_EVENT, cb);
  };
};
const readClosed = () => {
  try {
    return window.localStorage.getItem(CLOSED_KEY) ?? "";
  } catch {
    return "";
  }
};
const writeClosed = (ids: string[]) => {
  try {
    window.localStorage.setItem(CLOSED_KEY, JSON.stringify(ids));
  } catch {
    // Private mode: this visit only.
  }
  window.dispatchEvent(new Event(CLOSED_EVENT));
};

/** Where a drop lands: a new parent (null = top level) and the place in its list. */
type Target = { parentId: string | null; index: number; level: number; label: string; into?: string };
type Geo = { row: TreeRow; top: number; bottom: number };
type Drag = { id: string; pointerId: number; startX: number; startY: number; active: boolean; geos: Geo[]; blocked: Set<string>; nameLeft: number; tableLeft: number; tableWidth: number };
type DragView = { id: string; x: number; y: number; line: { y: number; left: number; width: number } | null; target: Target | null; into: string | null; bad: string | null };

/**
 * Categories v2.2 (owner approved): a tree with unlimited levels. Everything is
 * open by default (closed branches are remembered); drag a row by its handle to
 * any place and level (right = deeper, left = up a level, the middle of a row =
 * inside it); ⋯ › Move to… / Move up a level (keyboard and phone). The Active
 * switch is last (popover on OFF). No icons, no add rows (owner), no delete.
 */
export function CategoriesView({ categories, failed, loading, initialForm }: { categories: Category[] | null; failed?: boolean; loading?: boolean; /** batch-9: ?form= from the Forms tab. */ initialForm?: string }) {
  const router = useRouter();
  // Turn on/off is its own key ("categories.delete", shown as "Turn on/off"), like the backend.
  const canToggle = useCan("categories.delete");
  const forms = useBookingForms();
  const FILTERS = useMemo(() => filtersOf(forms), [forms]);
  const actions = useConfigActions("categories");
  const say = actions.say;
  const [sheet, setSheet] = useState<{ open: boolean; category: Category | null; parentId?: string; at?: number; n: number }>({ open: false, category: null, n: 0 });
  /** `at`: the place in the parent's list (the insert line); left out = last. */
  const openSheet = (category: Category | null, parentId?: string, at?: number) => setSheet((s) => ({ open: true, category, parentId, at, n: s.n + 1 }));
  const [moveItem, setMoveItem] = useState<{ item: Category; n: number } | null>(null);
  const roots = useMemo(() => (categories ? [...categories].sort((a, b) => a.displayOrder - b.displayOrder) : null), [categories]);

  const closedRaw = useSyncExternalStore(subscribeClosed, readClosed, () => "");
  const closed = useMemo(() => {
    try {
      return new Set<string>(closedRaw ? (JSON.parse(closedRaw) as string[]) : []);
    } catch {
      return new Set<string>();
    }
  }, [closedRaw]);
  const setOpen = useCallback(
    (id: string, open: boolean) => {
      const next = new Set(closed);
      if (open) next.delete(id);
      else next.add(id);
      writeClosed([...next]);
    },
    [closed]
  );

  // Search, filters and pages work on the main categories; their trees come with them.
  // batch-9: Forms › Categories count links here with ?form=<key>: that filter is picked at first.
  const table = useClientTable({ rows: roots, search: searchText, filters: FILTERS, sorts: SORTS, defaultSort: { key: "order", dir: "asc" }, initialPicked: initialForm ? { form: initialForm } : undefined });
  const q = table.q.trim().toLowerCase();
  const rows = useMemo(() => (table.shown ? flatten(table.shown, closed, Boolean(q)) : null), [table.shown, closed, q]);
  const byId = useMemo(() => new Map((rows ?? []).map((r) => [r.c.id, r])), [rows]);
  const match = (c: Category) => Boolean(q && `${c.name} ${c.description ?? ""}`.toLowerCase().includes(q));
  const canDrag = table.active === 0;
  const allWithKids = useMemo(() => {
    const ids: string[] = [];
    const go = (c: Category) => {
      if (c.children?.length) ids.push(c.id);
      (c.children ?? []).forEach(go);
    };
    (roots ?? []).forEach(go);
    return ids;
  }, [roots]);
  const total = useMemo(() => {
    let n = 0;
    const go = (c: Category) => {
      n += 1;
      (c.children ?? []).forEach(go);
    };
    (roots ?? []).forEach(go);
    return n;
  }, [roots]);

  // ---------- moving (drag, keyboard, Move to…, Move up a level) ----------
  const [confirm, setConfirm] = useState<{ text: string; run: () => Promise<void> } | null>(null);
  const [justMoved, setJustMoved] = useState<string | null>(null);
  /** Send the move; the toast's Undo puts it back where it was. */
  const doMove = async (item: Category, parentId: string | null, index: number | undefined): Promise<void> => {
    if (!roots) return;
    const from = locate(roots, item.id);
    const back = { parentId: from?.parent?.id ?? null, index: Math.max(0, item.displayOrder - 1) };
    await sendMove(item.id, parentId, index);
    const where = parentId ? `into ${locate(roots, parentId)?.c.name ?? "its new place"}` : "to the top level";
    setJustMoved(item.id);
    say(`Moved ${item.name} ${where}.`, () =>
      void sendMove(item.id, back.parentId, back.index).then(
        () => {
          say(`${item.name} is back.`);
          router.refresh();
        },
        (err) => say(errorMessage(err))
      )
    );
    router.refresh();
  };
  /** The booking form after the move, when it changes (it follows the new main category); undefined = no change. */
  const formAfter = (item: Category, parentId: string | null): string | null | undefined => {
    if (!roots) return undefined;
    const from = locate(roots, item.id);
    // batch-9: its own form stays; with none ("Same as main category") it follows the new parent.
    const oldForm = effectiveForm(roots, item.id).key;
    // (V50: a sub with none moved to the top gets "booking".)
    const newForm = item.bookingFormKey ? item.bookingFormKey : parentId ? effectiveForm(roots, parentId).key : from?.parent ? "booking" : oldForm;
    return oldForm !== newForm ? newForm : undefined;
  };
  /** Ask first only when the booking form changes. Every move goes here (drag, keys, menu, "Move to…"). */
  const move = (item: Category, parentId: string | null, index: number | undefined) => {
    if (!roots) return;
    const newForm = formAfter(item, parentId);
    const run = () => doMove(item, parentId, index).catch((err) => say(errorMessage(err)));
    if (newForm !== undefined) {
      const products = item.productCount;
      setConfirm({
        text: `${item.name} will use the ${formName(newForm, forms)}.${products ? ` Its ${count(products)} ${products === 1 ? "product stays" : "products stay"}.` : ""}`,
        run,
      });
    } else void run();
  };
  const moveUp = (c: Category) => {
    if (!roots) return;
    const from = locate(roots, c.id);
    if (!from?.parent) return;
    const grand = locate(roots, from.parent.id)?.parent ?? null;
    // Just after its old parent.
    move(c, grand?.id ?? null, from.parent.displayOrder);
  };

  // Keyboard on the handle: ↑ ↓ inside its list, ← up a level, → into the item above (last).
  const onHandleKey = (r: TreeRow) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!canDrag || !roots) return;
    const sibs = r.parent ? kidsOf(r.parent) : roots;
    const at = sibs.findIndex((s) => s.id === r.c.id);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const to = at + (e.key === "ArrowUp" ? -1 : 1);
      if (to >= 0 && to < sibs.length) void doMove(r.c, r.parent?.id ?? null, to).catch((err) => say(errorMessage(err)));
    } else if (e.key === "ArrowLeft" && r.parent) {
      e.preventDefault();
      moveUp(r.c);
    } else if (e.key === "ArrowRight" && at > 0) {
      e.preventDefault();
      move(r.c, sibs[at - 1].id, undefined);
    }
  };

  // ---------- drag and drop (desktop) ----------
  const drag = useRef<Drag | null>(null);
  const [view, setView] = useState<DragView | null>(null);
  const hoverOpen = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const stopDrag = useCallback(() => {
    drag.current = null;
    setView(null);
    if (hoverOpen.current) clearTimeout(hoverOpen.current.timer);
    hoverOpen.current = null;
  }, []);
  useEffect(() => {
    if (!view) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") stopDrag();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, stopDrag]);

  const onHandleDown = (r: TreeRow) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!canDrag || e.button !== 0 || !rows) return;
    const tableEl = e.currentTarget.closest("table");
    const nameTh = tableEl?.querySelector<HTMLElement>('th[data-col="name"]');
    if (!tableEl || !nameTh) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = tableEl.getBoundingClientRect();
    drag.current = {
      id: r.c.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      blocked: subtreeIds(r.c),
      nameLeft: nameTh.getBoundingClientRect().left,
      tableLeft: t.left,
      tableWidth: t.width,
      geos: rows.flatMap((row) => {
        const tr = document.getElementById(`e-${row.c.id}`);
        if (!tr) return [];
        const b = tr.getBoundingClientRect();
        return [{ row, top: b.top, bottom: b.bottom }];
      }),
    };
  };
  const onHandleMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.active && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    d.active = true;
    const me = d.geos.find((g) => g.row.c.id === d.id);
    if (!me) return;
    const y = e.clientY;
    // Into: the middle half of a row (never itself or one of its own children).
    const over = d.geos.find((g) => y >= g.top && y < g.bottom);
    const quarter = over ? (over.bottom - over.top) / 4 : 0;
    if (over && over.row.c.id !== d.id && y > over.top + quarter && y < over.bottom - quarter) {
      if (d.blocked.has(over.row.c.id)) {
        setView({ id: d.id, x: e.clientX, y, line: null, target: null, into: null, bad: over.row.c.id });
        return;
      }
      const into = over.row.c.id;
      const target: Target = { parentId: into, index: kidsOf(over.row.c).filter((k) => k.id !== d.id).length, level: over.row.depth + 1, label: "Drop into · becomes its child", into };
      // A closed row opens after 600ms of hovering, so you can drop deeper.
      if (closed.has(into) && hoverOpen.current?.id !== into) {
        if (hoverOpen.current) clearTimeout(hoverOpen.current.timer);
        hoverOpen.current = { id: into, timer: setTimeout(() => setOpen(into, true), 600) };
      }
      setView({ id: d.id, x: e.clientX, y, line: null, target, into, bad: null });
      return;
    }
    // Between two rows: the list without the dragged item and what is inside it.
    const list = d.geos.filter((g) => !d.blocked.has(g.row.c.id));
    if (list.length === 0) return;
    const k = list.filter((g) => (g.top + g.bottom) / 2 < y).length;
    const above = list[k - 1]?.row;
    const below = list[k]?.row;
    const maxL = above ? above.depth + 1 : 0;
    const minL = below ? below.depth : 0;
    // Right = one level deeper, left = one level up (22px a step), inside the allowed range.
    const level = Math.min(maxL, Math.max(minL, me.row.depth + Math.round((e.clientX - d.startX) / STEP)));
    let parent: Category | null = null;
    let index = 0;
    let after: Category | null = null;
    if (level > 0) {
      for (let j = k - 1; j >= 0; j--) {
        const r = list[j].row;
        if (r.depth === level - 1) {
          parent = r.c;
          break;
        }
        if (r.depth === level) {
          index += 1;
          after ??= r.c;
        }
      }
    } else {
      for (let j = k - 1; j >= 0; j--) {
        if (list[j].row.depth === 0) {
          index += 1;
          after ??= list[j].row.c;
        }
      }
    }
    const lineY = k === 0 ? list[0].top : list[k - 1].bottom;
    const left = d.nameLeft + 30 + level * STEP;
    const label = `Level ${level + 1} · ${parent ? `inside ${parent.name}` : "main category"}${after ? `, after ${after.name}` : ", first"}`;
    if (hoverOpen.current) clearTimeout(hoverOpen.current.timer);
    hoverOpen.current = null;
    setView({
      id: d.id,
      x: e.clientX,
      y,
      line: { y: lineY, left, width: Math.max(80, d.tableLeft + d.tableWidth - left) },
      target: { parentId: parent?.id ?? null, index, level, label },
      into: null,
      bad: null,
    });
  };
  const onHandleUp = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const v = view;
    stopDrag();
    if (!d?.active || !v?.target || !roots) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const item = locate(roots, d.id);
    if (!item) return;
    const same = (item.parent?.id ?? null) === v.target.parentId && item.c.displayOrder - 1 === v.target.index;
    if (!same) move(item.c, v.target.parentId, v.target.into ? undefined : v.target.index);
  };

  // ---------- the insert line (owner): hover the line between two rows → "+" adds an item there ----------
  const [ins, setIns] = useState<{ y: number; left: number; width: number; parentId: string | null; at: number } | null>(null);
  const insHide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepIns = () => {
    if (insHide.current) clearTimeout(insHide.current);
    insHide.current = null;
  };
  const hideIns = () => {
    keepIns();
    insHide.current = setTimeout(() => setIns(null), 160);
  };
  const onTableMove = (e: PointerEvent<HTMLDivElement>) => {
    if (view || drag.current || e.pointerType !== "mouse" || !rows?.length) return;
    const target = e.target as HTMLElement;
    const tableEl = target.closest("table");
    const nameTh = tableEl?.querySelector<HTMLElement>('th[data-col="name"]');
    if (!tableEl || !nameTh || !target.closest("tbody")) return hideIns();
    const edges = rows.flatMap((r) => {
      const tr = document.getElementById(`e-${r.c.id}`);
      return tr ? [{ r, rect: tr.getBoundingClientRect() }] : [];
    });
    // A thin zone (8px) on each line between two rows, and under the last row.
    let hit: { y: number; below?: TreeRow; above?: TreeRow } | null = null;
    for (let i = 1; i <= edges.length; i++) {
      const y = edges[i - 1].rect.bottom;
      if (Math.abs(e.clientY - y) <= 4) {
        hit = { y, above: edges[i - 1].r, below: edges[i]?.r };
        break;
      }
    }
    if (!hit) return hideIns();
    keepIns();
    // Same parent as the row below (before it); at the end of the list: after the row above.
    const ref = hit.below ?? hit.above!;
    const level = ref.depth;
    const at = hit.below ? hit.below.c.displayOrder - 1 : hit.above!.c.displayOrder;
    const left = nameTh.getBoundingClientRect().left + 22 + level * STEP;
    const t = tableEl.getBoundingClientRect();
    setIns({ y: hit.y, left, width: Math.max(60, t.right - left), parentId: ref.parent?.id ?? null, at });
  };

  /** ON saves at once, OFF asks in the small popover. */
  const activeSwitch = (c: Category, narrow = false) => {
    const inside = countInside(c);
    const products = c.productCount;
    const stay = products ? ` ${inside ? "Their" : "Its"} ${count(products)} ${products === 1 ? "product stays" : "products stay"}.` : "";
    const hidden = c.active && !isVisible(c);
    return (
      <PopoverSwitch
        key={`${c.id}:${c.active}`}
        value={c.active}
        label={`${c.name} on the booking form`}
        lockedReason={canToggle ? null : "You can't turn categories on or off"}
        confirmTitle={`Turn off ${c.name}?`}
        confirmText={`${c.name} is hidden from the booking form${inside ? `, and the ${kidsText(inside)} inside it ${inside === 1 ? "is" : "are"} hidden too` : ""}.${stay} You can turn it on again.`}
        save={(on) => api(activePath("categories", c.id, on), { method: "POST" })}
        onText={`${c.name} is on.`}
        offText={`${c.name} is off.`}
        note={() => (hidden && !narrow ? "Hidden" : null)}
        hint={hidden && narrow ? "Hidden: a category above it is off" : null}
        dim={hidden}
        say={say}
      />
    );
  };

  const nameCell = (r: TreeRow, compact: boolean) => {
    const open = Boolean(q) || !closed.has(r.c.id);
    return (
      <span className="flex min-w-0 items-center">
        <TableTip label={canDrag ? "Drag to move: right = deeper, left = up a level. Keys: ↑ ↓ ← →" : "Clear the search and filters to move"}>
          <button
            type="button"
            aria-label={`Move ${r.c.name}. Up and down arrows move it in its list, left and right change its level.`}
            aria-disabled={!canDrag}
            onPointerDown={onHandleDown(r)}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={stopDrag}
            onKeyDown={onHandleKey(r)}
            className={cn(
              "mr-1.5 grid h-6 w-4 shrink-0 touch-none place-items-center rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
              canDrag ? "cursor-grab hover:text-foreground active:cursor-grabbing" : "cursor-default opacity-40"
            )}
          >
            <GripDots />
          </button>
        </TableTip>
        <span aria-hidden className="shrink-0" style={{ width: r.depth * STEP }} />
        {/* The └ marker: rows inside another one only. */}
        {r.depth > 0 && <span aria-hidden className="mr-1 h-5 w-2.5 shrink-0 -translate-y-1.5 rounded-bl-[calc(var(--aw-px)*5)] border-b border-l border-muted-foreground/45" />}
        {r.hasKids ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Close" : "Open"} ${r.c.name}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(r.c.id, !open);
            }}
            className="mr-1 grid size-5 shrink-0 place-items-center rounded-[calc(var(--aw-px)*5)] text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <IconChevronRight className={cn("size-3.5 transition-transform motion-reduce:transition-none", open && "rotate-90")} />
          </button>
        ) : (
          <span aria-hidden className="mr-1 w-5 shrink-0" />
        )}
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <Truncate text={r.c.name} className={cn(r.depth === 0 ? "font-semibold" : "font-medium")} />
          {!compact && r.c.description && <Truncate text={r.c.description} className={SMALL} />}
        </span>
      </span>
    );
  };

  const columns: DataTableColumn<TreeRow>[] = [
    { id: "name", label: "Name", minWidth: 280, cell: (r, { compact }) => nameCell(r, compact), skeleton: bones2(110, 190) },
    {
      id: "subs",
      label: "Sub-categories",
      width: "130px",
      // Owner: off by default; the Columns menu can show it.
      hiddenByDefault: true,
      cell: (r) => {
        const n = r.c.children?.length ?? 0;
        return n ? (
          <span className="inline-flex h-[calc(var(--aw-px)*22)] items-center gap-1 rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted px-1.5 font-semibold tabular-nums" aria-label={kidsText(n)}>
            <IconHierarchy className="size-3.5 text-muted-foreground" />
            {n}
          </span>
        ) : (
          <span className="text-muted-foreground">None</span>
        );
      },
      skeleton: () => <Bone w={36} h={18} r={6} />,
    },
    {
      id: "form",
      label: "Booking form",
      width: "230px",
      // batch-9: the form it really uses; muted + "from main" when it follows its main category.
      cell: (r) => {
        const eff = roots ? effectiveForm(roots, r.c.id) : { key: r.c.bookingFormKey ?? null, inherited: false };
        return (
          <span className={cn("flex min-w-0 items-center gap-1.5", eff.inherited && "text-muted-foreground")}>
            <IconForm className="size-3.5 shrink-0 text-muted-foreground" />
            <Truncate text={formName(eff.key, forms)} />
            {eff.inherited && <span className="shrink-0 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))]">· from main</span>}
          </span>
        );
      },
      skeleton: () => <Bone w={100} h={10} />,
    },
    {
      id: "products",
      label: "Products",
      width: "100px",
      cell: (r) => <span className={cn("tabular-nums", !r.c.productCount && "text-muted-foreground")}>{count(r.c.productCount)}</span>,
      skeleton: () => <Bone w={40} h={10} />,
    },
    { id: "active", label: "Active", width: "92px", cell: (r) => activeSwitch(r.c, true), skeleton: () => <Bone w={36} h={20} r={10} /> },
  ];

  // No Delete, no Deactivate (the switch does it), no add rows (owner): Add inside opens the sheet.
  const menu = (c: Category): MenuItem[] => {
    const inside = Boolean(c.parentId);
    return [
      { label: "Edit", icon: <IconEdit />, onClick: () => openSheet(c) },
      { label: "Add inside", icon: <IconHierarchy />, onClick: () => openSheet(null, c.id) },
      { label: "Move to…", icon: <IconCategory />, onClick: () => setMoveItem((m) => ({ item: c, n: (m?.n ?? 0) + 1 })) },
      { label: "Move up a level", icon: <IconChevronRight className="rotate-180" />, disabled: !inside, reason: inside ? undefined : "It is already a main category.", onClick: () => moveUp(c) },
      { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(c.id)) },
    ];
  };

  const newButton = <MainButton label="New category" onClick={() => openSheet(null)} />;
  const busy = Boolean(loading);
  const message = busy ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load categories"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={() => router.refresh()}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : roots && roots.length === 0 ? (
    <TableMessage icon={<IconCategory />} title="No categories yet" text="Add your first category, like Transport or Circuit." action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No category matches"
      text="Try another search or filter."
      action={
        <Button variant="outline" size="sm" onClick={table.clear}>
          Clear filters
        </Button>
      }
    />
  ) : undefined;

  const anyClosed = allWithKids.some((id) => closed.has(id));
  const expandAll =
    allWithKids.length > 0 ? (
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => writeClosed(anyClosed ? [] : allWithKids)}>
        {anyClosed ? "Expand all" : "Collapse all"}
      </Button>
    ) : undefined;

  // Phone: one card per main category with its whole tree inside (moving = ⋯ › Move to…).
  const phoneTree = (top: Category) => {
    const list = flatten([top], new Set(), true).slice(1);
    return (
      <ul className="flex flex-col">
        {list.length === 0 && <li className="px-3 py-2.5 text-xs text-muted-foreground">No sub-categories yet. Use ⋯ › Add inside.</li>}
        {list.map((r) => (
          <li key={r.c.id} className={cn("flex min-h-[calc(var(--aw-px)*52)] min-w-0 items-center gap-2 border-b py-1.5 pr-1", match(r.c) && "bg-primary-soft")} style={{ paddingLeft: sp(12 + (r.depth - 1) * 16) }}>
            <span aria-hidden className="h-5 w-2.5 shrink-0 -translate-y-1.5 rounded-bl-[calc(var(--aw-px)*5)] border-b border-l border-muted-foreground/45" />
            <span className={cn("flex min-w-0 flex-1 flex-col leading-tight", !isVisible(r.c) && "opacity-55")}>
              <Truncate text={r.c.name} className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-semibold" />
              {r.c.description && <Truncate text={r.c.description} className="text-xs text-muted-foreground" />}
            </span>
            {activeSwitch(r.c)}
            <RowMenu name={r.c.name} items={menu(r.c)} />
          </li>
        ))}
      </ul>
    );
  };

  const dragged = view ? (byId.get(view.id) ?? null) : null;
  const draggedIds = dragged ? subtreeIds(dragged.c) : null;
  return (
    <>
      <PageHeader title="Categories" description="Groups of products, as deep as you need. Drag to reorder or nest." action={newButton} />
      {/* `contents`: no box of its own, it only hears the pointer moving over the table. */}
      <div className="contents" onPointerMove={onTableMove} onPointerLeave={hideIns}>
      <DataTable
        tableId="config-categories-tree"
        label="Categories"
        columns={columns}
        rows={busy ? null : message ? [] : rows}
        rowKey={(r) => r.c.id}
        message={message}
        renderRowActions={(r) => <RowMenu name={r.c.name} items={menu(r.c)} />}
        rowFaded={(r) => !isVisible(r.c) || Boolean(draggedIds?.has(r.c.id))}
        rowTint={(r) => view?.into === r.c.id || view?.bad === r.c.id || match(r.c) || justMoved === r.c.id}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search categories" />}
        onReload="refresh"
        actions={
          view ? (
            <span className="hidden text-xs text-muted-foreground md:inline" role="status">
              Drag right to nest · left to move up · Esc to cancel
            </span>
          ) : (
            expandAll
          )
        }
        footer={
          <Pager
            page={table.page}
            pageSize={PAGE_SIZE}
            total={failed ? 0 : table.total}
            noun={noun}
            href={(p) => `?page=${p}`}
            onPage={table.setPage}
            loading={busy}
            extra={!failed && total ? <><b className="font-semibold text-foreground tabular-nums">{total}</b> in all</> : undefined}
          />
        }
      />
      </div>
      {ins &&
        !view &&
        createPortal(
          <>
            <span aria-hidden className="pointer-events-none fixed z-40 h-0.5 rounded-full bg-primary" style={{ top: ins.y - 1, left: ins.left, width: ins.width }} />
            <TableTip label={ins.parentId ? `Add inside ${locate(roots ?? [], ins.parentId)?.c.name ?? ""} here` : "Add a main category here"}>
              <button
                type="button"
                aria-label={ins.parentId ? `Add inside ${locate(roots ?? [], ins.parentId)?.c.name ?? ""} here` : "Add a main category here"}
                onPointerEnter={keepIns}
                onPointerLeave={hideIns}
                onClick={() => {
                  const at = ins;
                  setIns(null);
                  openSheet(null, at.parentId ?? "", at.at);
                }}
                className="fixed z-40 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary text-primary-foreground shadow-md ring-2 ring-background outline-none hover:scale-110 focus-visible:ring-ring [&_svg]:size-3"
                style={{ top: ins.y, left: ins.left }}
              >
                <IconAdd />
              </button>
            </TableTip>
          </>,
          document.body
        )}
      <ConfigPhone
        onReload="refresh"
        table={table}
        filters={FILTERS}
        placeholder="Search categories"
        noun={["main category", "main categories"]}
        loading={busy}
        message={message}
        cards={
          table.all?.map((c) => {
            const n = c.children?.length ?? 0;
            return {
              key: c.id,
              faded: !c.active,
              topText: c.name,
              top: <Truncate text={c.name} />,
              status: activeSwitch(c),
              line: c.description,
              meta: ({ open, toggle }: { open: boolean; toggle: () => void }) => (
                <>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={toggle}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[min(var(--radius-control),calc(var(--aw-px)*8))] border bg-muted px-2 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <IconHierarchy className="size-3.5 text-muted-foreground" />
                    {n ? kidsText(n) : "No sub-categories"}
                    <IconChevronRight className={cn("size-3 text-muted-foreground transition-transform motion-reduce:transition-none", open ? "-rotate-90" : "rotate-90")} />
                  </button>
                  <span className="truncate text-muted-foreground tabular-nums">
                    {c.productCount} {c.productCount === 1 ? "product" : "products"}
                  </span>
                </>
              ),
              menu: <RowMenu name={c.name} items={menu(c)} />,
              details: phoneTree(c),
            };
          }) ?? null
        }
      />

      {/* Drag: the drop line with its level label, the "into" / "can't" tags and the ghost. */}
      {view &&
        createPortal(
          <>
            {view.line && view.target && (
              <>
                <span aria-hidden className="pointer-events-none fixed z-50 h-[calc(var(--aw-px)*3)] rounded-full bg-primary" style={{ top: view.line.y - 1.5, left: view.line.left, width: view.line.width }} />
                <span aria-hidden className="pointer-events-none fixed z-50 size-2.5 rounded-full border-2 border-primary bg-background" style={{ top: view.line.y - 5, left: view.line.left - 5 }} />
                <span
                  className="pointer-events-none fixed z-50 rounded-md bg-foreground px-2 py-0.5 text-[calc(var(--aw-px)*11)] font-medium whitespace-nowrap text-background shadow-lg"
                  style={{ top: view.line.y - 24, left: view.line.left + 8 }}
                >
                  {view.target.label}
                </span>
              </>
            )}
            {(view.into || view.bad) && (
              <span
                className={cn("pointer-events-none fixed z-50 rounded-md px-2 py-0.5 text-[calc(var(--aw-px)*11)] font-medium whitespace-nowrap shadow-lg", view.bad ? "bg-destructive text-white" : "bg-primary text-primary-foreground")}
                style={{ top: view.y + 14, left: view.x + 16 }}
              >
                {view.bad ? "Can't move into its own child" : "Drop into · becomes its child"}
              </span>
            )}
            {dragged && (
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-2 rounded-[calc(var(--radius)*0.9)] border bg-card px-3 py-1.5 text-[calc(var(--aw-px)*12.5)] font-semibold shadow-[0_calc(var(--aw-px)*14)_calc(var(--aw-px)*28)_calc(var(--aw-px)*-10)_rgb(0_0_0/0.45)]",
                  view.bad ? "ring-2 ring-destructive" : "ring-4 ring-ring/40"
                )}
                style={{ top: view.y, left: view.x + 14 }}
              >
                <GripDots />
                {dragged.c.name}
                {countInside(dragged.c) > 0 && <span className="font-normal text-muted-foreground">+ {countInside(dragged.c)} inside</span>}
                <span className="rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 py-px text-[calc(var(--aw-px)*10.5)] font-medium text-muted-foreground">Level {(view.target?.level ?? dragged.depth) + 1}</span>
              </span>
            )}
          </>,
          document.body
        )}

      <CategorySheet
        key={sheet.n}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        category={sheet.category}
        parentId={sheet.parentId}
        at={sheet.at}
        roots={roots ?? []}
        onSaved={(t) => {
          say(t);
          router.refresh();
        }}
      />
      {moveItem && (
        <MoveSheet
          key={moveItem.n}
          open
          onOpenChange={(open) => !open && setMoveItem(null)}
          item={moveItem.item}
          roots={roots ?? []}
          onMove={async (parentId, index) => {
            const item = moveItem.item;
            // The booking form changes: close "Move to…" and ask, like every other move.
            if (formAfter(item, parentId) !== undefined) {
              setMoveItem(null);
              move(item, parentId, index);
              return;
            }
            await doMove(item, parentId, index);
          }}
        />
      )}
      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title="Change the booking form?"
          description={confirm.text}
          confirmLabel="Move"
          pendingLabel="Moving…"
          onConfirm={async () => {
            await confirm.run();
          }}
        />
      )}
      {actions.dialogs}
    </>
  );
}
