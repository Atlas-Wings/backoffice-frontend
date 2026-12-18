"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Field, RadioRows, Section, SheetAlert } from "@/components/app/config/sheet-kit";
import { MoneyBox } from "@/components/app/products/product-fields";
import { SIDE_SHEET_WIDTH } from "@/components/app/side-sheet";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { ApiError, errorMessage } from "@/lib/api";
import { bookingsApi, eur, type Booking, type PaymentLink, type PaymentLinkAmount } from "@/lib/bookings";

type Choice = "deposit" | "balance" | "other";
import { cn } from "@/lib/utils";
import { IconCard, IconCopy, IconMail, IconWhatsapp, phoneText, tripDay, waLink } from "./parts";

// Batch 11 §7 (PLAN.md): staff make a Stripe payment link for a booking that came by phone, email or
// WhatsApp. Amount = Deposit due / Left to pay / Other amount. The link lasts 24 h; a new one closes the
// old one. Then: Copy, Send by WhatsApp (wa.me with a ready text), Send by email (Resend), Cancel link.

const round2 = (n: number) => Math.round(n * 100) / 100;
/** What is still to pay, and the part of the deposit not paid yet. */
export function payAmounts(b: Booking) {
  const left = round2(b.price.leftToPay ?? Math.max(0, b.price.total - b.price.amountPaid));
  const deposit = round2(Math.min(left, Math.max(0, b.price.depositDue - b.price.amountPaid)));
  return { left, deposit };
}
/** Payment link is offered: not cancelled, something left to pay. */
export const canPayByLink = (b: Pick<Booking, "status" | "price">) => b.status !== "CANCELLED" && (b.price.leftToPay ?? b.price.total - b.price.amountPaid) > 0;
/** The open link, if it has not expired yet. */
export const openLink = (b: Pick<Booking, "paymentLink">, now = Date.now()) => (b.paymentLink && new Date(b.paymentLink.expiresAt).getTime() > now ? b.paymentLink : null);

/** "in 23 h 40 min" / "in 12 min" / "now". */
export function expiresIn(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
  if (min < 1) return "now";
  const h = Math.floor(min / 60);
  return h ? `in ${h} h ${min % 60} min` : `in ${min} min`;
}
const at = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" });
export const expiresAt = (iso: string) => at.format(new Date(iso)).replace(",", "");

/** The ready WhatsApp / copy text: amount, booking, link. */
export function linkText(b: Booking, link: PaymentLink) {
  const first = b.customer.fullName.trim().split(/\s+/)[0] || "there";
  const brand = b.brand?.name ?? "Atlas Wings";
  return `Hello ${first}, here is your link to pay ${eur(link.amount)} for your booking ${b.reference} (${b.product.name}, ${tripDay(b.tripDate)}):\n${link.url}\nThe link works until ${expiresAt(link.expiresAt)}. Thank you! ${brand}`;
}

/** The contract's errors (api-contract.md, add-on) as plain sentences. */
export function linkError(err: unknown) {
  if (!(err instanceof ApiError)) return errorMessage(err);
  switch (err.code) {
    case "payments_unavailable":
      return "Online payment is not set up yet (Stripe). Ask the owner.";
    case "payment_unavailable":
      return "Stripe did not answer. Try again in a minute.";
    case "booking_cancelled":
      return "This booking is cancelled.";
    case "nothing_to_pay":
      return "Nothing is left to pay on this booking.";
    case "booking_not_found":
      return "This booking no longer exists.";
    case "payment_link_not_found":
      return "This link is no longer open. Make a new one.";
    case "no_email":
      return "This booking has no email. Send the link by WhatsApp or copy it.";
    case "invalid_payment_link": {
      const r = Array.isArray(err.data?.reasons) ? (err.data.reasons as string[]).find((x) => x.startsWith("amount:")) : undefined;
      if (r?.includes("already paid")) return "The deposit is already paid. Choose “Left to pay” or another amount.";
      return r ? `Check the amount: ${r.slice(8)}.` : "Check the amount.";
    }
    default:
      return errorMessage(err);
  }
}

