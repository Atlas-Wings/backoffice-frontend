"use client";

import { useRouter } from "next/navigation";
import {
  ConfigFilterBar,
  ConfigPhone,
  day,
  IconCloudCross,
  IconEdit,
  IconSearchStatus,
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
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { useLoad } from "@/components/app/products/parts";
import { Button } from "@/components/ui/button";
import { AUDIENCES, audienceLabel, emailTemplatesApi, type Audience, type TemplateRow } from "@/lib/email-templates";
import { cn } from "@/lib/utils";
import { IconEmailTemplates } from "./icons";

const TITLE = "Email templates";
const DESCRIPTION = "Every email the system sends. Change the words and the look; saving uses it for the next emails.";
export const EMAIL_TEMPLATES = "/configuration/email-templates";
const FILTERS: FilterSpec<TemplateRow>[] = [
  { id: "audience", label: "Sent to", options: AUDIENCES, value: (t) => t.audience },
  { id: "status", label: "Status", options: [{ value: "custom", label: "Customised" }, { value: "default", label: "Default" }], value: (t) => (t.customised ? "custom" : "default") },
];
const ORDER: Record<Audience, number> = { customer: 0, staff: 1, user: 2 };
const SORTS = {
  name: (t: TemplateRow) => t.name,
  audience: (t: TemplateRow) => ORDER[t.audience],
  status: (t: TemplateRow) => (t.customised ? 0 : 1),
  // Newest first on the first click; never edited last.
  updated: (t: TemplateRow) => -(t.updatedAt ? Date.parse(t.updatedAt) : 0),
};
const search = (t: TemplateRow) => `${t.name} ${t.trigger} ${audienceLabel(t.audience)} ${t.customised ? "customised" : "default"}`;
const noun: [string, string] = ["email", "emails"];

/** Who gets it: a small tag, one colour per audience. */
const TAG = "inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium whitespace-nowrap";
const AUDIENCE_TONE: Record<Audience, string> = {
  customer: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  staff: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  user: "bg-muted text-foreground",
};
export function AudienceTag({ audience }: { audience: Audience }) {
  return <span className={cn(TAG, AUDIENCE_TONE[audience])}>{audienceLabel(audience)}</span>;
}
/** Customised (amber dot) or Default (muted). */
export function StatusTag({ customised }: { customised: boolean }) {
  return customised ? (
    <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
      <span aria-hidden className="size-2 rounded-full bg-amber-500" />
      Customised
    </span>
  ) : (
    <span className="whitespace-nowrap text-muted-foreground">Default</span>
  );
}

/**
 * Configuration › Email templates (design/batch-22): the shared table like Legal pages (search, Sent to
 * and Status filters, pager, Reload, phone cards). Name (+ when it is sent) · Sent to · Status · Last edited.
 * A row opens the editor. No New / Delete: the list is the emails the system sends.
 */
export function TemplateList({ loading: forceLoading }: { loading?: boolean }) {
  const router = useRouter();
  const rows = useLoad(() => (forceLoading ? new Promise<TemplateRow[]>(() => {}) : emailTemplatesApi.list()));
  const list = rows.data;
  const table = useClientTable({ rows: list, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "audience", dir: "asc" } });
  const open = (t: TemplateRow) => router.push(`${EMAIL_TEMPLATES}/${encodeURIComponent(t.key)}`);
  const menu = (t: TemplateRow): MenuItem[] => [{ label: "Edit", icon: <IconEdit />, onClick: () => open(t) }];
  const edited = (t: TemplateRow, compact: boolean) =>
    t.updatedAt ? (
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="whitespace-nowrap tabular-nums">{day(t.updatedAt)}</span>
        {!compact && t.updatedBy && <Truncate text={`by ${t.updatedBy.name}`} className={`mt-0.5 ${SMALL}`} />}
      </span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  const columns: DataTableColumn<TemplateRow>[] = [
    {
      id: "name",
      label: "Email",
      minWidth: 260,
      sortable: true,
      sort: table.sortOf("name"),
      cell: (t, { compact }) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <Truncate text={t.name} className="font-medium" />
          {!compact && <Truncate text={t.trigger} className={`mt-0.5 ${SMALL}`} />}
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={150 - ((i * 23) % 50)} h={10} />
          {!compact && <Bone w={200 - ((i * 17) % 60)} h={8} />}
        </span>
      ),
    },
    { id: "audience", label: "Sent to", width: "130px", sortable: true, sort: table.sortOf("audience"), cell: (t) => <AudienceTag audience={t.audience} />, skeleton: (i) => <Bone w={64 - ((i * 7) % 16)} h={20} r={6} /> },
    { id: "status", label: "Status", width: "140px", sortable: true, sort: table.sortOf("status"), cell: (t) => <StatusTag customised={t.customised} />, skeleton: (i) => <Bone w={i % 3 ? 52 : 84} h={10} /> },
    {
      id: "updated",
      label: "Last edited",
      width: "150px",
      sortable: true,
      sort: table.sortOf("updated"),
      cell: (t, { compact }) => edited(t, compact),
      skeleton: (_i, { compact }) => (
        <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
          <Bone w={76} h={10} />
          {!compact && <Bone w={92} h={8} />}
        </span>
      ),
    },
  ];

  const busy = rows.loading;
  const message = busy ? undefined : rows.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load the email templates"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={rows.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : list && list.length === 0 ? (
    <TableMessage icon={<IconEmailTemplates />} title="No emails yet" text="The emails the system sends will show here." />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No email matches"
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
      <PageHeader title={TITLE} description={DESCRIPTION} />
      <DataTable
        tableId="config-email-templates"
        label="Email templates"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(t) => t.key}
        message={message}
        renderRowActions={(t) => <RowMenu name={t.name} items={menu(t)} />}
        onRowClick={open}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search emails" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={rows.error ? 0 : table.total} noun={noun} href={(n) => `?page=${n}`} onPage={table.setPage} loading={busy} />}
        onReload={rows.refresh}
      />
      <ConfigPhone
        onReload={rows.refresh}
        table={table}
        filters={FILTERS}
        placeholder="Search emails"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((t) => ({
            key: t.key,
            faded: false,
            topText: t.name,
            top: <Truncate text={t.name} />,
            status: <StatusTag customised={t.customised} />,
            line: t.trigger,
            meta: (
              <span className="flex min-w-0 flex-1 items-center gap-2 py-2 text-muted-foreground">
                <AudienceTag audience={t.audience} />
                {t.updatedAt && <span className="shrink-0 tabular-nums">· {day(t.updatedAt)}</span>}
              </span>
            ),
            menu: <RowMenu name={t.name} items={menu(t)} />,
          })) ?? null
        }
      />
    </>
  );
}
