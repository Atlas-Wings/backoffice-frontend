"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { errorMessage } from "@/lib/api";
import { bookingsApi, type Booking, type Named, type PaymentStatus } from "@/lib/bookings";
import { AssignDialog } from "./assign-dialog";
import { CancelDialog } from "./cancel-dialog";
import { PAYMENT } from "./parts";

/**
 * Everything a booking can do, for the list (row ⋯), the details panel and the
 * phone page: confirm, assign, payment, done, cancel, copy. `onChanged` gets the
 * saved booking, so the page updates the row and the panel at once.
 */
export function useBookingActions(onChanged: (b: Booking) => void, vehicleClasses: Named[] = []) {
  const [assign, setAssign] = useState<Booking | null>(null);
  const [cancel, setCancel] = useState<Booking | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++seq.current, text }), []);

  const run = async (p: Promise<Booking>, text: (b: Booking) => string) => {
    try {
      const b = await p;
      onChanged(b);
      say(text(b));
    } catch (err) {
      say(errorMessage(err));
    }
  };

  return {
    say,
    confirm: (b: Booking) => run(bookingsApi.confirm(b.id), (x) => `${x.reference} is confirmed.`),
    done: (b: Booking) => run(bookingsApi.done(b.id), (x) => `${x.reference} is done.`),
    payment: (b: Booking, s: PaymentStatus) => (s === b.paymentStatus ? undefined : run(bookingsApi.payment(b.id, s), (x) => `${x.reference}: ${PAYMENT[s].label}.`)),
    assign: (b: Booking) => setAssign(b),
    cancel: (b: Booking) => setCancel(b),
    unassign: (b: Booking) => run(bookingsApi.unassign(b.id), (x) => `${x.reference}: the driver or car is removed. It is Confirmed again.`),
    copy: (b: Booking) =>
      void navigator.clipboard.writeText(b.cardText).then(
        () => say("Booking details copied."),
        () => say("Could not copy. Try again.")
      ),
    dialogs: (
      <>
        {assign && <AssignDialog booking={assign} vehicleClasses={vehicleClasses} onClose={() => setAssign(null)} onSaved={onChanged} />}
        {cancel && (
          <CancelDialog
            booking={cancel}
            onClose={() => setCancel(null)}
            onSaved={(b) => {
              onChanged(b);
              say(`${b.reference} is cancelled. Its seats are free again.`);
            }}
          />
        )}
        <TableToast toast={toast} onClose={() => setToast(null)} />
      </>
    ),
  };
}
export type BookingActions = ReturnType<typeof useBookingActions>;
