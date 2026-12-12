"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Tip } from "@/components/app/tip";
import Link from "next/link";
import { LoadError } from "@/components/app/page-ui";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { errorMessage } from "@/lib/api";
import { bookingsApi, readBookingNav, saveBookingNav, type Booking, type BookingNav, type Named } from "@/lib/bookings";
import { todayKey } from "@/lib/config";
import { useBookingActions } from "./actions";
import { BookingDetails, DetailsSkeleton } from "./booking-details";
import { IconBack } from "./parts";

/** One booking as a page (phone, design 42/43; also a direct link on desktop). */
export function BookingPage({ id, loading }: { id: string; loading?: boolean }) {
  const [b, setB] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<Named[] | undefined>(undefined);
  useEffect(() => {
    if (loading) return;
    let live = true;
    bookingsApi.get(id).then(
      (x) => live && setB(x),
      (err) => live && setError(errorMessage(err))
    );
    bookingsApi.lists(todayKey()).then((o) => live && setOpts(o.vehicleClasses), () => undefined);
    return () => {
      live = false;
    };
  }, [id, loading]);
  const changed = useCallback((x: Booking) => setB(x), []);
  const actions = useBookingActions(changed, opts);
  // ↑ / ↓ (owner; phones: in the page header): the list this booking was opened from, crossing pages.
  const router = useRouter();
  const [nav, setNav] = useState<BookingNav | null>(null);
  useEffect(() => {
    if (loading) return;
    // After the first paint (sessionStorage is browser-only; the server HTML has no buttons).
    let live = true;
    void Promise.resolve().then(() => live && setNav(readBookingNav()));
    return () => {
      live = false;
    };
  }, [loading]);
  const at = nav ? nav.ids.indexOf(id) : -1;
  const page = nav?.query.page ?? 0;
  const canPrev = at > 0 || (at === 0 && page > 0);
  const canNext = !!nav && at >= 0 && (at < nav.ids.length - 1 || page < nav.totalPages - 1);
  const step = async (by: -1 | 1) => {
    if (!nav || at < 0) return;
    const next = nav.ids[at + by];
    if (next) return router.replace(`/bookings/${next}`);
    const q = { ...nav.query, page: page + by };
    const p = await bookingsApi.list(q).catch(() => null);
    const row = p && (by === 1 ? p.items[0] : p.items[p.items.length - 1]);
    if (!p || !row) return;
    const n = { ids: p.items.map((x) => x.id), query: q, totalPages: p.totalPages };
    saveBookingNav(n);
    setNav(n);
    router.replace(`/bookings/${row.id}`);
  };
  const NAV = "grid size-10 place-items-center rounded-full border bg-background outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";
  // "Workspace › Bookings › AW-7K3P9" in the top bar.
  usePageCrumbs(b ? [{ label: b.reference }] : null);
  return (
    <div className="mx-auto w-full max-w-[calc(var(--aw-px)*720)]">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href="/bookings" className="inline-flex items-center gap-1 rounded-sm text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          <IconBack className="size-3.5" />
          Bookings
        </Link>
        {nav && at >= 0 && (
          <span className="flex gap-2">
            <Tip label="Previous booking">
              <button type="button" aria-label="Previous booking" disabled={!canPrev} onClick={() => void step(-1)} className={NAV}>
                <ChevronUp className="size-4" />
              </button>
            </Tip>
            <Tip label="Next booking">
              <button type="button" aria-label="Next booking" disabled={!canNext} onClick={() => void step(1)} className={NAV}>
                <ChevronDown className="size-4" />
              </button>
            </Tip>
          </span>
        )}
      </div>
      {error ? <LoadError /> : b ? <BookingDetails b={b} actions={actions} onChanged={changed} page /> : <DetailsSkeleton page />}
      {actions.dialogs}
    </div>
  );
}
