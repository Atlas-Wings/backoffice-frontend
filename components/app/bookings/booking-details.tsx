"use client";

import { Truncate } from "@/components/app/data-table/truncate";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bone } from "@/components/app/data-table/parts";
import { TableTip } from "@/components/app/data-table/table-tip";
import { ToolbarPopover } from "@/components/app/data-table/popover";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/api";
import { BrandLogo } from "@/components/app/config/brand-logo";
import { bookingsApi, cancelReasonLabel, eur, paidOnline, inputFrom, methodText, openHoursText, paidText, timeText, peopleText, PRIVACY_LABEL, zoneText, type Booking, type BookingStatus, type HistoryLine, type PayMethod, type PaymentStatus } from "@/lib/bookings";
import { MethodPicker, PayMethodLogo } from "./pay-method";
import { IconPromo } from "@/components/app/promo/icons";
import { SafetyIcon } from "./safety-icons";
import { CreateInvoiceDialog, DocLinks, useCanInvoice } from "@/components/app/billing/doc-links";
import { IconInvoice, IconInvoiceAdd, IconReceipt } from "@/components/app/billing/icons";
import { actionLogUrl, todayKey } from "@/lib/config";
import { dropoffText, guideLabel, guideLanguagesText, guideTypeLabel, productsApi } from "@/lib/products";
import { cn } from "@/lib/utils";
import type { BookingActions } from "./actions";
import { canPayByLink, expiresAt, expiresIn, openLink } from "./payment-link-sheet";
import { useCan } from "@/components/app/permissions";
import {
  FleetAvatar,
  fleetKind,
  IconAddedBy,
  IconBrand,
  IconCalendarB,
  IconCall,
  IconCancel,
  IconCar,
  IconAwaiting,
  IconCard,
  IconChannel,
  IconCopy,
  IconDriving,
  IconEdit,
  IconInfo,
  IconLock,
  IconLog,
  IconMail,
  IconMore,
  IconPeopleB,
  IconPerson,
  IconPin,
  IconPlane,
  IconRefund,
  IconRobot,
  IconSeats,
  IconShare,
  IconTick,
  IconWhatsapp,
  PayPill,
  PickupLaterBadge,
  PAYMENT,
  phoneText,
  received,
  RefText,
  SectionTitle,
  stamp,
  StatusPill,
  telLink,
  Thumb,
  tripDay,
  tripDayLong,
  waLink,
} from "./parts";
import { Textarea } from "@/components/app/textarea";
import { BookingRoad, MiniPin, ROAD_GRID, ROAD_MAP_H, transferRoad } from "./booking-road";

const ROW = "grid grid-cols-[calc(var(--aw-px)*136)_minmax(0,1fr)] items-start gap-x-3 py-[calc(var(--aw-px)*7)] text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] max-md:grid-cols-[calc(var(--aw-px)*128)_minmax(0,1fr)]";
const KEY = "flex items-center gap-2 whitespace-nowrap text-muted-foreground [&_svg]:size-3.5";
/** batch-6 §4: a time-slot booking (mode "open") has no start time: "Time slot 09:00–17:00" from its option's windows. */
function OpenHours({ productId, optionId }: { productId: string; optionId: string }) {
  const [text, setText] = useState("Time slot");
  useEffect(() => {
    let live = true;
    productsApi.get(productId).then(
      (p) => {
        const o = p.options.find((x) => x.id === optionId);
        if (live && o?.schedule?.mode === "open") setText(openHoursText(o.schedule.windows));
      },
      () => {}
    );
    return () => {
      live = false;
    };
  }, [productId, optionId]);
  return text;
}

const SECTION = "border-b border-dashed py-4 last:border-b-0";
const editUrl = (b: Booking) => `/bookings/${b.id}/edit`;

