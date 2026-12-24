"use client";

// Shared parts of Module 4 · Bookings (design/bookings/v1): icons, the status and
// payment pills (icon + word, never colour alone), the reference, the fleet
// avatar, and the date / phone / WhatsApp helpers.

import type { ComponentType, ReactNode } from "react";
import * as Isx from "iconsax-react";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { Truncate } from "@/components/app/data-table/truncate";
import { initials } from "@/components/app/users/cells";
import type { Assignee, BookingStatus, PaymentStatus } from "@/lib/bookings";
import { addDays, todayKey } from "@/lib/config";
import { cn } from "@/lib/utils";
import { sp } from "@/lib/px";

// ---------------- icons (Iconsax Bulk in the text colour) ----------------
type IconsaxIcon = ComponentType<{ variant?: "Bulk" | "Bold" | "Linear"; color?: string; className?: string; "aria-hidden"?: boolean }>;
function make(Icon: unknown, variant: "Bulk" | "Linear" | "Bold" = "Bulk") {
  const C = Icon as IconsaxIcon;
  function BookingIcon({ className }: { className?: string }) {
    return <C variant={variant} color="currentColor" aria-hidden className={cn("size-4 shrink-0", className)} />;
  }
  return BookingIcon;
}
export const IconTicket = make(Isx.Ticket);
export const IconArchive = make(Isx.ArchiveBox);
/** Batch 21: unfinished bookings (a trip chosen on the form, not sent). Owner: the spam sign (Iconsax Warning2, the octagon). */
export const IconUnfinished = make(Isx.Warning2);
export const IconNew = make(Isx.Flash);
export const IconTick = make(Isx.TickCircle);
export const IconDriving = make(Isx.Driving);
export const IconCancel = make(Isx.CloseCircle);
export const IconUnpaid = make(Isx.Wallet2);
export const IconDeposit = make(Isx.WalletMinus);
export const IconPaid = make(Isx.WalletCheck);
export const IconWhatsapp = make(Isx.Whatsapp);
export const IconCall = make(Isx.Call);
export const IconCar = make(Isx.Car);
export const IconLock = make(Isx.Lock1);
export const IconPin = make(Isx.Location);

/** The client chose pickup "Decide later": a small amber badge (contact them on WhatsApp). */
export function PickupLaterBadge({ className }: { className?: string }) {
  return (
    <span
      title="The client will choose the pickup later. Contact them on WhatsApp."
      className={cn(
        "inline-flex h-[calc(var(--aw-px)*18)] shrink-0 items-center gap-1 rounded-[calc(var(--aw-px)*5)] bg-amber-500/15 px-1.5 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-medium whitespace-nowrap text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 [&_svg]:size-3",
        className
      )}
    >
      <IconPin />
      Pickup: decide later
    </span>
  );
}
export const IconPlane = make(Isx.Airplane);
export const IconPeopleB = make(Isx.People);
export const IconCalendarB = make(Isx.Calendar);
export const IconSeats = make(Isx.Chart);
export const IconPerson = make(Isx.Profile);
export const IconMail = make(Isx.Sms);
export const IconChannel = make(Isx.Hierarchy);
export const IconBrand = make(Isx.Global);
export const IconAddedBy = make(Isx.UserEdit);
export const IconRobot = make(Isx.Cpu);
export const IconCopy = make(Isx.Copy);
export const IconOpen = make(Isx.Eye);
export const IconEdit = make(Isx.Edit2);
export const IconLog = make(Isx.DocumentText);
export const IconShare = make(Isx.Send2);
export const IconCard = make(Isx.Card);
export const IconAwaiting = make(Isx.Timer1);
export const IconRefund = make(Isx.ReceiptMinus);
export const IconInfo = make(Isx.InfoCircle);
export const IconWarn = make(Isx.Danger);
export const IconAdd = make(Isx.Add, "Linear");
export const IconMinus = make(Isx.Minus, "Linear");
export const IconMore = make(Isx.More, "Linear");
export const IconBack = make(Isx.ArrowLeft2, "Linear");
export const IconPrevM = make(Isx.ArrowLeft2, "Linear");
export const IconNextM = make(Isx.ArrowRight2, "Linear");
export const IconCaret = make(Isx.ArrowDown2, "Bold");
export const IconMap = make(Isx.Map1);
export const IconClose = make(Isx.CloseCircle);

