"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/app/data-table/data-table";
import { Bone, GripDots, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableTip } from "@/components/app/data-table/table-tip";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { actionLogUrl, BOOKING_FORMS, CATEGORY_ORDER_PATH, formLabel, type Category } from "@/lib/config";
import { cn } from "@/lib/utils";
import { CategorySheet } from "./category-sheet";
import {
  ActiveStatus,
  bones2,
  ConfigFilterBar,
  ConfigPhone,
  count,
  day,
  detailsGrid,
  HEAD,
  IconCategory,
  IconCloudCross,
  IconEdit,
  IconForm,
  IconLogB,
  IconOff,
  IconOn,
  IconSearchStatus,
  KV,
  MainButton,
  PAGE_SIZE,
  RowMenu,
  SMALL,
  useClientTable,
  useConfigActions,
  type FilterSpec,
  type MenuItem,
} from "./kit";
import { IconRefresh } from "@/components/app/data-table/dt-icons";

const FILTERS: FilterSpec<Category>[] = [
  { id: "status", label: "Status", options: [{ value: "on", label: "Active" }, { value: "off", label: "Inactive" }], value: (c) => (c.active ? "on" : "off") },
  { id: "form", label: "Booking form", options: BOOKING_FORMS.map((f) => ({ value: f.value, label: f.label })), value: (c) => c.bookingFormKey ?? "" },
];
const SORTS = {
  order: (c: Category) => c.displayOrder,
  name: (c: Category) => c.name,
  form: (c: Category) => formLabel(c.bookingFormKey),
  products: (c: Category) => c.productCount,
  status: (c: Category) => (c.active ? 0 : 1),
  changed: (c: Category) => c.updatedAt ?? "",
};
const search = (c: Category) => `${c.name} ${c.description ?? ""}`;
const noun: [string, string] = ["category", "categories"];

type Drag = { id: string; pointerId: number; startY: number; active: boolean; rows: { id: string; top: number; bottom: number }[]; left: number; width: number };

