"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { DataTable } from "@/components/app/data-table/data-table";
import { BusyList } from "@/components/app/data-table/busy-list";
import { IconChevronRight } from "@/components/app/icons";
import { IconNoMatch, IconOffline, IconRefresh } from "@/components/app/data-table/dt-icons";
import { Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { Pager } from "@/components/app/data-table/pager";
import { Bone, TableMessage } from "@/components/app/data-table/parts";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { PageHeader } from "@/components/app/page-ui";
import { ReloadButton } from "@/components/app/reload-button";
import { SearchBox } from "@/components/app/users/user-filters";
import { RefText, tripDay } from "@/components/app/bookings/parts";
import { Button } from "@/components/ui/button";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/api";
import { BILLING_PAGE_SIZE, billingApi, productName, type BillingPage, type BillingRow, type DateField, type InvoiceFilter } from "@/lib/billing";
import { eur } from "@/lib/bookings";
import { addDays, todayKey } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BillingDetails } from "./billing-details";
import { CreateInvoiceDialog, DocLinks, useCanInvoice } from "./doc-links";
import { IconBilling, IconInvoiceAdd } from "./icons";

const TABLE_ID = "billing";
/** Owner: tabs like Users. "invoices" = only bookings with an invoice (the server's hasInvoice=true), its own column order. */
export type BillingTab = "all" | "invoices";
const TAB_TABLE: Record<BillingTab, string> = { all: TABLE_ID, invoices: "billing-invoices" };
const TWO = "flex min-w-0 flex-col gap-0.5 leading-tight";
const SUB = "truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";

// ---------------- the date filter: the issue day (default) or the trip day ----------------
type RangeKey = "any" | "thisMonth" | "lastMonth" | "last30" | "thisYear" | "lastYear" | "next30";
/** Trip date only: trips to come. */
const NEXT30 = { value: "next30" as RangeKey, label: "Next 30 days" };
const RANGES: { value: RangeKey; label: string }[] = [
  { value: "thisMonth", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "last30", label: "Last 30 days" },
  { value: "thisYear", label: "This year" },
  { value: "lastYear", label: "Last year" },
  { value: "any", label: "Any date" },
];
function rangeDates(k: RangeKey): { from?: string; to?: string } {
  const t = todayKey();
  const y = Number(t.slice(0, 4));
  const monthStart = `${t.slice(0, 7)}-01`;
  if (k === "thisMonth") return { from: monthStart, to: t };
  if (k === "lastMonth") {
    const end = addDays(monthStart, -1);
    return { from: `${end.slice(0, 7)}-01`, to: end };
  }
  if (k === "last30") return { from: addDays(t, -30), to: t };
  if (k === "next30") return { from: t, to: addDays(t, 30) };
  if (k === "thisYear") return { from: `${y}-01-01`, to: t };
  if (k === "lastYear") return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  return {};
}

/** Wide screens (≥ 1100px): the full order. Tablets: the booking, then its documents first. */
const WIDE = "(min-width: 1100px)";
function useWide() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(WIDE).matches,
    () => true
  );
}
// Owner: no "Booking status" column in Billing (the booking page keeps it). Old saved prefs with "status" are fine:
// the table drops unknown ids.
const NARROW_ORDER = ["reference", "receipt", "invoice", "trip", "total"];

function InvoiceCell({ r, canCreate, onCreate }: { r: BillingRow; canCreate: boolean; onCreate: (r: BillingRow) => void }) {
  if (r.invoice) return <DocLinks doc={r.invoice} kind="Invoice" />;
  if (!canCreate || r.booking.status === "CANCELLED") return <span className="text-muted-foreground">—</span>;
  return (
    <Button variant="outline" size="sm" className="h-[calc(var(--aw-px)*28)] gap-1.5 px-2.5 text-xs" onClick={() => onCreate(r)}>
      <IconInvoiceAdd className="size-3.5" />
      Create invoice
    </Button>
  );
}

