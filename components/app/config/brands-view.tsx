"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { actionLogUrl, siteOf, type Brand } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { BrandSheet } from "./brand-sheet";
import {
  ActiveStatus,
  ConfigFilterBar,
  ConfigPhone,
  CopyButton,
  count,
  day,
  detailsGrid,
  HEAD,
  IconCloudCross,
  IconCopyB,
  IconEdit,
  IconGlobal,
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

const FILTERS: FilterSpec<Brand>[] = [
  { id: "status", label: "Status", options: [{ value: "on", label: "Active" }, { value: "off", label: "Inactive" }], value: (b) => (b.active ? "on" : "off") },
];
const SORTS = {
  name: (b: Brand) => b.name,
  key: (b: Brand) => b.publicId,
  requests: (b: Brand) => b.requestCount,
  status: (b: Brand) => (b.active ? 0 : 1),
  added: (b: Brand) => b.createdAt ?? "",
};
const search = (b: Brand) => `${b.name} ${siteOf(b)} ${b.publicId}`;
const noun: [string, string] = ["brand", "brands"];
const snippet = (key: string) => `<input type="hidden" name="brand" value="${key}" />`;

/** Brands (SPEC §5): logo + name + site, Brand ID with copy, the code to send in the opened row. */
export function BrandsView({ brands, failed, loading }: { brands: Brand[] | null; failed?: boolean; loading?: boolean }) {
  const router = useRouter();
  const actions = useConfigActions("brands");
  const say = actions.say;
  const [sheet, setSheet] = useState<{ open: boolean; brand: Brand | null; n: number }>({ open: false, brand: null, n: 0 });
  const openSheet = (brand: Brand | null) => setSheet((s) => ({ open: true, brand, n: s.n + 1 }));
  const table = useClientTable({ rows: brands, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "name", dir: "asc" } });

  const copyKey = (b: Brand) =>
    void navigator.clipboard.writeText(b.publicId).then(
      () => say(`Copied ${b.publicId}.`),
      () => say("Could not copy. Select the text and copy it.")
    );

  const columns: DataTableColumn<Brand>[] = [
    // Brand ID first (owner), then the brand; users can still move them.
    {
      id: "key",
      label: "Brand ID",
      width: "190px",
      sortable: true,
      sort: table.sortOf("key"),
      cell: (b) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-mono text-[length:calc(12px*var(--aw-text-scale))]">{b.publicId}</span>
          <CopyButton text={b.publicId} label="Copy brand ID" done={`Copied ${b.publicId}.`} say={say} />
        </span>
      ),
      skeleton: () => <Bone w={96} h={10} />,
    },
    {
      id: "name",
      label: "Brand",
      sortable: true,
      sort: table.sortOf("name"),
      cell: (b, { compact }) => (
        <span className="flex min-w-0 items-center gap-[9px]">
          <BrandLogo brand={b} size={compact ? 20 : 26} />
          <span className="flex min-w-0 flex-col leading-tight">
            <Truncate text={b.name} className="font-medium" />
            {!compact && <Truncate text={siteOf(b)} className={SMALL} />}
          </span>
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex items-center gap-[9px]">
          <Bone w={compact ? 20 : 26} h={compact ? 20 : 26} r={6} />
          <span className="flex flex-col gap-[5px]">
            <Bone w={110 - ((i * 13) % 40)} />
            {!compact && <Bone w={120 - ((i * 23) % 40)} h={8} />}
          </span>
        </span>
      ),
    },
    {
      id: "requests",
      label: "Requests",
      width: "120px",
      sortable: true,
      sort: table.sortOf("requests"),
      cell: (b) => <span className={cn("tabular-nums", !b.requestCount && "text-muted-foreground")}>{count(b.requestCount)}</span>,
      skeleton: () => <Bone w={40} h={10} />,
    },
    { id: "status", label: "Status", width: "120px", sortable: true, sort: table.sortOf("status"), cell: (b) => <ActiveStatus active={b.active} />, skeleton: () => <Bone w={64} h={12} r={4} /> },
    { id: "added", label: "Added", width: "150px", sortable: true, sort: table.sortOf("added"), cell: (b) => <span className="tabular-nums">{day(b.createdAt)}</span>, skeleton: () => <Bone w={74} h={10} /> },
  ];

  const menu = (b: Brand): MenuItem[] => [
    { label: "Edit", icon: <IconEdit />, onClick: () => openSheet(b) },
    { label: "Copy brand ID", icon: <IconCopyB />, onClick: () => copyKey(b) },
    { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(b.id)) },
    "separator",
    b.active
      ? {
          label: "Deactivate",
          icon: <IconOff />,
          destructive: true,
          onClick: () =>
            actions.deactivate(
              b.id,
              b.name,
              `Its website can't send new requests.${b.requestCount ? ` Its ${count(b.requestCount)} ${b.requestCount === 1 ? "request keeps" : "requests keep"} the brand.` : ""} You can activate it again.`
            ),
        }
      : { label: "Activate", icon: <IconOn />, onClick: () => void actions.activate(b.id, b.name) },
  ];

  const details = (stacked: boolean) =>
    function renderBrand(b: Brand) {
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label="Brand" className="min-w-0">
            <h3 className={HEAD}>Brand</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Website</dt>
              <dd className="min-w-0 truncate">
                <a href={b.websiteUrl} target="_blank" rel="noreferrer" className="font-medium underline-offset-2 hover:underline">
                  {b.websiteUrl}
                </a>
              </dd>
              <dt className="text-muted-foreground">Brand ID</dt>
              <dd className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-mono">{b.publicId}</span>
                <CopyButton text={b.publicId} label="Copy brand ID" done={`Copied ${b.publicId}.`} say={say} />
              </dd>
              <dt className="text-muted-foreground">Added</dt>
              <dd className="tabular-nums">{day(b.createdAt)}</dd>
              <dt className="text-muted-foreground">Requests</dt>
              <dd className="tabular-nums">
                {count(b.requestCount)}
              </dd>
            </dl>
          </section>
          <section aria-label="Send it with every request" className="min-w-0">
            <h3 className={HEAD}>Send it with every request</h3>
            <p className="text-[length:calc(12.5px*var(--aw-text-scale))] leading-normal text-muted-foreground">
              The booking form on this website sends the Brand ID with each request. Give it to the person who builds the website.
            </p>
            <div className="mt-2 flex min-w-0 items-center gap-2 rounded-(--radius-control) border bg-background py-1.5 pr-1.5 pl-3">
              <code className="min-w-0 flex-1 overflow-x-auto font-mono text-[length:calc(11.5px*var(--aw-text-scale))] whitespace-nowrap">
                <span className="text-muted-foreground">&lt;input type=&quot;hidden&quot; name=&quot;brand&quot; value=&quot;</span>
                {b.publicId}
                <span className="text-muted-foreground">&quot; /&gt;</span>
              </code>
              <CopyButton text={snippet(b.publicId)} label="Copy the code" done="Copied the code." say={say} />
            </div>
          </section>
        </div>
      );
    };

  const newButton = <MainButton label="New brand" onClick={() => openSheet(null)} />;
  const busy = Boolean(loading);
  const message = busy ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load brands"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={() => router.refresh()}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : brands && brands.length === 0 ? (
    <TableMessage icon={<IconGlobal />} title="No brands yet" text="Add your first website." action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No brand matches"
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
      <PageHeader title="Brands" description="Your websites. Each request and order records the brand it came from." action={newButton} />
      <DataTable
        tableId="config-brands"
        label="Brands"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(b) => b.id}
        skeletonRows={5}
        message={message}
        renderDetails={details(false)}
        rowClickOpens
        renderRowActions={(b) => <RowMenu name={b.name} items={menu(b)} />}
        rowFaded={(b) => !b.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search name or website" />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={failed ? 0 : table.total} noun={noun} href={(p) => `?page=${p}`} onPage={table.setPage} loading={busy} />}
      />
      <ConfigPhone
        table={table}
        filters={FILTERS}
        placeholder="Search name or website"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((b) => ({
            key: b.id,
            faded: !b.active,
            topText: b.name,
            top: (
              <>
                <BrandLogo brand={b} size={22} />
                <Truncate text={b.name} />
              </>
            ),
            status: <ActiveStatus active={b.active} small />,
            line: siteOf(b),
            meta: (
              <>
                <span className="shrink-0 font-mono">{b.publicId}</span>
                <span className="truncate text-muted-foreground tabular-nums">
                  {count(b.requestCount)} {b.requestCount === 1 ? "request" : "requests"}
                </span>
              </>
            ),
            menu: <RowMenu name={b.name} items={menu(b)} />,
            details: details(true)(b),
          })) ?? null
        }
      />
      <BrandSheet
        key={sheet.n}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        brand={sheet.brand}
        say={say}
        onSaved={(text) => {
          say(text);
          router.refresh();
        }}
      />
      {actions.dialogs}
    </>
  );
}