/** Categories (SPEC §4): drag order, sheet, activate / deactivate. No delete (owner). */
export function CategoriesView({ categories, failed, loading }: { categories: Category[] | null; failed?: boolean; loading?: boolean }) {
  const router = useRouter();
  const actions = useConfigActions("categories");
  const [sheet, setSheet] = useState<{ open: boolean; category: Category | null; n: number }>({ open: false, category: null, n: 0 });
  const openSheet = (category: Category | null) => setSheet((s) => ({ open: true, category, n: s.n + 1 }));

  // Drag order: shown at once, saved to the backend, put back if it fails.
  const [moved, setMoved] = useState<{ base: Category[] | null; ids: string[] } | null>(null);
  const rows = useMemo(() => {
    if (!categories) return null;
    if (!moved || moved.base !== categories) return categories;
    const byId = new Map(categories.map((c) => [c.id, c]));
    return moved.ids.flatMap((id, i) => {
      const c = byId.get(id);
      return c ? [{ ...c, displayOrder: i + 1 }] : [];
    });
  }, [categories, moved]);

  const table = useClientTable({ rows, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "order", dir: "asc" } });
  const canDrag = table.sort.key === "order" && table.sort.dir === "asc" && table.active === 0 && Boolean(rows && rows.length > 1 && rows.length <= PAGE_SIZE);
  const ordered = useMemo(() => (rows ? [...rows].sort((a, b) => a.displayOrder - b.displayOrder) : []), [rows]);

  const saveOrder = async (ids: string[], name: string, place: number) => {
    if (!categories) return;
    setMoved({ base: categories, ids });
    try {
      await api(CATEGORY_ORDER_PATH, { method: "PUT", body: { ids } });
      actions.say(`${name} moved to place ${place}.`);
      router.refresh();
    } catch (err) {
      setMoved(null);
      actions.say(errorMessage(err));
    }
  };
  const moveTo = (id: string, index: number) => {
    const from = ordered.findIndex((c) => c.id === id);
    if (from < 0 || index === from || index < 0 || index >= ordered.length) return;
    const ids = ordered.map((c) => c.id);
    ids.splice(from, 1);
    ids.splice(index, 0, id);
    void saveOrder(ids, ordered[from].name, index + 1);
  };

  // Pointer drag on the handle: the row follows a drop line; release = save.
  const drag = useRef<Drag | null>(null);
  const [line, setLine] = useState<{ id: string; y: number; left: number; width: number; insert: number } | null>(null);
  const onHandleDown = (id: string) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!canDrag || e.button !== 0) return;
    const body = e.currentTarget.closest("tbody");
    const table = e.currentTarget.closest("table");
    if (!body || !table) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = table.getBoundingClientRect();
    drag.current = {
      id,
      pointerId: e.pointerId,
      startY: e.clientY,
      active: false,
      left: t.left,
      width: t.width,
      rows: [...body.querySelectorAll<HTMLTableRowElement>("tr[id^='e-']")].map((tr) => {
        const r = tr.getBoundingClientRect();
        return { id: tr.id.slice(2), top: r.top, bottom: r.bottom };
      }),
    };
  };
  const onHandleMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.active && Math.abs(e.clientY - d.startY) < 4) return;
    d.active = true;
    const insert = d.rows.filter((r) => (r.top + r.bottom) / 2 < e.clientY).length;
    const y = insert === 0 ? d.rows[0].top : d.rows[insert - 1].bottom;
    setLine({ id: d.id, y, left: d.left, width: d.width, insert });
  };
  const onHandleUp = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.active || !line) {
      setLine(null);
      return;
    }
    const from = d.rows.findIndex((r) => r.id === d.id);
    const index = line.insert > from ? line.insert - 1 : line.insert;
    setLine(null);
    e.currentTarget.releasePointerCapture(e.pointerId);
    moveTo(d.id, index);
  };
  const onHandleKey = (id: string) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!canDrag || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const from = ordered.findIndex((c) => c.id === id);
    moveTo(id, from + (e.key === "ArrowUp" ? -1 : 1));
  };

  const columns: DataTableColumn<Category>[] = [
    {
      id: "order",
      label: "Order",
      width: "100px",
      sortable: true,
      sort: table.sortOf("order"),
      cell: (c) => (
        <span className="flex items-center gap-2">
          <TableTip label={canDrag ? "Drag to change the order (or ↑ ↓)" : "Sort by Order, with no filters, to drag"}>
            <button
              type="button"
              aria-label={`Move ${c.name}. Use the up and down arrows.`}
              aria-disabled={!canDrag}
              onPointerDown={onHandleDown(c.id)}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={() => {
                drag.current = null;
                setLine(null);
              }}
              onKeyDown={onHandleKey(c.id)}
              className={cn(
                "grid h-6 w-4 touch-none place-items-center rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
                canDrag ? "cursor-grab active:cursor-grabbing hover:text-foreground" : "cursor-default opacity-40"
              )}
            >
              <GripDots />
            </button>
          </TableTip>
          <span className="tabular-nums">{c.displayOrder}</span>
        </span>
      ),
      skeleton: () => <Bone w={34} h={12} r={4} />,
    },
    {
      id: "name",
      label: "Name",
      sortable: true,
      sort: table.sortOf("name"),
      cell: (c, { compact }) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <Truncate text={c.name} className="font-medium" />
          {!compact && c.description && <Truncate text={c.description} className={SMALL} />}
        </span>
      ),
      skeleton: bones2(110, 190),
    },
    {
      id: "form",
      label: "Booking form",
      width: "170px",
      sortable: true,
      sort: table.sortOf("form"),
      cell: (c) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <IconForm className="size-3.5 text-muted-foreground" />
          <Truncate text={formLabel(c.bookingFormKey)} />
        </span>
      ),
      skeleton: () => <Bone w={100} h={10} />,
    },
    {
      id: "products",
      label: "Products",
      width: "110px",
      sortable: true,
      sort: table.sortOf("products"),
      cell: (c) => <span className={cn("tabular-nums", !c.productCount && "text-muted-foreground")}>{count(c.productCount)}</span>,
      skeleton: () => <Bone w={40} h={10} />,
    },
    { id: "status", label: "Status", width: "120px", sortable: true, sort: table.sortOf("status"), cell: (c) => <ActiveStatus active={c.active} />, skeleton: () => <Bone w={64} h={12} r={4} /> },
    {
      id: "changed",
      label: "Changed",
      width: "160px",
      sortable: true,
      sort: table.sortOf("changed"),
      cell: (c, { compact }) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="tabular-nums">{day(c.updatedAt)}</span>
          {!compact && c.updatedBy?.displayName && <Truncate text={`by ${c.updatedBy.displayName}`} className={SMALL} />}
        </span>
      ),
      skeleton: bones2(74, 50),
    },
  ];

  const menu = (c: Category): MenuItem[] => [
    { label: "Edit", icon: <IconEdit />, onClick: () => openSheet(c) },
    { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(c.id)) },
    "separator",
    c.active
      ? {
          // Nothing can be deleted (owner): Deactivate has the red look.
          label: "Deactivate",
          icon: <IconOff />,
          destructive: true,
          onClick: () =>
            actions.deactivate(
              c.id,
              c.name,
              `It is hidden from the booking forms and can't get new products.${c.productCount ? ` Its ${c.productCount} ${c.productCount === 1 ? "product stays" : "products stay"}.` : ""} You can activate it again.`
            ),
        }
      : { label: "Activate", icon: <IconOn />, onClick: () => void actions.activate(c.id, c.name) },
  ];

  const details = (stacked: boolean) =>
    function renderCategory(c: Category) {
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label="Category" className="min-w-0">
            <h3 className={HEAD}>Category</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Description</dt>
              <dd className="break-words">{c.description || <span className="text-muted-foreground">—</span>}</dd>
              <dt className="text-muted-foreground">Booking form</dt>
              <dd>{formLabel(c.bookingFormKey)}</dd>
              <dt className="text-muted-foreground">Display order</dt>
              <dd className="tabular-nums">{c.displayOrder}</dd>
            </dl>
          </section>
          <section aria-label="Use" className="min-w-0">
            <h3 className={HEAD}>Use</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Products</dt>
              <dd className="tabular-nums">{count(c.productCount)}</dd>
              <dt className="text-muted-foreground">Changed</dt>
              <dd className="tabular-nums">
                {day(c.updatedAt)}
                {c.updatedBy?.displayName && <span className="text-muted-foreground"> by {c.updatedBy.displayName}</span>}
              </dd>
            </dl>
          </section>
        </div>
      );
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
  ) : rows && rows.length === 0 ? (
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

  return (
    <>
      <PageHeader title="Categories" description="Groups of products, like Transport or Circuit. Each one uses a booking form." action={newButton} />
      <DataTable
        tableId="config-categories"
        label="Categories"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(c) => c.id}
        skeletonRows={5}
        message={message}
        renderDetails={details(false)}
        rowClickOpens
        renderRowActions={(c) => <RowMenu name={c.name} items={menu(c)} />}
        rowFaded={(c) => !c.active}
        rowTint={(c) => line?.id === c.id}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search categories" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={failed ? 0 : table.total} noun={noun} href={(p) => `?page=${p}`} onPage={table.setPage} loading={busy} />}
      />
      <ConfigPhone
        table={table}
        filters={FILTERS}
        placeholder="Search categories"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((c) => ({
            key: c.id,
            faded: !c.active,
            topText: c.name,
            top: <Truncate text={c.name} />,
            status: <ActiveStatus active={c.active} small />,
            line: c.description,
            meta: (
              <>
                <span className="inline-flex h-5 shrink-0 items-center rounded-[min(var(--radius-control),6px)] border bg-muted px-[7px]">{formLabel(c.bookingFormKey)}</span>
                <span className="truncate text-muted-foreground tabular-nums">
                  {c.productCount} {c.productCount === 1 ? "product" : "products"} · #{c.displayOrder}
                </span>
              </>
            ),
            menu: <RowMenu name={c.name} items={menu(c)} />,
            details: details(true)(c),
          })) ?? null
        }
      />
      {line &&
        createPortal(
          <span aria-hidden className="pointer-events-none fixed z-50 h-0.5 rounded-full bg-primary" style={{ top: line.y - 1, left: line.left, width: line.width }} />,
          document.body
        )}
      <CategorySheet
        key={sheet.n}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        category={sheet.category}
        onSaved={(text) => {
          actions.say(text);
          router.refresh();
        }}
      />
      {actions.dialogs}
    </>
  );
}
