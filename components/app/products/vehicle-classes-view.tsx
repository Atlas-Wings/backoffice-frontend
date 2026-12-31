"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ConfigSheet, FIELD, Field, Section, SheetAlert } from "@/components/app/config/sheet-kit";
import {
  ConfigFilterBar,
  ConfigPhone,
  IconCloudCross,
  IconEdit,
  IconLogB,
  IconSearchStatus,
  MainButton,
  PAGE_SIZE,
  RowMenu,
  HEAD,
  KV,
  SMALL,
  detailsGrid,
  useClientTable,
  type FilterSpec,
  type MenuItem,
} from "@/components/app/config/kit";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, GripDots, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/users";
import { actionLogUrl } from "@/lib/config";
import { CLASS_IMAGES_MAX, VEHICLE_CAPACITY_MAX, imageError, passengersText, productsApi, type VehicleClass, type VehicleClassImage } from "@/lib/products";
import { FileDropOverlay, useWindowFileDrop } from "@/components/app/file-drop-overlay";
import { ImageGallery, fileItems } from "./image-gallery";
import { fitCar, type CarFit } from "./car-backdrop";
import { CarThumb } from "./car-panel";
import { CarPanelField } from "./car-panel-field";
import { CarPreviewDialog } from "./car-preview-dialog";
import type { ImageItem } from "./product-model";
import { cn } from "@/lib/utils";
import { IconArrowLeft, IconArrowRight, IconVehicleClasses } from "./icons";
import { useLoad } from "./parts";

const TITLE = "Vehicle classes";
const DESCRIPTION = "The car levels you sell, like Comfort or Luxury. Each product sets a price per class.";
const FILTERS: FilterSpec<VehicleClass>[] = [
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (c) => (c.active ? "on" : "off") },
];
// The list keeps its own order (drag): no other sort.
const SORTS = { order: (c: VehicleClass) => c.displayOrder };
const search = (c: VehicleClass) => `${c.name} ${c.description ?? ""}`;
const noun: [string, string] = ["vehicle class", "vehicle classes"];

type Drag = { id: string; pointerId: number; startX: number; startY: number; active: boolean; geos: { id: string; top: number; bottom: number }[]; left: number; width: number };
type DragView = { id: string; x: number; y: number; lineY: number; to: number; left: number; width: number };

/**
 * Configuration › Vehicle classes (design/products/v1 §3): the shared table, like every
 * other list (search, Active filter, pager). Drag a row by its handle to change the
 * order (↑ ↓ on the handle too; ⋯ Move up / down). Name + short line ·
 * Active (OFF asks; products keep their price) · ⋯ Edit, Move, Show in action log.
 */
