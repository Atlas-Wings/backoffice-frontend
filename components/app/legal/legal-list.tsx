"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import {
  ConfigFilterBar,
  ConfigPhone,
  day,
  detailsGrid,
  HEAD,
  IconCloudCross,
  IconEdit,
  IconSearchStatus,
  KV,
  MainButton,
  PAGE_SIZE,
  RowMenu,
  SMALL,
  useClientTable,
  type FilterSpec,
  type MenuItem,
} from "@/components/app/config/kit";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { useCanMany } from "@/components/app/permissions";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { useLoad } from "@/components/app/products/parts";
import { IconTrash } from "@/components/app/products/icons";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/users";
import { byName, kindLabel, LEGAL_KINDS, legalApi, type LegalRow } from "@/lib/legal";
import { IconLegal } from "./icons";

const TITLE = "Legal pages";
const DESCRIPTION = "Privacy policy, terms and other pages your websites show. Saving makes the change live.";
const FILTERS: FilterSpec<LegalRow>[] = [
  { id: "kind", label: "Type", options: LEGAL_KINDS.map((k) => ({ value: k.value, label: k.label })), value: (l) => l.kind ?? "" },
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (l) => (l.active ? "on" : "off") },
];
const SORTS = {
  title: (l: LegalRow) => l.title,
  // By the label; pages without a type last.
  kind: (l: LegalRow) => (l.kind ? kindLabel(l.kind) : "\uffff"),
  slug: (l: LegalRow) => l.slug,
  brand: (l: LegalRow) => l.brand?.name ?? "",
  status: (l: LegalRow) => (l.active ? 0 : 1),
  // Newest first on the first click.
  updated: (l: LegalRow) => -(l.updatedAt ? Date.parse(l.updatedAt) : 0),
};
const search = (l: LegalRow) => `${l.title} ${kindLabel(l.kind)} ${l.slug} ${l.brand?.name ?? "All brands"}`;
const noun: [string, string] = ["legal page", "legal pages"];

/** The muted tag of the list ("All brands", the page's type). */
const TAG = "inline-flex h-5 max-w-full min-w-0 shrink-0 items-center rounded-md bg-muted px-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium whitespace-nowrap";

/** "All brands" (muted tag) or the brand's name, one line. */
function AppliesTo({ row }: { row: LegalRow }) {
  if (!row.brand) return <span className={TAG}>All brands</span>;
  return <Truncate text={row.brand.name} />;
}

/** The page's type as the same muted tag; a long name is cut with … (full name in a tooltip). */
function KindTag({ row }: { row: LegalRow }) {
  if (!row.kind) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={TAG}>
      <Truncate text={kindLabel(row.kind)} />
    </span>
  );
}

/**
 * Configuration › Legal pages (design/legal-pages): the shared table, like Brands (search,
 * Type and Active filters, pager, Reload, phone cards). Title · Type · URL · Applies to · Active · Updated.
 * The row arrow opens its details (like Users): the page's facts and Edit (or Open), which goes to
 * the editor. ⋯ Edit, Delete. Buttons follow legal.create / edit / delete.
 */
