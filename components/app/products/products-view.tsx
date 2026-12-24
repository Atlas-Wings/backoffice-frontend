"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import {
  ConfigFilterBar,
  ConfigPhone,
  count,
  day,
  detailsGrid,
  HEAD,
  IconCloudCross,
  IconEdit,
  IconLogB,
  IconSearchStatus,
  KV,
  PAGE_SIZE,
  RowMenu,
  SMALL,
  useClientTable,
  type FilterSpec,
  type MenuItem,
} from "@/components/app/config/kit";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconRefresh } from "@/components/app/data-table/dt-icons";
import { CheckList, Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { Pager } from "@/components/app/data-table/pager";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { PopoverSwitch } from "@/components/app/popover-switch";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/app/tip";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import { actionLogUrl } from "@/lib/config";
import { destinationsApi, labelsApi } from "@/lib/labels";
import { euro, pathText, productsApi, monthLine, type ProductRow, type ProductStatsLine } from "@/lib/products";
import { Sparkline, TrendCell } from "@/components/app/config/sparkline";
import { useBookingLink } from "./booking-link";
import { NewProductMenu } from "./new-product-menu";
import { transferHref, transferLink } from "@/lib/transfer-products";
import { IconCalendarB, IconLink, IconProducts, IconTick, IconTrash } from "./icons";
import { ColourDot, LabelChips } from "./labels";
import { CategoryPath, PriceTag, Thumb, categoryOptions, insideIds, useLoad, useOptions } from "./parts";

export const PRODUCTS_TITLE = "Products";
export const PRODUCTS_DESCRIPTION = "What you sell: transfers, day trips, circuits. The booking forms use these settings.";

const FILTERS: FilterSpec<ProductRow>[] = [
  { id: "status", label: "Active", options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }], value: (p) => (p.active ? "on" : "off") },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Mar: 12 · +20% on Feb": the last month so far (this year) or December, against the one before. */
function monthText(l: ProductStatsLine, year: number): string {
  const now = new Date();
  const last = year === now.getUTCFullYear() ? now.getUTCMonth() : year < now.getUTCFullYear() ? 11 : 0;
  const m = l.series[last]?.requests ?? 0;
  const before = last > 0 ? (l.series[last - 1]?.requests ?? 0) : 0;
  const change = last > 0 && before > 0 ? ` · ${m >= before ? "+" : "−"}${Math.abs(Math.round(((m - before) / before) * 100))}% on ${MONTHS[last - 1]}` : "";
  return `${MONTHS[last]}: ${count(m)}${change}`;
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

const SORTS = {
  name: (p: ProductRow) => p.name,
  category: (p: ProductRow) => pathText(p.categoryPath),
  price: (p: ProductRow) => p.priceFrom ?? Number.MAX_SAFE_INTEGER,
  options: (p: ProductRow) => p.optionCount,
  // Unlimited (null) sorts last (the most seats).
  seats: (p: ProductRow) => (p.seatsPerDay === null ? Number.MAX_SAFE_INTEGER : (p.seatsPerDay ?? -1)),
  // Newest first on the first click.
  updated: (p: ProductRow) => -(p.updatedAt ? Date.parse(p.updatedAt) : 0),
  requests: (p: ProductRow) => (p.requestsPerMonth ?? []).reduce((n, x) => n + x, 0) || p.requestCount,
  status: (p: ProductRow) => (p.active ? 0 : 1),
};
const rel = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
/** "2 days ago", "3 hours ago", "just now" (the exact date is in the tooltip). */
function ago(iso: string) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 60) return "just now";
  const [n, u]: [number, Intl.RelativeTimeFormatUnit] =
    a < 3600 ? [s / 60, "minute"] : a < 86400 ? [s / 3600, "hour"] : a < 86400 * 30 ? [s / 86400, "day"] : a < 86400 * 365 ? [s / (86400 * 30), "month"] : [s / (86400 * 365), "year"];
  return rel.format(Math.round(n), u);
}
const search = (p: ProductRow) => `${p.name} ${p.overview}`;
const noun: [string, string] = ["product", "products"];

