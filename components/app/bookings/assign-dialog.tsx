"use client";

import { useEffect, useState } from "react";
import { CommandPalette, type PaletteItem } from "@/components/app/command-palette";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { errorMessage } from "@/lib/api";
import { bookingsApi, timeText, type Assignment, type Booking, type FleetMember, type Named } from "@/lib/bookings";
import { cn } from "@/lib/utils";
import { FleetAvatar, fleetKind, IconInfo, IconWhatsapp, tripDay } from "./parts";

type Day = "FREE" | "SOME" | "BUSY";
const TONE: Record<Day, string> = { FREE: "text-emerald-700 dark:text-emerald-400", SOME: "text-amber-700 dark:text-amber-400", BUSY: "text-destructive" };
const DOT: Record<Day, string> = { FREE: "bg-emerald-600", SOME: "bg-amber-500", BUSY: "bg-destructive" };

/** Free = no trips that day; 1 trip = amber; 2 or more = red "Busy" (still allowed). `short`: for phones. */
function dayOf(f: FleetMember, bookingId: string): { day: Day; text: string; short: string } {
  const trips = f.trips.filter((t) => t.bookingId !== bookingId);
  if (!trips.length) return { day: "FREE", text: "Free that day", short: "Free that day" };
  const first = trips[0];
  // "Private airport transfer — Marrakech…" → "Private airport transfer" (a hyphen inside a word, as in "3-day", stays).
  const what = first.productName.split(/\s[—–-]\s/)[0].trim();
  if (trips.length === 1) return { day: "SOME", text: `1 trip · ${timeText(first.startTime)} ${what}`, short: `1 trip · ${timeText(first.startTime)}` };
  return { day: "BUSY", text: `Busy · ${trips.length} trips`, short: `Busy · ${trips.length} trips` };
}
const isCar = (f: FleetMember) => f.fleetType === "CAR";

/**
 * Assign / Reassign: the shared CommandPalette (design/dialogs.md §10), mode "instant".
 * The drivers and cars of that day (grouped when both exist), each with how busy
 * they are; the current one says "Now" (never highlighted first, no ↵). Desktop:
 * ↑ ↓ choose, ↵ or a click assigns. Phone: a tap chooses, "Assign to …" saves. A
 * busy driver can still be picked (owner). After saving: our own md dialog with
 * the wa.me links (send the card to the new one, tell the first one).
 */
