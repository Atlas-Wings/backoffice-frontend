"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { downloadCsv, tableCsv } from "@/components/app/data-table/csv";
import { DataTable } from "@/components/app/data-table/data-table";
import { BusyList } from "@/components/app/data-table/busy-list";
import { IconNoMatch, IconOffline, IconRefresh, IconRemove } from "@/components/app/data-table/dt-icons";
import { ChipRow, type ChipRowItem } from "@/components/app/data-table/chip-row";
import { Chip, OptionList } from "@/components/app/data-table/filter-chip";
import { BrandLogo } from "@/components/app/config/brand-logo";
import { OptionSelect, type SelectOption } from "@/components/app/data-table/option-select";
import { Pager } from "@/components/app/data-table/pager";
import { Bone, PHONE_SKELETON_CARDS, TableMessage } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { PROVIDER_LABEL, ProviderLogo, providerOf } from "./pay-method";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { IconDownload, IconFilter } from "@/components/app/icons";
import { IconArrowLeft } from "@/components/app/products/icons";
import { PageHeader } from "@/components/app/page-ui";
import { ReloadButton } from "@/components/app/reload-button";
import { leadsApi } from "@/lib/leads";
import { SearchBox } from "@/components/app/users/user-filters";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tip } from "@/components/app/tip";
import { ProductCombobox } from "@/components/app/product-combobox";
import { ChevronDown, ChevronUp } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { errorMessage } from "@/lib/api";
import {
  BOOKING_STATUSES,
  bookingsApi,
  eur,
  PAY_METHOD,
  methodText,
  peopleShort,
  peopleText,
  timeCompact,
  timeText,
  saveBookingNav,
  type Booking,
  type BookingLists,
  type BookingPage,
  type BookingQuery,
  type BookingRow,
  type BookingStatus,
  type PaymentStatus,
} from "@/lib/bookings";
import { addDays, todayKey } from "@/lib/config";
import { cn } from "@/lib/utils";
import { useBookingActions } from "./actions";
import { canPayByLink } from "./payment-link-sheet";
import { useCan } from "@/components/app/permissions";
import { ExportDialog, exportColumns } from "./export-dialog";
import { BookingDetails, DetailsSkeleton } from "./booking-details";
import {
  Assigned,
  IconAdd,
  IconArchive,
  IconUnfinished,
  IconCalendarB,
  IconCancel,
  IconCard,
  IconCopy,
  IconDriving,
  IconEdit,
  IconLock,
  IconMore,
  IconOpen,
  IconPeopleB,
  IconTicket,
  IconTick,
  PayPill,
  PickupLaterBadge,
  PAYMENT,
  phoneText,
  received,
  RefText,
  STATUS,
  StatusPill,
  Thumb,
  tripDay,
  tripDayLong,
} from "./parts";

const PAGE_SIZE = 25;
const TABLE_ID = "bookings";

// ---------------- the trip date filter ----------------
type RangeKey = "next30" | "next7" | "today" | "tomorrow" | "last30" | "any";
const RANGES: { value: RangeKey; label: string }[] = [
  { value: "next30", label: "Next 30 days" },
  { value: "next7", label: "Next 7 days" },
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "last30", label: "Last 30 days" },
  { value: "any", label: "Any date" },
];
function rangeDates(k: RangeKey): { from?: string; to?: string } {
  const t = todayKey();
  if (k === "next30") return { from: t, to: addDays(t, 30) };
  if (k === "next7") return { from: t, to: addDays(t, 7) };
  if (k === "today") return { from: t, to: t };
  if (k === "tomorrow") return { from: addDays(t, 1), to: addDays(t, 1) };
  if (k === "last30") return { from: addDays(t, -30), to: t };
  return {};
}

/** A status tab; TO_CHECK = still New after the trip date (shown when there are some). */
type Tab = BookingStatus | "" | "TO_CHECK";
const tabLabel = (t: Tab) => (t === "" ? "All" : t === "TO_CHECK" ? "To check" : STATUS[t].label);
const tabCount = (c: BookingPage["counts"], t: Tab) => (t === "" ? c.all : t === "TO_CHECK" ? c.toCheck : (c[t] ?? 0));
type Filters = {
  status: Tab;
  search: string;
  range: RangeKey;
  productId: string;
  paymentStatus: PaymentStatus | "";
  assignedTo: string;
  categoryId: string;
  brandId: string;
  channelId: string;
  /** Batch 17: a promo code (from Promo codes › See its bookings). */
  promo: string;
  /** Only the bookings whose pickup is still to decide. */
  pickupLater: boolean;
};
/** Default (owner): no filter at all, every booking (any trip date). */
const START: Filters = { status: "", search: "", range: "any", productId: "", paymentStatus: "", assignedTo: "", categoryId: "", brandId: "", channelId: "", promo: "", pickupLater: false };
const filterCount = (f: Filters) => [f.range !== "any", f.productId, f.paymentStatus, f.assignedTo, f.categoryId, f.brandId, f.channelId, f.promo, f.pickupLater].filter(Boolean).length;
const moreCount = (f: Filters) => [f.categoryId, f.brandId, f.channelId, f.pickupLater].filter(Boolean).length;

// ---------------- the status tabs (desktop) / chips (phone) ----------------
// Never a scroll bar (owner): the tabs fit (tighter below 1280px) and wrap if they still do not.
/**
 * The status tabs (owner): the same look and size as the Users page tabs (components/ui/tabs, the
 * users toolbar pattern): as tall as the toolbar's controls (30px desktop, 44px phones). Counts inside.
 */