export function LegalList({ loading: forceLoading }: { loading?: boolean }) {
  const router = useRouter();
  const can = useCanMany({ create: "legal.create", edit: "legal.edit", remove: "legal.delete" });
  const pages = useLoad(() => (forceLoading ? new Promise<LegalRow[]>(() => {}) : legalApi.list()));
  const [asking, setAsking] = useState<LegalRow | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: string) => setToast({ id: ++seq.current, text }), []);
  const list = pages.data;
  const table = useClientTable({ rows: list, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "title", dir: "asc" } });
  const open = (l: LegalRow) => router.push(`/configuration/legal-pages/${encodeURIComponent(l.id)}`);

  const activeSwitch = (l: LegalRow) => (
    <PopoverSwitch
      key={`${l.id}:${l.active}`}
      value={l.active}
      label={`${l.title} active`}
      lockedReason={can.edit ? null : "You can't change legal pages."}
      confirmTitle={`Turn off ${l.title}?`}
      confirmText="The websites stop showing it. You can turn it on again."
      save={async (on) => {
        const saved = await legalApi.setActive(l.id, on);
        pages.setData((x) => x?.map((y) => (y.id === l.id ? { ...y, active: saved.active ?? on, updatedAt: saved.updatedAt ?? y.updatedAt, updatedBy: saved.updatedBy ?? y.updatedBy } : y)) ?? x);
      }}
      onText={`${l.title} is on.`}
      offText={`${l.title} is off.`}
      say={say}
    />
  );
  const menu = (l: LegalRow): MenuItem[] => [
    { label: can.edit ? "Edit" : "Open", icon: <IconEdit />, onClick: () => open(l) },
    ...(can.remove ? ["separator" as const, { label: "Delete", icon: <IconTrash />, destructive: true, onClick: () => setAsking(l) }] : []),
  ];
  const updated = (l: LegalRow, compact: boolean) =>
    l.updatedAt ? (
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="whitespace-nowrap tabular-nums">{day(l.updatedAt)}</span>
        {!compact && byName(l.updatedBy) && <Truncate text={`by ${byName(l.updatedBy)}`} className={`mt-0.5 ${SMALL}`} />}
      </span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  /** The opened row (Users look): the page's facts, then Edit (Open without legal.edit) → the editor. No delete here. */
  const details = (stacked: boolean) =>
    function renderLegal(l: LegalRow) {
      const none = <span className="text-muted-foreground">—</span>;
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label="Legal page" className="min-w-0">
            <h3 className={HEAD}>Legal page</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Title</dt>
              <dd className="min-w-0 truncate font-medium">{l.title}</dd>
              <dt className="text-muted-foreground">Type</dt>
              <dd>{l.kind ? kindLabel(l.kind) : none}</dd>
              <dt className="text-muted-foreground">URL</dt>
              <dd className="min-w-0 truncate font-mono">{l.slug}</dd>
              <dt className="text-muted-foreground">Applies to</dt>
              <dd className="min-w-0 truncate">{l.brand ? l.brand.name : "All brands"}</dd>
            </dl>
          </section>
          <section aria-label="Status" className="min-w-0">
            <h3 className={HEAD}>Status</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Active</dt>
              <dd>{l.active ? "On · the websites show it" : <span className="text-muted-foreground">Off · the websites don&apos;t show it</span>}</dd>
              <dt className="text-muted-foreground">Last edited</dt>
              <dd className="tabular-nums">
                {l.updatedAt ? formatDateTime(l.updatedAt) : none}
                {l.updatedAt && byName(l.updatedBy) && <span className="text-muted-foreground"> by {byName(l.updatedBy)}</span>}
              </dd>
            </dl>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => open(l)}>
                <IconEdit />
                {can.edit ? "Edit" : "Open"}
              </Button>
            </div>
          </section>
        </div>
      );
    };

  const columns: DataTableColumn<LegalRow>[] = [
    {
      id: "title",
      label: "Title",
      minWidth: 240,
      sortable: true,
      sort: table.sortOf("title"),
      cell: (l) => <Truncate text={l.title} className="font-medium" />,
      skeleton: (i) => <Bone w={170 - ((i * 23) % 60)} h={10} />,
    },
    {
      id: "kind",
      label: "Type",
      width: "180px",
      sortable: true,
      sort: table.sortOf("kind"),
      cell: (l) => <KindTag row={l} />,
      skeleton: (i) => <Bone w={104 - ((i * 19) % 36)} h={20} r={6} />,
    },
    {
      id: "slug",
      label: "URL",
      width: "220px",
      sortable: true,
      sort: table.sortOf("slug"),
      cell: (l) => <Truncate text={l.slug} className="font-mono text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))]" />,
      skeleton: (i) => <Bone w={120 - ((i * 17) % 40)} h={10} />,
    },
    {
      id: "brand",
      label: "Applies to",
      width: "190px",
      sortable: true,
      sort: table.sortOf("brand"),
      cell: (l) => <AppliesTo row={l} />,
      skeleton: (i) => <Bone w={i % 3 === 0 ? 72 : 110 - ((i * 13) % 30)} h={i % 3 === 0 ? 20 : 10} r={i % 3 === 0 ? 6 : undefined} />,
    },
    { id: "status", label: "Active", width: "96px", sortable: true, sort: table.sortOf("status"), cell: activeSwitch, skeleton: () => <Bone w={36} h={20} r={10} /> },
    {
      id: "updated",
      label: "Updated",
      width: "150px",
      sortable: true,
      sort: table.sortOf("updated"),
      cell: (l, { compact }) => updated(l, compact),
      skeleton: (_i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={76} h={10} />
          {!compact && <Bone w={92} h={8} />}
        </span>
      ),
    },
  ];

  const newButton = can.create ? <MainButton label="New legal page" onClick={() => router.push("/configuration/legal-pages/new")} /> : undefined;
  const busy = pages.loading;
  const message = busy ? undefined : pages.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load legal pages"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={pages.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : list && list.length === 0 ? (
    <TableMessage icon={<IconLegal />} title="No legal pages yet" text={can.create ? "Add your first page, like a privacy policy." : "Legal pages will show here."} action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No legal page matches"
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
      <PageHeader title={TITLE} description={DESCRIPTION} action={newButton} />
      <DataTable
        tableId="config-legal-pages"
        label="Legal pages"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(l) => l.id}
        message={message}
        renderRowActions={(l) => <RowMenu name={l.title} items={menu(l)} />}
        renderDetails={details(false)}
        rowClickOpens
        rowFaded={(l) => !l.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search legal pages" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={pages.error ? 0 : table.total} noun={noun} href={(n) => `?page=${n}`} onPage={table.setPage} loading={busy} />}
        onReload={pages.refresh}
      />
      <ConfigPhone
        onReload={pages.refresh}
        table={table}
        filters={FILTERS}
        placeholder="Search legal pages"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((l) => ({
            key: l.id,
            faded: !l.active,
            topText: l.title,
            top: <Truncate text={l.title} />,
            status: activeSwitch(l),
            line: l.slug,
            meta: (
              <span className="flex min-w-0 flex-1 items-center gap-2 py-2 text-muted-foreground">
                {l.kind && <KindTag row={l} />}
                <AppliesTo row={l} />
                {l.updatedAt && <span className="shrink-0 tabular-nums">· {day(l.updatedAt)}</span>}
              </span>
            ),
            menu: <RowMenu name={l.title} items={menu(l)} />,
            details: details(true)(l),
          })) ?? null
        }
      />
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(null)}
          title={`Delete “${asking.title}”?`}
          description="The websites stop showing it at once. This can't be undone. To hide it for now, turn it off instead."
          confirmLabel="Delete"
          pendingLabel="Deleting…"
          destructive
          onConfirm={async () => {
            const l = asking;
            await legalApi.remove(l.id);
            pages.setData((x) => x?.filter((y) => y.id !== l.id) ?? x);
            say(`${l.title} is deleted.`);
          }}
        />
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