export function AssignDialog({ booking, vehicleClasses, onClose, onSaved }: { booking: Booking; vehicleClasses: Named[]; onClose: () => void; onSaved: (b: Booking) => void }) {
  const phone = useIsMobile();
  const now = booking.assignedTo;
  const [fleet, setFleet] = useState<FleetMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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

  const verb = now ? "Reassign" : "Assign";
  const title = `${verb} ${booking.reference}`;
  const sub = `${tripDay(booking.tripDate)} · ${timeText(booking.startTime)} · ${booking.product.name} · ${booking.peopleCount} ${booking.peopleCount === 1 ? "person" : "people"}`;
  const nameOf = (key: string | null) => fleet?.find((f) => f.id === key)?.name ?? null;

  async function go(key: string | null) {
    if (pending) return;
    const f = fleet?.find((x) => x.id === key);
    if (!f) return setError("Choose a driver or car first.");
    if (now && f.id === now.id) return setError(`${f.name} already has this booking. Choose someone else.`);
    setPending(true);
    setError(null);
    try {
      const a = await bookingsApi.assign(booking.id, f.id, vehicleClasses.length ? vclass || null : null);
      onSaved(a.booking);
      setDone(a);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const item = (f: FleetMember): PaletteItem => {
    const d = dayOf(f, booking.id);
    const current = now?.id === f.id;
    return {
      key: f.id,
      label: f.name,
      strong: true,
      leading: <FleetAvatar fleet={f} size={28} />,
      sub: (
        <span className="truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">
          {fleetKind(f.fleetType)}
          {f.phone ? "" : " · no phone"}
        </span>
      ),
      trailing: current ? (
        <span className="shrink-0 rounded-[calc(var(--aw-px)*5)] border bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium text-muted-foreground">Now</span>
      ) : (
        <span title={d.text} className={cn("flex max-w-[55%] min-w-0 shrink-0 items-center gap-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium", TONE[d.day])}>
          <i aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[d.day])} />
          <span className="truncate">{phone ? d.short : d.text}</span>
        </span>
      ),
      skipDefault: current,
      noEnter: current,
    };
  };

  const classPick = vehicleClasses.length > 0 && (
    <span className="flex min-w-0 items-center gap-2">
      <label htmlFor="asg-class" className="shrink-0 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-medium">
        Vehicle class <span className="font-normal text-muted-foreground">· optional</span>
      </label>
      <OptionSelect id="asg-class" value={vclass} onChange={setVclass} disabled={pending} options={[{ value: "", label: "None" }, ...vehicleClasses.map((c) => ({ value: c.id, label: c.name }))]} className={phone ? "min-w-0 flex-1" : "h-7 w-[calc(var(--aw-px)*150)] text-xs"} />
    </span>
  );

  // After saving: not a palette, our own md dialog with the WhatsApp links.
  if (done?.booking.assignedTo) {
    const to = done.booking.assignedTo;
    const link = cn(buttonVariants({ variant: "outline", size: phone ? "lg" : "default" }));
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="truncate">{sub}</DialogDescription>
          </DialogHeader>
          <p className="flex items-start gap-2.5 rounded-(--radius) bg-emerald-500/10 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            <IconWhatsapp className="mt-px size-4 text-emerald-600" />
            <span>
              <b>{done.booking.reference}</b> is assigned to <b>{to.name}</b>.{done.whatsappUrl ? " Send them the booking card on WhatsApp." : " They have no phone number: tell them yourself."}
            </span>
          </p>
          {done.busy && (
            <p className="flex items-start gap-2 rounded-(--radius) bg-amber-500/12 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
              <IconInfo className="mt-px size-3.5 shrink-0 text-amber-600" />
              <span>
                {to.name} has {done.busyTrips.length} other {done.busyTrips.length === 1 ? "trip" : "trips"} that day: {done.busyTrips.map((t) => `${timeText(t.startTime)} ${t.reference}`).join(", ")}.
              </span>
            </p>
          )}
          <DialogFooter className="md:flex-wrap">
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
            <Button size={phone ? "lg" : "default"} onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <CommandPalette
      onClose={onClose}
      title={title}
      description={sub}
      placeholder={`${verb} ${booking.reference} to… type a name`}
      phonePlaceholder="Type a name"
      searchLabel={`${title} to`}
      listLabel="Driver or car"
      groups={(query) => {
        if (loadError) return [];
        if (!fleet) return null;
        const shown = fleet.filter((f) => !query || f.name.toLowerCase().includes(query));
        const both = fleet.some(isCar) && fleet.some((f) => !isCar(f));
        if (!both) return [{ key: "fleet", items: shown.map(item) }];
        return [
          { key: "drivers", label: "Drivers", items: shown.filter((f) => !isCar(f)).map(item) },
          { key: "cars", label: "Cars", items: shown.filter(isCar).map(item) },
        ];
      }}
      emptyText={(q) => (loadError ? loadError : q ? `No driver or car matches “${q}”.` : "No drivers or cars yet. Add them in Users.")}
      mode="instant"
      onPick={(key) => void go(key)}
      pending={pending}
      error={error}
      onErrorClear={() => setError(null)}
      above={!phone && <p className="truncate border-b px-4 py-2 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">{sub}</p>}
      footer={() => classPick}
      enterHint={verb.toLowerCase()}
      pendingHint="saving…"
      phonePreview={({ active }) => (
        <div className="space-y-2 rounded-(--radius) bg-muted/60 px-3 py-2.5 text-xs">
          <p className="flex min-w-0 items-center gap-2">
            <span className="w-12 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">Now</span>
            <span className="truncate">{now ? <b className="font-semibold">{now.name}</b> : <span className="text-muted-foreground">Not assigned</span>}</span>
          </p>
          <p className="flex min-w-0 items-center gap-2">
            <span className="w-12 shrink-0 font-semibold tracking-[0.06em] text-muted-foreground uppercase">New</span>
            <span className="truncate">{nameOf(active) ? <b className="font-semibold">{nameOf(active)}</b> : <span className="text-muted-foreground">Choose one</span>}</span>
          </p>
          {classPick}
        </div>
      )}
      phoneAction={{ label: ({ active }) => (nameOf(active) ? `${verb} to ${nameOf(active)}` : verb), pendingLabel: "Saving…" }}
      rowClassName="min-h-12 gap-2.5 max-md:min-h-14"
    />
  );
}