function columns(canCreate: boolean, onCreate: (r: BillingRow) => void, wide = true, invoicesFirst = false): DataTableColumn<BillingRow>[] {
  const all: DataTableColumn<BillingRow>[] = [
    {
      id: "reference",
      label: "Booking",
      minWidth: 190,
      csv: [
        { label: "Reference", value: (r) => r.booking.reference },
        { label: "Customer", value: (r) => r.booking.customerName },
      ],
      cell: (r) => (
        <span className={TWO}>
          <Link href={`/bookings/${encodeURIComponent(r.booking.id)}`} className="w-fit rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={(e) => e.stopPropagation()}>
            <RefText reference={r.booking.reference} />
          </Link>
          <Truncate text={r.booking.customerName} className="font-medium" />
        </span>
      ),
      skeleton: (i) => (
        <span className="flex flex-col gap-1.5">
          <Bone w={70} h={10} />
          <Bone w={120 - ((i * 17) % 40)} h={9} />
        </span>
      ),
    },
    {
      id: "trip",
      label: "Product · date",
      minWidth: 220,
      csv: [
        { label: "Product", value: (r) => productName(r) },
        { label: "Date", value: (r) => r.booking.tripDate },
      ],
      cell: (r) => (
        <span className={TWO}>
          <Truncate text={productName(r)} />
          <small className={SUB}>{tripDay(r.booking.tripDate)}</small>
        </span>
      ),
      skeleton: (i) => (
        <span className="flex flex-col gap-1.5">
          <Bone w={170 - ((i * 13) % 50)} h={10} />
          <Bone w={60} h={8} />
        </span>
      ),
    },
    {
      id: "total",
      label: "Total",
      width: "96px",
      csv: [{ label: "Total", value: (r) => eur(r.booking.total) }],
      cell: (r) => <span className="block text-right font-semibold tabular-nums">{eur(r.booking.total)}</span>,
      skeleton: () => <Bone w={44} h={10} className="ml-auto" />,
    },
    {
      id: "receipt",
      label: "Receipt",
      width: "200px",
      csv: [{ label: "Receipt", value: (r) => r.receipt?.number ?? "" }],
      cell: (r) => (r.receipt ? <DocLinks doc={r.receipt} kind="Receipt" /> : <span className="text-muted-foreground">—</span>),
      skeleton: () => <DocBone />,
    },
    {
      id: "invoice",
      label: "Invoice",
      width: "200px",
      csv: [{ label: "Invoice", value: (r) => r.invoice?.number ?? "" }],
      cell: (r) => <InvoiceCell r={r} canCreate={canCreate} onCreate={onCreate} />,
      skeleton: (i) => (i % 3 === 0 ? <DocBone /> : <Bone w={112} h={26} r={6} />),
    },
  ];
  const by = (id: string) => all.find((c) => c.id === id)!;
  const order = wide ? all.map((c) => c.id) : NARROW_ORDER;
  // The Invoices tab: the invoice (number, date) first.
  const ids = invoicesFirst ? ["invoice", ...order.filter((x) => x !== "invoice")] : order;
  return ids.map(by).map((c) => (wide ? c : c.id === "reference" ? { ...c, minWidth: 150 } : c.id === "trip" ? { ...c, minWidth: 180 } : c));
}

