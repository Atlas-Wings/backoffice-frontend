"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { errorMessage } from "@/lib/api";
import { bookingsApi, CANCEL_REASONS, timeText, type Booking, type CancelReason } from "@/lib/bookings";
import { IconInfo, IconWarn, tripDay } from "./parts";
import { Textarea } from "@/components/app/textarea";

const NOTE_MAX = 500;

/**
 * Cancel booking (design 10): reason + note. The seats go back; the app tells nobody (owner).
 * The shared confirm style (design/dialogs.md): sm, no X, one section, Cancel + red main.
 */
export function CancelDialog({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: (b: Booking) => void }) {
  const [reason, setReason] = useState<CancelReason>("customer_request");
  const [noteError, setNoteError] = useState(false);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seats = booking.seats;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (reason === "other" && !note.trim()) {
      setNoteError(true);
      document.getElementById("cancel-note")?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      onSaved(await bookingsApi.cancel(booking.id, reason, note.trim() || null));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent size="sm">
        <form onSubmit={onSubmit} aria-busy={pending} className="flex flex-col gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel booking {booking.reference}?</AlertDialogTitle>
            <AlertDialogDescription>
              {booking.customer.fullName} · {tripDay(booking.tripDate)} · {timeText(booking.startTime)} · {seats} {seats === 1 ? "person" : "people"}. The {seats} {seats === 1 ? "seat goes" : "seats go"} back to the
              calendar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <label htmlFor="cancel-reason" className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">
              Reason
            </label>
            <OptionSelect id="cancel-reason" value={reason} onChange={(v) => setReason(v as CancelReason)} options={CANCEL_REASONS} disabled={pending} className="w-full" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cancel-note" className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">
              Note {reason !== "other" && <span className="font-normal text-muted-foreground">Optional</span>}
            </label>
            <Textarea
              id="cancel-note"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setNoteError(false);
              }}
              aria-invalid={noteError || undefined}
              aria-describedby={noteError ? "cancel-note-error" : undefined}
              maxLength={NOTE_MAX}
              rows={2}
              readOnly={pending}
              placeholder="e.g. Flight cancelled, will book again in March."
              className="block w-full resize-none rounded-(--radius-control) border bg-background px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive max-md:text-base"
            />
            {noteError && (
              <p id="cancel-note-error" className="flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-destructive">
                <IconWarn className="size-3" />
                Write a short note for the reason Other.
              </p>
            )}
          </div>
          <p className="flex items-start gap-2 rounded-(--radius) bg-muted/70 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            <IconInfo className="mt-px size-3.5 shrink-0 text-muted-foreground" />
            <span>
              The customer is <b>not</b> told by the app. Tell them yourself (phone or WhatsApp).
            </span>
          </p>
          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-(--radius) bg-destructive/10 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-destructive">
              <IconWarn className="size-3.5 shrink-0" />
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={pending}>
              Cancel
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
              {pending ? "Cancelling…" : "Cancel booking"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