export function VehicleClassesView({ loading: forceLoading }: { loading?: boolean }) {
  const router = useRouter();
  const classes = useLoad(() => (forceLoading ? new Promise<VehicleClass[]>(() => {}) : productsApi.classes()));
  const [sheet, setSheet] = useState<{ open: boolean; item: VehicleClass | null; n: number }>({ open: false, item: null, n: 0 });
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: string) => setToast({ id: ++seq.current, text }), []);
  const open = (item: VehicleClass | null) => setSheet((s) => ({ open: true, item, n: s.n + 1 }));
  const list = classes.data;
  const table = useClientTable({ rows: list, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "order", dir: "asc" } });
  const canMove = table.active === 0;

  /** Put `c` at place `to` (0 = first) and save the whole order. */
  const moveTo = async (c: VehicleClass, to: number) => {
    if (!list) return;
    const from = list.findIndex((x) => x.id === c.id);
    if (from < 0 || to === from || to < 0 || to >= list.length) return;
    const next = [...list];
    next.splice(from, 1);
    next.splice(to, 0, c);
    const numbered = next.map((x, i) => ({ ...x, displayOrder: i }));
    classes.setData(numbered);
    try {
      await productsApi.orderClasses(numbered.map((x) => x.id));
      say(`${c.name} moved to place ${to + 1}.`);
    } catch (err) {
      classes.setData(list);
      say(errorMessage(err));
    }
  };
  const indexOf = (c: VehicleClass) => list?.findIndex((x) => x.id === c.id) ?? -1;

  // ---------- drag by the handle (desktop) ----------
  const drag = useRef<Drag | null>(null);
  const [view, setView] = useState<DragView | null>(null);
  const stopDrag = useCallback(() => {
    drag.current = null;
    setView(null);
  }, []);
  useEffect(() => {
    if (!view) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && stopDrag();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, stopDrag]);
  const onDown = (c: VehicleClass) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!canMove || e.button !== 0 || !table.shown) return;
    const tableEl = e.currentTarget.closest("table");
    if (!tableEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = tableEl.getBoundingClientRect();
    drag.current = {
      id: c.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      left: t.left,
      width: t.width,
      geos: table.shown.flatMap((r) => {
        const tr = document.getElementById(`e-${r.id}`);
        if (!tr) return [];
        const b = tr.getBoundingClientRect();
        return [{ id: r.id, top: b.top, bottom: b.bottom }];
      }),
    };
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || !d.geos.length) return;
    if (!d.active && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    d.active = true;
    // The gap the pointer is nearest to (0 = before the first row).
    const k = d.geos.filter((g) => (g.top + g.bottom) / 2 < e.clientY).length;
    const lineY = k === 0 ? d.geos[0].top : d.geos[k - 1].bottom;
    const from = d.geos.findIndex((g) => g.id === d.id);
    const offset = (table.page - 1) * PAGE_SIZE;
    setView({ id: d.id, x: e.clientX, y: e.clientY, lineY, to: offset + (k > from ? k - 1 : k), left: d.left, width: d.width });
  };
  const onUp = (c: VehicleClass) => (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const v = view;
    stopDrag();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d?.active && v) void moveTo(c, v.to);
  };
  const onKey = (c: VehicleClass) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!canMove || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    void moveTo(c, indexOf(c) + (e.key === "ArrowUp" ? -1 : 1));
  };
  const handle = (c: VehicleClass) => (
    <TableTip label={canMove ? "Drag to change the order. Keys: ↑ ↓" : "Clear the search and filters to move"}>
      <button
        type="button"
        aria-label={`Move ${c.name}. Up and down arrows move it in the list.`}
        aria-disabled={!canMove}
        onPointerDown={onDown(c)}
        onPointerDownCapture={() => window.getSelection()?.removeAllRanges()}
        onDragStart={(e) => e.preventDefault()}
        onPointerMove={onMove}
        onPointerUp={onUp(c)}
        onPointerCancel={stopDrag}
        onKeyDown={onKey(c)}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "mr-2 grid h-6 w-4 shrink-0 touch-none place-items-center rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
          canMove ? "cursor-grab hover:text-foreground active:cursor-grabbing" : "cursor-default opacity-40"
        )}
      >
        <GripDots />
      </button>
    </TableTip>
  );

  const activeSwitch = (c: VehicleClass) => (
    <PopoverSwitch
      key={`${c.id}:${c.active}`}
      value={c.active}
      label={`${c.name} active`}
      confirmTitle={`Turn off ${c.name}?`}
      confirmText="It is hidden from the booking forms. You can turn it on again."
      save={async (on) => {
        const saved = await productsApi.setClassActive(c.id, on);
        classes.setData((l) => l?.map((x) => (x.id === c.id ? { ...x, ...saved } : x)) ?? l);
      }}
      onText={`${c.name} is on.`}
      offText={`${c.name} is off.`}
      say={say}
    />
  );
  const menu = (c: VehicleClass): MenuItem[] => {
    const i = indexOf(c);
    const why = canMove ? undefined : "Clear the search and filters first.";
    return [
      { label: "Edit", icon: <IconEdit />, onClick: () => open(c) },
      { label: "Move up", icon: <IconArrowLeft className="rotate-90" />, disabled: !canMove || i <= 0, reason: i > 0 ? why : undefined, onClick: () => void moveTo(c, i - 1) },
      { label: "Move down", icon: <IconArrowRight className="rotate-90" />, disabled: !canMove || !list || i >= list.length - 1, reason: list && i < list.length - 1 ? why : undefined, onClick: () => void moveTo(c, i + 1) },
      { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(c.id)) },
    ];
  };

  // Owner: a details row like Categories (the button in its own column, left of the drag handle). No Delete.
  const details = (stacked: boolean) =>
    function renderClass(c: VehicleClass) {
      const none = <span className="text-muted-foreground">—</span>;
      const n = c.images?.length ?? 0;
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label="Vehicle class" className="min-w-0">
            <h3 className={HEAD}>Vehicle class</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Name</dt>
              <dd className="min-w-0 truncate font-medium">{c.name}</dd>
              <dt className="text-muted-foreground">Description</dt>
              <dd className="min-w-0 truncate">{c.description || none}</dd>
              <dt className="text-muted-foreground">Max passengers</dt>
              <dd className="tabular-nums">{c.capacity ? c.capacity : <span className="text-amber-700 dark:text-amber-400">Not set</span>}</dd>
              <dt className="text-muted-foreground">Min passengers</dt>
              <dd className="tabular-nums">{c.minCapacity ?? <span className="text-muted-foreground">None, always offered</span>}</dd>
              <dt className="text-muted-foreground">Max bags</dt>
              <dd className="tabular-nums">{c.maxBags == null ? "No limit" : c.maxBags}</dd>
              <dt className="text-muted-foreground">Images</dt>
              <dd className="flex min-w-0 items-center gap-1.5">
                {n ? (
                  <>
                    {c.images!.slice(0, 4).map((im) => (
                      <CarThumb key={im.id} url={im.url} size={28} />
                    ))}
                    <span className="text-muted-foreground tabular-nums">
                      {n} of {CLASS_IMAGES_MAX}
                    </span>
                  </>
                ) : (
                  none
                )}
              </dd>
            </dl>
          </section>
          <section aria-label="Status" className="min-w-0">
            <h3 className={HEAD}>Status</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Active</dt>
              <dd>{c.active ? "On · the booking forms show it" : <span className="text-muted-foreground">Off · hidden from the booking forms</span>}</dd>
              <dt className="text-muted-foreground">Place</dt>
              <dd className="tabular-nums">{indexOf(c) + 1}</dd>
              <dt className="text-muted-foreground">Last edited</dt>
              <dd className="tabular-nums">
                {c.updatedAt ? formatDateTime(c.updatedAt) : none}
                {c.updatedAt && c.updatedBy?.displayName && <span className="text-muted-foreground"> by {c.updatedBy.displayName}</span>}
              </dd>
            </dl>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => open(c)}>
                <IconEdit />
                Edit
              </Button>
            </div>
          </section>
        </div>
      );
    };

  const columns: DataTableColumn<VehicleClass>[] = [
    {
      id: "name",
      label: "Vehicle class",
      minWidth: 240,
      cell: (c, { compact }) => (
        <span className="flex min-w-0 items-center">
          {handle(c)}
          {/* The cover (design/vehicle-class-images); a grey icon when there is none. */}
          <CarThumb url={c.images?.[0]?.url ?? null} size={compact ? 24 : 36} className="mr-2.5" />
          <span className="flex min-w-0 flex-col leading-tight">
            <Truncate text={c.name} className="font-medium" />
            {!compact && c.description && <Truncate text={c.description} className={`mt-0.5 ${SMALL}`} />}
          </span>
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex items-center gap-2">
          <Bone w={10} h={14} r={3} />
          <Bone w={compact ? 36 : 54} h={compact ? 24 : 36} r={6} />
          <span className="flex flex-col gap-[calc(var(--aw-px)*6)]">
            <Bone w={90 - ((i * 13) % 30)} h={10} />
            {!compact && <Bone w={190 - ((i * 23) % 50)} h={8} />}
          </span>
        </span>
      ),
    },
    {
      id: "capacity",
      // Owner 2026-12-31 (min passengers): "8 to 14", or "Up to 14" without a minimum.
      label: "Passengers",
      width: "136px",
      cell: (c) => (c.capacity ? <span className="tabular-nums">{passengersText(c.capacity, c.minCapacity)}</span> : <span className="text-amber-700 dark:text-amber-400">Not set</span>),
      skeleton: () => <Bone w={56} h={10} />,
    },
    { id: "status", label: "Active", width: "96px", cell: activeSwitch, skeleton: () => <Bone w={36} h={20} r={10} /> },
  ];

  const newButton = <MainButton label="New vehicle class" onClick={() => open(null)} />;
  const busy = classes.loading;
  const message = busy ? undefined : classes.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load vehicle classes"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={classes.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : list && list.length === 0 ? (
    <TableMessage icon={<IconVehicleClasses />} title="No vehicle classes yet" text="Add your first class, like Comfort." action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No vehicle class matches"
      text="Try another search or filter."
      action={
        <Button variant="outline" size="sm" onClick={table.clear}>
          Clear filters
        </Button>
      }
    />
  ) : undefined;
  const dragged = view ? list?.find((c) => c.id === view.id) : null;

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION} action={newButton} />
      {/* Owner: one panel colour for every car (design/car-panel-colour). A plain line, no box. */}
      <CarPanelField say={say} bones={forceLoading} />
      <DataTable
        tableId="config-vehicle-classes"
        label="Vehicle classes"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(c) => c.id}
        message={message}
        renderDetails={details(false)}
        renderRowActions={(c) => <RowMenu name={c.name} items={menu(c)} />}
        rowFaded={(c) => !c.active || c.id === view?.id}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search vehicle classes" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={classes.error ? 0 : table.total} noun={noun} href={(n) => `?page=${n}`} onPage={table.setPage} loading={busy} />}
        onReload={classes.refresh}
      />
      <ConfigPhone
        onReload={classes.refresh}
        table={table}
        filters={FILTERS}
        placeholder="Search vehicle classes"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((c) => ({
            key: c.id,
            faded: !c.active,
            topText: c.name,
            top: <Truncate text={c.name} />,
            status: activeSwitch(c),
            line: c.description,
            meta: (
              <span className="min-w-0 flex-1 py-2 text-muted-foreground">
                Place {indexOf(c) + 1} ·{" "}
                {c.capacity ? <span className="tabular-nums">{passengersText(c.capacity, c.minCapacity)} passengers</span> : <span className="text-amber-700 dark:text-amber-400">Max passengers not set</span>}
              </span>
            ),
            menu: <RowMenu name={c.name} items={menu(c)} />,
            details: details(true)(c),
          })) ?? null
        }
      />
      {view &&
        dragged &&
        createPortal(
          <>
            <span aria-hidden className="pointer-events-none fixed z-50 h-[calc(var(--aw-px)*3)] rounded-full bg-primary" style={{ top: view.lineY - 1.5, left: view.left + 8, width: view.width - 16 }} />
            <span
              aria-hidden
              className="pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-2 rounded-[calc(var(--radius)*0.9)] border bg-card px-3 py-1.5 text-[calc(var(--aw-px)*12.5)] font-semibold shadow-[0_calc(var(--aw-px)*14)_calc(var(--aw-px)*28)_calc(var(--aw-px)*-10)_rgb(0_0_0/0.45)] ring-4 ring-ring/40"
              style={{ top: view.y, left: view.x + 14 }}
            >
              <GripDots />
              {dragged.name}
              <span className="rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 py-px text-[calc(var(--aw-px)*10.5)] font-medium text-muted-foreground">Place {view.to + 1}</span>
            </span>
          </>,
          document.body
        )}
      <ClassSheet
        key={sheet.n}
        open={sheet.open}
        onOpenChange={(o) => setSheet((s) => ({ ...s, open: o }))}
        item={sheet.item}
        onSaved={(saved, text) => {
          classes.setData((l) => (l ? (l.some((x) => x.id === saved.id) ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved]) : l));
          say(text);
        }}
      />
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

