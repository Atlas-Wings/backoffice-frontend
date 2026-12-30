"use client";

import { useEffect, useState } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import { EmptyState } from "@/components/app/page-ui";
import { buttonVariants } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { bookingsApi, eur, peopleText, timeText, type Trip } from "@/lib/bookings";
import { cn } from "@/lib/utils";
import { IconCall, IconDriving, IconInfo, IconLock, IconMap, IconPeopleB, IconPin, IconWhatsapp, mapLink, phoneText, StatusPill, telLink, tripGroup, waLink } from "./parts";

const HINT = "text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground";

/** What the driver must know: the flight, the cash to get, the office's note. */
function notes(b: Trip): string[] {
  const out: string[] = [];
  if (b.flight?.trim()) out.push(`Flight ${b.flight.trim()}`);
  // Cancelled: leftToPay is null (batch-8), nothing to collect.
  if (b.status !== "CANCELLED" && b.leftToPay != null && b.leftToPay > 0) out.push(`Get ${eur(b.leftToPay)} in cash`);
  if (b.internalNote) out.push(b.internalNote);
  return out;
}

function TripCard({ b }: { b: Trip }) {
  return (
    <article className="space-y-2.5 rounded-[calc(var(--radius)*1.2)] border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        {/* A long time ("Time slot 18:00–03:00 (next day)") is cut with … (tooltip): the card keeps its size. */}
        <Truncate text={timeText(b)} className="min-w-0 text-[length:calc(calc(var(--aw-px)*22)*var(--aw-text-scale))] leading-none font-semibold tabular-nums" />
        <StatusPill status={b.status} />
      </div>
      <h3 className="text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))] font-semibold">{b.productName}</h3>
      <p className={cn(HINT, "flex flex-wrap items-center gap-1.5 [&_svg]:size-3.5")}>
        {b.optionName} · <IconPeopleB /> {peopleText(b.people)}
      </p>
      {b.pickupAddress && (
        <div className="flex items-center gap-2.5 rounded-(--radius) bg-muted/70 px-3 py-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
          <IconPin className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">{b.pickupAddress}</span>
          <a href={mapLink(b.pickupAddress)} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-md:h-10")}>
            <IconMap />
            Map
          </a>
        </div>
      )}
      {notes(b).map((n) => (
        <p key={n} className="flex items-start gap-1.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-amber-700 dark:text-amber-400">
          <IconInfo className="mt-px size-3.5 shrink-0" />
          {n}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2 border-t border-dashed pt-2.5">
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <b className="truncate text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{b.customer.fullName}</b>
          <small className={cn(HINT, "tabular-nums")}>{phoneText(b.customer.phone)}</small>
        </span>
        <a href={waLink(b.customer.phone)} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-md:h-10")}>
          <IconWhatsapp className="text-emerald-600" />
          WhatsApp
        </a>
        <a href={telLink(b.customer.phone)} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-md:h-10")}>
          <IconCall />
          Call
        </a>
      </div>
    </article>
  );
}

function TripsSkeleton() {
  return (
    <div aria-busy className="space-y-5">
      {[0, 1].map((g) => (
        <div key={g} className="space-y-2.5">
          <Bone w={140} h={11} />
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3 rounded-[calc(var(--radius)*1.2)] border bg-card p-4">
              <span className="flex justify-between">
                <Bone w={60} h={20} />
                <Bone w={70} h={20} r={6} />
              </span>
              <Bone w="80%" h={11} />
              <Bone w="60%" h={9} />
              <Bone w="100%" h={36} r={8} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Fleet: only my trips, Next / Past, grouped by day (design 19, 46, 47, 49). Read only. */
export function TripsView({ loading }: { loading?: boolean }) {
  const [when, setWhen] = useState<"next" | "past">("next");
  const [trips, setTrips] = useState<{ when: string; list: Trip[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (loading) return;
    let live = true;
    bookingsApi.trips(when).then(
      (list) => live && setTrips({ when, list }),
      (err) => live && setError(errorMessage(err))
    );
    return () => {
      live = false;
    };
  }, [when, loading]);
  const shown = trips && trips.when === when ? trips.list : null;
  const groups: [string, Trip[]][] = [];
  for (const b of shown ?? []) {
    const last = groups[groups.length - 1];
    if (last && last[0] === b.tripDate) last[1].push(b);
    else groups.push([b.tripDate, [b]]);
  }
  return (
    <div className="max-w-[calc(var(--aw-px)*640)] space-y-5">
      <div role="radiogroup" aria-label="Trips" className="inline-flex h-9 rounded-(--radius-control) border bg-muted/50 p-0.5 max-md:h-11">
        {(["next", "past"] as const).map((w) => (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={when === w}
            onClick={() => setWhen(w)}
            className={cn("rounded-[calc(var(--radius-control)*0.8)] px-4 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", when === w && "bg-background text-foreground shadow-xs")}
          >
            {w === "next" ? "Next" : "Past"}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : !shown ? (
        <TripsSkeleton />
      ) : shown.length === 0 ? (
        <EmptyState icon={<IconDriving />} title={when === "next" ? "No trips yet" : "No past trips"} text={when === "next" ? "Your trips will show here when the office gives you one." : "Trips you drove show here."} />
      ) : (
        groups.map(([day, list]) => (
          <section key={day} className="space-y-2.5">
            <h2 className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-semibold tracking-[0.05em] text-muted-foreground uppercase">{tripGroup(day)}</h2>
            {list.map((b) => (
              <TripCard key={b.id} b={b} />
            ))}
          </section>
        ))
      )}
      <p className={cn(HINT, "flex items-center gap-1.5 [&_svg]:size-3")}>
        <IconLock />
        You see only the trips given to you. Ask the office to change a trip.
      </p>
    </div>
  );
}