/**
 * Products list (design/products/v1 §1): the shared table. Product (thumb + name +
 * overview) · Category path · Price from · Requests · Active (OFF asks in the
 * popover). ⋯: Edit · Calendar · Show in action log · Delete (only with 0 requests).
 */
/** `owner`: shows "Copy booking link" (the brands list is Owner only for now). */
export function ProductsView({ loading: forceLoading, owner = false }: { loading?: boolean; owner?: boolean }) {
  const router = useRouter();
  // The loader is prerendered: no clock there (year 0 = not known yet).
  const year = useMemo(() => (forceLoading ? 0 : new Date().getFullYear()), [forceLoading]);
  const products = useLoad(() => (forceLoading ? new Promise<ProductRow[]>(() => {}) : productsApi.list(year)));
  // Each row brings its requests per month of the year (Backend: requestsPerMonth).
  const lines = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, monthLine(p, year)])), [products.data, year]);
  const requestsCell = (p: ProductRow, compact: boolean, small = false) => {
    const line = lines.get(p.id);
    if (!line) return <span className="text-muted-foreground">—</span>;
    const none = line.requests === 0;
    return (
      <TrendCell
        total={none ? null : count(line.requests)}
        empty="No requests yet"
        sub={none ? `in ${year}` : monthText(line, year)}
        compact={compact}
        chart={
          <Sparkline
            points={line.series.map((q) => ({ start: q.start, visits: 0, requests: q.requests }))}
            bucket="month"
            metric="requests"
            active={p.active}
            width={small ? 96 : 120}
            height={small ? 24 : compact ? 22 : 30}
            label={`${p.name}: ${count(line.requests)} requests in ${year}`}
          />
        }
      />
    );
  };
  const opts = useOptions();
  const [cat, setCat] = useState("");
  const [catOpen, setCatOpen] = useState(false);
  // Labels filter (design/labels): the products with this label. Every label, on or off.
  const labelList = useLoad(() => (forceLoading ? new Promise<never>(() => {}) : labelsApi.list()));
  const [lab, setLab] = useState("");
  const [labOpen, setLabOpen] = useState(false);
  // Destinations filter (batch-7 §B): several at once; a product matches if it has ANY of them.
  const destList = useLoad(() => (forceLoading ? new Promise<never>(() => {}) : destinationsApi.list()));
  const [dests, setDests] = useState<string[]>([]);
  const [destOpen, setDestOpen] = useState(false);
  const [asking, setAsking] = useState<ProductRow | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++seq.current, text }), []);
  const link = useBookingLink(say, { preload: owner });
  // Owner: "Open booking form" (icon only; the tooltip shows the URL), in the table and on phone cards.
  // A transfer opens the Transfer form with its slug (Backend a8c7721); a draft one has no working link yet.
  const linkButton = (p: ProductRow, phone = false) =>
    p.type === "TRANSFER" ? (
      p.slug ? (
        <Tip label={`https://${transferLink(p.slug)}`}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Open the transfer form for ${p.name}`}
            onClick={(e) => {
              e.stopPropagation();
              window.open(`https://${transferLink(p.slug!)}`, "_blank", "noopener");
            }}
            className={cn("text-muted-foreground hover:text-foreground", phone && "size-10")}
          >
            <IconLink />
          </Button>
        </Tip>
      ) : null
    ) : (
    <Tip label={link.urlFor(p.id) ?? "Open booking form"}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Open the booking form for ${p.name}`}
        onClick={(e) => {
          e.stopPropagation();
          void link.open(p);
        }}
        className={cn("text-muted-foreground hover:text-foreground", phone && "size-10")}
      >
        <IconLink />
      </Button>
    </Tip>
    );
  /** A transfer opens its own page (the day-trip editor answers 409 wrong_product_type). */
  const editHref = (p: ProductRow) => (p.type === "TRANSFER" ? transferHref(p.id) : `/products/${p.id}`);

  const roots = useMemo(() => opts.data?.categories ?? [], [opts.data]);
  const inCat = useMemo(() => (cat ? insideIds(roots, cat) : null), [roots, cat]);
  const rows = useMemo(
    () => (products.data ? products.data.filter((p) => (!inCat || inCat.has(p.categoryId)) && (!lab || Boolean(p.labels?.some((l) => l.id === lab))) && (!dests.length || Boolean(p.destinations?.some((d) => dests.includes(d.id))))) : null),
    [products.data, inCat, lab, dests]
  );
  const table = useClientTable({ rows, search, filters: FILTERS, sorts: SORTS, defaultSort: { key: "name", dir: "asc" } });
  const patch = (id: string, change: Partial<ProductRow>) => products.setData((list) => list?.map((p) => (p.id === id ? { ...p, ...change } : p)) ?? list);

  const activeSwitch = (p: ProductRow) => (
    <PopoverSwitch
      key={`${p.id}:${p.active}`}
      value={p.active}
      label={`${p.name} active`}
      confirmTitle="Turn off this product?"
      confirmText={`It is hidden from the booking forms.${p.requestCount ? ` Its ${count(p.requestCount)} ${p.requestCount === 1 ? "request stays" : "requests stay"}.` : ""} You can turn it on again.`}
      save={async (on) => {
        await productsApi.setActive(p.id, on);
        patch(p.id, { active: on });
      }}
      onText={`${p.name} is on.`}
      offText={`${p.name} is off.`}
      say={say}
    />
  );

  const menu = (p: ProductRow): MenuItem[] => [
    { label: "Edit", icon: <IconEdit />, onClick: () => router.push(editHref(p)) },
    // Transfers: no calendar and no day-trip booking link (the transfer page has its own link).
    ...(p.type === "TRANSFER" ? [] : [{ label: "Calendar", icon: <IconCalendarB />, onClick: () => router.push(`/products/${p.id}/calendar`) }]),
    ...(owner && p.type !== "TRANSFER" ? [{ label: "Copy booking link", icon: <IconLink />, onClick: () => void link.copy(p) }] : []),
    { label: "Show in action log", icon: <IconLogB />, onClick: () => router.push(actionLogUrl(p.id)) },
    "separator",
    {
      label: "Delete",
      icon: <IconTrash />,
      destructive: true,
      disabled: p.requestCount > 0,
      reason: p.requestCount > 0 ? `It has ${count(p.requestCount)} ${p.requestCount === 1 ? "request" : "requests"}. Turn it off instead.` : undefined,
      onClick: () => setAsking(p),
    },
  ];

  const columns: DataTableColumn<ProductRow>[] = [
    ...(owner
      ? [
          {
            id: "link",
            label: "Link",
            width: "56px",
            cell: (p: ProductRow) => linkButton(p),
            skeleton: () => <Bone w={20} h={20} r={6} />,
          } satisfies DataTableColumn<ProductRow>,
        ]
      : []),
    {
      id: "name",
      label: "Product",
      minWidth: 280,
      sortable: true,
      sort: table.sortOf("name"),
      cell: (p, { compact }) => (
        <span className="flex min-w-0 items-center gap-3">
          <Thumb url={p.mainImageUrl} size={compact ? 24 : 40} />
          <span className="flex min-w-0 flex-col leading-tight">
            <Truncate text={p.name} className="font-medium" />
            {!compact && <Truncate text={p.overview} className={`mt-0.5 ${SMALL}`} />}
          </span>
        </span>
      ),
      skeleton: (i, { compact }) => (
        <span className="flex items-center gap-3">
          <Bone w={compact ? 24 : 40} h={compact ? 24 : 40} r={8} />
          <span className="flex flex-col gap-[calc(var(--aw-px)*6)]">
            <Bone w={220 - ((i * 17) % 60)} h={10} />
            {!compact && <Bone w={160 - ((i * 23) % 40)} h={8} />}
          </span>
        </span>
      ),
    },
    {
      id: "category",
      label: "Category",
      width: "230px",
      sortable: true,
      sort: table.sortOf("category"),
      cell: (p) => <CategoryPath parts={p.categoryPath} />,
      skeleton: (i) => <Bone w={150 - ((i * 19) % 40)} h={10} />,
    },
    {
      // Labels (design/labels): one line of chips, "+2" for the rest, the full list in a tooltip.
      id: "labels",
      label: "Labels",
      width: "190px",
      cell: (p) => <LabelChips labels={p.labels} />,
      skeleton: (i) => (
        <span className="flex items-center gap-1">
          <Bone w={58 - ((i * 11) % 20)} h={20} r={6} />
          {i % 2 === 0 && <Bone w={44} h={20} r={6} />}
        </span>
      ),
    },
    {
      // Destinations (batch-7 §B): chips like Labels; hidden at first (the Columns menu shows it).
      id: "destinations",
      label: "Destinations",
      width: "190px",
      hiddenByDefault: true,
      cell: (p) => <LabelChips labels={p.destinations} />,
      skeleton: (i) => <Bone w={64 - ((i * 13) % 22)} h={20} r={6} />,
    },
    {
      id: "price",
      label: "Price from",
      sortable: true,
      sort: table.sortOf("price"),
      // Owner: with an old price, the old one crossed out + the green tag (as the booking form).
      width: "170px",
      cell: (p) => <PriceTag price={p.priceFrom} old={p.priceFromOldPrice} />,
      skeleton: () => <Bone w={70} h={10} />,
    },
    {
      id: "options",
      label: "Options",
      width: "100px",
      sortable: true,
      sort: table.sortOf("options"),
      cell: (p) => (
        <span className="whitespace-nowrap tabular-nums">
          {count(p.optionCount)} {p.optionCount === 1 ? "option" : "options"}
        </span>
      ),
      skeleton: () => <Bone w={56} h={10} />,
    },
    {
      id: "seats",
      label: "Seats per day",
      // Owner: hidden at first; the Columns menu shows it again.
      hiddenByDefault: true,
      width: "116px",
      sortable: true,
      sort: table.sortOf("seats"),
      cell: (p) => (p.seatsPerDay === null ? <span>Unlimited</span> : p.seatsPerDay === undefined ? <span className="text-muted-foreground">—</span> : <span className="tabular-nums">{count(p.seatsPerDay)}</span>),
      skeleton: () => <Bone w={28} h={10} />,
    },
    {
      id: "pickup",
      label: "Pickup",
      hiddenByDefault: true,
      width: "80px",
      cell: (p) =>
        p.pickupAvailable ? (
          <span className="inline-flex items-center" aria-label="Pickup available">
            <IconTick className="size-4 text-emerald-600 dark:text-emerald-400" />
          </span>
        ) : (
          <span className="text-muted-foreground" aria-label="No pickup">
            —
          </span>
        ),
      skeleton: () => <Bone w={16} h={16} r={8} />,
    },
    {
      // The same cell as Brands / Channels (owner): number + the quarter chart.
      id: "requests",
      label: `Requests · ${year}`,
      width: "280px",
      sortable: true,
      sort: table.sortOf("requests"),
      cell: (p, { compact }) => requestsCell(p, compact),
      skeleton: requestBones,
    },
    {
      id: "updated",
      label: "Last updated",
      width: "128px",
      sortable: true,
      sort: table.sortOf("updated"),
      cell: (p) => (p.updatedAt ? <Truncate text={day(p.updatedAt)}>{ago(p.updatedAt)}</Truncate> : <span className="text-muted-foreground">—</span>),
      skeleton: () => <Bone w={70} h={10} />,
    },
    { id: "status", label: "Active", width: "96px", sortable: true, sort: table.sortOf("status"), cell: activeSwitch, skeleton: () => <Bone w={36} h={20} r={10} /> },
  ];

  const details = (p: ProductRow, stacked: boolean) => (
    <div className={detailsGrid(stacked)}>
      <section aria-label="Product" className="min-w-0">
        <h3 className={HEAD}>Product</h3>
        <dl className={KV}>
          <dt className="text-muted-foreground">Category</dt>
          <dd className="min-w-0">
            <CategoryPath parts={p.categoryPath} />
          </dd>
          <dt className="text-muted-foreground">Labels</dt>
          <dd className="min-w-0">
            <LabelChips labels={p.labels} max={4} />
          </dd>
          <dt className="text-muted-foreground">Price from</dt>
          <dd className="tabular-nums">{euro(p.priceFrom)}</dd>
          <dt className="text-muted-foreground">Requests</dt>
          <dd className="tabular-nums">{count(p.requestCount)}</dd>
        </dl>
      </section>
      <section aria-label="Overview" className="min-w-0">
        <h3 className={HEAD}>Overview</h3>
        <p className="leading-normal text-muted-foreground">{p.overview || "—"}</p>
        <span className="mt-2.5 flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => router.push(editHref(p))}>
            <IconEdit />
            Edit
          </Button>
          {p.type !== "TRANSFER" && (
            <Button size="sm" variant="outline" onClick={() => router.push(`/products/${p.id}/calendar`)}>
              <IconCalendarB />
              Calendar
            </Button>
          )}
        </span>
      </section>
    </div>
  );

  // Owner: a small menu (Day trip / Transfer).
  const newButton = <NewProductMenu />;
  const busy = products.loading;
  const message = busy ? undefined : products.error ? (
    <TableMessage
      tone="danger"
      icon={<IconCloudCross />}
      title="Could not load products"
      text="The server did not answer."
      action={
        <Button variant="outline" size="sm" onClick={products.reload}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : products.data && products.data.length === 0 ? (
    <TableMessage icon={<IconProducts />} title="No products yet" text="Add your first product: a transfer, a day trip or a circuit." action={newButton} />
  ) : table.all && table.all.length === 0 ? (
    <TableMessage
      icon={<IconSearchStatus />}
      title="No product matches"
      text="Try another search or filter."
      action={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            table.clear();
            setCat("");
            setLab("");
            setDests([]);
          }}
        >
          Clear filters
        </Button>
      }
    />
  ) : undefined;

  const catChip = opts.data ? (
    <Chip
      label="Category"
      value={cat ? categoryOptions(roots).find((o) => o.value === cat)?.label.split(" › ").pop() : undefined}
      onRemove={() => setCat("")}
      open={catOpen}
      onOpenChange={setCatOpen}
      popover={
        <OptionList
          options={categoryOptions(roots)}
          value={cat}
          placeholder="Category"
          onPick={(v) => {
            setCatOpen(false);
            setCat(v);
            table.setPage(1);
          }}
        />
      }
    />
  ) : (
    <Bone w={92} h={30} r={6} />
  );

  const labelOptions = (labelList.data ?? []).map((l) => ({ value: l.id, label: l.name, icon: <ColourDot colour={l.colour} /> }));
  const labelChip = labelList.data ? (
    <Chip
      label="Labels"
      value={lab ? labelList.data.find((l) => l.id === lab)?.name : undefined}
      valueIcon={lab ? <ColourDot colour={labelList.data.find((l) => l.id === lab)?.colour ?? "gray"} /> : undefined}
      onRemove={() => setLab("")}
      open={labOpen}
      onOpenChange={setLabOpen}
      popover={
        <OptionList
          options={labelOptions}
          value={lab}
          placeholder="Labels"
          onPick={(v) => {
            setLabOpen(false);
            setLab(v);
            table.setPage(1);
          }}
        />
      }
    />
  ) : labelList.error ? null : (
    <Bone w={84} h={30} r={6} />
  );

  const destOptions = (destList.data ?? []).map((d) => ({ value: d.id, label: d.name, icon: <ColourDot colour={d.colour} /> }));
  const firstDest = dests.length ? destList.data?.find((d) => d.id === dests[0]) : undefined;
  const destChip = destList.data ? (
    <Chip
      label="Destination"
      value={dests.length ? `${firstDest?.name ?? "1 destination"}${dests.length > 1 ? ` +${dests.length - 1}` : ""}` : undefined}
      valueIcon={firstDest ? <ColourDot colour={firstDest.colour} /> : undefined}
      onRemove={() => setDests([])}
      open={destOpen}
      onOpenChange={setDestOpen}
      popover={
        <CheckList
          options={destOptions}
          values={dests}
          placeholder="Destinations"
          onChange={(v) => {
            setDests(v);
            table.setPage(1);
          }}
        />
      }
    />
  ) : destList.error ? null : (
    <Bone w={100} h={30} r={6} />
  );

  return (
    <>
      <PageHeader title={PRODUCTS_TITLE} description={PRODUCTS_DESCRIPTION} action={newButton} />
      <DataTable
        // "-v3" (was -v2: new default order and hidden columns): the Link column first (owner). A new key, so the column
        // settings saved before in this browser can not keep the old layout.
        tableId="products-v3"
        label="Products"
        columns={columns}
        rows={busy ? null : message ? [] : table.shown}
        rowKey={(p) => p.id}
        message={message}
        renderDetails={(p) => details(p, false)}
        rowClickOpens
        renderRowActions={(p) => <RowMenu name={p.name} items={menu(p)} />}
        rowFaded={(p) => !p.active}
        onSort={table.onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<ConfigFilterBar table={table} filters={FILTERS} placeholder="Search products" first={<>{catChip}{labelChip}{destChip}</>} />}
        footer={<Pager page={table.page} pageSize={PAGE_SIZE} total={products.error ? 0 : table.total} noun={noun} href={(n) => `?page=${n}`} onPage={table.setPage} loading={busy} />}
        onReload={products.refresh}
      />
      <ConfigPhone
        onReload={products.refresh}
        table={table}
        filters={FILTERS}
        placeholder="Search products"
        noun={noun}
        loading={busy}
        message={message}
        cards={
          table.all?.map((p) => ({
            key: p.id,
            faded: !p.active,
            topText: p.name,
            top: (
              <>
                <Thumb url={p.mainImageUrl} size={48} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="line-clamp-2 leading-snug">{p.name}</span>
                  <CategoryPath parts={p.categoryPath} className="text-xs font-normal" />
                  {Boolean(p.labels?.length) && <LabelChips labels={p.labels} max={3} className="mt-0.5 font-normal" />}
                </span>
              </>
            ),
            status: owner ? (
              <span className="flex shrink-0 items-center gap-1">
                {linkButton(p, true)}
                {activeSwitch(p)}
              </span>
            ) : (
              activeSwitch(p)
            ),
            meta: (
              <span className="flex min-w-0 flex-1 items-center gap-3 py-1.5">
                <PriceTag price={p.priceFrom} old={p.priceFromOldPrice} className="shrink-0" />
                <span className="min-w-0 flex-1">{requestsCell(p, false, true)}</span>
              </span>
            ),
            menu: <RowMenu name={p.name} items={menu(p)} />,
            details: details(p, true),
          })) ?? null
        }
      />
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(null)}
          title={`Delete “${asking.name}”?`}
          description="It has no requests, so it can be deleted. Its photos, prices and extras are deleted too. This can't be undone."
          confirmLabel="Delete"
          pendingLabel="Deleting…"
          destructive
          onConfirm={async () => {
            try {
              await productsApi.remove(asking.id);
            } catch (err) {
              // Someone made a request meanwhile: it can't be deleted any more.
              if (err instanceof ApiError && err.code === "product_has_requests") throw new ApiError(409, err.code, "It has requests now. Turn it off instead.");
              throw err;
            }
            products.setData((list) => list?.filter((p) => p.id !== asking.id) ?? list);
            say(`${asking.name} is deleted.`);
          }}
        >
          <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">
            Want to keep it for later?{" "}
            <button
              type="button"
              className="font-medium text-foreground underline-offset-2 hover:underline"
              onClick={async () => {
                const p = asking;
                setAsking(null);
                await productsApi.setActive(p.id, false);
                patch(p.id, { active: false });
                say(`${p.name} is off.`);
              }}
            >
              Turn it off instead
            </button>
            .
          </p>
        </ConfirmDialog>
      )}
      <TableToast toast={toast} onClose={() => setToast(null)} />
      {link.dialog}
    </>
  );
}
