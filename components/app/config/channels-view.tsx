"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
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
import { api } from "@/lib/api";
import { actionLogUrl, activePath, bookedRate, CHANNEL_MEMORY_DAYS, rangeLabel, rangeQuery, type Brand, type Channel, type ChannelLine, type ChannelStats, type DateRange } from "@/lib/config";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { DateRangeChip, DateRangePhone } from "./date-range";
import { useCanMany } from "@/components/app/permissions";
import { Sparkline, TrendCell } from "./sparkline";
import { LinkPerBrand } from "./link-per-brand";
import { ChannelSheet } from "./channel-sheet";
import {
  bones2,
  ConfigFilterBar,
  ConfigPhone,
  count,
  detailsGrid,
  HEAD,
  IconCloudCross,
  IconEdit,
  IconHierarchy,
  IconLockB,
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

const FILTERS: FilterSpec<Channel>[] = [
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (c) => (c.active ? "on" : "off") },
];
/** Bookings may be missing until the server sends them (= 0). */
const booked = (l: ChannelLine | null | undefined) => l?.bookings ?? 0;
/** "402 req. · 31 booked · 2.1%" under the visits (the rate is bookings ÷ visits; "–" without visits). Short: the cell is narrow. */
const funnel = (l: ChannelLine) => `${count(l.requests)} req. · ${count(booked(l))} booked · ${bookedRate(l.visits, booked(l))}`;
/** The short help of each number (owner). */
const HELP = { visits: "Visits to the brand's website", requests: "Sent from the booking and transfer forms", bookings: "Confirmed bookings" } as const;
function visitsBones(i: number, { compact }: { compact: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="flex flex-1 flex-col gap-[calc(var(--aw-px)*5)]">
        <Bone w={52 - ((i * 7) % 16)} h={11} />
        {!compact && <Bone w={110 - ((i * 13) % 30)} h={8} />}
      </span>
      <Bone w={120} h={compact ? 22 : 30} r={4} />
    </span>
  );
}
const search = (c: Channel) => `${c.name} ${c.code}`;
const noun: [string, string] = ["channel", "channels"];
// Backend (visits-contract.md §1): a visitor from a social site with no tracking link counts for the FIRST
// active channel whose code is one of that site's usual codes, in this order. Unknown codes count as Direct.
const SOCIAL: [site: string, codes: string[]][] = [
  ["Facebook", ["facebook", "fb", "meta"]],
  ["Instagram", ["instagram", "ig", "insta"]],
  ["TikTok", ["tiktok", "tt"]],
  ["YouTube", ["youtube", "yt"]],
  ["X", ["x", "twitter"]],
  ["LinkedIn", ["linkedin"]],
  ["Pinterest", ["pinterest"]],
];
/** The social site whose untagged visitors count for `c` (null: none, or another channel gets them). */
function socialSite(c: Channel, all: Channel[] | null): string | null {
  if (c.builtIn || !c.active) return null;
  for (const [site, codes] of SOCIAL) {
    if (!codes.includes(c.code)) continue;
    const first = codes.map((code) => (all ?? []).find((x) => x.active && !x.builtIn && x.code === code)).find(Boolean);
    return first?.id === c.id ? site : null;
  }
  return null;
}
/** The small line under a channel's name. */
const lineOf = (c: Channel, site: string | null) =>
  c.builtIn
    ? c.code === "seo"
      ? "No tracking link, came from a search engine."
      : "No tracking link, and not from a search engine or a known social site; also unknown codes."
    : site
      ? `Tracking links, and visitors coming from ${site}`
      : "Tracking links only";

function BuiltIn() {
  return (
    <span className="ml-1.5 inline-flex shrink-0 items-center gap-0.5 rounded-[calc(var(--aw-px)*5)] bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium text-muted-foreground">
      <IconLockB className="size-[calc(var(--aw-px)*11)]" />
      Built in
    </span>
  );
}
function CodeChip({ code }: { code: string }) {
  return <span className="inline-flex h-5 max-w-full items-center truncate rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted px-[calc(var(--aw-px)*7)] font-mono text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]">{code}</span>;
}

