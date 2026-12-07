"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Bone } from "@/components/app/data-table/parts";
import { useIsMobile } from "@/hooks/use-mobile";
import { errorMessage } from "@/lib/api";
import { bookingsApi, type Assignment, type Booking, type FleetMember, type Named } from "@/lib/bookings";
import { cn } from "@/lib/utils";
import { FleetAvatar, fleetKind, IconInfo, IconWarn, IconWhatsapp, tripDay } from "./parts";

type Kind = "ALL" | "DRIVER" | "CAR";
type Day = "FREE" | "SOME" | "BUSY";
const TONE: Record<Day, string> = { FREE: "text-emerald-700 dark:text-emerald-400", SOME: "text-amber-700 dark:text-amber-400", BUSY: "text-destructive" };
const DOT: Record<Day, string> = { FREE: "bg-emerald-600", SOME: "bg-amber-500", BUSY: "bg-destructive" };

/** Free = no trips that day; 1 trip = amber; 2 or more = red "Busy" (still allowed). */
function dayOf(f: FleetMember, bookingId: string): { day: Day; text: string } {
  const trips = f.trips.filter((t) => t.bookingId !== bookingId);
  if (!trips.length) return { day: "FREE", text: "Free that day" };
  const first = trips[0];
  const what = first.productName.split(/[—–-]/)[0].trim();
  if (trips.length === 1) return { day: "SOME", text: `1 trip that day · ${first.startTime} ${what}` };
  return { day: "BUSY", text: `Busy · ${trips.length} trips that day` };
}

/**
 * Assign / Reassign (design 08, 09, 44): who is free that day. A busy driver can
 * still be picked (owner). Assign = status Assigned. WhatsApp is a wa.me link
 * (owner): after saving, one tap sends the booking card to the new driver, and
 * on a reassign one tap tells the first driver (the server makes both links).
 */