// ---------------- status + payment ----------------
export const STATUS: Record<BookingStatus, { label: string; icon: ComponentType<{ className?: string }>; pill: string; dot: string }> = {
  NEW: { label: "New", icon: IconNew, pill: "bg-amber-500/14 text-amber-800 dark:text-amber-300", dot: "bg-amber-500" },
  AWAITING_PAYMENT: { label: "Awaiting payment", icon: IconAwaiting, pill: "bg-violet-500/12 text-violet-700 dark:text-violet-300", dot: "bg-violet-500" },
  CONFIRMED: { label: "Confirmed", icon: IconTick, pill: "bg-blue-500/12 text-blue-700 dark:text-blue-300", dot: "bg-blue-500" },
  ASSIGNED: { label: "Assigned", icon: IconDriving, pill: "bg-muted text-foreground", dot: "bg-foreground" },
  DONE: { label: "Done", icon: IconTick, pill: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", dot: "bg-emerald-600" },
  CANCELLED: { label: "Cancelled", icon: IconCancel, pill: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/70" },
};
export const PAYMENT: Record<PaymentStatus, { label: string; icon: ComponentType<{ className?: string }>; text: string }> = {
  UNPAID: { label: "Unpaid", icon: IconUnpaid, text: "text-muted-foreground" },
  DEPOSIT_PAID: { label: "Deposit paid", icon: IconDeposit, text: "text-amber-700 dark:text-amber-400" },
  PARTIALLY_PAID: { label: "Partly paid", icon: IconDeposit, text: "text-blue-700 dark:text-blue-300" },
  FULLY_PAID: { label: "Fully paid", icon: IconPaid, text: "text-emerald-700 dark:text-emerald-400" },
};

const PILL = "inline-flex h-[calc(var(--aw-px)*22)] items-center gap-1 rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] px-1.5 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium whitespace-nowrap [&_svg]:size-3";

export function StatusPill({ status, caret, className }: { status: BookingStatus; caret?: boolean; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn(PILL, "max-w-full min-w-0 [&>svg]:shrink-0", s.pill, className)}>
      <s.icon />
      {/* "Awaiting payment" may not fit a narrow column: cut with … and shown whole in a tooltip. */}
      <Truncate text={s.label} className="min-w-0" />
      {caret && <IconCaret className="size-2.5! opacity-70" />}
    </span>
  );
}

/** Under the status in the list; a bordered pill (with ▾) on the details panel. */
export function PayPill({ status, caret, bySystem, boxed, className }: { status: PaymentStatus; caret?: boolean; bySystem?: boolean; boxed?: boolean; className?: string }) {
  const p = PAYMENT[status];
  return (
    <span className={cn("inline-flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium whitespace-nowrap [&_svg]:size-3", p.text, boxed && cn(PILL, "border bg-background"), className)}>
      <p.icon />
      {p.label}
      {bySystem && <span className="font-normal text-muted-foreground">· by the system</span>}
      {caret && <IconCaret className="size-2.5! opacity-70" />}
    </span>
  );
}

export function RefText({ reference, big, className }: { reference: string; big?: boolean; className?: string }) {
  return <span className={cn("font-mono font-semibold tracking-[0.02em]", big ? "text-[length:calc(calc(var(--aw-px)*20)*var(--aw-text-scale))]" : "text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))]", className)}>{reference}</span>;
}

export function FleetAvatar({ fleet, size = 22 }: { fleet: Pick<Assignee, "name" | "fleetType">; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: sp(size), height: sp(size), fontSize: sp(Math.round(size * 0.36)) }}
      className="inline-grid shrink-0 place-items-center rounded-full border bg-muted font-semibold text-foreground/80"
    >
      {fleet.fleetType === "CAR" ? <IconCar className="size-[55%]" /> : initials(fleet.name)}
    </span>
  );
}