/** Channels (SPEC §6): Direct and SEO locked; a link per brand in the opened row (the only way to get a link, owner MVP). */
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
  // Permissions: hide what this user can't do (turning on / off is "Edit": api-contract.md).
  // Turn on/off is its own key ("channels.delete", shown as "Turn on/off"), like the backend.
  const may = useCanMany({ create: "channels.create", edit: "channels.edit", toggle: "channels.delete", log: "action-log.view" });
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
  const openSheet = (channel: Channel | null) => setSheet((s) => ({ open: true, channel, n: s.n + 1 }));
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
          {!compact && <Truncate text={lineOf(c, socialSite(c, channels))} className={SMALL} />}
        </span>
      ),
      skeleton: bones2(110, 190),
    },
    { id: "code", label: "Code", width: "140px", sortable: true, sort: table.sortOf("code"), cell: (c) => <CodeChip code={c.code} />, skeleton: () => <Bone w={56} h={18} r={6} /> },
    {
      id: "visits",
      label: `Visits · ${rangeLabel(range)}`,
      width: "330px",
      sortable: true,
      sort: table.sortOf("visits"),
      cell: (c, { compact }) => {
        if (statsBusy) return visitsBones(0, { compact });
        const line = statOf(c.id);
        if (!line) return <span className="text-muted-foreground">—</span>;
        const none = line.visits === 0;
        return (
          <TrendCell
            total={none ? null : count(line.visits)}
            empty="No visits yet"
            sub={none ? (line.requests || booked(line) ? funnel(line) : "No visits in this period") : funnel(line)}
            compact={compact}
            chart={<Sparkline points={line.series} bucket={stats?.bucket ?? "day"} active={c.active} height={compact ? 22 : 30} label={`${c.name}: ${count(line.visits)} visits, ${rangeLabel(range)}`} />}
          />
        );
      },
      skeleton: visitsBones,
    },
    {
      id: "status",
      label: "Active",
      // The switch, last (brands v2 §6); Direct and SEO are always on.
      width: "112px",
      sortable: true,
      sort: table.sortOf("status"),
      cell: (c) => activeSwitch(c),
      skeleton: () => <Bone w={36} h={20} r={10} />,
    },
  ];

  /** ON saves at once, OFF asks in the small popover. Direct and SEO: a lock, "Always on". */
  const activeSwitch = (c: Channel) =>
    c.builtIn ? (
      <span className="inline-flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">
        <IconLockB className="size-3.5" />
        Always on
      </span>
    ) : (
      <PopoverSwitch
        key={`${c.id}:${c.active}`}
        value={c.active}
        label={`${c.name} active`}
        lockedReason={may.toggle ? null : "You can't turn channels on or off"}
        confirmTitle={`Turn off ${c.name}?`}
        confirmText="No new tracking links, and its links stop counting new visits. Old requests keep this channel. You can turn it on again."
        save={(on) => api(activePath("channels", c.id, on), { method: "POST" })}
        onText={`${c.name} is on.`}
        offText={`${c.name} is off.`}
        say={say}
      />
    );

  // No Deactivate here (the switch does it) and no Delete. Built-in channels have no menu.
  const menu = (c: Channel): MenuItem[] => [
    ...(may.edit ? [{ label: "Edit", icon: <IconEdit />, onClick: () => openSheet(c) }] : []),
    ...(may.log ? [{ label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(c.id)) }] : []),
  ];

  const details = (stacked: boolean) =>
    function renderChannel(c: Channel) {
      return (
        <div className={cn(detailsGrid(stacked), !stacked && "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]")}>
          <div className="min-w-0 space-y-3">
            <section aria-label="How it counts" className="min-w-0">
              <h3 className={HEAD}>How it counts</h3>
              <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] leading-normal text-muted-foreground">
                {c.builtIn
                  ? `${lineOf(c, null)} It can't be edited or turned off.`
                  : `A visit counts for ${c.name} when the visitor arrives with a tracking link for ${c.name}${socialSite(c, channels) ? `, or comes from ${socialSite(c, channels)} without a tracking link` : ""}. We remember it for ${CHANNEL_MEMORY_DAYS} days, so a later booking still counts for ${c.name}.`}
              </p>
            </section>
            {!c.builtIn && (
              <section aria-label="Link per brand" className="min-w-0">
                <h3 className={HEAD}>
                  Link per brand<span className="font-medium tracking-normal normal-case">The website home page, no campaign</span>
                </h3>
                {c.active ? (
                  <>
                    <LinkPerBrand channel={c} brands={brands} say={say} stacked={stacked} />
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">Turn {c.name} on to get its links.</p>
                )}
              </section>
            )}
          </div>
          <section aria-label="This channel" className="min-w-0">
            <h3 className={HEAD}>This channel</h3>
            <dl className={KV}>
              <dt className="text-muted-foreground">Code</dt>
              <dd>
                <CodeChip code={c.code} />
              </dd>
              {(
                [
                  ["Visits", "visits", statOf(c.id)?.visits ?? 0],
                  ["Requests", "requests", statOf(c.id)?.requests ?? 0],
                  ["Bookings", "bookings", booked(statOf(c.id))],
                ] as const
              ).map(([label, key, v]) => (
                <Fragment key={key}>
                  <dt className="self-start text-muted-foreground">{label}</dt>
                  <dd className="min-w-0">
                    <span className="tabular-nums">
                      {count(v)} <span className="text-muted-foreground">· {rangeLabel(range)}</span>
                    </span>
                    <span className="block truncate text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] text-muted-foreground">{HELP[key]}</span>
                  </dd>
                </Fragment>
              ))}
              <dt className="text-muted-foreground">Booked</dt>
              <dd className="tabular-nums">
                {bookedRate(statOf(c.id)?.visits ?? 0, booked(statOf(c.id)))} <span className="text-muted-foreground">· bookings ÷ visits</span>
              </dd>
            </dl>
          </section>
        </div>
      );
    };

  const newButton = may.create ? <MainButton label="New channel" onClick={() => openSheet(null)} /> : undefined;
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
        description="Where your visitors come from. Open a channel to copy its link for each brand."
        action={newButton}
      />
      <DataTable
        tableId="config-channels"
        label="Channels"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(c) => c.id}
        message={message}
        renderDetails={details(false)}
        rowClickOpens
        renderRowActions={(c) => (c.builtIn || !menu(c).length ? null : <RowMenu name={c.name} items={menu(c)} />)}
        rowFaded={(c) => !c.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search name or code" first={<DateRangeChip range={range} onChange={onRange} />} />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={failed ? 0 : table.total} noun={noun} href={(p) => `?page=${p}`} onPage={table.setPage} loading={busy} />}
        onReload="refresh"
      />
      <ConfigPhone
        onReload="refresh"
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
            status: activeSwitch(c),
            line: c.builtIn ? lineOf(c, null) : `Code ${c.code}`,
            meta: (() => {
              const line = statOf(c.id);
              if (statsBusy) return <Bone w={160} h={12} className="my-1.5" />;
              return (
                <>
                  <span className="min-w-0 truncate text-muted-foreground tabular-nums">
                    {line && line.visits > 0 ? (
                      <>
                        <b className="text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-semibold text-foreground">{count(line.visits)}</b> visits · {count(line.requests)} req. · {count(booked(line))} booked
                      </>
                    ) : line && (line.requests || booked(line)) ? (
                      `No visits · ${count(line.requests)} req. · ${count(booked(line))} booked`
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
            menu: c.builtIn || !menu(c).length ? null : <RowMenu name={c.name} items={menu(c)} />,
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
      {actions.dialogs}
    </>
  );
}