const toItems = (list: VehicleClassImage[] | undefined): ImageItem[] =>
  (list ?? []).map((i) => ({ key: i.id, id: i.id, url: i.url, state: "ok", contentType: i.contentType, bytes: i.sizeBytes }));

/**
 * New / Edit vehicle class: name, short line, and its images (design/vehicle-class-images): the
 * shared gallery (cover card, the others, + Add) and the full-page drop while the sheet is open.
 * A saved class: files go up at once; removals and the order wait for Save. A new class: the
 * images stay in the browser and go up right after Create.
 */
function ClassSheet({ open, onOpenChange, item, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; item: VehicleClass | null; onSaved: (c: VehicleClass, text: string) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [capError, setCapError] = useState<string | null>(null);
  const [minError, setMinError] = useState<string | null>(null);
  const [images, setImages] = useState<ImageItem[]>(() => toItems(item?.images));
  const patch = (key: string, change: Partial<ImageItem>) => setImages((l) => l.map((i) => (i.key === key ? { ...i, ...change } : i)));
  const shown = (i: ImageItem) => i.state === "ok" || i.state === "staged";
  const upload = (files: File[], opts?: { cover?: boolean }) => {
    const old = opts?.cover ? images.find(shown) : undefined;
    const room = CLASS_IMAGES_MAX - images.filter((i) => i.state !== "bad").length + (old ? 1 : 0);
    const { items, good } = fileItems(files.slice(0, Math.max(0, room)), !item);
    setImages((l) => (opts?.cover ? [...items, ...l.filter((i) => i.key !== old?.key)] : [...l, ...items]));
    if (!item) return;
    for (const { key, file } of good) {
      productsApi.uploadClassImage(item.id, file, (pct) => patch(key, { pct })).then(
        (list) => {
          const img = list[list.length - 1];
          patch(key, { id: img.id, url: img.url, state: "ok", contentType: img.contentType ?? file.type, bytes: img.sizeBytes ?? file.size });
        },
        (err) => patch(key, { state: "bad", error: imageError(err) })
      );
    }
  };
  // Owner: the back office draws the panel behind every car (car-panel.tsx); the file stays the plain car.
  // Each picked or dropped image is fitted in the browser first (car-backdrop.ts) and shown on the panel
  // in a preview; "Add" uploads the plain result (a transparent 600×400 PNG).
  const [preview, setPreview] = useState<{ count: number; results: CarFit[] | null; opts?: { cover?: boolean } } | null>(null);
  const previewSeq = useRef(0);
  const closePreview = () => {
    preview?.results?.forEach((r) => URL.revokeObjectURL(r.url));
    previewSeq.current++;
    setPreview(null);
  };
  const addFiles = (files: File[], opts?: { cover?: boolean }) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    const other = files.filter((f) => !f.type.startsWith("image/"));
    if (other.length) upload(other, opts); // not an image: the gallery shows why
    if (!pics.length) return;
    const mine = ++previewSeq.current;
    setPreview({ count: pics.length, results: null, opts });
    void Promise.all(pics.map((f) => fitCar(f))).then((results) => {
      if (mine === previewSeq.current) setPreview((p) => (p ? { ...p, results } : p));
      else results.forEach((r) => URL.revokeObjectURL(r.url));
    });
  };
  const addPreviewed = () => {
    if (!preview?.results) return;
    const { results, opts } = preview;
    results.forEach((r) => URL.revokeObjectURL(r.url));
    previewSeq.current++;
    setPreview(null);
    upload(results.map((r) => r.file), opts);
  };
  // Files dropped anywhere while the sheet is open are added (the same overlay as the product page).
  const dropping = useWindowFileDrop((files) => addFiles(files.filter((f) => f.type.startsWith("image/"))), open && !preview);
  const uploading = images.some((i) => i.state === "uploading");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || uploading) return;
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name")).trim();
    const description = String(data.get("description")).trim();
    const capText = String(data.get("capacity") ?? "").trim();
    const capacity = capText ? Number(capText) : null;
    const minText = String(data.get("minCapacity") ?? "").trim();
    const minCapacity = minText ? Number(minText) : null;
    setError(null);
    if (name.length < 2) {
      setNameError(name ? "Use 2 characters or more." : "Enter a name.");
      return;
    }
    setNameError(null);
    // batch-6 §2: max passengers, 1 to 60 (required for a new class; an older one may stay empty).
    if ((!item && capacity === null) || (capacity !== null && !(Number.isInteger(capacity) && capacity >= 1 && capacity <= VEHICLE_CAPACITY_MAX))) {
      setCapError(`A whole number from 1 to ${VEHICLE_CAPACITY_MAX}.`);
      return;
    }
    setCapError(null);
    // Min passengers (optional): a whole number from 1 to this car's max.
    const top = capacity ?? item?.capacity ?? VEHICLE_CAPACITY_MAX;
    if (minCapacity !== null && !(Number.isInteger(minCapacity) && minCapacity >= 1 && minCapacity <= top)) {
      setMinError(`A whole number from 1 to ${top}, or empty.`);
      return;
    }
    setMinError(null);
    setPending(true);
    try {
      const saved = await productsApi.saveClass(item?.id ?? null, { name, description: description || null, capacity, minCapacity });
      let final: VehicleClassImage[] | null = null;
      if (!item) {
        // The staged images go up now, in their order (the first is the cover).
        for (const im of images.filter((i) => i.state === "staged" && i.file)) {
          patch(im.key, { state: "uploading", pct: 0 });
          try {
            final = await productsApi.uploadClassImage(saved.id, im.file!, (pct) => patch(im.key, { pct }));
            patch(im.key, { state: "ok" });
          } catch (err) {
            patch(im.key, { state: "bad", error: imageError(err) });
          }
        }
      } else {
        // Removed images, then the order (first = cover).
        const keep = images.filter((i) => i.state === "ok" && i.id).map((i) => i.id!);
        for (const im of item.images ?? []) if (!keep.includes(im.id)) await productsApi.removeClassImage(item.id, im.id);
        final = keep.length ? await productsApi.orderClassImages(item.id, keep) : [];
      }
      onSaved({ ...saved, images: final ?? saved.images ?? [] }, item ? `${name} is saved.` : `${name} is created.`);
      onOpenChange(false);
    } catch (err) {
      // The server's reasons under their own field ("minCapacity: 1 to the max passengers (14)", "capacity: not under…").
      const reasons = err instanceof ApiError && Array.isArray(err.data?.reasons) ? (err.data.reasons as unknown[]).map(String) : [];
      const reason = (f: string) => reasons.find((x) => x.startsWith(`${f}:`))?.slice(f.length + 1).trim();
      const minWhy = reason("minCapacity");
      const capWhy = reason("capacity");
      if (err instanceof Error && "code" in err && (err as { code: string }).code === "vehicle_class_name_taken") setNameError("A vehicle class with this name already exists.");
      else if (minWhy || capWhy) {
        if (minWhy) setMinError(`Use ${minWhy}.`);
        if (capWhy) setCapError(`Not under the min passengers: ${capWhy.match(/\((\d+)\)/)?.[1] ?? "the minimum"}.`);
      } else setError(errorMessage(err));
    }
    setPending(false);
  }
  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? "Edit vehicle class" : "New vehicle class"}
      sub={item ? item.name : "Add a new vehicle class"}
      pending={pending || uploading}
      submitLabel={item ? "Save changes" : "Create class"}
      pendingLabel={uploading && !pending ? "Uploading images…" : item ? "Saving…" : "Creating…"}
      onSubmit={submit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        {/* Name, Max and Min passengers on one row (owner); the numbers keep their width, the name takes the rest. Phones: stacked. */}
        <div className="flex items-start gap-3 max-sm:flex-col max-sm:items-stretch">
          <div className="min-w-0 flex-1">
            <Field id="vc-name" label="Name" help="Shown on the booking forms. 60 characters at most." error={nameError}>
              <Input id="vc-name" name="name" defaultValue={item?.name} placeholder="e.g. Comfort" maxLength={60} autoFocus={!item} autoComplete="off" readOnly={pending} aria-invalid={nameError ? true : undefined} className={FIELD} />
            </Field>
          </div>
          <div className="w-[calc(var(--aw-px)*120)] shrink-0">
            <Field id="vc-capacity" label="Max passengers" help={`Up to ${VEHICLE_CAPACITY_MAX} people.`} error={capError}>
              <Input id="vc-capacity" name="capacity" inputMode="numeric" defaultValue={item?.capacity ?? ""} placeholder="e.g. 4" maxLength={2} autoComplete="off" readOnly={pending} aria-invalid={capError ? true : undefined} className={`${FIELD} w-[calc(var(--aw-px)*120)]`} />
            </Field>
          </div>
          {/* Owner 2026-12-31: next to Max passengers; its help is the line under the row (room for it). */}
          <div className="w-[calc(var(--aw-px)*120)] shrink-0 max-sm:w-auto">
            <Field id="vc-min" label="Min passengers" error={minError}>
              <Input id="vc-min" name="minCapacity" inputMode="numeric" defaultValue={item?.minCapacity ?? ""} placeholder="e.g. 8" maxLength={2} autoComplete="off" readOnly={pending} aria-invalid={minError ? true : undefined} aria-describedby="vc-min-help" className={`${FIELD} w-[calc(var(--aw-px)*120)]`} />
            </Field>
          </div>
        </div>
        <p id="vc-min-help" className="-mt-1 text-xs text-muted-foreground">Min passengers, optional: clients see this car from this number of people. Empty = always.</p>
        <Field id="vc-description" label="Short line" help="Optional. 200 characters at most.">
          <Input id="vc-description" name="description" defaultValue={item?.description ?? ""} placeholder="e.g. Sedan or minivan, air conditioning" maxLength={200} autoComplete="off" readOnly={pending} className={FIELD} />
        </Field>
      </Section>
      <Section title="Images">
        <ImageGallery list={images} setList={setImages} upload={addFiles} canUpload={Boolean(item)} max={CLASS_IMAGES_MAX} createWord="the class" hideTitle car />
      </Section>
      {preview && <CarPreviewDialog count={preview.count} results={preview.results} onCancel={closePreview} onAdd={addPreviewed} />}
      <FileDropOverlay show={dropping} title="Drop images to add them to the class" sub={`JPG, PNG or WebP · 5 MB each · ${CLASS_IMAGES_MAX} at most${item ? "" : " · they upload when you create the class"}`} />
    </ConfigSheet>
  );
}