function AssignForm({ booking, vehicleClasses, onClose, onSaved, phone }: { booking: Booking; vehicleClasses: Named[]; onClose: () => void; onSaved: (b: Booking) => void; phone: boolean }) {
  const now = booking.assignedTo;
  const [fleet, setFleet] = useState<FleetMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("ALL");
  const [pick, setPick] = useState<string | null>(null);
  const [vclass, setVclass] = useState(booking.vehicleClass?.id ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Assignment | null>(null);

  useEffect(() => {
    let live = true;
    bookingsApi.fleet(booking.tripDate).then(
      (list) => live && setFleet(list),
      (err) => live && setLoadError(errorMessage(err))
    );
    return () => {
      live = false;
    };
  }, [booking.tripDate]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (fleet ?? []).filter((f) => (kind === "ALL" || (f.fleetType ?? "DRIVER") === kind) && (!s || f.name.toLowerCase().includes(s)));
  }, [fleet, q, kind]);
  const chosen = fleet?.find((f) => f.id === pick) ?? null;
  const chosenDay = chosen ? dayOf(chosen, booking.id) : null;
  const same = Boolean(chosen && now && chosen.id === now.id);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!chosen || pending || same) return;
    setPending(true);
    setError(null);
    try {
      const a = await bookingsApi.assign(booking.id, chosen.id, vehicleClasses.length ? vclass || null : null);
      onSaved(a.booking);
      setDone(a);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const btn = cn(phone && "h-11 w-full");
  const link = cn(buttonVariants({ variant: "outline", size: phone ? "lg" : "default" }), btn);
  if (done?.booking.assignedTo) {
    const to = done.booking.assignedTo;
    return (
      <div className="flex flex-col gap-4">
        <p className="flex items-start gap-2.5 rounded-(--radius) bg-emerald-500/10 px-3 py-2.5 text-[length:calc(12.5px*var(--aw-text-scale))]">
          <IconWhatsapp className="mt-px size-4 text-emerald-600" />
          <span>
            <b>{done.booking.reference}</b> is assigned to <b>{to.name}</b>.{done.whatsappUrl ? " Send them the booking card on WhatsApp." : " They have no phone number: tell them yourself."}
          </span>
        </p>
        {done.busy && (
          <Note tone="warn">
            {to.name} has {done.busyTrips.length} other {done.busyTrips.length === 1 ? "trip" : "trips"} that day: {done.busyTrips.map((t) => `${t.startTime} ${t.reference}`).join(", ")}.
          </Note>
        )}
        <div className={cn("flex gap-2", phone ? "flex-col" : "flex-wrap justify-end")}>
          {done.previous?.whatsappUrl && (
            <a href={done.previous.whatsappUrl} target="_blank" rel="noreferrer" className={link}>
              <IconWhatsapp className="text-emerald-600" />
              Tell {done.previous.name}
            </a>
          )}
          {done.whatsappUrl && (
            <a href={done.whatsappUrl} target="_blank" rel="noreferrer" className={link}>
              <IconWhatsapp className="text-emerald-600" />
              Send to {to.name}
            </a>
          )}
          <Button size={phone ? "lg" : "default"} className={btn} onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} aria-busy={pending} className="flex min-h-0 flex-col gap-3">
      <div className={cn("flex gap-2", phone && "flex-col")}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search drivers and cars"
          aria-label="Search drivers and cars"
          data-aw-control
          className="h-8 min-w-0 flex-1 rounded-(--radius-control) border bg-background px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-11 max-md:text-base"
        />
        <div role="radiogroup" aria-label="Show" className="inline-flex h-8 shrink-0 rounded-(--radius-control) border bg-muted/50 p-0.5 max-md:h-11">
          {(["ALL", "DRIVER", "CAR"] as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "flex-1 rounded-[calc(var(--radius-control)*0.8)] px-3 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
                kind === k && "bg-background text-foreground shadow-xs"
              )}
            >
              {k === "ALL" ? "All" : k === "DRIVER" ? "Drivers" : "Cars"}
            </button>
          ))}
        </div>
      </div>
      <div role="radiogroup" aria-label="Driver or car" className="max-h-[min(46svh,330px)] overflow-y-auto rounded-(--radius) border">
        {loadError ? (
          <p className="px-3 py-4 text-sm text-destructive">{loadError}</p>
        ) : !fleet ? (
          Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 border-b px-3 py-2.5 last:border-b-0">
              <Bone w={16} h={16} r={8} />
              <Bone w={32} h={32} r={16} />
              <span className="flex flex-1 flex-col gap-1.5">
                <Bone w={110} h={10} />
                <Bone w={60} h={8} />
              </span>
              <Bone w={90} h={9} />
            </div>
          ))
        ) : shown.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">No driver or car matches.</p>
        ) : (
          shown.map((f) => {
            const d = dayOf(f, booking.id);
            return (
              <label
                key={f.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 border-b px-3 py-2.5 last:border-b-0 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-focus-visible:ring-inset max-md:flex-wrap",
                  pick === f.id && "bg-muted/70"
                )}
              >
                <input type="radio" name="fleet" value={f.id} checked={pick === f.id} onChange={() => setPick(f.id)} className="size-4 shrink-0 accent-primary" />
                <FleetAvatar fleet={f} size={32} />
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="flex items-center gap-1.5 text-[length:calc(13px*var(--aw-text-scale))] font-semibold">
                    <span className="truncate">{f.name}</span>
                    {now?.id === f.id && <span className="shrink-0 rounded-[5px] bg-muted px-1.5 py-px text-[length:calc(10.5px*var(--aw-text-scale))] font-medium text-muted-foreground">Now</span>}
                  </span>
                  <span className="truncate text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">
                    {fleetKind(f.fleetType)}
                    {f.phone ? "" : " · no phone"}
                  </span>
                </span>
                <span className={cn("flex shrink-0 items-center gap-1.5 text-[length:calc(11.5px*var(--aw-text-scale))] font-medium max-md:w-full max-md:pl-[60px]", TONE[d.day])}>
                  <i aria-hidden className={cn("size-1.5 rounded-full", DOT[d.day])} />
                  {d.text}
                </span>
              </label>
            );
          })
        )}
      </div>
      {vehicleClasses.length > 0 && (
        <div className="flex items-center gap-3">
          <label htmlFor="asg-class" className="shrink-0 text-[length:calc(12.5px*var(--aw-text-scale))] font-medium">
            Vehicle class <span className="font-normal text-muted-foreground">· optional</span>
          </label>
          <OptionSelect id="asg-class" value={vclass} onChange={setVclass} options={[{ value: "", label: "None" }, ...vehicleClasses.map((c) => ({ value: c.id, label: c.name }))]} className="w-[160px]" />
        </div>
      )}
      {chosen && chosenDay && (
        <Note tone={chosenDay.day === "BUSY" ? "danger" : now && !same ? "warn" : "info"}>
          {same ? (
            <>
              <b>{chosen.name}</b> already has this booking.
            </>
          ) : chosenDay.day !== "FREE" && !now ? (
            <>
              <b>{chosen.name}</b> has {chosenDay.day === "BUSY" ? "other trips" : "another trip"} that day. You can still assign them.
            </>
          ) : now ? (
            <>
              The booking leaves <b>{now.name}</b>&apos;s trips. <b>{chosen.name}</b> gets it on WhatsApp.
            </>
          ) : (
            <>
              <b>{chosen.name}</b> gets the booking card on WhatsApp. The status becomes <b>Assigned</b>.
            </>
          )}
        </Note>
      )}
      {error && <Note tone="danger">{error}</Note>}
      <div className={cn("flex gap-2", phone ? "flex-col-reverse" : "justify-end")}>
        <Button type="button" variant="outline" size={phone ? "lg" : "default"} className={btn} disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size={phone ? "lg" : "default"} className={btn} disabled={pending || !chosen || same}>
          {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
          {pending ? "Saving…" : chosen ? `${now ? "Reassign" : "Assign"} to ${chosen.name}` : now ? "Reassign" : "Assign"}
        </Button>
      </div>
    </form>
  );
}

