"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as Isx from "iconsax-react";
import type { ComponentType } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { RefText, StatusPill } from "@/components/app/bookings/parts";
import { Button } from "@/components/ui/button";
import { bookingsApi, type BookingRow } from "@/lib/bookings";
import { appliesText, discountText, promoDay, validText, type PromoCode } from "@/lib/promo-codes";
import { formatDateTime } from "@/lib/users";
import { cn } from "@/lib/utils";

// The Users opened row's look (components/app/users/user-details.tsx): small caps heads, a label/value grid.
const HEAD = "mb-1.5 flex items-baseline justify-between text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase";
const KV = "grid grid-cols-[calc(var(--aw-px)*104)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1";
const LINK = "rounded-sm text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium tracking-normal text-foreground normal-case outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";
const SMALL = "text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]";
const LATEST = 5;

type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Linear"; color?: string; className?: string; "aria-hidden"?: boolean }>;
const ic = (Icon: unknown) => {
  const C = Icon as IconsaxIcon;
  return <C variant="Bulk" color="currentColor" aria-hidden className="size-4 shrink-0" />;
};

const money = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const tripDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));

type Used = { items: BookingRow[]; total: number } | "error";

/**
 * GET /bookings?promoCode= (the open list + the archive, where the DONE ones are):
 * the latest bookings that used the code, newest first.
 */
function useBookings(code: string): Used | null {
  const [state, setState] = useState<{ code: string; used: Used } | null>(null);
  useEffect(() => {
    let alive = true;
    const q = { promoCode: code, page: 0, size: LATEST, sort: "-createdAt" as const };
    Promise.all([bookingsApi.list(q), bookingsApi.list({ ...q, archived: true }).catch(() => null)]).then(
      ([open, done]) => {
        if (!alive) return;
        const items = [...open.items, ...(done?.items ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, LATEST);
        setState({ code, used: { items, total: open.totalItems + (done?.totalItems ?? 0) } });
      },
      () => alive && setState({ code, used: "error" })
    );
    return () => {
      alive = false;
    };
  }, [code]);
  return state?.code === code ? state.used : null;
}

/** The bones while the bookings load: as tall as the list they make room for. */
export function PromoBookingsSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <ul className="flex flex-col gap-1.5" aria-busy aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <li key={i} className="flex h-[calc(var(--aw-px)*22)] items-center gap-2">
          <Bone w={64} />
          <Bone w={150 - i * 22} />
          <Bone w={56} h={18} r={6} className="ml-auto" />
        </li>
      ))}
    </ul>
  );
}

function Bookings({ used }: { used: Used }) {
  if (used === "error") return <p className="text-muted-foreground">Could not load its bookings.</p>;
  if (used.items.length === 0) return <p className="text-muted-foreground">No booking used it yet.</p>;
  return (
    <ul className={cn("flex flex-col gap-1.5", SMALL)}>
      {used.items.map((b) => (
        <li key={b.id} className="flex h-[calc(var(--aw-px)*22)] min-w-0 items-center gap-2 whitespace-nowrap">
          <Link href={`/bookings/${encodeURIComponent(b.id)}`} className="shrink-0 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            <RefText reference={b.reference} />
          </Link>
          <span className="min-w-0 truncate">
            {b.customerName}
            <span className="text-muted-foreground tabular-nums"> · {tripDay(b.tripDate)} · {money(b.total)}</span>
          </span>
          <StatusPill status={b.status} className="ml-auto shrink-0" />
        </li>
      ))}
    </ul>
  );
}

/**
 * The opened row (owner: like the Users table's): the code's settings on the left, the
 * bookings that used it on the right (the latest 5, then "See all" on Bookings).
 * `stacked` = phones (one column, no indent).
 */
export function PromoDetails({ p, canEdit, onEdit, stacked }: { p: PromoCode; canEdit: boolean; onEdit: (p: PromoCode) => void; stacked?: boolean }) {
  const used = useBookings(p.code);
  const grid = cn("grid gap-3 text-xs", stacked ? "grid-cols-1 p-3" : "grid-cols-1 pt-1.5 pr-4 pb-3 pl-[calc(var(--aw-px)*52)] lg:grid-cols-2 lg:gap-x-6");
  const list = p.appliesTo === "products" ? p.products : p.appliesTo === "categories" ? p.categories : [];
  const none = <span className="text-muted-foreground">—</span>;
  return (
    <div className={grid}>
      <section aria-label="Promo code" className="min-w-0">
        <h3 className={HEAD}>Promo code</h3>
        <dl className={KV}>
          <dt className="text-muted-foreground">Discount</dt>
          <dd>
            {discountText(p)}
            <span className="text-muted-foreground"> · {p.type === "percent" ? "percent of the total" : "fixed amount"}</span>
          </dd>
          <dt className="text-muted-foreground">Applies to</dt>
          <dd className="min-w-0">
            {list.length > 1 ? (
              <>
                {list.length} {p.appliesTo}: <span className="text-muted-foreground">{list.map((x) => x.name).join(", ")}</span>
              </>
            ) : (
              appliesText(p)
            )}
          </dd>
          <dt className="text-muted-foreground">Transfer form</dt>
          <dd>{p.appliesTo === "none" || p.transfers ? "Works on transfers" : "No"}</dd>
          <dt className="text-muted-foreground">Valid</dt>
          <dd className="tabular-nums">
            {validText(p)}
            {p.validUntil && <span className="text-muted-foreground"> · until 23:59</span>}
          </dd>
          <dt className="text-muted-foreground">Max. uses</dt>
          <dd className="tabular-nums">
            {p.maxUses ?? "No limit"}
            <span className="text-muted-foreground"> · used {p.uses}</span>
          </dd>
          <dt className="text-muted-foreground">Min. total</dt>
          <dd className="tabular-nums">{p.minTotal ? `${money(p.minTotal)} before the discount` : none}</dd>
          <dt className="text-muted-foreground">Once per email</dt>
          <dd>{p.oncePerEmail ? "Yes, one booking per customer email" : "No"}</dd>
          <dt className="text-muted-foreground">Created</dt>
          <dd className="tabular-nums">{p.createdAt.length === 10 ? promoDay(p.createdAt) : formatDateTime(p.createdAt)}</dd>
          <dt className="text-muted-foreground">Last change</dt>
          <dd className="tabular-nums">
            {p.updatedAt ? formatDateTime(p.updatedAt) : none}
            {p.updatedAt && p.updatedBy?.name && <span className="text-muted-foreground"> by {p.updatedBy.name}</span>}
          </dd>
        </dl>
      </section>
      <section aria-label="Bookings with this code" className="min-w-0">
        <h3 className={HEAD}>
          {used && used !== "error" && used.total > 0 ? `Bookings · ${used.total}` : "Bookings"}
          {used && used !== "error" && used.total > 0 && (
            <Link href={`/bookings?promoCode=${encodeURIComponent(p.code)}`} className={LINK}>
              See all in Bookings
            </Link>
          )}
        </h3>
        {used ? <Bookings used={used} /> : <PromoBookingsSkeleton />}
        {canEdit && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => onEdit(p)}>
              {ic(Isx.Edit2)}
              Edit
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