function Row({ k, icon, children }: { k: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className={ROW}>
      <span className={KEY}>
        {icon}
        {k}
      </span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

const MENU_ITEM = "items-start";
function Sub({ children }: { children: ReactNode }) {
  return <small className="mt-0.5 block text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] leading-snug whitespace-normal text-muted-foreground">{children}</small>;
}

/** Click the status pill = change it (design 06). The flow line shows where it is. */
function StatusMenu({ b, actions, locked }: { b: Booking; actions: BookingActions; locked: boolean }) {
  if (locked) return <StatusPill status={b.status} />;
  const flow: BookingStatus[] = [b.status === "AWAITING_PAYMENT" ? "AWAITING_PAYMENT" : "NEW", "CONFIRMED", "ASSIGNED", "DONE"];
  const tripOver = b.tripDate <= todayKey();
  const ended = b.status === "CANCELLED" || b.status === "DONE";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Status: ${b.status.toLowerCase()}. Change it`} className="rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <StatusPill status={b.status} caret />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[calc(var(--aw-px)*290)]">
        <div aria-hidden className="flex flex-wrap items-center gap-1 px-2 pt-1.5 pb-2 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">
          {flow.map((s, i) => (
            <span key={s} className="flex items-center gap-1">
              {i > 0 && <span className="opacity-60">›</span>}
              <span className={cn("rounded-[calc(var(--aw-px)*5)] px-1.5 py-0.5", b.status === s && "bg-muted font-semibold text-foreground")}>{STATUS_WORD[s]}</span>
            </span>
          ))}
        </div>
        <DropdownMenuItem className={MENU_ITEM} disabled={b.status !== "NEW"} onClick={() => void actions.confirm(b)}>
          <IconTick className="mt-px" />
          <span>
            Confirm
            <Sub>We checked it. Seats stay taken.</Sub>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem className={MENU_ITEM} disabled={ended} onClick={() => actions.assign(b)}>
          <IconDriving className="mt-px" />
          <span>
            {b.assignedTo ? "Reassign…" : "Assign a driver or car…"}
            <Sub>Status becomes Assigned.</Sub>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem className={MENU_ITEM} disabled={ended || !tripOver} onClick={() => void actions.done(b)}>
          <IconTick className="mt-px" />
          <span>
            Mark as done
            <Sub>After the trip date.</Sub>
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={ended} onClick={() => actions.cancel(b)}>
          <IconCancel />
          Cancel booking…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Click the payment pill = set it by hand (design 07; batch-8): Unpaid · Deposit paid (€X) when there is a
 * deposit · Fully paid (€total) · Other amount… (a money box 0..total + Save). The server derives the status
 * from the amount ("Partly paid" for anything between). Cancelled bookings: no menu.
 * Batch 16b: when the amount goes up, staff say how it was paid (Method, required): a status that adds money
 * opens a short step with the method; "Other amount…" shows it as soon as the amount is more than paid.
 * The server's reason shows under it, and the menu stays open.
 */
function PaymentMenu({ b, actions, locked }: { b: Booking; actions: BookingActions; locked: boolean }) {
  const [open, setOpen] = useState(false);
  // null = the list; {status} = that status adds money; {other} = the amount box.
  const [step, setStep] = useState<{ status: PaymentStatus } | { other: string } | null>(null);
  const [method, setMethod] = useState<PayMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (locked || b.status === "CANCELLED") return <PayPill status={b.paymentStatus} bySystem={b.paidBySystem} />;
  const total = b.price.total;
  const dep = b.price.depositDue;
  const paidNow = b.price.amountPaid;
  const amountOf = (s: PaymentStatus) => (s === "FULLY_PAID" ? total : s === "DEPOSIT_PAID" ? dep : 0);
  const other = step && "other" in step ? step.other : null;
  const amount = other === null ? NaN : Number(other.replace(",", "."));
  const otherBad = other !== null && (other.trim() === "" || !(amount >= 0 && amount <= total));
  const target = step === null ? paidNow : "status" in step ? amountOf(step.status) : otherBad ? paidNow : Math.round(amount * 100) / 100;
  // More paid than before: the method is required.
  const adds = target > paidNow;
  const close = () => {
    setOpen(false);
    setStep(null);
    setMethod(null);
    setError(null);
  };
  const go = (next: typeof step) => {
    setStep(next);
    setError(null);
  };
  const pick = (s: PaymentStatus) => {
    if (s === b.paymentStatus) return close();
    if (amountOf(s) > paidNow) return go({ status: s });
    close();
    void actions.payment(b, s);
  };
  const save = async () => {
    if (!step || otherBad || busy) return;
    if (adds && !method) return setError("Choose how it was paid.");
    setBusy(true);
    const err = await actions.setPayment(b, "status" in step ? { status: step.status } : { amount: target }, adds ? (method ?? undefined) : undefined);
    setBusy(false);
    if (err) setError(err);
    else close();
  };
  const row = "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left outline-none hover:bg-muted focus-visible:bg-muted";
  const choices: { s: PaymentStatus; note: string | null }[] = [
    { s: "UNPAID", note: null },
    ...(dep > 0 && dep < total ? [{ s: "DEPOSIT_PAID" as const, note: eur(dep) }] : []),
    { s: "FULLY_PAID", note: eur(total) },
  ];
  return (
    <ToolbarPopover
      label="Payment"
      open={open}
      onOpenChange={(o) => (o ? setOpen(true) : close())}
      className="w-[calc(var(--aw-px)*280)]"
      trigger={
        <button type="button" aria-label={`Payment: ${PAYMENT[b.paymentStatus].label}. Change it`} className="rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <PayPill status={b.paymentStatus} caret boxed />
        </button>
      }
    >
      {step === null ? (
        <div className="flex flex-col">
          {choices.map(({ s, note }) => (
            <button key={s} type="button" onClick={() => pick(s)} className={row}>
              <PayPill status={s} />
              {note && <span className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground tabular-nums">({note})</span>}
              {s === b.paymentStatus && <IconTick className="ml-auto size-4 text-foreground" />}
            </button>
          ))}
          <button type="button" onClick={() => go({ other: String(paidNow || "") })} className={row}>
            <span className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-medium">Other amount…</span>
            {b.paymentStatus === "PARTIALLY_PAID" && <IconTick className="ml-auto size-4 text-foreground" />}
          </button>
          <span aria-hidden className="my-1 h-px bg-border" />
          <p className="flex items-start gap-1.5 px-2 py-1 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] leading-snug text-muted-foreground">
            <IconInfo className="mt-px size-3" />
            Set by hand when the client paid you (cash, card machine, PayPal…). To ask for an online payment: use Payment link.
          </p>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2.5 p-1"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {"status" in step ? (
            <span className="flex items-center gap-2">
              <PayPill status={step.status} />
              <span className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground tabular-nums">
                {eur(amountOf(step.status))}
                {paidNow > 0 && ` · ${eur(Math.round((amountOf(step.status) - paidNow) * 100) / 100)} more`}
              </span>
            </span>
          ) : (
            <span className="flex flex-col gap-1.5">
              <label htmlFor="pay-other" className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">
                Amount paid
              </label>
              <MoneyInput id="pay-other" value={other ?? ""} onChange={(v) => go({ other: v })} invalid={otherBad} />
              <small className={cn("text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]", otherBad ? "text-destructive" : "text-muted-foreground")}>
                From {eur(0)} to {eur(total)}.{!otherBad && target < paidNow ? ` Less than paid: ${eur(Math.round((paidNow - target) * 100) / 100)} is saved as a refund.` : ""}
              </small>
            </span>
          )}
          {adds ? (
            <MethodPicker
              id="pay-method"
              value={method}
              onChange={(m) => {
                setMethod(m);
                setError(null);
              }}
              error={error}
            />
          ) : (
            error && (
              <small role="alert" className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-destructive">
                {error}
              </small>
            )
          )}
          <span className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => (setMethod(null), go(null))}>
              Back
            </Button>
            <Button type="submit" size="sm" disabled={otherBad || busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </span>
        </form>
      )}
    </ToolbarPopover>
  );
}

/** A € box for "Other amount…" (digits, one decimal separator). */
function MoneyInput({ id, value, onChange, invalid }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean }) {
  return (
    <span className={cn("flex h-9 items-center rounded-(--radius-control) border bg-transparent focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30", invalid && "border-destructive")}>
      <span className="px-2.5 text-sm text-muted-foreground">€</span>
      <input
        id={id}
        autoFocus
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 9))}
        aria-invalid={invalid || undefined}
        className="h-full min-w-0 flex-1 bg-transparent pr-2.5 text-sm tabular-nums outline-none"
      />
    </span>
  );
}

function MoreMenu({ b, actions, locked, page }: { b: Booking; actions: BookingActions; locked: boolean; page?: boolean }) {
  const router = useRouter();
  const canLink = useCan("bookings.edit") && !locked && canPayByLink(b);
  const ended = b.status === "CANCELLED" || b.status === "DONE";
  return (
    <DropdownMenu>
      <TableTip label="More actions">
        <DropdownMenuTrigger aria-label="More actions" className={cn(buttonVariants({ variant: "outline", size: "icon" }), page && "size-11")}>
          <IconMore />
        </DropdownMenuTrigger>
      </TableTip>
      <DropdownMenuContent align="end" className="min-w-[calc(var(--aw-px)*260)]">
        <DropdownMenuItem onClick={() => actions.copy(b)}>
          <IconCopy />
          Copy details
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push(actionLogUrl(b.id))}>
          <IconLog />
          Show in action log
        </DropdownMenuItem>
        <DropdownMenuItem disabled className={MENU_ITEM}>
          <IconShare className="mt-px" />
          <span>
            Share by WhatsApp or email
            <Sub>Later: choose fields + preview</Sub>
          </span>
        </DropdownMenuItem>
        {canLink && (
          <DropdownMenuItem className={MENU_ITEM} onClick={() => actions.paymentLink(b)}>
            <IconCard className="mt-px" />
            <span>
              Payment link…
              <Sub>The client pays online with Stripe.</Sub>
            </span>
          </DropdownMenuItem>
        )}
        {!locked && b.status === "ASSIGNED" && (
          <DropdownMenuItem onClick={() => void actions.unassign(b)}>
            <IconDriving />
            Remove the driver or car
          </DropdownMenuItem>
        )}
        {!locked && !ended && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => actions.cancel(b)}>
              <IconCancel />
              Cancel booking…
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NoteBox({ b, locked, onSaved, say }: { b: Booking; locked: boolean; onSaved: (b: Booking) => void; say: (t: string) => void }) {
  const [text, setText] = useState(b.internalNote ?? "");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const next = text.trim() || null;
    if (next === (b.internalNote ?? null) || saving) return;
    setSaving(true);
    try {
      // PUT is always the full booking; only the note changes (prices stay).
      onSaved(await bookingsApi.save(b.id, inputFrom(b, { internalNote: next })));
      say("Note saved.");
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Textarea
      aria-label="Internal note"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void save()}
      readOnly={locked}
      maxLength={2000}
      rows={2}
      placeholder="Only the team sees this note."
      className={cn(
        "block w-full resize-none rounded-(--radius-control) border bg-background px-2.5 py-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-md:text-base",
        locked && "bg-muted/50 text-muted-foreground"
      )}
    />
  );
}

const FIELD_WORD: Record<string, string> = {
  status: "Status",
  paymentStatus: "Payment",
  assignedTo: "Driver or car",
  tripDate: "Date",
  startTime: "Start time",
  option: "Option",
  people: "People",
  pickupAddress: "Pickup",
  customer: "Customer",
  phone: "Phone",
  internalNote: "Note",
  total: "Total",
  amountPaid: "Paid",
  reason: "Reason",
};
const WORDS: Record<string, string> = { NEW: "New", AWAITING_PAYMENT: "Awaiting payment", CONFIRMED: "Confirmed", ASSIGNED: "Assigned", DONE: "Done", CANCELLED: "Cancelled", UNPAID: "Unpaid", DEPOSIT_PAID: "Deposit paid", PARTIALLY_PAID: "Partly paid", FULLY_PAID: "Fully paid" };
/** Money in the action log: a number, or a text like "50.00" (the server's decimals). */
const MONEY_KEYS = new Set(["total", "amountPaid", "deposit", "computedTotal"]);
const moneyOf = (v: unknown): string | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isFinite(n) ? eur(n) : null;
};
const val = (k: string, v: unknown): string =>
  v === null || v === undefined || v === "" ? "—" : MONEY_KEYS.has(k) && moneyOf(v) ? moneyOf(v)! : k === "reason" ? cancelReasonLabel(String(v)) : k === "tripDate" ? tripDay(String(v)) : (WORDS[String(v)] ?? String(v));
/** "Status New → Confirmed · Payment Unpaid → Fully paid" from the action log's old / new values. */
export function historyText(h: HistoryLine): string {
  // Batch 20: the price agreed by hand.
  const euroOf = (v: unknown) => moneyOf(v) ?? "—";
  if (h.action === "BOOKING_PRICE_SET") return `Price set by hand: ${euroOf(h.new?.total)}${h.old?.total != null ? ` (was ${euroOf(h.old.total)})` : ""}${moneyOf(h.new?.deposit) ? ` · deposit ${moneyOf(h.new?.deposit)}` : ""}`;
  if (h.action === "BOOKING_PRICE_CLEARED") return `Price back to the product price: ${euroOf(h.new?.total)}${h.old?.total != null ? ` (was ${euroOf(h.old.total)})` : ""}`;
  if (h.action === "BOOKING_CREATED") return h.new?.source === "MANUAL" ? `Added by hand${h.new?.status ? ` · ${val("status", h.new.status)}` : ""}` : "Received from the booking form";
  const keys = [...new Set([...Object.keys(h.old ?? {}), ...Object.keys(h.new ?? {})])].filter((k) => k !== "source" && k !== "note");
  const parts = keys.map((k) => (h.old && k in h.old ? `${FIELD_WORD[k] ?? k} ${val(k, h.old[k])} → ${val(k, h.new?.[k])}` : `${FIELD_WORD[k] ?? k} ${val(k, h.new?.[k])}`));
  const lead =
    h.action === "BOOKING_LOCKED"
      ? "Locked after the trip"
      : h.action === "BOOKING_CANCELLED"
        ? "Cancelled"
        : h.action === "BOOKING_ASSIGNED"
          ? h.old?.assignedTo
            ? "Reassigned"
            : "Assigned"
          : h.action === "BOOKING_UNASSIGNED"
            ? "Driver or car removed"
            : null;
  const note = typeof h.new?.note === "string" ? ` · “${h.new.note}”` : "";
  return [lead, ...parts].filter(Boolean).join(" · ") + note || h.action.replace(/^BOOKING_/, "").replace(/_/g, " ").toLowerCase();
}

function HistoryItem({ h }: { h: HistoryLine }) {
  const who = h.system ? "The system" : h.actor ? h.actor.name : "Booking form";
  return (
    <li className="relative flex gap-2.5 pb-3 last:pb-0">
      <span aria-hidden className="relative z-[1] inline-grid size-[calc(var(--aw-px)*22)] shrink-0 place-items-center rounded-full border bg-background text-[calc(var(--aw-px)*9)] font-semibold text-muted-foreground [&_svg]:size-3">
        {h.system ? <IconRobot /> : h.actor ? h.actor.name.slice(0, 1).toUpperCase() : <IconBrand />}
      </span>
      <span className="flex min-w-0 flex-col leading-snug">
        <span className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">{historyText(h)}</span>
        <small className="text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] text-muted-foreground">
          {stamp(h.at)} · {who}
        </small>
      </span>
    </li>
  );
}

/**
 * Booking details (design 04, 05, 11, 42): the side panel over the list, or
 * the full phone page (`page`: a bottom bar with Edit + the next step).
 * Locked (trip day + 1): read only, a grey banner, no menus.
 */
export function BookingDetails({ b, actions, onChanged, page }: { b: Booking; actions: BookingActions; onChanged: (b: Booking) => void; page?: boolean }) {
  const locked = b.locked;
  // Batch 20: a price agreed by hand (the lines stay, the client pays customTotal).
  const custom = b.price.customTotal != null;
  // Batch 17: the promo (price.promo) and the total before it.
  const promo = b.price.promo ?? null;
  const beforePromo = promo ? (b.price.totalBeforePromo ?? round2(b.price.total + promo.discount)) : b.price.total;
  // Batch 16b: the payments list has the manual ones too; "Paid online" = Stripe only.
  const online = (b.payments ?? []).filter((p) => p.provider !== "manual");
  const customerNote = typeof b.formDetails?.note === "string" ? b.formDetails.note.trim() : "";
  const ended = b.status === "CANCELLED" || b.status === "DONE";
  // A transfer booking with its two points: the road map under Pickup and Drop-off (none = no map, no hole).
  const road = b.transfer ? transferRoad(b.transfer) : null;
  const left = b.price.leftToPay ?? 0;
  const source = b.source === "MANUAL" ? (
    <>
      Added by hand{b.createdBy && <> by <b className="font-medium text-foreground">{b.createdBy.name}</b></>} · {b.channel?.name ?? "Office"}
    </>
  ) : (
    <>From the booking form{b.brand && ` · ${b.brand.name}`}</>
  );
  const next =
    b.status === "NEW" ? (
      <Button size={page ? "lg" : "default"} className={cn(page && "h-11 flex-1")} onClick={() => void actions.confirm(b)}>
        <IconTick />
        Confirm
      </Button>
    ) : null;
  const assignBtn = !ended && (
    <Button variant={b.status === "CONFIRMED" ? "default" : "outline"} size={page ? "lg" : "default"} className={cn(page && "h-11")} onClick={() => actions.assign(b)}>
      <IconDriving />
      {b.assignedTo ? "Reassign" : "Assign"}
    </Button>
  );

  return (
    <div className={cn("flex min-h-0 flex-col", page ? "pb-24" : "h-full")}>
      {/* Head */}
      {/* In the side sheet the shared X (top right) closes it: the head leaves room for it (pr-12). */}
      <div className={cn("shrink-0 space-y-2", page ? "pb-3" : "border-b pt-4 pr-12 pb-3 pl-5")}>
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <h2 className="leading-none">
              <RefText reference={b.reference} big />
            </h2>
            <CopyRef b={b} say={actions.say} />
            {locked && (
              <span className="inline-flex h-5 items-center gap-1 rounded-[calc(var(--aw-px)*5)] border bg-muted px-1.5 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-medium text-muted-foreground [&_svg]:size-3">
                <IconLock />
                Locked
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusMenu b={b} actions={actions} locked={locked} />
          <PaymentMenu b={b} actions={actions} locked={locked} />
          {/* batch-8: "Paid €60 of €150 · €90 left" (cancelled: no "left"). */}
          {b.status !== "CANCELLED" && b.price.amountPaid > 0 && (b.price.leftToPay ?? 0) > 0 && (
            <span className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground tabular-nums">{paidText(b.price)}</span>
          )}
        </div>
        <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">
          {source} · {received(b.createdAt)}
        </p>
        {locked && (
          <p className="flex items-start gap-2.5 rounded-(--radius) bg-muted px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            <IconLock className="mt-px size-4 text-muted-foreground" />
            <span>
              <b>Locked.</b> The trip was on {tripDay(b.tripDate)}. You can see it, but not change it.
              {b.paidBySystem && b.lockedAt && (
                <>
                  {" "}
                  The payment was set to <b>Fully paid by the system</b> on {tripDay(b.lockedAt.slice(0, 10))}.
                </>
              )}
            </span>
          </p>
        )}
        {b.status === "AWAITING_PAYMENT" && (
          <p className="flex items-start gap-2.5 rounded-(--radius) bg-violet-500/10 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            <IconAwaiting className="mt-px size-4 text-violet-600 dark:text-violet-400" />
            <span>
              <b>Awaiting payment.</b> The customer is paying online. Paid: it is confirmed by itself. Not paid in time: it is cancelled and its seats are freed.
            </span>
          </p>
        )}
        {b.toCheck && (
          <p className="flex items-start gap-2.5 rounded-(--radius) bg-amber-500/12 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
            <IconInfo className="mt-px size-4 text-amber-600" />
            <span>
              <b>To check.</b> The trip was on {tripDay(b.tripDate)} and the booking is still New. Confirm it, or cancel it.
            </span>
          </p>
        )}
        {!locked && !page && (
          <div className="flex items-center gap-2 pt-1">
            {next}
            {assignBtn}
            {!ended && !b.transfer && (
              <Link href={editUrl(b)} className={buttonVariants({ variant: "outline" })}>
                <IconEdit />
                Edit
              </Link>
            )}
            <span className="ml-auto">
              <MoreMenu b={b} actions={actions} locked={locked} />
            </span>
          </div>
        )}
        {!locked && page && (
          <div className="flex items-center gap-2 pt-1">
            {b.status === "NEW" && assignBtn}
            <span className="ml-auto">
              <MoreMenu b={b} actions={actions} locked={locked} page />
            </span>
          </div>
        )}
        {locked && (
          <div className="flex justify-end">
            <MoreMenu b={b} actions={actions} locked={locked} page={page} />
          </div>
        )}
      </div>

      {/* Body */}
      <div className={cn("min-h-0 flex-1", !page && "overflow-y-auto px-5")}>
        <section className={SECTION}>
          <SectionTitle>Trip</SectionTitle>
          <div className="mb-2 flex items-center gap-3">
            <Thumb url={b.product.mainImageUrl} size={44} />
            <span className="flex min-w-0 flex-col leading-tight">
              <b className="line-clamp-2 text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-semibold" title={b.product.name}>
                {b.product.name}
              </b>
              <small className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
                {b.optionName}
                {b.optionPrivacy ? ` · ${PRIVACY_LABEL[b.optionPrivacy]}` : ""}
              </small>
            </span>
          </div>
          <Row k="Date" icon={<IconCalendarB />}>
            {/* Owner 2026-12-30: "01:00 (next day)", "Time slot 18:00–03:00 (next day)"; no time = the date only.
                Old bookings (mode null) without a time: the option's windows, as before. */}
            <b className="font-semibold">{tripDayLong(b.tripDate)}</b>
            {b.scheduleMode === "none" && !b.startTime ? null : (
              <>
                {" · "}
                <span className="tabular-nums">{b.startTime || b.scheduleMode ? timeText(b) : <OpenHours productId={b.product.id} optionId={b.optionId} />}</span>
              </>
            )}
          </Row>
          <Row k="People" icon={<IconPeopleB />}>
            {peopleText(b.people)}{" "}
            <span className="text-muted-foreground">
              · {b.seats} {b.seats === 1 ? "seat" : "seats"}
            </span>
          </Row>
          {b.seatsThatDay && b.seatsThatDay.limit == null && (
            <Row k="Seats that day" icon={<IconSeats />}>
              <span className="tabular-nums">
                {b.seatsThatDay.taken} <span className="text-muted-foreground">· no limit</span>
              </span>
            </Row>
          )}
          {b.seatsThatDay && b.seatsThatDay.limit != null && (
            <Row k="Seats that day" icon={<IconSeats />}>
              <span className="flex items-center gap-2.5">
                <span className="tabular-nums">
                  {b.seatsThatDay.taken} / {b.seatsThatDay.limit}
                </span>
                <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                  <i
                    className={cn("block h-full rounded-full", b.seatsThatDay.taken >= b.seatsThatDay.limit! ? "bg-destructive" : b.seatsThatDay.taken / b.seatsThatDay.limit! > 0.8 ? "bg-amber-600" : "bg-foreground/60")}
                    style={{ width: `${Math.min(100, (b.seatsThatDay.taken / b.seatsThatDay.limit!) * 100)}%` }}
                  />
                </span>
              </span>
            </Row>
          )}
          {/* The client chose pickup "Decide later": stands out, with their WhatsApp to ask. */}
          {b.pickupLater && !b.pickupAddress && !b.pickupZone && (
            <Row k="Pickup" icon={<IconPin />}>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <PickupLaterBadge />
                <span className="text-muted-foreground">The client will choose it.</span>
                {b.customer.phone && (
                  <a
                    href={waLink(b.customer.phone, `Hello ${b.customer.fullName.split(" ")[0]}, this is Atlas Wings about your booking ${b.reference}. Where should we pick you up?`)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring dark:text-emerald-400 max-md:min-h-11"
                  >
                    <IconWhatsapp className="size-3.5" />
                    Ask on WhatsApp
                  </a>
                )}
              </span>
            </Row>
          )}
          {(b.pickupAddress || b.pickupZone) && (
            <Row k="Pickup" icon={road ? <MiniPin letter="A" /> : <IconPin />}>
              {/* A transfer with its road map: the pins' letters, one line cut with … (the full text in the tooltip). */}
              {road && b.pickupAddress ? <Truncate text={b.pickupAddress} /> : (b.pickupAddress ?? b.pickupZone?.zone ?? "Map point")}
              {b.pickupZone && <span className="text-muted-foreground"> · zone {zoneText(b.pickupZone)}</span>}
            </Row>
          )}
          {(dropoffText(b.dropoff) || b.dropoffZone) && (
            <Row k="Drop-off" icon={road ? <MiniPin letter="B" /> : <IconPin />}>
              {/* Batch 13: a radius drop-off = the address given (or the map point) and its ring. */}
              {road && !b.dropoffZone ? <Truncate text={dropoffText(b.dropoff) ?? ""} /> : b.dropoffZone ? (b.dropoffZone.zone ?? b.dropoff?.address ?? "Map point") : dropoffText(b.dropoff)}
              {b.dropoffZone && <span className="text-muted-foreground"> · zone {zoneText(b.dropoffZone)}</span>}
              {!b.dropoffZone && b.dropoff?.mode === "other" && b.dropoff.place && b.dropoff.address == null && <span className="text-muted-foreground"> · map point</span>}
            </Row>
          )}
          {/* Owner 2026-12-31 (version A): a transfer's road, right under Pickup and Drop-off. */}
          {road && <BookingRoad road={road} />}
          {/* Optional on transfers (owner 2026-12-26): no line when empty; any text, cut with … when long. */}
          {b.flight?.trim() && (
            <Row k="Flight" icon={<IconPlane />}>
              <Truncate text={b.flight.trim()} />
            </Row>
          )}
          {b.guide && (
            <Row k="Guide" icon={<IconSeats />}>
              {/* Several guides: the name (else the type), its type, the language(s), then the extra. Old bookings: as before. */}
              <Truncate text={[guideLabel(b.guide), b.guide.name?.trim() ? guideTypeLabel(b.guide.type) : null, guideLanguagesText(b.guide) || null, b.guide.included ? "included" : b.price.guidePrice != null ? `${eur(b.price.guidePrice)} per booking` : "not taken"].filter(Boolean).join(" · ")} />
              {b.guide.extra?.trim() && (
                <span className="block text-muted-foreground">
                  <Truncate text={b.guide.extra.trim()} />
                </span>
              )}
            </Row>
          )}
          {b.vehicleClass && (
            <Row k="Vehicle class" icon={<IconCar />}>
              {b.vehicleClass.name}
            </Row>
          )}
        </section>

        <section className={SECTION}>
          <SectionTitle>Customer</SectionTitle>
          <Row k="Name" icon={<IconPerson />}>
            {b.customer.fullName}
          </Row>
          <Row k="Phone" icon={<IconCall />}>
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate tabular-nums">{phoneText(b.customer.phone)}</span>
              <TableTip label="WhatsApp">
                <a
                  href={waLink(b.customer.phone)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`WhatsApp ${b.customer.fullName}`}
                  className={cn(buttonVariants({ variant: "outline", size: "icon-sm" }), "text-emerald-600 max-md:size-10")}
                >
                  <IconWhatsapp />
                </a>
              </TableTip>
              <TableTip label="Call">
                <a href={telLink(b.customer.phone)} aria-label={`Call ${b.customer.fullName}`} className={cn(buttonVariants({ variant: "outline", size: "icon-sm" }), "max-md:size-10")}>
                  <IconCall />
                </a>
              </TableTip>
            </span>
          </Row>
          {b.customer.email && (
            <Row k="Email" icon={<IconMail />}>
              <a href={`mailto:${b.customer.email}`} className="block truncate underline-offset-2 hover:underline" title={b.customer.email}>
                {b.customer.email}
              </a>
            </Row>
          )}
        </section>

        <section className={SECTION}>
          <SectionTitle note="· fixed when booked">Price</SectionTitle>
          <div className="overflow-hidden rounded-(--radius) border text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
            {b.price.people
              .filter((p) => p.count > 0)
              .map((p) => (
                <PriceRow
                  key={p.code}
                  a={
                    <>
                      {p.label} <span className="text-muted-foreground tabular-nums">× {p.count}</span>
                    </>
                  }
                  b={
                    p.unitPrice === 0 ? (
                      "Free"
                    ) : p.basePrice !== p.unitPrice ? (
                      <>
                        <s className="text-muted-foreground">{eur(p.basePrice)}</s> {eur(p.unitPrice)}{" "}
                        <span className="ml-0.5 rounded-full bg-muted px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-medium">day price</span>
                      </>
                    ) : (
                      eur(p.unitPrice)
                    )
                  }
                  c={eur(p.amount)}
                />
              ))}
            {b.price.extras.map((e) => (
              <PriceRow
                key={e.id}
                a={
                  <>
                    {e.name} <span className="text-muted-foreground">{e.pricing === "perGroup" && e.quantity > 1 ? `× ${e.quantity}` : "add-on"}</span>
                  </>
                }
                b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">{e.pricing === "included" ? "included" : e.pricing === "perPerson" ? "per person" : "per group"}</span>}
                c={e.pricing === "included" ? "Included" : eur(e.amount)}
              />
            ))}
            {/* Batch 19: Safety lines, like the add-ons: "Child seat × 2", "€5 each", the amount (or Free). */}
            {(b.price.safety ?? []).map((x) => (
              <PriceRow
                key={x.kind}
                a={
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <SafetyIcon kind={x.kind} className="size-3.5 text-muted-foreground" />
                    <span className="truncate">{x.name}</span>
                    <span className="text-muted-foreground">{x.quantity > 1 ? `× ${x.quantity}` : "safety"}</span>
                  </span>
                }
                b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">{x.unitPrice === 0 ? "free" : `${eur(x.unitPrice)} each`}</span>}
                c={x.amount === 0 ? "Free" : eur(x.amount)}
              />
            ))}
            {/* The zone prices (per booking), as the booking card: "Pickup (up to 5 km)", "Drop-off (up to 10 km)". */}
            {b.price.pickupPrice != null && (
              <PriceRow
                a={
                  <>
                    Pickup <span className="text-muted-foreground">{b.pickupZone ? `(${zoneText(b.pickupZone)})` : ""}</span>
                  </>
                }
                b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">per booking</span>}
                c={b.price.pickupPrice === 0 ? "Free" : eur(b.price.pickupPrice)}
              />
            )}
            {b.price.dropoffPrice != null && (
              <PriceRow
                a={
                  <>
                    Drop-off <span className="text-muted-foreground">{b.dropoffZone ? `(${zoneText(b.dropoffZone)})` : ""}</span>
                  </>
                }
                b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">per booking</span>}
                c={b.price.dropoffPrice === 0 ? "Free" : eur(b.price.dropoffPrice)}
              />
            )}
            {b.price.guidePrice != null && (
              <PriceRow
                a={
                  <>
                    Guide <span className="text-muted-foreground">{b.guide ? [b.guide.name?.trim() || null, guideLanguagesText(b.guide) || null].filter(Boolean).join(" · ") : ""}</span>
                  </>
                }
                b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">per booking</span>}
                c={eur(b.price.guidePrice)}
              />
            )}
            {promo && (
              <>
                <PriceRow a={<span className="text-muted-foreground">Subtotal</span>} c={<span className="font-normal text-muted-foreground">{eur(beforePromo)}</span>} />
                <PriceRow
                  a={
                    // Batch 17: the promo as booked; the code opens Products › Promo codes on it.
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      <IconPromo className="size-3.5" />
                      Promo
                      <Link href={`/products/promo-codes?search=${encodeURIComponent(promo.code)}`} className="truncate font-mono tracking-[0.03em] underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring">
                        {promo.code}
                      </Link>
                      <span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-normal">{promo.type === "percent" ? `−${promo.value}%` : `−${eur(promo.value)}`}</span>
                    </span>
                  }
                  c={<span className="text-emerald-700 dark:text-emerald-400">−{eur(promo.discount)}</span>}
                />
              </>
            )}
            <PriceRow
              a={<b>Total</b>}
              c={
                custom ? (
                  <span className="inline-flex items-baseline justify-end gap-1.5">
                    <s className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-normal text-muted-foreground">{eur(b.price.computedTotal ?? b.price.total)}</s>
                    {eur(b.price.total)}
                  </span>
                ) : promo ? (
                  <span className="inline-flex items-baseline justify-end gap-1.5">
                    <s className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-normal text-muted-foreground">{eur(beforePromo)}</s>
                    {eur(b.price.total)}
                  </span>
                ) : (
                  eur(b.price.total)
                )
              }
              strong
            />
            <PriceRow a={<span className="text-muted-foreground">Paid</span>} c={<span className="font-normal text-muted-foreground">{eur(b.price.amountPaid)}</span>} />
            {online.length > 0 && (
              <PriceRow
                a={<span className="text-muted-foreground">Paid online</span>}
                b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">Stripe</span>}
                c={<span className="font-normal text-emerald-700 dark:text-emerald-400">{eur(paidOnline(online))}</span>}
              />
            )}
            {b.status !== "CANCELLED" && (
            <PriceRow
              a="Left to pay"
              b={<span className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">to the driver, in cash</span>}
              c={<span className={left > 0 ? "text-amber-700 dark:text-amber-400" : undefined}>{eur(left)}</span>}
            />
            )}
          </div>
          {custom && (
            <p className="mt-2 flex items-start gap-1.5 rounded-(--radius) bg-muted/60 px-2.5 py-2 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] leading-snug">
              <IconAddedBy className="mt-px size-3.5 shrink-0 text-muted-foreground" />
              <span>
                <b className="font-semibold">Agreed price {eur(b.price.total)}</b>
                <span className="text-muted-foreground">
                  {" "}
                  (product price {eur(b.price.computedTotal ?? b.price.total)}){b.price.customPriceSetBy ? ` · set by ${b.price.customPriceSetBy.name}` : ""}
                  {b.price.customDeposit != null ? ` · deposit ${eur(b.price.customDeposit)}` : ""}
                </span>
              </span>
            </p>
          )}
          {promo && (
            <p className="mt-2 flex items-start gap-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] leading-snug text-muted-foreground">
              <IconInfo className="mt-px size-3.5 shrink-0" />
              The deposit was worked out on the total after the promo. The promo stays on this booking even if the code changes later.
            </p>
          )}
        </section>

        <LinkBlock b={b} actions={actions} locked={locked} />
        {(b.payments?.length ?? 0) > 0 && <PaymentsList payments={b.payments!} />}
        {b.billing && <DocumentsBlock b={b} onChanged={onChanged} say={actions.say} />}

        <section className={SECTION}>
          <SectionTitle>Driver or car</SectionTitle>
          {b.assignedTo ? (
            <div className="flex items-center gap-3 rounded-(--radius) border px-3 py-2.5">
              <FleetAvatar fleet={b.assignedTo} size={36} />
              <span className="flex min-w-0 flex-1 flex-col leading-snug">
                <b className="text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-semibold">{b.assignedTo.name}</b>
                <small className="truncate text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
                  {fleetKind(b.assignedTo.fleetType)}
                  {b.vehicleClass && ` · ${b.vehicleClass.name}`}
                </small>
                {b.assignedAt && (
                  <small className="flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-emerald-700 dark:text-emerald-400 [&_svg]:size-3">
                    <IconWhatsapp />
                    Assigned · {stamp(b.assignedAt)}
                  </small>
                )}
              </span>
              {!locked && !ended && (
                <Button variant="ghost" size="sm" onClick={() => actions.assign(b)}>
                  Reassign
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-(--radius) border border-dashed px-3 py-2.5">
              <span aria-hidden className="inline-grid size-9 shrink-0 place-items-center rounded-full border border-dashed text-muted-foreground [&_svg]:size-4">
                <IconDriving />
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-snug">
                <b className="text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-semibold">Not assigned</b>
                <small className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">Assign a driver or a car. They get the booking on WhatsApp.</small>
              </span>
              {!locked && !ended && (
                <Button variant="outline" size="sm" onClick={() => actions.assign(b)}>
                  Assign
                </Button>
              )}
            </div>
          )}
        </section>

        <section className={SECTION}>
          <SectionTitle>Source</SectionTitle>
          <Row k="Channel" icon={<IconChannel />}>
            {b.channel?.name ?? "—"}
          </Row>
          <Row k="Brand" icon={<IconBrand />}>
            {b.brand ? (
              // Owner: the brand's logo (as in the Bookings brand filter; no logo = the globe).
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <BrandLogo brand={b.brand} size={18} />
                <span className="truncate">{b.brand.name}</span>
              </span>
            ) : (
              "—"
            )}
          </Row>
          {b.source === "MANUAL" && (
            <Row k="Added by" icon={<IconAddedBy />}>
              {b.createdBy?.name ?? "The office"} · manual booking
            </Row>
          )}
          {b.cancel && (
            <Row k="Cancelled" icon={<IconCancel />}>
              {cancelReasonLabel(b.cancel.reason)}
              {b.cancel.note && <span className="text-muted-foreground"> · “{b.cancel.note}”</span>}
            </Row>
          )}
        </section>

        {/* Batch 16: the customer's own note from the booking form (read only), apart from the team's note. */}
        {customerNote && (
          <section className={SECTION}>
            <SectionTitle note="· from the booking form">Customer note</SectionTitle>
            <p className="rounded-(--radius) border bg-muted/40 px-3 py-2.5 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{customerNote}</p>
          </section>
        )}

        <section className={SECTION}>
          <SectionTitle>Internal note</SectionTitle>
          <NoteBox key={b.id} b={b} locked={locked} onSaved={onChanged} say={actions.say} />
        </section>

        <section className={SECTION}>
          <SectionTitle>History</SectionTitle>
          <ol className="relative before:absolute before:top-2 before:bottom-2 before:left-[calc(var(--aw-px)*10.5)] before:w-px before:bg-border">
            {b.history.map((h, i) => (
              <HistoryItem key={i} h={h} />
            ))}
          </ol>
        </section>
      </div>

      {/* Phone: the next step at the bottom */}
      {page && !locked && !ended && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          {!b.transfer && (
            <Link href={editUrl(b)} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 flex-1")}>
              <IconEdit />
              Edit
            </Link>
          )}
          {next ?? (
            <Button size="lg" className="h-11 flex-1" onClick={() => actions.assign(b)}>
              <IconDriving />
              {b.assignedTo ? "Reassign" : "Assign"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Batch 23: the booking's Receipt (made by itself) and Invoice (the owner's "Create invoice"), with View and
 * Download. A cancelled booking keeps its documents.
 */
function DocumentsBlock({ b, onChanged, say }: { b: Booking; onChanged: (b: Booking) => void; say: (t: string) => void }) {
  const canCreate = useCanInvoice();
  const [making, setMaking] = useState(false);
  const docs = b.billing!;
  const line = "flex min-h-[calc(var(--aw-px)*44)] items-center gap-3 rounded-(--radius) border px-3 py-1.5";
  const badge = "inline-grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-4";
  const label = "w-[calc(var(--aw-px)*64)] shrink-0 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground";
  return (
    <section className={SECTION}>
      <SectionTitle note={b.status === "CANCELLED" ? "· booking cancelled, they stay" : undefined}>Documents</SectionTitle>
      <div className="space-y-2">
        <div className={line}>
          <span aria-hidden className={badge}>
            <IconReceipt />
          </span>
          <span className={label}>Receipt</span>
          {docs.receipt ? <DocLinks doc={docs.receipt} kind="Receipt" className="flex-1" /> : <span className="flex-1 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">Not made yet</span>}
        </div>
        <div className={cn(line, !docs.invoice && "border-dashed")}>
          <span aria-hidden className={badge}>
            <IconInvoice />
          </span>
          <span className={label}>Invoice</span>
          {docs.invoice ? (
            <DocLinks doc={docs.invoice} kind="Invoice" className="flex-1" />
          ) : (
            <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <span className="truncate text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] text-muted-foreground">No invoice yet</span>
              {canCreate && b.status !== "CANCELLED" && (
                <Button variant="outline" size="sm" onClick={() => setMaking(true)}>
                  <IconInvoiceAdd />
                  Create invoice
                </Button>
              )}
            </span>
          )}
        </div>
      </div>
      <CreateInvoiceDialog
        booking={making ? { id: b.id, reference: b.reference } : null}
        onClose={() => setMaking(false)}
        onDone={(doc, text) => {
          setMaking(false);
          say(text);
          if (doc) onChanged({ ...b, billing: { ...docs, invoice: doc } });
          else void bookingsApi.get(b.id).then(onChanged, () => undefined);
        }}
      />
    </section>
  );
}

/**
 * Batch 11 §7: the open payment link (amount, expires in…, Copy, Cancel link), or a "Payment link…" button
 * when something is left to pay. Staff with Bookings › Edit only.
 */
function LinkBlock({ b, actions, locked }: { b: Booking; actions: BookingActions; locked: boolean }) {
  const may = useCan("bookings.edit");
  if (!may || locked || !canPayByLink(b)) return null;
  const link = openLink(b);
  const small = "text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))]";
  return (
    <section className={SECTION}>
      <SectionTitle>Payment link</SectionTitle>
      {link ? (
        <div className="mt-1 flex items-center gap-3 rounded-(--radius) border border-violet-500/30 bg-violet-500/5 px-3 py-2.5 max-md:flex-wrap">
          <span aria-hidden className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-violet-500/12 text-violet-700 dark:text-violet-300 [&_svg]:size-4">
            <IconCard />
          </span>
          <span className="flex min-w-0 flex-1 flex-col leading-snug">
            <b className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold tabular-nums">{eur(link.amount)} · open</b>
            <small className={cn(small, "truncate text-muted-foreground")} title={expiresAt(link.expiresAt)}>
              Expires {expiresIn(link.expiresAt)} · {expiresAt(link.expiresAt)}
            </small>
          </span>
          <span className="flex shrink-0 gap-1.5 max-md:w-full max-md:[&>*]:flex-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void navigator.clipboard.writeText(link.url).then(
                  () => actions.say("Payment link copied."),
                  () => actions.say("Could not copy. Try again.")
                )
              }
            >
              <IconCopy />
              Copy
            </Button>
            <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => void actions.cancelPaymentLink(b)}>
              Cancel link
            </Button>
          </span>
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-3 rounded-(--radius) border border-dashed px-3 py-2.5 max-md:flex-col max-md:items-stretch">
          <span className={cn(small, "text-muted-foreground")}>Booked by phone or WhatsApp? Send the client a link to pay online.</span>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => actions.paymentLink(b)}>
            <IconCard />
            Payment link…
          </Button>
        </div>
      )}
    </section>
  );
}

/** € to the cent (the subtotal before a promo). */
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const STATUS_WORD: Record<BookingStatus, string> = { NEW: "New", AWAITING_PAYMENT: "Awaiting payment", CONFIRMED: "Confirmed", ASSIGNED: "Assigned", DONE: "Done", CANCELLED: "Cancelled" };

/**
 * Batch 11: the payments and refunds, newest first: online ones (Stripe, with a link to it there) and,
 * batch 16b, the ones staff set by hand. Each shows how it was paid: "Card · Visa •••• 4242", "Cash"…
 */
function PaymentsList({ payments }: { payments: NonNullable<Booking["payments"]> }) {
  const anyOnline = payments.some((p) => p.provider !== "manual");
  return (
    <section className={SECTION}>
      <SectionTitle>Payments</SectionTitle>
      <ul className="mt-1 flex flex-col divide-y rounded-(--radius) border">
        {payments.map((p) => {
          const refund = p.kind === "refund";
          const manual = p.provider === "manual";
          const how = methodText(p);
          return (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="relative shrink-0" title={how}>
                <span aria-hidden className={cn("inline-grid size-8 place-items-center rounded-full", refund ? "bg-muted text-muted-foreground" : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400")}>
                  <PayMethodLogo method={(p.method ?? "CARD") as PayMethod} size={16} />
                </span>
                {refund && (
                  <span aria-hidden className="absolute -right-1 -bottom-1 inline-grid size-4 place-items-center rounded-full border bg-background text-muted-foreground [&_svg]:size-2.5">
                    <IconRefund />
                  </span>
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-snug">
                <b className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">
                  {refund ? "Refund" : manual ? "Paid" : "Paid online"}
                  <span className="font-normal text-muted-foreground"> · {how}</span>
                </b>
                <small className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground">
                  {manual ? `Set by hand · ${stamp(p.createdAt)}${p.recordedBy ? ` · recorded by ${p.recordedBy.name}` : ""}` : `Stripe · ${stamp(p.createdAt)}`}
                </small>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5">
                <b className={cn("text-[length:calc(calc(var(--aw-px)*13.5)*var(--aw-text-scale))] font-semibold tabular-nums", refund && "text-muted-foreground")}>{refund ? `− ${eur(p.amount)}` : eur(p.amount)}</b>
                {p.dashboardUrl && (
                  <a href={p.dashboardUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline max-md:min-h-11">
                    Open in Stripe
                    <svg aria-hidden viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                    </svg>
                  </a>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {anyOnline && <p className="mt-2 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">Online refunds are made in Stripe. They show here when Stripe tells us.</p>}
    </section>
  );
}

function PriceRow({ a, b, c, strong }: { a: ReactNode; b?: ReactNode; c: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)_auto_calc(var(--aw-px)*72)] items-center gap-3 border-b px-3 py-2 last:border-b-0", strong && "bg-muted/50")}>
      <span className="min-w-0 truncate">{a}</span>
      <span className="text-right tabular-nums">{b}</span>
      <b className={cn("text-right font-semibold tabular-nums", strong && "text-[length:calc(calc(var(--aw-px)*14)*var(--aw-text-scale))]")}>{c}</b>
    </div>
  );
}

function CopyRef({ b, say }: { b: Booking; say: (t: string) => void }) {
  return (
    <TableTip label="Copy the reference">
      <button
        type="button"
        aria-label="Copy the reference"
        onClick={() =>
          void navigator.clipboard.writeText(b.reference).then(
            () => say(`${b.reference} copied.`),
            () => say("Could not copy. Try again.")
          )
        }
        className="inline-grid size-7 place-items-center rounded-[calc(var(--radius-control)*0.8)] text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-9 [&_svg]:size-3.5"
      >
        <IconCopy />
      </button>
    </TableTip>
  );
}

/** Same size as the real panel: bones per section (design 17). */
/** `transfer`: a transfer booking (known from its list row): the trip section has the road map's exact box. */
export function DetailsSkeleton({ page, transfer }: { page?: boolean; transfer?: boolean }) {
  return (
    <div aria-busy className={cn("flex flex-col", !page && "h-full")}>
      <div className={cn("space-y-2.5", page ? "pb-3" : "border-b px-5 pt-4 pb-3")}>
        <Bone w={130} h={20} />
        <span className="flex gap-2">
          <Bone w={70} h={22} r={6} />
          <Bone w={84} h={22} r={6} />
        </span>
        <Bone w={230} h={9} />
        <span className="flex gap-2 pt-1">
          <Bone w={92} h={32} r={8} />
          <Bone w={84} h={32} r={8} />
          <Bone w={64} h={32} r={8} />
        </span>
      </div>
      <div className={cn(!page && "px-5")}>
        {[4, 3, 5].map((n, i) => (
          <section key={i} className={SECTION}>
            <Bone w={70} h={10} />
            {Array.from({ length: n }, (_, k) => (
              <div key={k} className={cn(ROW, "py-[calc(var(--aw-px)*10)]")}>
                <Bone w={80} h={9} />
                <Bone w={150 - k * 16} h={10} />
              </div>
            ))}
            {/* The road map (156 high) and its line under Pickup and Drop-off. */}
            {transfer && i === 0 && (
              <div className={ROAD_GRID}>
                <span aria-hidden className="max-md:hidden" />
                <span className="flex min-w-0 flex-col gap-2">
                  <span className={cn(ROAD_MAP_H, "block animate-pulse rounded-[calc(var(--radius)*1.1)] bg-muted motion-reduce:animate-none")} />
                  <span className="flex h-[calc(var(--aw-px)*18)] items-center justify-between gap-3">
                    <Bone w={150} h={10} />
                    <Bone w={110} h={10} />
                  </span>
                </span>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