function StatusTabs({ value, counts, onPick, onArchive, unfinished, phone }: { value: Tab; counts: BookingPage["counts"] | null; onPick: (s: Tab) => void; /** The Archive button after the tabs. */ onArchive: () => void; /** Batch 21: the NEW unfinished bookings (null = not known yet). */ unfinished: number | null; phone?: boolean }) {
  // Owner: DONE bookings are in the archive, not in All, so there is no Done tab.
  const tabs: Tab[] = ["", "NEW", ...((counts?.toCheck ?? 0) > 0 || value === "TO_CHECK" ? (["TO_CHECK"] as Tab[]) : []), ...BOOKING_STATUSES.slice(1).filter((s) => s !== "DONE")];
  const id = (s: Tab) => s || "all";
  return (
    <div className={cn("flex min-w-0 items-center gap-[calc(var(--aw-px)*6)]", phone ? "w-full" : "mb-3")}>
    <Tabs value={id(value)} onValueChange={(v) => v !== id(value) && onPick((v === "all" ? "" : v) as Tab)} className={cn("shrink-0", phone && "min-w-0 flex-1")}>
      <TabsList
        data-aw-control
        aria-label="Status"
        className={cn(
          "rounded-(--radius-control) border bg-muted/50 p-0.5 group-data-[orientation=horizontal]/tabs:h-[calc(var(--aw-px)*30)]",
          phone && "no-scrollbar w-full justify-start overflow-x-auto group-data-[orientation=horizontal]/tabs:h-11"
        )}
      >
        {tabs.map((s) => {
          const on = value === s;
          return (
            <TabsTrigger
              key={id(s)}
              value={id(s)}
              className={cn(
                "h-full flex-none gap-1.5 rounded-[max(0px,calc(var(--radius-control)-calc(var(--aw-px)*3)))] px-2.5 py-0 text-xs font-normal text-muted-foreground data-active:font-semibold dark:data-active:border-transparent dark:data-active:bg-background",
                phone && "text-[calc(var(--aw-px)*13)]"
              )}
            >
              {tabLabel(s)}
              <TabsCount className={cn(phone && "h-[calc(var(--aw-px)*18)] min-w-[calc(var(--aw-px)*18)] text-[calc(var(--aw-px)*11.5)]", !on && (s === "NEW" || s === "TO_CHECK") && "bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-400")}>
                {counts ? tabCount(counts, s).toLocaleString("en") : "–"}
              </TabsCount>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
    {/* Batch 21: Unfinished bookings, icon only, between the tabs and Archive; the badge = NEW ones. */}
    <Tip label={unfinished ? `Unfinished bookings · ${unfinished} new` : "Unfinished bookings"}>
      <Link
        href="/bookings/unfinished"
        aria-label={unfinished ? `Unfinished bookings, ${unfinished} new` : "Unfinished bookings"}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "relative shrink-0 rounded-(--radius-control) bg-muted/50 p-0 text-muted-foreground hover:text-foreground",
          phone ? "size-11" : "size-[calc(var(--aw-px)*30)]"
        )}
      >
        <IconUnfinished className={phone ? "size-[calc(var(--aw-px)*18)]" : "size-[calc(var(--aw-px)*15)]"} />
        {unfinished ? (
          <span aria-hidden className="absolute -top-1.5 -right-1.5 grid h-[calc(var(--aw-px)*16)] min-w-[calc(var(--aw-px)*16)] place-items-center rounded-full bg-amber-500 px-1 text-[calc(var(--aw-px)*10)] leading-none font-semibold text-white tabular-nums ring-2 ring-background dark:text-amber-950">
            {unfinished > 99 ? "99+" : unfinished}
          </span>
        ) : null}
      </Link>
    </Tip>
    {/* Owner: icon only, as tall as the tabs; opens the archive (?view=archive). */}
    <Tip label="Archive">
      <Button
        type="button"
        variant="outline"
        aria-label="Archive"
        onClick={onArchive}
        className={cn("shrink-0 rounded-(--radius-control) bg-muted/50 p-0 text-muted-foreground hover:text-foreground", phone ? "size-11" : "size-[calc(var(--aw-px)*30)]")}
      >
        <IconArchive className={phone ? "size-[calc(var(--aw-px)*18)]" : "size-[calc(var(--aw-px)*15)]"} />
      </Button>
    </Tip>
    </div>
  );
}

// ---------------- the row ⋯ menu ----------------
function RowMenu({ row, onOpen, run }: { row: BookingRow; onOpen: () => void; run: (row: BookingRow, what: "confirm" | "assign" | "copy" | "cancel" | "link") => void }) {
  const router = useRouter();
  const ended = row.status === "DONE" || row.status === "CANCELLED";
  const fixed = row.locked || ended;
  // Batch 11 §7: Bookings › Edit, not cancelled or locked, something left to pay.
  const canLink = useCan("bookings.edit") && !row.locked && row.status !== "CANCELLED" && row.paymentStatus !== "FULLY_PAID";
  return (
    <DropdownMenu>
      <TableTip label="Row actions" side="left">
        <DropdownMenuTrigger
          aria-label={`Actions for ${row.reference}`}
          className="inline-grid size-7 place-items-center rounded-(--radius-control) text-muted-foreground opacity-55 outline-none group-hover/row:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:opacity-100 [&_svg]:size-4"
        >
          <IconMore />
        </DropdownMenuTrigger>
      </TableTip>
      <DropdownMenuContent align="end" className="min-w-[calc(var(--aw-px)*230)]">
        <DropdownMenuItem onClick={onOpen}>
          <IconOpen />
          Open
        </DropdownMenuItem>
        {row.status === "NEW" && (
          <DropdownMenuItem onClick={() => run(row, "confirm")}>
            <IconTick />
            Confirm
          </DropdownMenuItem>
        )}
        {!fixed && (
          <DropdownMenuItem onClick={() => run(row, "assign")}>
            <IconDriving />
            {row.assignedTo ? "Reassign…" : "Assign…"}
          </DropdownMenuItem>
        )}
        {!fixed && (
          <DropdownMenuItem onClick={() => router.push(`/bookings/${row.id}/edit`)}>
            <IconEdit />
            Edit
          </DropdownMenuItem>
        )}
        {canLink && (
          <DropdownMenuItem onClick={() => run(row, "link")}>
            <IconCard />
            Payment link…
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => run(row, "copy")}>
          <IconCopy />
          Copy details
        </DropdownMenuItem>
        {!fixed && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => run(row, "cancel")}>
              <IconCancel />
              Cancel booking…
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Until the list endpoint filters by pickupLater: keep only those rows of the page (the server's counts stay). */
function onlyPickupLater(p: BookingPage, on: boolean): BookingPage {
  if (!on || p.items.every((r) => r.pickupLater)) return p;
  return { ...p, items: p.items.filter((r) => r.pickupLater) };
}

// ---------------- columns ----------------
/** CSV "Received": "8 Dec 2026 14:05" (Marrakech time). */
const stampFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Casablanca" });
const csvStamp = (iso: string) => stampFmt.format(new Date(iso)).replace(",", "");
/** Download "all": the API gives at most 100 rows a page. */
const EXPORT_PAGE = 100;
const TWO = "flex min-w-0 flex-col gap-0.5 leading-tight";
const SUB = "truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
function columns(): DataTableColumn<BookingRow>[] {
  return [
    {
      id: "reference",
      label: "Reference",
      width: "124px",
      sort: "descending",
      csv: [
        { label: "Reference", value: (r) => r.reference },
        { label: "Received", value: (r) => csvStamp(r.createdAt) },
      ],
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="grid w-3 shrink-0 place-items-center">
            {!r.seen && r.status === "NEW" ? (
              <TableTip label="Not opened yet">
                <i className="size-2 rounded-full bg-amber-500 ring-3 ring-amber-500/20" />
              </TableTip>
            ) : r.locked ? (
              <TableTip label="Locked after the trip">
                <span className="text-muted-foreground">
                  <IconLock className="size-3" />
                </span>
              </TableTip>
            ) : null}
          </span>
          <span className={TWO}>
            <RefText reference={r.reference} />
            <small className={SUB}>{received(r.createdAt)}</small>
          </span>
        </span>
      ),
      skeleton: () => (
        <span className="flex items-center gap-2.5 pl-[calc(var(--aw-px)*22)]">
          <span className="flex flex-col gap-1.5">
            <Bone w={66} h={10} />
            <Bone w={44} h={8} />
          </span>
        </span>
      ),
    },
    {
      id: "product",
      label: "Product",
      minWidth: 200,
      csv: [
        { label: "Product", value: (r) => r.product.name },
        { label: "Option", value: (r) => r.optionName },
        { label: "Pickup to decide", value: (r) => (r.pickupLater ? "Yes" : "") },
      ],
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <Thumb url={r.product.mainImageUrl} />
          <span className={TWO}>
            <Truncate text={r.product.name} className="font-medium" />
            {/* The client chose pickup "Decide later": the badge after the option (contact them on WhatsApp). */}
            <span className="flex min-w-0 items-center gap-1.5">
              <Truncate text={r.optionName} className={SUB} />
              {r.pickupLater && <PickupLaterBadge />}
            </span>
          </span>
        </span>
      ),
      skeleton: (i) => (
        <span className="flex items-center gap-2.5">
          <Bone w={36} h={36} r={8} />
          <span className="flex flex-col gap-1.5">
            <Bone w={180 - ((i * 13) % 50)} h={10} />
            <Bone w={120} h={8} />
          </span>
        </span>
      ),
    },
    {
      id: "trip",
      label: "Trip",
      width: "104px",
      csv: [
        { label: "Trip date", value: (r) => tripDayLong(r.tripDate) },
        { label: "Start time", value: (r) => timeText(r) },
      ],
      cell: (r) => (
        <span className={TWO}>
          <b className="font-medium whitespace-nowrap">{tripDay(r.tripDate)}</b>
          {/* Owner: a text that fits the cell ("01:00 next day", "18:00–03:00 +1", "No time"); the full one in the tooltip. */}
          <Tip label={timeText(r)}>
            {/* Slightly tight so "18:00–03:00+1" fits the 104px column (a larger text size still cuts it with …). */}
            <small className={cn(SUB, "tracking-[-0.03em] tabular-nums")}>{timeCompact(r)}</small>
          </Tip>
        </span>
      ),
      skeleton: () => (
        <span className="flex flex-col gap-1.5">
          <Bone w={72} h={10} />
          <Bone w={40} h={8} />
        </span>
      ),
    },
    {
      id: "customer",
      label: "Customer",
      width: "164px",
      csv: [
        { label: "Customer", value: (r) => r.customerName },
        { label: "Phone", value: (r) => phoneText(r.customerPhone) },
      ],
      cell: (r) => (
        <span className={TWO}>
          <Truncate text={r.customerName} />
          <Truncate text={phoneText(r.customerPhone)} className={cn(SUB, "tabular-nums")} />
        </span>
      ),
      skeleton: () => (
        <span className="flex flex-col gap-1.5">
          <Bone w={100} h={10} />
          <Bone w={86} h={8} />
        </span>
      ),
    },
    {
      id: "people",
      label: "People",
      width: "72px",
      csv: [
        { label: "People", value: (r) => String(r.peopleCount) },
        { label: "People detail", value: (r) => peopleText(r.people) },
      ],
      cell: (r) => (
        <TableTip label={peopleText(r.people)}>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <IconPeopleB className="size-3.5 text-muted-foreground" />
            {r.peopleCount}
          </span>
        </TableTip>
      ),
      skeleton: () => <Bone w={30} h={10} />,
    },
    {
      id: "assigned",
      label: "Assigned to",
      width: "148px",
      csv: [{ label: "Assigned to", value: (r) => r.assignedTo?.name ?? "Not assigned" }],
      cell: (r) => <Assigned fleet={r.assignedTo} quiet={r.status === "DONE" || r.status === "CANCELLED"} />,
      skeleton: () => (
        <span className="flex items-center gap-2">
          <Bone w={22} h={22} r={11} />
          <Bone w={70} h={10} />
        </span>
      ),
    },
    {
      id: "status",
      label: "Status",
      width: "150px",
      csv: [
        { label: "Status", value: (r) => (r.toCheck ? `${STATUS[r.status].label} (to check)` : STATUS[r.status].label) },
        { label: "Payment", value: (r) => PAYMENT[r.paymentStatus].label },
      ],
      cell: (r) => (
        <span className="flex flex-col items-start gap-1">
          <StatusPill status={r.status} />
          <PayPill status={r.paymentStatus} />
        </span>
      ),
      skeleton: () => (
        <span className="flex flex-col gap-1.5">
          <Bone w={74} h={20} r={6} />
          <Bone w={60} h={9} />
        </span>
      ),
    },
    {
      // Owner (batch 16b): how it was paid, its own narrow column: the provider's logo (+ a short
      // label when it fits); the tooltip says the method. Empty when nothing is paid.
      id: "payment-method",
      label: "Payment",
      width: "118px",
      csv: [{ label: "Payment method", value: (r) => (r.paymentMethod ? PAY_METHOD[r.paymentMethod] : "") }],
      cell: (r) => <MethodMark row={r} label />,
      skeleton: () => (
        <span className="flex items-center gap-1.5">
          <Bone w={18} h={18} r={4} />
          <Bone w={44} h={9} />
        </span>
      ),
    },
    {
      id: "total",
      label: "Total",
      width: "84px",
      csv: [{ label: "Total", value: (r) => eur(r.total) }],
      cell: (r) => <span className="block text-right font-semibold tabular-nums">{eur(r.total)}</span>,
      skeleton: () => <Bone w={40} h={10} className="ml-auto" />,
    },
  ];
}

// ---------------- phone ----------------
function PhoneCards({ rows, onOpen }: { rows: BookingRow[] | null; onOpen: (r: BookingRow) => void }) {
  if (!rows)
    return (
      <ul aria-busy className="space-y-2.5">
        {Array.from({ length: PHONE_SKELETON_CARDS }, (_, i) => (
          <li key={i} className="space-y-2.5 rounded-(--radius) border bg-card p-3.5">
            <span className="flex justify-between">
              <Bone w={70} h={10} />
              <Bone w={70} h={18} r={6} />
            </span>
            <Bone w="80%" h={11} />
            <Bone w="55%" h={9} />
            <span className="flex justify-between">
              <Bone w={90} h={9} />
              <Bone w={46} h={11} />
            </span>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const isNew = !r.seen && r.status === "NEW";
        return (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r)}
              className={cn(
                "block w-full space-y-1.5 rounded-(--radius) border bg-card p-3.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                isNew && "border-amber-500/30 bg-amber-500/[0.06]",
                r.status === "CANCELLED" && "opacity-60"
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  {isNew && <i aria-label="Not opened yet" className="size-2 shrink-0 rounded-full bg-amber-500" />}
                  {r.locked && <IconLock className="size-3 text-muted-foreground" />}
                  <RefText reference={r.reference} />
                  <small className="truncate text-xs text-muted-foreground">· {received(r.createdAt)}</small>
                </span>
                <StatusPill status={r.status} />
              </span>
              <b className="block truncate text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] font-semibold">{r.product.name}</b>
              {r.pickupLater && <PickupLaterBadge />}
              <span className="flex items-center gap-1.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground [&_svg]:size-3.5">
                <IconCalendarB />
                <Truncate text={`${tripDay(r.tripDate)} · ${timeText(r)}`} className="min-w-0 tabular-nums" />
                <span>·</span>
                <IconPeopleB />
                {peopleShort(r.people)}
              </span>
              <span className="flex items-center justify-between gap-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
                <span className="truncate">{r.customerName}</span>
                <b className="font-semibold tabular-nums">{eur(r.total)}</b>
              </span>
              <span className="flex items-center justify-between gap-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
                <Assigned fleet={r.assignedTo} quiet={r.status === "DONE" || r.status === "CANCELLED"} />
                <span className="flex items-center gap-1.5">
                  <PayPill status={r.paymentStatus} />
                  <MethodMark row={r} />
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PhoneFilters({ f, set, options, open, onOpenChange }: { f: Filters; set: (p: Partial<Filters>) => void; options: BookingLists | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const field = (id: string, label: string, value: string, onChange: (v: string) => void, list: SelectOption[]) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium">
        {label}
      </label>
      <OptionSelect id={id} value={value} onChange={onChange} options={list} className="w-full" />
    </div>
  );
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90svh] gap-4 overflow-y-auto rounded-t-[calc(var(--radius)*1.8)] px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
        <div className="pr-12">
          <SheetTitle className="text-base font-semibold">Filters</SheetTitle>
          <SheetDescription className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">Choose which bookings to show.</SheetDescription>
        </div>
        {field("pf-date", "Trip date", f.range, (v) => set({ range: v as RangeKey }), RANGES)}
        <div className="space-y-1.5">
          <label htmlFor="pf-product" className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium">
            Product
          </label>
          {/* batch-6 §3: the shared searchable product list. */}
          <ProductCombobox id="pf-product" value={f.productId} onChange={(v) => set({ productId: v })} allLabel="All products" products={(options?.products ?? []).map((p) => ({ id: p.id, name: p.name }))} className="w-full" />
        </div>
        {field("pf-pay", "Payment", f.paymentStatus, (v) => set({ paymentStatus: v as PaymentStatus | "" }), [{ value: "", label: "Any payment" }, ...Object.entries(PAYMENT).map(([value, p]) => ({ value, label: p.label }))])}
        {field("pf-asg", "Assigned to", f.assignedTo, (v) => set({ assignedTo: v }), [
          { value: "", label: "Anyone" },
          { value: "none", label: "Not assigned" },
          ...(options?.fleet ?? []).map((x) => ({ value: x.id, label: x.name })),
        ])}
        {field("pf-cat", "Category", f.categoryId, (v) => set({ categoryId: v }), [{ value: "", label: "All categories" }, ...(options?.categories ?? []).map((x) => ({ value: x.id, label: x.name }))])}
        {field("pf-brand", "Brand", f.brandId, (v) => set({ brandId: v }), [{ value: "", label: "All brands" }, ...(options?.brands ?? []).map((x) => ({ value: x.id, label: x.name, icon: <BrandLogo brand={x} size={16} /> }))])}
        {field("pf-ch", "Channel", f.channelId, (v) => set({ channelId: v }), [{ value: "", label: "All channels" }, ...(options?.channels ?? []).map((x) => ({ value: x.id, label: x.name }))])}
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-(--radius) border px-3 text-sm">
          <input type="checkbox" checked={f.pickupLater} onChange={(e) => set({ pickupLater: e.target.checked })} className="size-4 accent-primary" />
          Pickup to decide
          <PickupLaterBadge className="ml-auto" />
        </label>
        <div className="flex gap-2 pt-1">
          <Button variant="outline" size="lg" className="h-11 flex-1" onClick={() => set({ ...START, status: f.status, search: f.search })}>
            Clear all
          </Button>
          <Button size="lg" className="h-11 flex-1" onClick={() => onOpenChange(false)}>
            Show results
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---------------- the page ----------------
/**
 * Bookings list (design 01–03, 16, 18, 40, 41, 48): status tabs with counts,
 * search + filters, newest first. A row opens the details side panel (desktop)
 * or the booking page (phone). New rows: amber dot + tint until opened.
 */
/**
 * Batch 16b: how the latest payment was made: the provider's logo (Google Pay, Apple Pay, Stripe for a
 * card, PayPal, Cash), the tooltip says the method. `label`: the short name too (the table column).
 * Nothing paid = empty.
 */
function MethodMark({ row, label }: { row: Pick<BookingRow, "paymentMethod" | "paymentCardBrand" | "paymentLast4" | "paymentRecordedBy">; label?: boolean }) {
  if (!row.paymentMethod) return null;
  const provider = providerOf(row.paymentMethod);
  // "Google Pay · Visa •••• 4242", "Card · Mastercard •••• 1111", "Cash · recorded by Sara".
  const tip = [methodText({ method: row.paymentMethod, cardBrand: row.paymentCardBrand, last4: row.paymentLast4 }), row.paymentRecordedBy ? `recorded by ${row.paymentRecordedBy.name}` : null].filter(Boolean).join(" · ");
  return (
    <TableTip label={tip} side="top">
      <span role="img" aria-label={tip} className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <ProviderLogo provider={provider} size={label ? 18 : 14} />
        {label && <span className="truncate text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-foreground">{PROVIDER_LABEL[provider]}</span>}
      </span>
    </TableTip>
  );
}

export function BookingsView({ loading, openId, userId = "", archive: archiveAtLoad = false, promo: promoAtLoad = null }: { loading?: boolean; openId?: string | null; /** The download's remembered fields are per user. */ userId?: string; /** ?view=archive: only DONE bookings, no tabs. */ archive?: boolean; /** ?promoCode=<code>: only the bookings that used it. */ promo?: string | null }) {
  const router = useRouter();
  const phone = useIsMobile();
  // The archive (owner): its own URL (?view=archive), so Back returns to the list; switched here, no reload.
  const [archive, setArchive] = useState(archiveAtLoad);
  // Batch 21: the NEW unfinished bookings for the button's badge (again on each reload of the list).
  const [unfinishedNew, setUnfinishedNew] = useState<number | null>(null);
  useEffect(() => {
    if (loading) return;
    let live = true;
    leadsApi.newCount().then(
      (n) => live && setUnfinishedNew(n),
      () => live && setUnfinishedNew(null)
    );
    return () => {
      live = false;
    };
  }, [loading]);
  const [f, setF] = useState<Filters>(() => (promoAtLoad ? { ...START, promo: promoAtLoad.toUpperCase() } : START));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BookingPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [options, setOptions] = useState<BookingLists | null>(null);
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [details, setDetails] = useState<Booking | null>(null);
  const [chip, setChip] = useState<string | null>(null);
  const [phoneFilters, setPhoneFilters] = useState(false);
  const [reload, setReload] = useState(0);
  // Picked rows (key → row, so they stay picked on other pages). A new filter starts again.
  const [picked, setPicked] = useState<Map<string, BookingRow>>(() => new Map());
  const [downloading, setDownloading] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const set = useCallback((p: Partial<Filters>) => {
    setF((x) => ({ ...x, ...p }));
    setPage(1);
    setPicked(new Map());
  }, []);
  const showView = useCallback((on: boolean) => {
    setArchive(on);
    setF(START);
    setPage(1);
    setPicked(new Map());
    setData(null);
    setOpen(null);
  }, []);
  const goArchive = (on: boolean) => {
    window.history.pushState(null, "", on ? "/bookings?view=archive" : "/bookings");
    showView(on);
  };
  // Back / forward between the list and the archive.
  useEffect(() => {
    const onPop = () => showView(new URL(window.location.href).searchParams.get("view") === "archive");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [showView]);

  const query = useMemo<BookingQuery>(() => {
    const { from, to } = rangeDates(f.range);
    if (archive) return { archived: true, search: f.search, from, to, productId: f.productId, paymentStatus: f.paymentStatus, assignedTo: f.assignedTo, categoryId: f.categoryId, brandId: f.brandId, channelId: f.channelId, promoCode: f.promo || undefined, pickupLater: f.pickupLater || undefined, page: page - 1, size: PAGE_SIZE };
    return { status: f.status === "TO_CHECK" ? "" : f.status, toCheck: f.status === "TO_CHECK", search: f.search, from, to, productId: f.productId, paymentStatus: f.paymentStatus, assignedTo: f.assignedTo, categoryId: f.categoryId, brandId: f.brandId, channelId: f.channelId, promoCode: f.promo || undefined, pickupLater: f.pickupLater || undefined, page: page - 1, size: PAGE_SIZE };
  }, [f, page, archive]);

  // The list (mock or API). A newer query wins over an older answer.
  const seq = useRef(0);
  // The query the rows on screen belong to: a newer query = loading again (busy, owner).
  const [shownKey, setShownKey] = useState("");
  const queryKey = JSON.stringify(query);
  // ↑/↓ across a page edge (owner): the next page's first booking, or the previous page's last.
  const stepTo = useRef<"first" | "last" | null>(null);
  useEffect(() => {
    if (loading) return;
    const n = ++seq.current;
    const key = JSON.stringify(query);
    bookingsApi.list(query).then(
      (p) => {
        if (n !== seq.current) return;
        setData(onlyPickupLater(p, Boolean(query.pickupLater)));
        setShownKey(key);
        setFailed(null);
        const want = stepTo.current;
        stepTo.current = null;
        const row = want === "first" ? p.items[0] : want === "last" ? p.items[p.items.length - 1] : undefined;
        if (row) {
          setDetails(null);
          setOpen(row.id);
        }
      },
      (err) => {
        if (n !== seq.current) return;
        setFailed(errorMessage(err));
      }
    );
  }, [query, loading, reload]);
  useEffect(() => {
    if (loading) return;
    bookingsApi.lists(todayKey()).then(setOptions, () => setOptions(null));
  }, [loading]);

  // The details panel: loads the booking (opening a new one marks it as seen).
  useEffect(() => {
    if (!open) return;
    let live = true;
    bookingsApi.get(open).then(
      (b) => {
        if (!live) return;
        setDetails(b);
        setReload((r) => r + 1);
      },
      () => live && setOpen(null)
    );
    return () => {
      live = false;
    };
  }, [open]);
  // ?open=<id> stays in the URL while the panel is open (a reload keeps it).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (open) url.searchParams.set("open", open);
    else url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, [open]);

  const changed = useCallback((b: Booking) => {
    setDetails((d) => (d && d.id === b.id ? b : d));
    setReload((r) => r + 1);
  }, []);
  const actions = useBookingActions(changed, options?.vehicleClasses);
  // Reload (toolbar): the same query again (tab, search, filters, page); the rows stay meanwhile.
  // A failure: the toast, and the error message when there are no rows yet.
  const reloadList = () => {
    const n = ++seq.current;
    return bookingsApi.list(query).then(
      (p) => {
        if (n !== seq.current) return;
        setData(onlyPickupLater(p, Boolean(query.pickupLater)));
        setFailed(null);
      },
      (err) => {
        if (n !== seq.current) return;
        setFailed(errorMessage(err));
        actions.say(errorMessage(err));
      }
    );
  };
  const runRow = (row: BookingRow, what: "confirm" | "assign" | "copy" | "cancel" | "link") =>
    void bookingsApi.get(row.id).then(
      (b) => {
        if (what === "confirm") void actions.confirm(b);
        else if (what === "assign") actions.assign(b);
        else if (what === "cancel") actions.cancel(b);
        else if (what === "link") {
          if (canPayByLink(b)) actions.paymentLink(b);
          else actions.say(`${b.reference}: nothing is left to pay.`);
        } else actions.copy(b);
        setReload((r) => r + 1);
      },
      (err) => actions.say(errorMessage(err))
    );
  const openRow = (r: BookingRow) => {
    if (phone) {
      // The booking page's ↑ / ↓ step through this list (same order, crossing pages).
      if (data) saveBookingNav({ ids: data.items.map((x) => x.id), query, totalPages: data.totalPages });
      router.push(`/bookings/${r.id}`);
    }
    else {
      setDetails(null);
      setOpen(r.id);
    }
  };

  const rows = loading ? null : (data?.items ?? null);
  const cols = useMemo(() => columns(), []);

  // Previous / next booking (owner): in the list's current order (tab, search, filters, sort,
  // page), crossing to the next or previous page; disabled at the ends. J/K or ↑/↓ too.
  const at = open && data ? data.items.findIndex((x) => x.id === open) : -1;
  const lastPage = data?.totalPages ?? 1;
  const canPrev = at > 0 || (at === 0 && page > 1);
  const canNext = at >= 0 && data !== null && (at < data.items.length - 1 || page < lastPage);
  const step = useCallback(
    (by: -1 | 1) => {
      if (!data || at < 0) return;
      const row = data.items[at + by];
      if (row) {
        setDetails(null);
        setOpen(row.id);
      } else if (by === 1 && page < lastPage) {
        stepTo.current = "first";
        setPage(page + 1);
      } else if (by === -1 && page > 1) {
        stepTo.current = "last";
        setPage(page - 1);
      }
    },
    [data, at, page, lastPage]
  );
  useEffect(() => {
    if (!open || phone) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.closest("input, textarea, select, [contenteditable=true], [role=combobox], [role=menu], [role=listbox]") || t.isContentEditable))) return;
      if (e.key === "j" || e.key === "J" || e.key === "ArrowDown") {
        e.preventDefault();
        step(1);
      } else if (e.key === "k" || e.key === "K" || e.key === "ArrowUp") {
        e.preventDefault();
        step(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, phone, step]);
  const NAV = "grid size-9 place-items-center rounded-full border bg-popover text-foreground shadow-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

  // Selection (desktop table). The table gives keys; keep each row, so a CSV of picked rows needs no call.
  const pickedKeys = useMemo(() => new Set(picked.keys()), [picked]);
  const onPick = (next: Set<string>) =>
    setPicked((prev) => {
      const m = new Map<string, BookingRow>();
      for (const k of next) {
        const r = prev.get(k) ?? data?.items.find((x) => x.id === k);
        if (r) m.set(k, r);
      }
      return m;
    });
  // Download: the picked rows, else every booking that matches the tab, search and filters (all pages),
  // with the fields chosen in the dialog (owner), in the list's order.
  const download = async (fields: string[]) => {
    if (downloading) return;
    setDownloading(true);
    try {
      let list = [...picked.values()];
      if (list.length === 0) {
        const first = await bookingsApi.list({ ...query, page: 0, size: EXPORT_PAGE });
        list = [...first.items];
        for (let p = 1; p < first.totalPages; p++) list.push(...(await bookingsApi.list({ ...query, page: p, size: EXPORT_PAGE })).items);
      }
      downloadCsv(`bookings-${archive ? "archive-" : ""}${todayKey()}.csv`, tableCsv([], list, exportColumns(fields)));
      setExportOpen(false);
      actions.say(`Downloaded ${list.length} ${list.length === 1 ? "booking" : "bookings"}.`);
    } catch (err) {
      actions.say(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  };
  const nothing = !data || data.totalItems === 0;
  const downloadButton = (
    <Button variant="outline" size="sm" onClick={() => setExportOpen(true)} disabled={downloading || (picked.size === 0 && nothing)}>
      <IconDownload />
      {downloading ? "Preparing…" : picked.size > 0 ? `Download selected (${picked.size})` : "Download"}
    </Button>
  );
  // The fields dialog (owner): for the picked rows or every row that matches.
  const total = data?.totalItems ?? 0;
  const exportDialog = (
    <ExportDialog
      open={exportOpen}
      userId={userId}
      what={picked.size > 0 ? `${picked.size} selected ${picked.size === 1 ? "booking" : "bookings"}` : `all ${total} ${total === 1 ? "booking" : "bookings"} that match`}
      busy={downloading}
      onClose={() => setExportOpen(false)}
      onDownload={(fields) => void download(fields)}
    />
  );
  // No filter by default (owner): "any" trip date is the clean state.
  const filtered = filterCount(f) > 0 || Boolean(f.search) || f.status !== "";
  const newButton = (
    <Link href="/bookings/new" className={buttonVariants()}>
      <IconAdd />
      <span className="max-md:sr-only">New booking</span>
    </Link>
  );
  const message =
    loading || !data ? (
      failed ? (
        <TableMessage
          tone="danger"
          icon={<IconOffline />}
          title="Could not load bookings"
          text={failed}
          action={
            <Button variant="outline" size="sm" onClick={() => setReload((r) => r + 1)}>
              <IconRefresh />
              Try again
            </Button>
          }
        />
      ) : undefined
    ) : data.items.length === 0 ? (
      data.counts.all === 0 && !filtered ? (
        archive ? (
          <TableMessage icon={<IconArchive />} title="No archived bookings" text="Done bookings move here. They are not in All." />
        ) : (
          <TableMessage
            icon={<IconTicket />}
            title="No bookings yet"
            text="Requests from the booking forms show here. You can also add a booking by hand (phone, email, in person)."
            action={newButton}
          />
        )
      ) : (
        <TableMessage
          icon={<IconNoMatch />}
          title="No booking matches"
          text={f.range !== "any" ? `Trip date: ${RANGES.find((r) => r.value === f.range)?.label}. Try another search, filter or date.` : "Try another search or filter."}
          action={
            <Button variant="outline" size="sm" onClick={() => set(START)}>
              Clear filters
            </Button>
          }
        />
      )
    ) : undefined;

  const chipOf = (id: string, label: string, value: string, list: { value: string; label: string }[], onPick: (v: string) => void, icon?: ReactNode) => (
    <Chip
      key={id}
      label={label}
      icon={icon}
      value={value ? list.find((o) => o.value === value)?.label : undefined}
      onRemove={() => onPick("")}
      open={chip === id}
      onOpenChange={(o) => setChip(o ? id : null)}
      popover={
        <OptionList
          options={list}
          value={value}
          placeholder={label}
          onPick={(v) => {
            setChip(null);
            onPick(v);
          }}
        />
      }
    />
  );
  // Every active filter as "Label: value" (the phone line).
  const nameIn = (list: { id: string; name: string }[] | undefined, id: string) => list?.find((x) => x.id === id)?.name ?? "…";
  const activeFilters: { key: string; label: string; value: string; remove: () => void }[] = [
    f.range !== "any" && { key: "date", label: "Trip date", value: RANGES.find((r) => r.value === f.range)?.label ?? f.range, remove: () => set({ range: "any" }) },
    f.productId && { key: "product", label: "Product", value: nameIn(options?.products, f.productId), remove: () => set({ productId: "" }) },
    f.paymentStatus && { key: "payment", label: "Payment", value: PAYMENT[f.paymentStatus].label, remove: () => set({ paymentStatus: "" }) },
    f.assignedTo && { key: "assigned", label: "Assigned to", value: f.assignedTo === "none" ? "Not assigned" : nameIn(options?.fleet, f.assignedTo), remove: () => set({ assignedTo: "" }) },
    f.categoryId && { key: "category", label: "Category", value: nameIn(options?.categories, f.categoryId), remove: () => set({ categoryId: "" }) },
    f.brandId && { key: "brand", label: "Brand", value: nameIn(options?.brands, f.brandId), remove: () => set({ brandId: "" }) },
    f.channelId && { key: "channel", label: "Channel", value: nameIn(options?.channels, f.channelId), remove: () => set({ channelId: "" }) },
    f.pickupLater && { key: "pickup", label: "Pickup", value: "To decide", remove: () => set({ pickupLater: false }) },
    f.promo && { key: "promo", label: "Promo", value: f.promo, remove: () => set({ promo: "" }) },
  ].filter((x): x is { key: string; label: string; value: string; remove: () => void } => Boolean(x));

  // Owner: the filters stay on ONE line (ChipRow): the chips that fit, then "+N" with the others; never wrapping.
  const chipItems: ChipRowItem[] = [
    { key: "date", active: f.range !== "any", node: (
      <Chip
        label="Trip date"
        icon={<IconCalendarB />}
        value={f.range === "any" ? undefined : RANGES.find((r) => r.value === f.range)?.label}
        onRemove={() => set({ range: "any" })}
        open={chip === "date"}
        onOpenChange={(o) => setChip(o ? "date" : null)}
        popover={
          <OptionList
            options={RANGES}
            value={f.range}
            placeholder="Trip date"
            onPick={(v) => {
              setChip(null);
              set({ range: v as RangeKey });
            }}
          />
        }
      />
    ) },
    { key: "product", active: Boolean(f.productId), node: chipOf("product", "Product", f.productId, (options?.products ?? []).map((p) => ({ value: p.id, label: p.name })), (productId) => set({ productId })) },
    { key: "payment", active: Boolean(f.paymentStatus), node: chipOf(
        "payment",
        "Payment",
        f.paymentStatus,
        Object.entries(PAYMENT).map(([value, p]) => ({ value, label: p.label })),
        (v) => set({ paymentStatus: v as PaymentStatus | "" })
      ) },
    { key: "assigned", active: Boolean(f.assignedTo), node: chipOf(
        "assigned",
        "Assigned to",
        f.assignedTo,
        [{ value: "none", label: "Not assigned" }, ...(options?.fleet ?? []).map((x) => ({ value: x.id, label: x.name }))],
        (assignedTo) => set({ assignedTo })
      ) },
    { key: "more", active: moreCount(f) > 0, node: (
      <Chip
        label="More filters"
        value={moreCount(f) ? `${moreCount(f)} on` : undefined}
        onRemove={() => set({ categoryId: "", brandId: "", channelId: "", pickupLater: false })}
        open={chip === "more"}
        onOpenChange={(o) => setChip(o ? "more" : null)}
        popover={
          <div className="space-y-2.5 p-1">
            {(
              [
                ["Category", "categoryId", options?.categories ?? [], "All categories"],
                ["Brand", "brandId", options?.brands ?? [], "All brands"],
                ["Channel", "channelId", options?.channels ?? [], "All channels"],
              ] as const
            ).map(([label, key, list, all]) => (
              <div key={key} className="space-y-1">
                <label htmlFor={`mf-${key}`} className="text-xs font-medium">
                  {label}
                </label>
                <OptionSelect id={`mf-${key}`} value={f[key]} onChange={(v) => set({ [key]: v })} options={[{ value: "", label: all }, ...list.map((x) => ({ value: x.id, label: x.name, icon: key === "brandId" ? <BrandLogo brand={x} size={16} /> : undefined }))]} className="w-full" />
              </div>
            ))}
            <label className="flex cursor-pointer items-center gap-2 rounded-md px-0.5 pt-1 text-xs font-medium">
              <input type="checkbox" checked={f.pickupLater} onChange={(e) => set({ pickupLater: e.target.checked })} className="size-4 accent-primary" />
              Pickup to decide
            </label>
          </div>
        }
      />
    ) },
    ...(f.promo
      ? [
          {
            key: "promo",
            active: true,
            node: (
        <Chip
          label="Promo"
          value={f.promo}
          onRemove={() => set({ promo: "" })}
          open={chip === "promo"}
          onOpenChange={(o) => setChip(o ? "promo" : null)}
          popover={<p className="max-w-[calc(var(--aw-px)*230)] p-2 text-xs text-muted-foreground">Only the bookings that used this promo code. Remove the filter to see them all.</p>}
        />
            ),
          },
        ]
      : []),
  ];
  const toolbar = (
    <ChipRow
      head={<SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder="Reference, name, phone or email" className="w-[calc(var(--aw-px)*280)] max-lg:w-[calc(var(--aw-px)*190)]" />}
      items={chipItems}
      sig={JSON.stringify([f.range, f.productId, f.paymentStatus, f.assignedTo, moreCount(f), f.promo, options ? 1 : 0])}
      onClearAll={() => set(START)}
      tail={
        filtered ? (
          <button
            type="button"
            onClick={() => set(START)}
            className="ml-1 rounded-sm text-xs font-medium whitespace-nowrap text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Clear all
          </button>
        ) : undefined
      }
    />
  );

  const pager = (
    <Pager
      page={page}
      pageSize={PAGE_SIZE}
      total={data?.totalItems ?? 0}
      noun={["booking", "bookings"]}
      href={() => "#"}
      onPage={setPage}
      loading={!data || Boolean(loading)}
    />
  );

  return (
    <>
      {archive ? (
        // The archive: a sub-page of Bookings (the back link like the other sub-pages), no tabs.
        <div className="mb-6 min-w-0 space-y-1">
          <Link
            href="/bookings"
            onClick={(e) => {
              e.preventDefault();
              goArchive(false);
            }}
            className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9 max-md:text-[calc(var(--aw-px)*14)]"
          >
            <IconArrowLeft className="size-3.5" />
            Bookings
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Archive</h1>
          <p className="text-sm text-muted-foreground">Done bookings. They are not in All.</p>
        </div>
      ) : (
        <PageHeader title="Bookings" description="Every request from the booking forms, and the ones you add by hand." action={newButton} />
      )}
      {/* Phone and desktop are both in the HTML (CSS picks one), so the first paint is right. */}
      <div className="space-y-3 md:hidden">
          <div className="flex gap-2">
            <SearchBox value={f.search} onSearch={(search) => set({ search })} placeholder="Reference, name, phone" className="h-11 min-w-0 flex-1 text-sm" />
            <Button variant="outline" size="lg" className="h-11" onClick={() => setPhoneFilters(true)}>
              <IconFilter />
              Filters
              {filterCount(f) > 0 && <span className="rounded-full bg-foreground px-1.5 text-[calc(var(--aw-px)*11)] text-background tabular-nums">{filterCount(f)}</span>}
            </Button>
            <Button variant="outline" size="icon-lg" className="size-11" aria-label={downloading ? "Preparing the download" : "Download the bookings shown (CSV)"} onClick={() => setExportOpen(true)} disabled={downloading || nothing}>
              <IconDownload />
            </Button>
            <ReloadButton phone action={reloadList} disabled={loading || !data} />
          </div>
          {/* Phones (owner): the active filters in one line that scrolls sideways, under the search. */}
          {activeFilters.length > 0 && (
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]" aria-label="Active filters">
              {activeFilters.map((a) => (
                <span key={a.key} className="inline-flex h-8 max-w-[calc(var(--aw-px)*240)] shrink-0 items-center gap-1 rounded-(--radius-control) border border-primary/45 bg-primary-soft pr-1 pl-2.5 text-xs whitespace-nowrap">
                  {a.label}:
                  <b className="min-w-0 truncate font-medium">{a.value}</b>
                  <button type="button" aria-label={`Remove the ${a.label.toLowerCase()} filter`} onClick={a.remove} className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                    <IconRemove className="size-3.5" />
                  </button>
                </span>
              ))}
              <button type="button" onClick={() => set(START)} className="shrink-0 px-1.5 text-xs font-medium whitespace-nowrap text-primary">
                Clear all
              </button>
            </div>
          )}
          {!archive && <StatusTabs unfinished={unfinishedNew} phone value={f.status} counts={data?.counts ?? null} onPick={(status) => set({ status })} onArchive={() => goArchive(true)} />}
          <BusyList busy={Boolean(data) && !failed && shownKey !== queryKey}>{message ?? <PhoneCards rows={rows} onOpen={openRow} />}</BusyList>
          {data && data.totalItems > PAGE_SIZE && pager}
          <PhoneFilters f={f} set={set} options={options} open={phoneFilters} onOpenChange={setPhoneFilters} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col max-md:hidden">
          {!archive && <StatusTabs unfinished={unfinishedNew} value={f.status} counts={loading ? null : (data?.counts ?? null)} onPick={(status) => set({ status })} onArchive={() => goArchive(true)} />}
          <DataTable<BookingRow>
            busy={Boolean(data) && !failed && shownKey !== queryKey}
            tableId={TABLE_ID}
            label="Bookings"
            columns={cols}
            rows={rows}
            rowKey={(r) => r.id}
            message={message}
            onRowClick={openRow}
            rowSelected={(r) => r.id === open}
            rowFaded={(r) => r.status === "CANCELLED"}
            rowClassName={(r) => (!r.seen && r.status === "NEW" ? "[&>td]:bg-amber-500/[0.06]" : undefined)}
            renderRowActions={(r) => <RowMenu row={r} onOpen={() => openRow(r)} run={runRow} />}
            filters={toolbar}
            selection={{ selected: pickedKeys, onChange: onPick }}
            actions={downloadButton}
            onReload={reloadList}
            footer={pager}
            rowHeight={{ comfortable: 58, compact: 48 }}
          />
      </div>
      <Sheet open={Boolean(open) && !phone} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="right" className="gap-0 p-0">
          <SheetTitle className="sr-only">Booking {details?.reference ?? ""}</SheetTitle>
          <SheetDescription className="sr-only">The booking details.</SheetDescription>
          {/* Owner: ↑ / ↓ float OUTSIDE the sheet, a clear gap (0.75rem) left of its top-left edge;
              placed from the sheet's own edge, so they follow any sheet width. */}
          <div className="absolute top-3 right-full mr-3 flex flex-col gap-2">
            <Tip label="Previous booking" side="left">
              <button type="button" aria-label="Previous booking" aria-keyshortcuts="K ArrowUp" disabled={!canPrev} onClick={() => step(-1)} className={NAV}>
                <ChevronUp className="size-4" />
              </button>
            </Tip>
            <Tip label="Next booking" side="left">
              <button type="button" aria-label="Next booking" aria-keyshortcuts="J ArrowDown" disabled={!canNext} onClick={() => step(1)} className={NAV}>
                <ChevronDown className="size-4" />
              </button>
            </Tip>
          </div>
          {details && details.id === open ? <BookingDetails key={details.id} b={details} actions={actions} onChanged={changed} /> : <DetailsSkeleton transfer={Boolean((data?.items.find((x) => x.id === open) as { transfer?: unknown } | undefined)?.transfer)} />}
        </SheetContent>
      </Sheet>
      {actions.dialogs}
      {exportDialog}
    </>
  );
}