export function PaymentLinkSheet({
  booking,
  onClose,
  onChanged,
  say,
}: {
  booking: Booking;
  onClose: () => void;
  /** The booking with its new (or cancelled) link, so the panel shows it at once. */
  onChanged: (b: Booking) => void;
  say: (text: ReactNode) => void;
}) {
  const phone = useIsMobile();
  const [open, setOpen] = useState(true);
  const { left, deposit } = payAmounts(booking);
  const [link, setLink] = useState<PaymentLink | null>(() => openLink(booking));
  const [making, setMaking] = useState(!openLink(booking));
  const [choice, setChoice] = useState<Choice>(deposit > 0 ? "deposit" : "balance");
  const [other, setOther] = useState("");
  const [otherError, setOtherError] = useState<string | null>(null);
  const [pending, setPending] = useState<null | "create" | "cancel" | "email">(null);
  const [error, setError] = useState<string | null>(null);
  // Re-render each minute so "expires in" stays true.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(t);
  }, []);

  const close = () => setOpen(false);
  const amountOf = (): PaymentLinkAmount | null => {
    if (choice === "deposit") return "deposit";
    if (choice === "balance") return "balance";
    const v = other.trim().replace(",", ".");
    const n = /^\d{1,7}(\.\d{1,2})?$/.test(v) ? Number(v) : NaN;
    return n > 0 && n <= left ? n : null;
  };
  const changed = (l: PaymentLink | null) => onChanged({ ...booking, paymentLink: l });

  async function create(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const amount = amountOf();
    if (amount == null) {
      setOtherError(`Enter an amount from €0.01 to ${eur(left)}, with 2 decimals at most.`);
      document.getElementById("pl-other")?.querySelector("input")?.focus();
      return;
    }
    setPending("create");
    setError(null);
    try {
      const l = await bookingsApi.createPaymentLink(booking.id, amount);
      setLink(l);
      setMaking(false);
      changed(l);
    } catch (err) {
      const text = linkError(err);
      if (choice === "other" && err instanceof ApiError && err.code === "invalid_payment_link") setOtherError(text);
      else setError(text);
    }
    setPending(null);
  }
  async function cancelLink() {
    if (pending) return;
    setPending("cancel");
    setError(null);
    try {
      await bookingsApi.cancelPaymentLink(booking.id);
      setLink(null);
      setMaking(true);
      changed(null);
      say(`${booking.reference}: the payment link is cancelled.`);
    } catch (err) {
      setError(linkError(err));
      if (err instanceof ApiError && err.code === "payment_link_not_found") {
        setLink(null);
        setMaking(true);
        changed(null);
      }
    }
    setPending(null);
  }
  async function email() {
    if (pending) return;
    setPending("email");
    setError(null);
    try {
      const { sentTo } = await bookingsApi.emailPaymentLink(booking.id);
      say(`The payment link is sent to ${sentTo || booking.customer.email}.`);
    } catch (err) {
      setError(linkError(err));
    }
    setPending(null);
  }
  const copy = (l: PaymentLink) =>
    void navigator.clipboard.writeText(l.url).then(
      () => say("Payment link copied."),
      () => say("Could not copy. Try again.")
    );

  const big = phone ? "lg" : "default";
  const wide = cn(phone && "h-11 w-full");
  const options: { value: Choice; label: string; line: string }[] = [
    ...(deposit > 0 ? [{ value: "deposit" as const, label: `Deposit due · ${eur(deposit)}`, line: booking.price.amountPaid > 0 ? "The part of the deposit not paid yet." : "The deposit of this booking." }] : []),
    { value: "balance", label: `Left to pay · ${eur(left)}`, line: `Total ${eur(booking.price.total)}, paid ${eur(booking.price.amountPaid)}.` },
    { value: "other", label: "Other amount", line: `€0.01 up to ${eur(left)}.` },
  ];

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && setOpen(o)} onOpenChangeComplete={(o) => !o && onClose()}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        closeDisabled={Boolean(pending)}
        className={cn("gap-0 p-0 motion-reduce:transition-none [:root[data-reduce-motion=true]_&]:transition-none", phone ? "rounded-t-[calc(var(--radius)*1.8)] data-[side=bottom]:h-[92svh]" : SIDE_SHEET_WIDTH)}
      >
        {phone && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />}
        <div className="flex shrink-0 items-start gap-3 pt-5 pr-12 pb-4 pl-6">
          <span className="shrink-0 text-muted-foreground [&_svg]:size-7">
            <IconCard />
          </span>
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-base font-semibold break-words">Payment link</SheetTitle>
            <SheetDescription className="mt-0.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] break-words">
              {booking.reference} · {booking.customer.fullName}. The client pays online with Stripe.
            </SheetDescription>
          </div>
        </div>

        {making ? (
          <form onSubmit={create} noValidate aria-busy={pending === "create"} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pt-1 pb-6">
              {error && <SheetAlert>{error}</SheetAlert>}
              <Section title="Amount">
                <RadioRows name="pl-choice" label="Amount" value={choice} options={options} onChange={(v) => (setChoice(v), setOtherError(null))} disabled={pending !== null} />
                {choice === "other" && (
                  <Field id="pl-other" label="Amount to pay" help={`Up to ${eur(left)}.`} error={otherError}>
                    <span id="pl-other" className="block w-[calc(var(--aw-px)*180)] max-md:w-full">
                      <MoneyBox value={other} onChange={(v) => (setOther(v), setOtherError(null))} invalid={!!otherError} label="Other amount (euros)" placeholder="0.00" disabled={pending !== null} />
                    </span>
                  </Field>
                )}
              </Section>
              <p className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
                The link works for 24 hours. {link ? "A new link closes the open one." : "When the client pays, the payment is added to the booking."}
              </p>
            </div>
            <div className={cn("flex shrink-0 gap-2 border-t bg-popover px-6 py-3.5", phone ? "flex-col-reverse pb-[max(1rem,env(safe-area-inset-bottom))]" : "justify-end")}>
              <Button type="button" variant="outline" size={big} className={wide} disabled={pending !== null} onClick={() => (link ? setMaking(false) : close())}>
                {link ? "Back" : "Cancel"}
              </Button>
              <Button type="submit" size={big} className={wide} disabled={pending !== null}>
                {pending === "create" && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
                {pending === "create" ? "Creating…" : "Create link"}
              </Button>
            </div>
          </form>
        ) : link ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pt-1 pb-6">
              {error && <SheetAlert>{error}</SheetAlert>}
              <div className="rounded-[calc(var(--radius)*1.1)] border bg-muted/40 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <b className="text-[calc(var(--aw-px)*22)] font-semibold tabular-nums">{eur(link.amount)}</b>
                  <span className="text-right text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
                    Expires {expiresIn(link.expiresAt)}
                    <br />
                    {expiresAt(link.expiresAt)}
                  </span>
                </div>
                <div className="mt-3 flex gap-2 max-md:flex-col">
                  <Input readOnly value={link.url} aria-label="Payment link" title={link.url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 truncate font-mono text-[calc(var(--aw-px)*12)]" />
                  <Button type="button" variant="outline" size={big} className={wide} onClick={() => copy(link)}>
                    <IconCopy />
                    Copy
                  </Button>
                </div>
              </div>
              <Section title="Send it">
                <div className="flex flex-col gap-2">
                  <a
                    href={waLink(booking.customer.phone, linkText(booking, link))}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(buttonVariants({ variant: "outline", size: big }), "justify-start gap-2.5", wide)}
                  >
                    <IconWhatsapp className="text-emerald-600" />
                    Send by WhatsApp
                    <span className="ml-auto truncate text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-normal text-muted-foreground">{phoneText(booking.customer.phone)}</span>
                  </a>
                  <Button type="button" variant="outline" size={big} className={cn("justify-start gap-2.5", wide)} disabled={!booking.customer.email || pending !== null} onClick={() => void email()}>
                    <IconMail />
                    {pending === "email" ? "Sending…" : "Send by email"}
                    <span className="ml-auto min-w-0 truncate text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-normal text-muted-foreground">{booking.customer.email ?? "No email on this booking"}</span>
                  </Button>
                </div>
              </Section>
              <p className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">Paid: the payment is added to the booking by itself. Not paid: nothing changes, the link just expires.</p>
            </div>
            <div className={cn("flex shrink-0 gap-2 border-t bg-popover px-6 py-3.5", phone ? "flex-col-reverse pb-[max(1rem,env(safe-area-inset-bottom))]" : "items-center")}>
              <Button type="button" variant="ghost" size={big} className={cn("text-destructive hover:bg-destructive/10 hover:text-destructive", wide, !phone && "mr-auto")} disabled={pending !== null} onClick={() => void cancelLink()}>
                {pending === "cancel" ? "Cancelling…" : "Cancel link"}
              </Button>
              <Button type="button" variant="outline" size={big} className={wide} disabled={pending !== null} onClick={() => setMaking(true)}>
                New link…
              </Button>
              <Button type="button" size={big} className={wide} disabled={pending !== null} onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
