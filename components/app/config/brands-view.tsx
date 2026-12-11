"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconCalendar, IconRefresh } from "@/components/app/data-table/dt-icons";
import { OptionList } from "@/components/app/data-table/filter-chip";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { IconChevronDown } from "@/components/app/icons";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { actionLogUrl, activePath, brandRefetchPath, siteOf, type Brand, type BrandStats, type BrandStatsLine, type StatPoint } from "@/lib/config";
import { BrandLogo } from "./brand-logo";
import { BrandSheet } from "./brand-sheet";
import { useCanMany } from "@/components/app/permissions";
import { Sparkline, TrendCell } from "./sparkline";
import {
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
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (b) => (b.active ? "on" : "off") },
];
const search = (b: Brand) => `${b.name} ${siteOf(b)} ${b.publicId}`;
const noun: [string, string] = ["brand", "brands"];
const snippet = (key: string) => `<input type="hidden" name="brand" value="${key}" />`;

const toPoints = (l: BrandStatsLine): StatPoint[] => l.series.map((q) => ({ start: q.start, visits: 0, requests: q.requests }));
/** "Q4: 343 · −20% on Q3": the last quarter so far (this year) or Q4, against the one before. */
function quarterLine(l: BrandStatsLine, year: number): string {
  const now = new Date();
  const last = year === now.getUTCFullYear() ? Math.floor(now.getUTCMonth() / 3) : year < now.getUTCFullYear() ? 3 : 0;
  const q = l.series[last]?.requests ?? 0;
  const before = last > 0 ? (l.series[last - 1]?.requests ?? 0) : 0;
  const change = last > 0 && before > 0 ? ` · ${q >= before ? "+" : "−"}${Math.abs(Math.round(((q - before) / before) * 100))}% on Q${last}` : "";
  return `Q${last + 1}: ${count(q)}${change}`;
}
function requestBones(i: number, { compact }: { compact: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="flex flex-1 flex-col gap-[calc(var(--aw-px)*5)]">
        <Bone w={44 - ((i * 7) % 12)} h={11} />
        {!compact && <Bone w={100 - ((i * 13) % 30)} h={8} />}
      </span>
      <Bone w={120} h={compact ? 22 : 30} r={4} />
    </span>
  );
}