/** All / Invoices (the Users page's tabs: same component and look). Counts from the list answer. */
function BillingTabs({ value, all, invoices, onPick }: { value: BillingTab; all: number | null; invoices: number | null; onPick: (t: BillingTab) => void }) {
  const tabs: { id: BillingTab; label: string; n: number | null }[] = [
    { id: "all", label: "All", n: all },
    { id: "invoices", label: "Invoices", n: invoices },
  ];
  return (
    <Tabs value={value} onValueChange={(v) => v !== value && onPick(v as BillingTab)} className="mb-3 shrink-0 max-md:mb-2.5">
      <TabsList
        data-aw-control
        aria-label="All bookings or only invoices"
        className="rounded-(--radius-control) border bg-muted/50 p-0.5 group-data-[orientation=horizontal]/tabs:h-[calc(var(--aw-px)*30)] max-md:w-full max-md:group-data-[orientation=horizontal]/tabs:h-11"
      >
        {tabs.map((t) => (
          <TabsTrigger
            key={t.id}
            value={t.id}
            className="h-full gap-1.5 rounded-[max(0px,calc(var(--radius-control)-calc(var(--aw-px)*3)))] px-2.5 py-0 text-xs font-normal text-muted-foreground data-active:font-semibold max-md:text-[calc(var(--aw-px)*13)] dark:data-active:border-transparent dark:data-active:bg-background"
          >
            {t.label}
            <TabsCount>{t.n === null ? "–" : t.n.toLocaleString("en")}</TabsCount>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

function DocBone() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex flex-col gap-1.5">
        <Bone w={84} h={10} />
        <Bone w={60} h={8} />
      </span>
      <Bone w={22} h={22} r={6} className="ml-auto" />
      <Bone w={22} h={22} r={6} />
    </span>
  );
}

type Filters = { search: string; range: RangeKey; dateField: DateField; invoice: InvoiceFilter };
const START: Filters = { search: "", range: "any", dateField: "issued", invoice: "" };
/** Owner: the date the range looks at; the default is the tab's own document (All: receipt, Invoices: invoice). */
const DEFAULT_DATE: Record<BillingTab, DateField> = { all: "issued", invoices: "invoice" };
const DATE_PARAM: Record<DateField, string> = { issued: "receipt", invoice: "invoice", trip: "trip" };
const fromParam = (v: string | undefined): DateField | null => (v === "receipt" ? "issued" : v === "invoice" || v === "trip" ? v : null);
const rangesFor = (d: DateField) => (d === "trip" ? [NEXT30, ...RANGES] : RANGES);
const FIELD_LABEL: Record<DateField, string> = { issued: "Receipt date", invoice: "Invoice date", trip: "Trip date" };
const FIELD_SHORT: Record<DateField, string> = { issued: "Receipt", invoice: "Invoice", trip: "Trip" };

/**
 * Workspace › Billing (batch 23): one row per booking with its Receipt (made by itself) and its Invoice
 * (made by the owner with "Create invoice"). View opens the PDF in a new tab; Download saves it.
 * Tabs All / Invoices (owner): each keeps its own search, filters and page; the tab is in the URL (?tab=invoices),
 * and so is the date the range looks at (?date=receipt|invoice|trip; default: the tab's own document).
 * `loading` = the skeleton (loading.tsx).
 */
export function BillingView({ loading, tab: tabAtLoad = "all", date: dateAtLoad }: { loading?: boolean; tab?: BillingTab; date?: string }) {
  const canCreate = useCanInvoice();
  const [tab, setTab] = useState<BillingTab>(tabAtLoad);
  const [byTab, setByTab] = useState<Record<BillingTab, { f: Filters; page: number }>>(() => {
    const at = (t: BillingTab) => ({ ...START, dateField: (t === tabAtLoad ? fromParam(dateAtLoad) : null) ?? DEFAULT_DATE[t] });
    return { all: { f: at("all"), page: 1 }, invoices: { f: at("invoices"), page: 1 } };
  });
  const { f, page } = byTab[tab];
  const setF = (fn: (x: Filters) => Filters) => setByTab((b) => ({ ...b, [tab]: { ...b[tab], f: fn(b[tab].f) } }));
  const setPage = (p: number) => setByTab((b) => ({ ...b, [tab]: { ...b[tab], page: p } }));
  const [data, setData] = useState<BillingPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [chip, setChip] = useState<string | null>(null);
  const [making, setMaking] = useState<BillingRow | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const say = useCallback((text: ReactNode) => setToast((t) => ({ id: (t?.id ?? 0) + 1, text })), []);
  /** The URL: ?tab (not for All) and ?date (only when it is not the tab's default). */
  const writeUrl = (t: BillingTab, date: DateField) => {
    const url = new URL(window.location.href);
    if (t === "all") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    if (date === DEFAULT_DATE[t]) url.searchParams.delete("date");
    else url.searchParams.set("date", DATE_PARAM[date]);
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  };
  const pickTab = (t: BillingTab) => {
    setTab(t);
    setChip(null);
    writeUrl(t, byTab[t].f.dateField);
  };
  const seq = useRef(0);
  // The Invoices tab asks the server for hasInvoice=true (never filtered in the browser: the list is paged).
  const query = useMemo(() => ({ search: f.search, invoice: tab === "invoices" ? ("yes" as const) : f.invoice, ...rangeDates(f.range), dateField: f.dateField, page, size: BILLING_PAGE_SIZE }), [f, page, tab]);
  // The query the rows on screen belong to: a newer query = loading again (busy, owner).
  const [shownKey, setShownKey] = useState("");
  const queryKey = JSON.stringify(query);
  const load = useCallback(() => {
    const n = ++seq.current;
    const key = JSON.stringify(query);
    return billingApi.list(query).then(
      (p) => {
        if (n !== seq.current) return;
        setData(p);
        setShownKey(key);
        setFailed(null);
      },
      (e) => n === seq.current && setFailed(errorMessage(e))
    );
  }, [query]);
  useEffect(() => {
    if (loading) return;
    void load();
  }, [load, loading]);
  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setPage(1);
  };
  const wide = useWide();
  const cols = useMemo(() => columns(canCreate, setMaking, wide, tab === "invoices"), [canCreate, wide, tab]);
  const filtered = Boolean(f.search || f.range !== "any" || (tab === "all" && f.invoice));
  const rows = loading || !data ? null : data.items;
  const counts = data?.counts;

  const message = loading ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconOffline />}
      title="Could not load billing"
      text="The server did not answer. Your filters are kept."
      action={
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : data && data.items.length === 0 ? (
    filtered ? (
      <TableMessage icon={<IconNoMatch />} title="Nothing matches" text="Try another search, date or filter." action={<Button variant="outline" size="sm" onClick={() => set(START)}>Clear filters</Button>} />
    ) : (
      tab === "invoices" ? (
        <TableMessage icon={<IconBilling />} title="No invoices yet" text="Open a booking in All and click Create invoice. Its invoice shows here." />
      ) : (
        <TableMessage icon={<IconBilling />} title="No documents yet" text="Each new booking gets a receipt by itself. It shows here." />
      )
    )
  ) : undefined;

  const dateChip = (id: string) => (
    <Chip
      key={id}
      label={FIELD_LABEL[f.dateField]}
      value={f.range === "any" ? undefined : rangesFor(f.dateField).find((r) => r.value === f.range)?.label}
      onRemove={() => set({ range: "any" })}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <OptionList
          options={rangesFor(f.dateField)}
          value={f.range}
          placeholder={FIELD_LABEL[f.dateField]}
          onPick={(v) => {
            setChip(null);
            set({ range: v as RangeKey });
          }}
        />
      }
    />
  );
  /** Owner: which day the range looks at: the receipt's, the invoice's or the trip's (next to the range; in the URL). */
  const fieldSwitch = (phone?: boolean) => (
    <span role="radiogroup" aria-label="Date to filter by" className={cn("inline-flex shrink-0 items-center rounded-(--radius-control) border bg-muted/50 p-0.5", phone ? "h-10" : "h-[calc(var(--aw-px)*30)]")}>
      {(["issued", "invoice", "trip"] as DateField[]).map((d) => (
        <button
          key={d}
          type="button"
          role="radio"
          aria-checked={f.dateField === d}
          aria-label={FIELD_LABEL[d]}
          onClick={() => {
            if (f.dateField === d) return;
            set({ dateField: d, range: f.range === "next30" && d !== "trip" ? "any" : f.range });
            writeUrl(tab, d);
          }}
          className={cn(
            "h-full rounded-[calc(var(--radius-control)-2px)] px-2 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
            f.dateField === d ? "bg-background font-medium text-foreground shadow-xs" : "hover:text-foreground"
          )}
        >
          {FIELD_SHORT[d]}
        </button>
      ))}
    </span>
  );
  const invoiceOptions = [
    { value: "yes", label: `Has an invoice${counts?.withInvoice != null ? ` · ${counts.withInvoice}` : ""}` },
    { value: "no", label: `No invoice yet${counts?.withoutInvoice != null ? ` · ${counts.withoutInvoice}` : ""}` },
  ];
  const invoiceChip = (id: string) => (
    <Chip
      key={id}
      label="Invoice"
      value={f.invoice ? (f.invoice === "yes" ? "Has an invoice" : "No invoice yet") : undefined}
      onRemove={() => set({ invoice: "" })}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <OptionList
          options={invoiceOptions}
          value={f.invoice}
          placeholder="Invoice"
          onPick={(v) => {
            setChip(null);
            set({ invoice: v as InvoiceFilter });
          }}
        />
      }
    />
  );
  const pager = <Pager page={page} pageSize={BILLING_PAGE_SIZE} total={failed ? 0 : (data?.totalItems ?? 0)} noun={["booking", "bookings"]} href={() => "#"} onPage={setPage} loading={loading || !data} />;
  const searchHint = "Name, ref or number";

  return (
    <>
      <PageHeader title="Billing" description="Every booking with its receipt and invoice. Documents are never deleted." />
      <BillingTabs value={tab} all={counts?.all ?? null} invoices={counts?.withInvoice ?? null} onPick={pickTab} />
      {/* Phones: cards. */}
      <div className="space-y-3 md:hidden">
        <div className="flex gap-2">
          <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder={searchHint} className="h-11 min-w-0 flex-1 text-sm" />
          <ReloadButton phone action={load} disabled={loading || !data} />
        </div>
        <div className="flex flex-wrap gap-2">
          {dateChip("date-phone")}
          {fieldSwitch(true)}
          {tab === "all" && invoiceChip("invoice-phone")}
        </div>
        <BusyList busy={Boolean(data) && !failed && shownKey !== queryKey}>{message ?? <BillingCards rows={rows} canCreate={canCreate} onCreate={setMaking} onChanged={() => void load()} invoicesFirst={tab === "invoices"} />}</BusyList>
        {data && data.totalItems > BILLING_PAGE_SIZE && pager}
      </div>
      <div className="flex min-h-0 flex-1 flex-col max-md:hidden">
        <DataTable<BillingRow>
          busy={Boolean(data) && !failed && shownKey !== queryKey}
          key={tab}
          tableId={TAB_TABLE[tab]}
          label="Billing"
          columns={cols}
          rows={message ? [] : rows}
          rowKey={(r) => r.booking.id}
          message={message}
          rowFaded={(r) => r.booking.status === "CANCELLED"}
          renderDetails={(r) => <BillingDetails row={r} onChanged={() => void load()} />}
          rowClickOpens
          filters={
            <>
              <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder={searchHint} className="w-[calc(var(--aw-px)*260)] max-lg:w-[calc(var(--aw-px)*190)]" />
              {dateChip("date")}
              {fieldSwitch()}
              {tab === "all" && invoiceChip("invoice")}
            </>
          }
          onReload={load}
          footer={pager}
          rowHeight={{ comfortable: 58, compact: 48 }}
        />
      </div>
      <CreateInvoiceDialog
        booking={making ? { id: making.booking.id, reference: making.booking.reference } : null}
        onClose={() => setMaking(null)}
        onDone={(doc, text) => {
          const id = making?.booking.id;
          setMaking(null);
          say(text);
          if (doc && id) setData((d) => (d ? { ...d, items: d.items.map((r) => (r.booking.id === id ? { ...r, invoice: doc } : r)) } : d));
          else void load();
        }}
      />
      <TableToast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

/** Phones: one card per booking; "Details" opens its documents under it. */
function BillingCards({ rows, canCreate, onCreate, onChanged, invoicesFirst }: { rows: BillingRow[] | null; canCreate: boolean; onCreate: (r: BillingRow) => void; onChanged: () => void; invoicesFirst?: boolean }) {
  const [opened, setOpened] = useState<string | null>(null);
  if (!rows)
    return (
      <ul className="space-y-2.5" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="space-y-2.5 rounded-(--radius) border p-3.5">
            <Bone w="50%" h={12} />
            <Bone w="80%" h={10} />
            <Bone w="70%" h={10} />
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const open = opened === r.booking.id;
        return (
          <li key={r.booking.id} className={cn("rounded-(--radius) border bg-card", open && "bg-muted/40")}>
            <div className={cn("space-y-2.5 p-3.5 pb-2", r.booking.status === "CANCELLED" && "opacity-70")}>
              <span className="flex items-start justify-between gap-2">
                <span className={TWO}>
                  <Link href={`/bookings/${encodeURIComponent(r.booking.id)}`} className="w-fit">
                    <RefText reference={r.booking.reference} />
                  </Link>
                  <b className="truncate font-semibold">{r.booking.customerName}</b>
                  <small className={SUB}>
                    {productName(r)} · {tripDay(r.booking.tripDate)}
                  </small>
                </span>
                <b className="shrink-0 tabular-nums">{eur(r.booking.total)}</b>
              </span>
              {/* Invoices tab: the invoice first. */}
              <span className={cn("grid grid-cols-2 gap-2 border-t pt-2.5 text-sm", invoicesFirst && "[&>*:first-child]:order-2")}>
                <span className="min-w-0">
                  <small className={cn(SUB, "block")}>Receipt</small>
                  {r.receipt ? <DocLinks doc={r.receipt} kind="Receipt" date={false} /> : "—"}
                </span>
                <span className="min-w-0">
                  <small className={cn(SUB, "block")}>Invoice</small>
                  <InvoiceCell r={r} canCreate={canCreate} onCreate={onCreate} />
                </span>
              </span>
            </div>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpened(open ? null : r.booking.id)}
              className="flex h-11 w-full items-center justify-center gap-1.5 border-t text-[calc(var(--aw-px)*13)] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {open ? "Hide details" : "Details"}
              <IconChevronRight className={cn("size-3.5 transition-transform motion-reduce:transition-none", open ? "-rotate-90" : "rotate-90")} />
            </button>
            {open && (
              <div className="border-t">
                <BillingDetails row={r} stacked onChanged={onChanged} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
