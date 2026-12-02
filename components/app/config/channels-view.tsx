"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { actionLogUrl, CHANNEL_MEMORY_DAYS, rangeLabel, rangeQuery, type Brand, type Channel, type ChannelLine, type ChannelStats, type DateRange } from "@/lib/config";
import { DateRangeChip, DateRangePhone } from "./date-range";
import { Sparkline } from "./sparkline";
import { ChannelSheet } from "./channel-sheet";
import {
  ActiveStatus,
  bones2,
  ConfigFilterBar,
  ConfigPhone,
  count,
  detailsGrid,
  HEAD,
  IconCloudCross,
  IconEdit,
  IconHierarchy,
  IconLink,
  IconLockB,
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
import { LinkBuilder } from "./link-builder";

const FILTERS: FilterSpec<Channel>[] = [
  { id: "status", label: "Status", options: [{ value: "on", label: "Active" }, { value: "off", label: "Inactive" }], value: (c) => (c.active ? "on" : "off") },
];
/** Visits → requests, as "6.8%". */
const rate = (l: ChannelLine) => `${((l.requests / Math.max(1, l.visits)) * 100).toFixed(1)}%`;
function visitsBones(i: number, { compact }: { compact: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="flex flex-1 flex-col gap-[5px]">
        <Bone w={52 - ((i * 7) % 16)} h={11} />
        {!compact && <Bone w={110 - ((i * 13) % 30)} h={8} />}
      </span>
      <Bone w={120} h={compact ? 22 : 30} r={4} />
    </span>
  );
}
const search = (c: Channel) => `${c.name} ${c.code}`;
const noun: [string, string] = ["channel", "channels"];
/** The small line under a channel's name. */
const lineOf = (c: Channel) => (c.builtIn ? (c.code === "seo" ? "No tracking link, came from a search engine." : "No tracking link and not from a search engine.") : "Tracking links only");

function BuiltIn() {
  return (
    <span className="ml-1.5 inline-flex shrink-0 items-center gap-0.5 rounded-[5px] bg-muted px-1.5 py-px text-[length:calc(10.5px*var(--aw-text-scale))] font-medium text-muted-foreground">
      <IconLockB className="size-[11px]" />
      Built in
    </span>
  );
}
function CodeChip({ code }: { code: string }) {
  return <span className="inline-flex h-5 max-w-full items-center truncate rounded-[min(var(--radius-control),6px)] border bg-muted px-[7px] font-mono text-[length:calc(11.5px*var(--aw-text-scale))]">{code}</span>;
}

/** Channels (SPEC §6): Direct and SEO locked; the link builder. */
export function ChannelsView({
  channels,
  brands,
  stats,
  range,
  failed,
  loading,
}: {
  channels: Channel[] | null;
  brands: Brand[];
  /** GET /config/channels/stats for `range` (null: not loaded). */
  stats: ChannelStats | null;
  range: DateRange;
  failed?: boolean;
  loading?: boolean;
}) {
  const router = useRouter();
  const [rangePending, startRange] = useTransition();
  const statsBusy = Boolean(loading || rangePending);
  const byId = useMemo(() => new Map((stats?.channels ?? []).map((l) => [l.channelId, l])), [stats]);
  const statOf = (id: string) => byId.get(id) ?? null;
  // The date range lives in the URL (?range= or ?from=&to=); the server sends the new numbers.
  const onRange = (r: DateRange) => {
    const q = rangeQuery(r);
    startRange(() => router.push(q ? `/configuration/channels?${q}` : "/configuration/channels", { scroll: false }));
  };
  // Direct and SEO first (like the server), then by name. Visits: high → low first.
  const sorts = useMemo(
    () => ({
      name: (c: Channel) => `${c.builtIn ? 0 : 1}${c.name}`,
      code: (c: Channel) => c.code,
      visits: (c: Channel) => -(byId.get(c.id)?.visits ?? 0),
      status: (c: Channel) => (c.active ? 0 : 1),
    }),
    [byId]
  );
  const actions = useConfigActions("channels");
  const say = actions.say;
  const [sheet, setSheet] = useState<{ open: boolean; channel: Channel | null; n: number }>({ open: false, channel: null, n: 0 });
  const [builder, setBuilder] = useState<{ open: boolean; channelId: string | null; n: number }>({ open: false, channelId: null, n: 0 });
  const openSheet = (channel: Channel | null) => setSheet((s) => ({ open: true, channel, n: s.n + 1 }));
  const openBuilder = (channelId: string | null) => setBuilder((s) => ({ open: true, channelId, n: s.n + 1 }));
  const table = useClientTable({ rows: channels, search, filters: FILTERS, sorts, defaultSort: { key: "name", dir: "asc" } });

  const columns: DataTableColumn<Channel>[] = [
    {
      id: "name",
      label: "Channel",
      sortable: true,
      sort: table.sortOf("name"),
      cell: (c, { compact }) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="flex min-w-0 items-center">
            <Truncate text={c.name} className="font-medium" />
            {c.builtIn && <BuiltIn />}
          </span>
          {!compact && <Truncate text={lineOf(c)} className={SMALL} />}
        </span>
      ),
      skeleton: bones2(110, 190),
    },
    { id: "code", label: "Code", width: "140px", sortable: true, sort: table.sortOf("code"), cell: (c) => <CodeChip code={c.code} />, skeleton: () => <Bone w={56} h={18} r={6} /> },
    {
      id: "visits",
      label: `Visits · ${rangeLabel(range)}`,
      width: "300px",
      sortable: true,
      sort: table.sortOf("visits"),
      cell: (c, { compact }) => {
        if (statsBusy) return visitsBones(0, { compact });
        const line = statOf(c.id);
        if (!line) return <span className="text-muted-foreground">—</span>;
        const none = line.visits === 0;
        return (
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              {none ? (
                <span className="truncate text-muted-foreground">No visits yet</span>
              ) : (
                <span className="truncate text-[length:calc(13.5px*var(--aw-text-scale))] font-semibold tabular-nums">{count(line.visits)}</span>
              )}
              {!compact && (
                <span className={cn(SMALL, "truncate tabular-nums")}>
                  {none ? "No visits in this period" : `${count(line.requests)} ${line.requests === 1 ? "request" : "requests"} · ${rate(line)}`}
                </span>
              )}
            </span>
            <Sparkline points={line.series} bucket={stats?.bucket ?? "day"} active={c.active} height={compact ? 22 : 30} label={`${c.name}: ${count(line.visits)} visits, ${rangeLabel(range)}`} />
          </span>
        );
      },
      skeleton: visitsBones,
    },
    { id: "status", label: "Status", width: "120px", sortable: true, sort: table.sortOf("status"), cell: (c) => <ActiveStatus active={c.active} />, skeleton: () => <Bone w={64} h={12} r={4} /> },
  ];

  const menu = (c: Channel): MenuItem[] =>
    c.builtIn
      ? [
          { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(c.id)) },
          "separator",
          { label: "Deactivate", icon: <IconOff />, disabled: true, reason: "Built-in channels are always on." },
        ]
      : [
          { label: "Edit", icon: <IconEdit />, onClick: () => openSheet(c) },
          { label: "Make a tracking link", icon: <IconLink />, disabled: !c.active, reason: c.active ? undefined : "Activate it first.", onClick: () => openBuilder(c.id) },
          { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(c.id)) },
          "separator",
          c.active
            ? {
                label: "Deactivate",
                icon: <IconOff />,
                destructive: true,
                onClick: () =>
                  actions.deactivate(
                    c.id,
                    c.name,
                    "No new tracking links, and its links stop counting new visits. Old requests keep this channel."
                  ),
              }
            : { label: "Activate", icon: <IconOn />, onClick: () => void actions.activate(c.id, c.name) },
        ];

  const details = (stacked: boolean) =>
    function renderChannel(c: Channel) {
      return (
        <div className={detailsGrid(stacked)}>
          <section aria-label="Channel" className="min-w-0">
            <h3 className={HEAD}>Channel</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Code</dt>
              <dd>
                <CodeChip code={c.code} />
              </dd>
              <dt className="text-muted-foreground">Visits</dt>
              <dd className="tabular-nums">
                {count(statOf(c.id)?.visits ?? 0)} <span className="text-muted-foreground">· {rangeLabel(range)}</span>
              </dd>
              <dt className="text-muted-foreground">Requests</dt>
              <dd className="tabular-nums">
                {count(statOf(c.id)?.requests ?? 0)} <span className="text-muted-foreground">· {rangeLabel(range)}</span>
              </dd>
            </dl>
          </section>
          <section aria-label="How it counts" className="min-w-0">
            <h3 className={HEAD}>How it counts</h3>
            <p className="text-[length:calc(12.5px*var(--aw-text-scale))] leading-normal text-muted-foreground">
              {c.builtIn
                ? `${lineOf(c)} It can't be edited or turned off.`
                : `A visitor who opens one of its links counts for ${c.name} for ${CHANNEL_MEMORY_DAYS} days.`}
            </p>
            {!c.builtIn && c.active && (
              <Button variant="outline" size="sm" className="mt-2" onClick={() => openBuilder(c.id)}>
                <IconLink />
                Make a tracking link
              </Button>
            )}
          </section>
        </div>
      );
    };

  const newButton = <MainButton label="New channel" onClick={() => openSheet(null)} />;
  const busy = Boolean(loading);
  const message = busy ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load channels"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={() => router.refresh()}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : channels && channels.length === 0 ? (
    <TableMessage icon={<IconHierarchy />} title="No channels yet" text="Add your first channel, like Instagram or Google Ads." action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No channel matches"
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
      <PageHeader
        title="Channels"
        description="Where your visitors come from. Make a tracking link for each ad or post."
        action={
          <div className="flex gap-2">
            <MainButton label="Tracking link" outline icon={<IconLink />} onClick={() => openBuilder(null)} />
            {newButton}
          </div>
        }
      />
      <DataTable
        tableId="config-channels"
        label="Channels"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(c) => c.id}
        skeletonRows={8}
        message={message}
        renderDetails={details(false)}
        rowClickOpens
        renderRowActions={(c) => <RowMenu name={c.name} items={menu(c)} />}
        rowFaded={(c) => !c.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search name or code" first={<DateRangeChip range={range} onChange={onRange} />} />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={failed ? 0 : table.total} noun={noun} href={(p) => `?page=${p}`} onPage={table.setPage} loading={busy} />}
      />
      <ConfigPhone
        table={table}
        filters={FILTERS}
        placeholder="Search name or code"
        noun={noun}
        loading={busy}
        message={message}
        countExtra={<DateRangePhone range={range} onChange={onRange} />}
        cards={
          table.all?.map((c) => ({
            key: c.id,
            faded: !c.active,
            topText: c.name,
            top: (
              <>
                <Truncate text={c.name} />
                {c.builtIn && <BuiltIn />}
              </>
            ),
            status: <ActiveStatus active={c.active} small />,
            line: c.builtIn ? lineOf(c) : `Code ${c.code}`,
            meta: (() => {
              const line = statOf(c.id);
              if (statsBusy) return <Bone w={160} h={12} className="my-1.5" />;
              return (
                <>
                  <span className="min-w-0 truncate text-muted-foreground tabular-nums">
                    {line && line.visits > 0 ? (
                      <>
                        <b className="text-[length:calc(13.5px*var(--aw-text-scale))] font-semibold text-foreground">{count(line.visits)}</b> visits
                      </>
                    ) : (
                      "No visits yet"
                    )}
                  </span>
                  {line && (
                    <span className="ml-auto py-1.5">
                      <Sparkline points={line.series} bucket={stats?.bucket ?? "day"} active={c.active} width={96} height={24} label={`${c.name}: ${count(line.visits)} visits`} />
                    </span>
                  )}
                </>
              );
            })(),
            menu: <RowMenu name={c.name} items={menu(c)} />,
            details: details(true)(c),
          })) ?? null
        }
      />
      <ChannelSheet
        key={`s${sheet.n}`}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        channel={sheet.channel}
        onSaved={(text) => {
          say(text);
          router.refresh();
        }}
      />
      <LinkBuilder
        key={`b${builder.n}`}
        open={builder.open}
        onOpenChange={(open) => setBuilder((s) => ({ ...s, open }))}
        brands={brands}
        channels={channels ?? []}
        channelId={builder.channelId}
        say={say}
      />
      {actions.dialogs}
    </>
  );
}
