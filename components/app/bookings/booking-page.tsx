"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoadError } from "@/components/app/page-ui";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { errorMessage } from "@/lib/api";
import { bookingsApi, type Booking, type Named } from "@/lib/bookings";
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
  // "Workspace › Bookings › AW-7K3P9" in the top bar.
  usePageCrumbs(b ? [{ label: b.reference }] : null);
  return (
    <div className="mx-auto w-full max-w-[calc(var(--aw-px)*720)]">
      <Link href="/bookings" className="mb-4 inline-flex items-center gap-1 rounded-sm text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <IconBack className="size-3.5" />
        Bookings
      </Link>
      {error ? <LoadError /> : b ? <BookingDetails b={b} actions={actions} onChanged={changed} page /> : <DetailsSkeleton page />}
      {actions.dialogs}
    </div>
  );
}
