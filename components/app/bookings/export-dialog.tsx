"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconDownload } from "@/components/app/icons";
import { eur, peopleText, timeText, type BookingRow } from "@/lib/bookings";
import { guideLabel, guideLanguagesText, guideTypeLabel } from "@/lib/products";
import { cn } from "@/lib/utils";
import { PAYMENT, STATUS, phoneText, tripDayLong } from "./parts";

// Bookings download (owner): pick WHICH fields go in the file. The CSV is made in the browser from the
// list rows, so only the fields the list API returns can be exported today. The others are shown, off,
// with "Needs a backend update" (see the export endpoint asked from Backend), never faked.

type Field = { id: string; group: string; label: string; value?: (r: BookingRow) => string };

const stampFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const stamp = (iso: string) => stampFmt.format(new Date(iso)).replace(",", "");

/** Every field, grouped, in the file's column order. No `value` = not in the list API yet. */
export const EXPORT_FIELDS: Field[] = [
  { id: "reference", group: "Booking", label: "Reference", value: (r) => r.reference },
  { id: "received", group: "Booking", label: "Received", value: (r) => stamp(r.createdAt) },
  { id: "status", group: "Booking", label: "Status", value: (r) => (r.toCheck ? `${STATUS[r.status].label} (to check)` : STATUS[r.status].label) },
  { id: "source", group: "Booking", label: "Source (form / manual)" },
  { id: "brand", group: "Booking", label: "Brand" },
  { id: "channel", group: "Booking", label: "Channel" },
  { id: "createdBy", group: "Booking", label: "Added by" },
  { id: "internalNote", group: "Booking", label: "Internal note" },
  { id: "cancel", group: "Booking", label: "Cancel reason" },
  { id: "customer", group: "Customer", label: "Customer name", value: (r) => r.customerName },
  { id: "phone", group: "Customer", label: "Phone", value: (r) => phoneText(r.customerPhone) },
  { id: "email", group: "Customer", label: "Email" },
  { id: "product", group: "Trip", label: "Product", value: (r) => r.product.name },
  { id: "category", group: "Trip", label: "Category" },
  { id: "tripDate", group: "Trip", label: "Trip date", value: (r) => tripDayLong(r.tripDate) },
  { id: "startTime", group: "Trip", label: "Start time", value: (r) => timeText(r) },
  { id: "option", group: "Option & people", label: "Option", value: (r) => r.optionName },
  { id: "privacy", group: "Option & people", label: "Private / shared" },
  { id: "people", group: "Option & people", label: "People", value: (r) => String(r.peopleCount) },
  { id: "peopleDetail", group: "Option & people", label: "People detail", value: (r) => peopleText(r.people) },
  { id: "pickup", group: "Pickup / Drop-off", label: "Pickup address" },
  { id: "flight", group: "Pickup / Drop-off", label: "Flight" },
  { id: "dropoff", group: "Pickup / Drop-off", label: "Drop-off" },
  // Several guides (design/multiple-guides): the name, else the type's label (API.md). From the row's guide copy.
  { id: "guideName", group: "Guide", label: "Guide name", value: (r) => (r.guide ? guideLabel(r.guide) : "") },
  { id: "guide", group: "Guide", label: "Guide (type)", value: (r) => (r.guide ? guideTypeLabel(r.guide.type) : "") },
  { id: "guideLanguages", group: "Guide", label: "Guide languages", value: (r) => (r.guide ? guideLanguagesText(r.guide) : "") },
  { id: "guidePrice", group: "Guide", label: "Guide price", value: (r) => (!r.guide ? "" : r.guide.included ? "Included" : r.guide.price != null ? eur(r.guide.price) : "") },
  { id: "total", group: "Price", label: "Total", value: (r) => eur(r.total) },
  { id: "payment", group: "Price", label: "Payment status", value: (r) => PAYMENT[r.paymentStatus].label },
  { id: "extras", group: "Price", label: "Experience add-ons" },
  { id: "depositDue", group: "Price", label: "Deposit due" },
  { id: "amountPaid", group: "Price", label: "Amount paid" },
  { id: "leftToPay", group: "Price", label: "Left to pay" },
  { id: "assigned", group: "Driver / Vehicle", label: "Assigned to", value: (r) => r.assignedTo?.name ?? "Not assigned" },
  { id: "vehicleClass", group: "Driver / Vehicle", label: "Vehicle class" },
  { id: "assignedAt", group: "Driver / Vehicle", label: "Assigned at" },
  { id: "updatedAt", group: "Dates", label: "Last change" },
  { id: "updatedBy", group: "Dates", label: "Changed by" },
  { id: "lockedAt", group: "Dates", label: "Locked at" },
];
const AVAILABLE = EXPORT_FIELDS.filter((f) => f.value);
const ALL_IDS = AVAILABLE.map((f) => f.id);
const GROUPS = [...new Set(EXPORT_FIELDS.map((f) => f.group))];