/** The year of the Requests column (toolbar chip; ?year= in the URL). */
function YearChip({ year, years, onChange }: { year: number; years: number[]; onChange: (y: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span data-aw-control className="inline-flex h-[calc(var(--aw-px)*30)] items-center rounded-(--radius-control) border border-dashed border-foreground/22 text-xs whitespace-nowrap text-muted-foreground hover:bg-muted">
      <ToolbarPopover
        label="Year"
        open={open}
        onOpenChange={setOpen}
        className="w-40"
        trigger={
          <button type="button" aria-label={`Requests year: ${year}`} className="flex h-full items-center gap-[calc(var(--aw-px)*5)] rounded-(--radius-control) pr-1.5 pl-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <IconCalendar className="size-3.5" />
            <b className="font-semibold text-foreground tabular-nums">{year}</b>
            <IconChevronDown className="size-3" />
          </button>
        }
      >
        <OptionList
          options={years.map((y) => ({ value: String(y), label: String(y) }))}
          value={String(year)}
          placeholder="Year"
          onPick={(v) => {
            setOpen(false);
            if (v) onChange(Number(v));
          }}
        />
      </ToolbarPopover>
    </span>
  );
}

/**
 * Brands v2 (owner approved): logo + name + site, Brand ID with copy, Requests
 * per quarter (the shared trend cell), Added, the Active switch last (popover on
 * OFF). ⋯: Edit · Fetch again (saves the website's logo at once) · Copy brand ID
 * · Show in action log. No delete. The code to send in the opened row.
 */
export function BrandsView({
  brands,
  stats,
  year,
  failed,
  loading,
}: {
  brands: Brand[] | null;
  /** GET /config/brands/stats?year= (null: not loaded). */
  stats?: BrandStats | null;
  /** The Requests year; 0 in the loader. */
  year: number;
  failed?: boolean;
  loading?: boolean;
}) {
  const router = useRouter();
  // Permissions: hide what this user can't do (the server checks again).
  const may = useCanMany({ create: "brands.create", edit: "brands.edit", disable: "brands.disable", log: "action-log.view" });
  const [yearPending, startYear] = useTransition();
  const statsBusy = Boolean(loading || yearPending);
  const lines = useMemo(() => new Map((stats?.brands ?? []).map((l) => [l.brandId, l])), [stats]);
  const statOf = (id: string) => lines.get(id) ?? null;
  // The loader is prerendered: no clock there (year 0 = not known yet).
  const thisYear = loading ? year : new Date().getFullYear();
  const firstYear = Math.min(thisYear, ...(brands ?? []).map((b) => (b.createdAt ? new Date(b.createdAt).getFullYear() : thisYear)));
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
  const onYear = (y: number) => startYear(() => router.push(y === thisYear ? "/configuration/brands" : `/configuration/brands?year=${y}`, { scroll: false }));
  const SORTS = useMemo(
    () => ({
      name: (b: Brand) => b.name,
      key: (b: Brand) => b.publicId,
      requests: (b: Brand) => -(lines.get(b.id)?.requests ?? 0),
      status: (b: Brand) => (b.active ? 0 : 1),
      added: (b: Brand) => b.createdAt ?? "",
    }),
    [lines]
  );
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

  /** ⋯ › Fetch again (owner): the server reads the website's logo again and saves it at once; a toast says what happened. */
  // After Fetch again: a new address for that logo, so the browser asks the server again.
  const [logoVersion, setLogoVersion] = useState<Record<string, number>>({});
  const fetchAgain = async (b: Brand) => {
    say(`Reading ${siteOf(b)}…`);
    try {
      const r = await api<{ logoUpdated?: boolean; nameUpdated?: boolean; brand?: Brand }>(brandRefetchPath(b.id), { method: "POST" });
      say(
        r.logoUpdated
          ? `Logo updated for ${r.brand?.name ?? b.name}.${r.nameUpdated ? " The name too." : ""}`
          : r.nameUpdated
            ? `Name updated to ${r.brand?.name ?? b.name}. The logo was the same.`
            : `No new logo found on ${siteOf(b)}.`
      );
      setLogoVersion((v) => ({ ...v, [b.id]: Date.now() }));
      router.refresh();
    } catch (err) {
      say(err instanceof ApiError && err.code === "logo_not_found" ? `No new logo found on ${siteOf(b)}.` : `Couldn't reach ${siteOf(b)}. Try again later.`);
    }
  };

  /** ON saves at once, OFF asks in the small popover (no Deactivate in the menu). */
  const activeSwitch = (b: Brand) => {
    const n = statOf(b.id)?.requests ?? b.requestCount;
    return (
      <PopoverSwitch
        key={`${b.id}:${b.active}`}
        value={b.active}
        label={`${b.name} active`}
        lockedReason={may.disable ? null : "You can't turn brands on or off"}
        confirmTitle={`Turn off ${b.name}?`}
        confirmText={`Its website can't send new requests.${n ? ` Its ${count(n)} ${n === 1 ? "request keeps" : "requests keep"} the brand.` : ""} You can turn it on again.`}
        save={(on) => api(activePath("brands", b.id, on), { method: "POST" })}
        onText={`${b.name} is on.`}
        offText={`${b.name} is off.`}
        say={say}
      />
    );
  };
  const requestsCell = (b: Brand, compact: boolean, small = false) => {
    const line = statOf(b.id);
    if (!line) return <span className="text-muted-foreground">—</span>;
    const none = line.requests === 0;
    return (
      <TrendCell
        total={none ? null : count(line.requests)}
        empty="No requests yet"
        sub={none ? `in ${year}` : quarterLine(line, year)}
        compact={compact}
        chart={
          <Sparkline
            points={toPoints(line)}
            bucket="quarter"
            metric="requests"
            active={b.active}
            width={small ? 96 : 120}
            height={small ? 24 : compact ? 22 : 30}
            label={`${b.name}: ${count(line.requests)} requests in ${year}`}
          />
        }
      />
    );
  };

  const columns: DataTableColumn<Brand>[] = [
    {
      id: "name",
      label: "Brand",
      minWidth: 200,
      sortable: true,
      sort: table.sortOf("name"),
      cell: (b, { compact }) => (
        <span className="flex min-w-0 items-center gap-[calc(var(--aw-px)*9)]">
          <BrandLogo brand={b} size={compact ? 20 : 26} version={logoVersion[b.id]} />
          <span className="flex min-w-0 flex-col leading-tight">
            <Truncate text={b.name} className="font-medium" />
            {!compact && <Truncate text={siteOf(b)} className={SMALL} />}
          </span>
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex items-center gap-[calc(var(--aw-px)*9)]">
          <Bone w={compact ? 20 : 26} h={compact ? 20 : 26} r={6} />
          <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
            <Bone w={110 - ((i * 13) % 40)} />
            {!compact && <Bone w={120 - ((i * 23) % 40)} h={8} />}
          </span>
        </span>
      ),
    },
    {
      id: "key",
      label: "Brand ID",
      width: "168px",
      sortable: true,
      sort: table.sortOf("key"),
      cell: (b) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-mono text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))]">{b.publicId}</span>
          <CopyButton text={b.publicId} label="Copy brand ID" done={`Copied ${b.publicId}.`} say={say} />
        </span>
      ),
      skeleton: () => <Bone w={96} h={10} />,
    },
    {
      id: "requests",
      label: year ? `Requests · ${year}` : "Requests",
      width: "280px",
      sortable: true,
      sort: table.sortOf("requests"),
      cell: (b, { compact }) => (statsBusy ? requestBones(0, { compact }) : requestsCell(b, compact)),
      skeleton: requestBones,
    },
    { id: "added", label: "Added", width: "128px", sortable: true, sort: table.sortOf("added"), cell: (b) => <span className="tabular-nums">{day(b.createdAt)}</span>, skeleton: () => <Bone w={74} h={10} /> },
    {
      id: "status",
      label: "Active",
      width: "96px",
      sortable: true,
      sort: table.sortOf("status"),
      cell: (b) => activeSwitch(b),
      skeleton: () => <Bone w={36} h={20} r={10} />,
    },
  ];

  const menu = (b: Brand): MenuItem[] => [
    ...(may.edit
      ? [
          { label: "Edit", icon: <IconEdit />, onClick: () => openSheet(b) },
          { label: "Fetch again", icon: <IconRefresh />, onClick: () => void fetchAgain(b) },
        ]
      : []),
    { label: "Copy brand ID", icon: <IconCopyB />, onClick: () => copyKey(b) },
    ...(may.log ? [{ label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(b.id)) }] : []),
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
                {count(statOf(b.id)?.requests ?? b.requestCount)} <span className="text-muted-foreground">· {year}</span>
              </dd>
            </dl>
          </section>
          <section aria-label="Send it with every request" className="min-w-0">
            <h3 className={HEAD}>Send it with every request</h3>
            <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] leading-normal text-muted-foreground">
              The booking form on this website sends the Brand ID with each request. Give it to the person who builds the website.
            </p>
            <div className="mt-2 flex min-w-0 items-center gap-2 rounded-(--radius-control) border bg-background py-1.5 pr-1.5 pl-3">
              <code className="min-w-0 flex-1 overflow-x-auto font-mono text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] whitespace-nowrap">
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

  const newButton = may.create ? <MainButton label="New brand" onClick={() => openSheet(null)} /> : undefined;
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
      <PageHeader title="Brands" description="Your websites. Each request records the brand it came from." action={newButton} />
      <DataTable
        tableId="config-brands"
        label="Brands"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(b) => b.id}
        message={message}
        renderDetails={details(false)}
        rowClickOpens
        renderRowActions={(b) => <RowMenu name={b.name} items={menu(b)} />}
        rowFaded={(b) => !b.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search name or website" first={year ? <YearChip year={year} years={years} onChange={onYear} /> : <Bone w={78} h={30} r={6} />} />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={failed ? 0 : table.total} noun={noun} href={(p) => `?page=${p}`} onPage={table.setPage} loading={busy} />}
        onReload="refresh"
      />
      <ConfigPhone
        onReload="refresh"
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
                <BrandLogo brand={b} size={22} version={logoVersion[b.id]} />
                <Truncate text={b.name} />
              </>
            ),
            status: activeSwitch(b),
            line: siteOf(b),
            meta: (
              <span className="min-w-0 flex-1 py-1.5">{statsBusy ? <Bone w={160} h={12} className="my-1.5" /> : requestsCell(b, false, true)}</span>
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
        onSaved={(text) => {
          say(text);
          router.refresh();
        }}
      />
      {actions.dialogs}
    </>
  );
}