/** Avatar + name, or the amber "⚠ Not assigned". */
export function Assigned({ fleet, quiet }: { fleet: Assignee | null; quiet?: boolean }) {
  if (fleet)
    return (
      <span className="flex min-w-0 items-center gap-2">
        <FleetAvatar fleet={fleet} />
        <Truncate text={fleet.name} />
      </span>
    );
  if (quiet) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap text-amber-700 dark:text-amber-400">
      <IconWarn className="size-3.5" />
      Not assigned
    </span>
  );
}

// ---------------- dates, phones, WhatsApp ----------------
const ZONE = "Africa/Casablanca";
const utcDay = (k: string) => new Date(`${k}T12:00:00Z`);
const shortFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const recvFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: ZONE });
const clockFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONE });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });

/** "Sat 12 Dec" (a trip date, "YYYY-MM-DD"). */
export const tripDay = (k: string) => shortFmt.format(utcDay(k)).replace(",", "");
/** "Sat 12 Dec 2026". */
export const tripDayLong = (k: string) => longFmt.format(utcDay(k)).replace(",", "");
/** "Today · Mon 7 Dec", "Tomorrow · Tue 8 Dec", "Sat 12 Dec". */
export function tripGroup(k: string): string {
  const today = todayKey();
  if (k === today) return `Today · ${tripDay(k)}`;
  if (k === addDays(today, 1)) return `Tomorrow · ${tripDay(k)}`;
  if (k === addDays(today, -1)) return `Yesterday · ${tripDay(k)}`;
  return tripDay(k);
}
/** "2 min ago", "3 h ago", "Yesterday", "Sat 5 Dec". */
export function received(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  const min = Math.max(0, Math.round((now - t) / 60_000));
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const k = dayKeyFmt.format(new Date(iso));
  const today = todayKey();
  if (k === today) return `${Math.round(min / 60)} h ago`;
  if (k === addDays(today, -1)) return "Yesterday";
  return recvFmt.format(new Date(iso)).replace(",", "");
}
/** "Today 10:32", "Yesterday 18:42", "Tue 1 Dec 21:03". */
export function stamp(iso: string): string {
  const k = dayKeyFmt.format(new Date(iso));
  const today = todayKey();
  const d = k === today ? "Today" : k === addDays(today, -1) ? "Yesterday" : recvFmt.format(new Date(iso)).replace(",", "");
  return `${d} ${clockFmt.format(new Date(iso))}`;
}
/** "+33 6 12 48 90 31". */
export const phoneText = (e164: string) => parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
/** "Driver" / "Car". */
export const fleetKind = (t: Assignee["fleetType"]) => (t === "CAR" ? "Car" : "Driver");
/** WhatsApp is always a wa.me link (owner). */
export const waLink = (e164: string, text?: string) => `https://wa.me/${e164.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
export const telLink = (e164: string) => `tel:${e164.replace(/[^\d+]/g, "")}`;
export const mapLink = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place}, Marrakech`)}`;

/** Small grey uppercase section title (details panel). */
export function SectionTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <h3 className="mb-2.5 flex items-baseline gap-1.5 text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
      {children}
      {note && <span className="text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-normal tracking-normal normal-case">{note}</span>}
    </h3>
  );
}

/** The product photo (a tile when there is none). */
export function Thumb({ url, size = 36, className }: { url: string | null; size?: number; className?: string }) {
  return (
    <span style={{ width: sp(size), height: sp(size) }} className={cn("inline-block shrink-0 overflow-hidden rounded-[calc(var(--radius-control)*0.9)] border bg-muted", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- product photos from the server (any size) */}
      {url && <img src={url} alt="" className="size-full object-cover" />}
    </span>
  );
}