// ---------------- the remembered choice (per user, this browser) ----------------
const key = (userId: string) => `aw.bookings.export.${userId || "me"}`;
const EVENT = "aw-bookings-export-fields";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
};
/** The ticked field ids (first time: every field the list can give). */
export function useExportFields(userId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key(userId));
      } catch {
        return null;
      }
    },
    () => null
  );
  const ids = useMemo(() => {
    if (raw === null) return ALL_IDS;
    try {
      const list = JSON.parse(raw) as unknown;
      return Array.isArray(list) ? ALL_IDS.filter((id) => list.includes(id)) : ALL_IDS;
    } catch {
      return ALL_IDS;
    }
  }, [raw]);
  const save = useCallback(
    (next: string[]) => {
      try {
        localStorage.setItem(key(userId), JSON.stringify(next));
      } catch {
        // Private mode: the choice is not remembered.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [userId]
  );
  return [ids, save] as const;
}

/** The CSV columns of the ticked fields, in the list's order. */
export const exportColumns = (ids: string[]) => AVAILABLE.filter((f) => ids.includes(f.id)).map((f) => ({ label: f.label, value: f.value! }));

export function ExportDialog({
  open,
  userId,
  what,
  busy,
  onClose,
  onDownload,
}: {
  open: boolean;
  userId: string;
  /** "3 selected bookings" / "all 128 bookings that match". */
  what: string;
  busy: boolean;
  onClose: () => void;
  onDownload: (ids: string[]) => void;
}) {
  const [ids, save] = useExportFields(userId);
  const on = new Set(ids);
  const toggle = (id: string) => save(on.has(id) ? ids.filter((x) => x !== id) : ALL_IDS.filter((x) => x === id || on.has(x)));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent size="lg" className="aw-layer flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 pt-5 pb-4">
          <DialogTitle>Download bookings</DialogTitle>
          <DialogDescription>
            Choose the fields for the file: {what}. Your choice is kept for next time.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 border-b px-5 py-2.5">
          <span className="text-sm font-medium tabular-nums" aria-live="polite">
            {ids.length} of {AVAILABLE.length} fields
          </span>
          <span className="ml-auto flex gap-1">
            <Button type="button" variant="ghost" size="sm" disabled={ids.length === AVAILABLE.length} onClick={() => save(ALL_IDS)}>
              Select all
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={ids.length === 0} onClick={() => save([])}>
              Clear
            </Button>
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 max-md:grid-cols-1">
            {GROUPS.map((g) => {
              const list = EXPORT_FIELDS.filter((f) => f.group === g);
              const ready = list.filter((f) => f.value);
              const allOn = ready.length > 0 && ready.every((f) => on.has(f.id));
              return (
                <fieldset key={g} className="flex min-w-0 flex-col gap-0.5">
                  <legend className="mb-1 flex w-full items-center gap-2 text-xs font-semibold text-muted-foreground uppercase">
                    {g}
                    {ready.length > 0 && (
                      <button
                        type="button"
                        onClick={() => save(allOn ? ids.filter((x) => !ready.some((f) => f.id === x)) : ALL_IDS.filter((x) => on.has(x) || ready.some((f) => f.id === x)))}
                        className="ml-auto text-[calc(var(--aw-px)*11)] font-medium text-primary normal-case hover:underline"
                      >
                        {allOn ? "None" : "All"}
                      </button>
                    )}
                  </legend>
                  {list.map((f) => {
                    const can = Boolean(f.value);
                    return (
                      <label
                        key={f.id}
                        title={can ? undefined : "Needs a backend update (not in the bookings list yet)."}
                        className={cn("flex min-h-8 items-center gap-2.5 rounded-md px-1 text-sm max-md:min-h-10", can ? "cursor-pointer hover:bg-muted/50" : "cursor-not-allowed text-muted-foreground/70")}
                      >
                        <input type="checkbox" checked={can && on.has(f.id)} disabled={!can} onChange={() => toggle(f.id)} className="size-4 shrink-0 accent-primary" />
                        <span className="min-w-0 flex-1 truncate">{f.label}</span>
                        {!can && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[calc(var(--aw-px)*10.5)] font-medium">Soon</span>}
                      </label>
                    );
                  })}
                </fieldset>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">“Soon” fields need a backend update before they can go in the file.</p>
        </div>
        <DialogFooter className="border-t px-5 py-3">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={busy || ids.length === 0} onClick={() => onDownload(ids)}>
            <IconDownload />
            {busy ? "Preparing…" : "Download CSV"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
