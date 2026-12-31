"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { ApiError, errorMessage } from "@/lib/api";
import { bookingsApi, eur, type Booking, type Named, type PayMethod, type PaymentStatus } from "@/lib/bookings";
import { AssignDialog } from "./assign-dialog";
import { CancelDialog } from "./cancel-dialog";
import { linkError, PaymentLinkSheet } from "./payment-link-sheet";
import { PAYMENT } from "./parts";

/** batch-8 payment errors as plain sentences. */
function paymentError(err: unknown): string {
  if (!(err instanceof ApiError)) return errorMessage(err);
  if (err.code === "booking_cancelled") return "A cancelled booking's payment can't be changed.";
  if (err.code === "payment_mismatch") return "The amount and the payment status don't match. Reload the booking and try again.";
  if (err.code === "invalid_payment") {
    // Batch 16b: "method: required (one of CARD, …)" / "method: one of …".
    const reasons: unknown[] = Array.isArray(err.data?.reasons) ? err.data.reasons : [];
    if (reasons.some((r) => String(r).startsWith("method:"))) return "Choose how it was paid: Card, Google Pay, Apple Pay, PayPal or Cash.";
    return "This amount can't be saved. Use 0 up to the total, with 2 decimals at most.";
  }
  return errorMessage(err);
}

/**
 * Everything a booking can do, for the list (row ⋯), the details panel and the
 * phone page: confirm, assign, payment, done, cancel, copy. `onChanged` gets the
 * saved booking, so the page updates the row and the panel at once.
 */
/** The sessionStorage key of the line the New booking page leaves for the next page (one toast, then gone). */
export const CREATED_FLASH = "aw-booking-created";
/** The toast after a manual create (owner 2026-12-31): the client's email goes out by itself when there is one. Only
 *  when the server says which address it used (`customerEmail`); an older server: no toast, as before. */
export function createdLine(saved: unknown): string | null {
  if (!saved || typeof saved !== "object" || !("customerEmail" in saved)) return null;
  const email = (saved as { customerEmail?: unknown }).customerEmail;
  return typeof email === "string" && email.trim() ? "Booking created. Email sent to the client." : "Booking created. No email address, so nothing was sent.";
}

export function useBookingActions(onChanged: (b: Booking) => void, vehicleClasses: Named[] = []) {
  const [assign, setAssign] = useState<Booking | null>(null);
  const [cancel, setCancel] = useState<Booking | null>(null);
  /** Batch 11 §7: the Payment link sheet (a new key each time: it opens fresh). */
  const [link, setLink] = useState<{ b: Booking; n: number } | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: ReactNode) => setToast({ id: ++seq.current, text }), []);
  // Owner 2026-12-31: the New booking page leaves its "Booking created. Email sent…" line here; shown once.
  useEffect(() => {
    let text: string | null = null;
    try {
      text = window.sessionStorage.getItem(CREATED_FLASH);
      if (text) window.sessionStorage.removeItem(CREATED_FLASH);
    } catch {
      text = null;
    }
    if (!text) return;
    const t = setTimeout(() => say(text), 0);
    return () => clearTimeout(t);
  }, [say]);

  const run = async (p: Promise<Booking>, text: (b: Booking) => string, fail: (err: unknown) => string = errorMessage) => {
    try {
      const b = await p;
      onChanged(b);
      say(text(b));
    } catch (err) {
      say(fail(err));
    }
  };

  return {
    say,
    confirm: (b: Booking) => run(bookingsApi.confirm(b.id), (x) => `${x.reference} is confirmed.`),
    done: (b: Booking) => run(bookingsApi.done(b.id), (x) => `${x.reference} is done.`),
    // batch-8: the menu sends {paymentStatus} (the server sets the amount); "Other amount" sends {amountPaid}.
    payment: (b: Booking, s: PaymentStatus) => (s === b.paymentStatus ? undefined : run(bookingsApi.payment(b.id, s), (x) => `${x.reference}: ${PAYMENT[x.paymentStatus].label}.`, paymentError)),
    paymentAmount: (b: Booking, amount: number) => run(bookingsApi.paymentAmount(b.id, amount), (x) => `${x.reference}: paid ${eur(x.price.amountPaid)} of ${eur(x.price.total)}.`, paymentError),
    /** Batch 16b: set the payment with how it was paid; resolves to the error text (shown in the menu), or null when saved. */
    setPayment: async (b: Booking, to: { status: PaymentStatus } | { amount: number }, method?: PayMethod): Promise<string | null> => {
      try {
        const x = await ("status" in to ? bookingsApi.payment(b.id, to.status, method) : bookingsApi.paymentAmount(b.id, to.amount, method));
        onChanged(x);
        say("status" in to ? `${x.reference}: ${PAYMENT[x.paymentStatus].label}.` : `${x.reference}: paid ${eur(x.price.amountPaid)} of ${eur(x.price.total)}.`);
        return null;
      } catch (err) {
        return paymentError(err);
      }
    },
    assign: (b: Booking) => setAssign(b),
    cancel: (b: Booking) => setCancel(b),
    paymentLink: (b: Booking) => setLink((l) => ({ b, n: (l?.n ?? 0) + 1 })),
    cancelPaymentLink: (b: Booking) =>
      bookingsApi.cancelPaymentLink(b.id).then(
        () => {
          onChanged({ ...b, paymentLink: null });
          say(`${b.reference}: the payment link is cancelled.`);
        },
        (err) => {
          // Already gone (paid, expired or cancelled elsewhere): drop it from the panel too.
          if (err instanceof ApiError && err.code === "payment_link_not_found") onChanged({ ...b, paymentLink: null });
          say(linkError(err));
        }
      ),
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
        {link && <PaymentLinkSheet key={link.n} booking={link.b} onClose={() => setLink(null)} onChanged={onChanged} say={say} />}
        <TableToast toast={toast} onClose={() => setToast(null)} />
      </>
    ),
  };
}
export type BookingActions = ReturnType<typeof useBookingActions>;