function Note({ tone, children }: { tone: "info" | "warn" | "danger"; children: ReactNode }) {
  return (
    <p
      role={tone === "danger" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-2 rounded-(--radius) px-3 py-2.5 text-[length:calc(12.5px*var(--aw-text-scale))]",
        tone === "info" && "bg-muted/70",
        tone === "warn" && "bg-amber-500/12",
        tone === "danger" && "bg-destructive/10 text-destructive"
      )}
    >
      {tone === "danger" ? <IconWarn className="mt-px size-3.5 shrink-0" /> : tone === "warn" ? <IconInfo className="mt-px size-3.5 shrink-0 text-amber-600" /> : <IconWhatsapp className="mt-px size-3.5 shrink-0 text-emerald-600" />}
      <span>{children}</span>
    </p>
  );
}

export function AssignDialog({ booking, vehicleClasses, onClose, onSaved }: { booking: Booking; vehicleClasses: Named[]; onClose: () => void; onSaved: (b: Booking) => void }) {
  const phone = useIsMobile();
  const title = `${booking.assignedTo ? "Reassign" : "Assign"} ${booking.reference}`;
  const sub = `${tripDay(booking.tripDate)} · ${booking.startTime} · ${booking.product.name} · ${booking.peopleCount} ${booking.peopleCount === 1 ? "person" : "people"}`;
  const form = <AssignForm booking={booking} vehicleClasses={vehicleClasses} onClose={onClose} onSaved={onSaved} phone={phone} />;
  if (phone)
    return (
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="bottom" showCloseButton={false} className="max-h-[92svh] gap-3 overflow-y-auto rounded-t-[calc(var(--radius)*1.8)] px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className="space-y-1">
            <SheetTitle className="text-base font-semibold">{title}</SheetTitle>
            <SheetDescription className="text-[length:calc(12.5px*var(--aw-text-scale))]">{sub}</SheetDescription>
          </div>
          {form}
        </SheetContent>
      </Sheet>
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="gap-3 sm:max-w-[520px]">
        <div className="space-y-1">
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          <DialogDescription className="truncate text-[length:calc(12.5px*var(--aw-text-scale))]">{sub}</DialogDescription>
        </div>
        {form}
      </DialogContent>
    </Dialog>
  );
}
