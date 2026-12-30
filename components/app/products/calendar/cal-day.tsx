"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { SIDE_SHEET_WIDTH } from "@/components/app/side-sheet";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Bone } from "@/components/app/data-table/parts";
import { LINE, StatusDot } from "@/components/app/calendar/gc-kit";
import { BOOKING_STATUSES, timeShort, timeSortKey, timeText } from "@/lib/bookings";
import { calApi, calError, type CalBooking } from "@/lib/calendar";
import { useIsMobile } from "@/hooks/use-mobile";
import { applyChange, changeText, dayTimes, limitText, productTimes, dayStatus, isCustom, type CalendarDay } from "@/lib/product-calendar";
import { euro, type Product } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconCalendar, IconCopy, IconEye, IconLock, IconMoneyChange, IconPeople, IconRotateLeft, IconTickSquare, IconUnlock } from "../icons";
import type { Anchor } from "./cal-input";
import { Bar, InactiveTag, Ring, bookingsText, longDay, seatsText } from "./cal-kit";
import { daysText } from "./cal-actions";

export type DayActions = {
  price: (dates: string[]) => void;
  active: (dates: string[], on: boolean) => void;
  seats: (dates: string[]) => void;
  reset: (dates: string[]) => void;
};

// ---------------- day panel ----------------

const H4 = "mt-1 text-[calc(var(--aw-px)*11.5)] font-semibold tracking-[0.04em] text-muted-foreground uppercase";

/** Click a day: a side sheet (40%, at least 480px); a bottom sheet on phone. */
export function DayPanel({ day, product, today, onClose, actions }: { day: CalendarDay | null; product: Product | null; today: string; onClose: () => void; actions: DayActions }) {
  const phone = useIsMobile();
  const open = !!day;
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        className={cn("awc gap-0 p-0 motion-reduce:transition-none", phone ? "max-h-[92svh] rounded-t-[calc(var(--radius)*1.8)]" : SIDE_SHEET_WIDTH)}
      >
        {phone && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />}
        {day && <PanelBody d={day} product={product} today={today} phone={phone} actions={actions} />}
      </SheetContent>
    </Sheet>
  );
}

function PanelBody({ d, product, today, phone, actions }: { d: CalendarDay; product: Product | null; today: string; phone: boolean; actions: DayActions }) {
  const st = dayStatus(d, today);
  const past = d.date < today;
  const o = d.override;
  const seatsPerDay = product?.capacity.seatsPerDay ?? null;
  const changes: [ReactNode, string, string, string][] = [];
  if (o?.priceChange) changes.push([<IconMoneyChange key="i" />, `Price ${changeText(o.priceChange)}`, `from ${euro(d.price)}`, `product: from ${euro(d.basePrice)}`]);
  if (o?.seatsLimit != null) changes.push([<IconPeople key="i" />, "Seats limit", String(o.seatsLimit), seatsPerDay != null ? `product: ${seatsPerDay}` : ""]);
  if (o?.active === false) changes.push([<IconLock key="i" />, "Status", "Inactive", "product: active"]);
  const enabled = new Set((product?.peopleTypes ?? []).filter((p) => p.enabled).map((p) => p.code));
  const label = (code: string) => product?.peopleTypes.find((p) => p.code === code)?.label ?? code;
  const one = [d.date];
  const times = product ? productTimes(product) : [];

  return (
    <>
      {/* The shared X sits top right (design/dialogs.md): room for it with pr-12. */}
      <div className="flex shrink-0 items-start gap-3 pt-5 pr-12 pb-3 pl-6 max-md:pl-4">
        <IconCalendar className="mt-0.5 size-7 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <SheetTitle className="text-[calc(var(--aw-px)*17)] leading-snug font-semibold">{longDay(d.date)}</SheetTitle>
          <SheetDescription className="mt-0.5 truncate text-[calc(var(--aw-px)*12.5)]">{product?.name ?? "…"}</SheetDescription>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 pb-6 max-md:px-4">
        <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-[calc(var(--aw-px)*13)]", `ks-${st}`)}>
          {st === "full" && <span className="rounded-full bg-destructive px-2 py-px text-[calc(var(--aw-px)*11)] font-semibold text-white">Full</span>}
          {!d.active && <InactiveTag />}
          <span className="tabular-nums">
            <b className="font-semibold">{d.seatsTaken}</b> {d.seatsLimit == null ? "seats taken · Unlimited" : `of ${d.seatsLimit} seats`}
          </span>
          <span className="text-muted-foreground tabular-nums">· {bookingsText(d.bookings)}</span>
          {d.price != null && <span className="text-muted-foreground tabular-nums">· from {euro(d.price)}</span>}
        </div>
        <span className={cn("awc-bar h-1.5", st === "full" && "full", st === "warn" && "warn")} aria-hidden>
          <i style={{ width: `${Math.min(100, d.seatsLimit ? (d.seatsTaken / d.seatsLimit) * 100 : 0)}%` }} />
        </span>

        {changes.length > 0 && (
          <div className="flex flex-col rounded-[var(--radius)] border border-primary/35 bg-primary/[0.04] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2 pb-1.5 text-[calc(var(--aw-px)*13)]">
              <Ring />
              <b className="font-semibold">Custom for this day</b>
              {!past && (
                <Button variant="ghost" size="sm" className="ml-auto h-7 gap-1.5 text-[calc(var(--aw-px)*12.5)]" onClick={() => actions.reset(one)}>
                  <IconRotateLeft className="size-3.5" />
                  Reset to the product settings
                </Button>
              )}
            </div>
            {changes.map(([icon, k, v, was]) => (
              <div key={k} className="grid grid-cols-[calc(var(--aw-px)*20)_calc(var(--aw-px)*110)_auto_minmax(0,1fr)] items-center gap-2 border-t border-dashed py-1.5 text-[calc(var(--aw-px)*13)] max-md:grid-cols-[calc(var(--aw-px)*20)_minmax(0,1fr)_auto]">
                <span className="text-muted-foreground [&_svg]:size-[calc(var(--aw-px)*15)]">{icon}</span>
                <span>{k}</span>
                <b className="font-semibold tabular-nums">{v}</b>
                <span className="text-right text-[calc(var(--aw-px)*12)] text-muted-foreground tabular-nums max-md:col-span-2 max-md:col-start-2 max-md:text-left">{was}</span>
              </div>
            ))}
          </div>
        )}

        <h4 className={H4}>Prices this day</h4>
        <div className="overflow-hidden rounded-[var(--radius)] border text-[calc(var(--aw-px)*13)]">
          {(product?.options ?? []).map((op) => (
            <div key={op.id ?? op.name} className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b px-3.5 py-2.5 last:border-b-0">
              <span className="min-w-0 flex-1 truncate" title={op.name}>
                {op.name}
              </span>
              {op.prices
                .filter((p) => (!enabled.size || enabled.has(p.peopleType)) && p.price > 0)
                .map((p) => {
                  const now = applyChange(p.price, o?.priceChange);
                  return (
                    <span key={p.peopleType} className="tabular-nums">
                      {label(p.peopleType)} <b className="font-semibold">{euro(now)}</b>
                      {now !== p.price && <s className="ml-1 text-[calc(var(--aw-px)*12)] text-muted-foreground">{euro(p.price)}</s>}
                    </span>
                  );
                })}
            </div>
          ))}
          {!product && <p className="px-3.5 py-2.5 text-muted-foreground">…</p>}
        </div>

        <h4 className={H4}>Start times</h4>
        <div className="overflow-hidden rounded-[var(--radius)] border text-[calc(var(--aw-px)*13)]">
          {dayTimes(d, times).map((s) => (
            <div key={s.time} className={cn("grid grid-cols-[calc(var(--aw-px)*56)_minmax(0,1fr)_calc(var(--aw-px)*70)_calc(var(--aw-px)*80)] items-center gap-3 border-b px-3.5 py-2.5 last:border-b-0", `ks-${st}`)}>
              <b className="font-semibold tabular-nums">{s.time}</b>
              <Bar value={s.seats} max={d.seatsLimit} />
              <span className="text-[calc(var(--aw-px)*12)] tabular-nums">{seatsText(s.seats)}</span>
              <span className="text-[calc(var(--aw-px)*12)] text-muted-foreground tabular-nums">{bookingsText(s.bookings)}</span>
            </div>
          ))}
          {!times.length && <p className="px-3.5 py-2.5 text-muted-foreground">No start times.</p>}
        </div>

        <h4 className={H4}>Bookings</h4>
        {product?.id ? <DayBookings key={d.date} date={d.date} productId={product.id} phone={phone} /> : <Bone w="100%" h={48} r={8} />}
      </div>
      <div className={cn("flex shrink-0 flex-wrap gap-2 border-t px-6 py-3.5 max-md:px-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))] max-md:[&_button]:h-11 max-md:[&_button]:flex-1")}>
        {past ? (
          <p className="text-[calc(var(--aw-px)*12.5)] text-muted-foreground">Past days can&apos;t change.</p>
        ) : (
          <>
            <Button variant="outline" onClick={() => actions.price(one)}>
              <IconMoneyChange />
              Change price
            </Button>
            <Button variant="outline" onClick={() => actions.active(one, !d.active)}>
              {d.active ? <IconLock /> : <IconUnlock />}
              {d.active ? "Make inactive" : "Make active"}
            </Button>
            <Button variant="outline" onClick={() => actions.seats(one)}>
              <IconPeople />
              Change seats limit
            </Button>
          </>
        )}
      </div>
    </>
  );
}

// ---------------- day menu (right-click · ⋯ · long-press) ----------------

export type MenuState = { date: string; at: Anchor; dates: string[] } | null;

export function DayMenu({
  menu,
  onClose,
  day,
  today,
  allDays,
  onOpen,
  onSelectMore,
  onCopy,
  actions,
}: {
  menu: MenuState;
  onClose: () => void;
  day: CalendarDay | null;
  today: string;
  allDays: CalendarDay[];
  onOpen: (date: string) => void;
  onSelectMore: (date: string) => void;
  onCopy: (date: string) => void;
  actions: DayActions;
}) {
  const phone = useIsMobile();
  if (!menu || !day) return null;
  const dates = menu.dates;
  const many = dates.length > 1;
  const past = dates.some((d) => d < today);
  const allOff = allDays.length > 0 && allDays.every((d) => !d.active);
  const anyCustom = allDays.some(isCustom);
  const title = many ? daysText(dates.length) : longDay(day.date).replace(/ \d{4}$/, "");
  const sub = many ? "" : `${day.seatsTaken}/${limitText(day.seatsLimit)} seats`;
  const run = (f: () => void) => () => {
    onClose();
    f();
  };
  type It = { icon: ReactNode; text: string; on?: () => void; off?: boolean; hint?: string } | null;
  const items: It[] = [
    { icon: <IconEye />, text: many ? "View bookings for these days" : "View bookings for this day", off: true, hint: "Module 4" },
    ...(many ? [] : [{ icon: <IconCalendar />, text: "Open the day panel", on: run(() => onOpen(day.date)) }]),
    null,
    { icon: <IconMoneyChange />, text: "Change price…", on: run(() => actions.price(dates)), off: past },
    allOff
      ? { icon: <IconUnlock />, text: many ? "Make these days active" : "Make this day active", on: run(() => actions.active(dates, true)), off: past }
      : { icon: <IconLock />, text: many ? "Make these days inactive" : "Make this day inactive", on: run(() => actions.active(dates, false)), off: past },
    { icon: <IconPeople />, text: "Change the seats limit…", on: run(() => actions.seats(dates)), off: past },
    { icon: <IconRotateLeft />, text: "Reset to the product settings", on: run(() => actions.reset(dates)), off: past || !anyCustom },
    null,
    ...(many ? [] : [{ icon: <IconTickSquare />, text: "Select more days", on: run(() => onSelectMore(day.date)), off: past, hint: phone ? undefined : "⇧ click" }]),
    { icon: <IconCopy />, text: many ? "Copy the dates" : "Copy the date", on: run(() => onCopy(day.date)) },
  ];

  if (phone)
    return (
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="bottom" className="awc gap-0 rounded-t-[calc(var(--radius)*1.8)] p-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className="flex items-baseline justify-between gap-3 pt-3 pr-12 pb-2 pl-4">
            <SheetTitle className="text-[calc(var(--aw-px)*15)] font-semibold">{title}</SheetTitle>
            <SheetDescription className="text-[calc(var(--aw-px)*12)] tabular-nums">{sub}</SheetDescription>
          </div>
          <div role="menu" className="flex flex-col px-2">
            {items.map((it, i) =>
              it ? (
                <button
                  key={it.text}
                  type="button"
                  role="menuitem"
                  disabled={it.off}
                  onClick={it.on}
                  className="flex min-h-12 items-center gap-3 rounded-md px-3 text-left text-[calc(var(--aw-px)*14)] outline-none focus-visible:bg-muted disabled:opacity-45 [&_svg]:size-[calc(var(--aw-px)*18)] [&_svg]:text-muted-foreground"
                >
                  {it.icon}
                  <span className="flex-1">{it.text}</span>
                  {it.hint && <small className="text-[calc(var(--aw-px)*11)] text-muted-foreground">{it.hint}</small>}
                </button>
              ) : (
                <hr key={`s${i}`} className="my-1 border-border" />
              )
            )}
          </div>
        </SheetContent>
      </Sheet>
    );

  const anchor = menu.at.el ?? { getBoundingClientRect: () => DOMRect.fromRect({ x: menu.at.x, y: menu.at.y, width: 0, height: 0 }) };
  return (
    <Menu.Root open onOpenChange={(o) => !o && onClose()}>
      <Menu.Portal>
        <Menu.Positioner anchor={anchor} side="bottom" align="start" sideOffset={4} className="isolate z-50 outline-none">
          <Menu.Popup className="aw-layer awc w-max min-w-[calc(var(--aw-px)*300)] max-w-[min(26rem,calc(100vw-1rem))] origin-(--transform-origin) overflow-hidden rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
            <div className="flex items-baseline justify-between gap-3 border-b px-2 pt-1.5 pb-2 text-[calc(var(--aw-px)*12.5)]">
              <b className="font-semibold">{title}</b>
              <span className="text-muted-foreground tabular-nums">{sub}</span>
            </div>
            {items.map((it, i) =>
              it ? (
                <DropdownMenuItem key={it.text} disabled={it.off} onClick={it.on} className="gap-2.5 py-1.5 text-[calc(var(--aw-px)*13)] [&_svg]:size-[calc(var(--aw-px)*15)] [&_svg]:text-muted-foreground">
                  {it.icon}
                  <span className="flex-1">{it.text}</span>
                  {it.hint && <small className="rounded border px-1 text-[calc(var(--aw-px)*10)] text-muted-foreground">{it.hint}</small>}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuSeparator key={`s${i}`} />
              )
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

// ---------------- the day's bookings (from the Calendar API) ----------------

/** Not cancelled: the bookings that take seats this day. */
const LIVE = BOOKING_STATUSES.filter((x) => x !== "CANCELLED");

/** This product's bookings on this day: time, customer, people, option, status. Click = open the booking. */
function DayBookings({ date, productId, phone }: { date: string; productId: string; phone: boolean }) {
  const [res, setRes] = useState<{ list: CalBooking[] | null; error: string | null }>({ list: null, error: null });
  useEffect(() => {
    let live = true;
    calApi.range({ from: date, to: date, productId, statuses: LIVE }).then(
      (r) => live && setRes({ list: [...(r.days[0]?.bookings ?? [])].sort((a, b) => timeSortKey(a).localeCompare(timeSortKey(b))), error: null }),
      (e) => live && setRes({ list: [], error: calError(e) })
    );
    return () => {
      live = false;
    };
  }, [date, productId]);
  const { list, error } = res;
  if (!list)
    return (
      <div className="flex flex-col gap-1.5" aria-busy="true" aria-label="Loading the bookings">
        {[0, 1].map((i) => (
          <Bone key={i} w="100%" h={52} r={8} />
        ))}
      </div>
    );
  if (error) return <p className="rounded-[var(--radius)] border px-3.5 py-3 text-[calc(var(--aw-px)*12.5)] text-destructive">{error}</p>;
  if (!list.length) return <p className="rounded-[var(--radius)] border px-3.5 py-3 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">No bookings this day.</p>;
  // A time slot booking shows its hours ("18:00–03:00 +1"): the time column is wider for the whole list, so the rows line up.
  const wide = list.some((b) => !b.startTime && b.scheduleMode === "open" && !!b.scheduleWindows?.length);
  return (
    <div className="overflow-hidden rounded-[var(--radius)] border text-[calc(var(--aw-px)*13)]">
      {list.map((b) => (
        <Link
          key={b.id}
          href={phone ? `/bookings/${b.id}` : `/bookings?open=${b.id}`}
          className={cn("grid grid-cols-[calc(var(--aw-px)*52)_minmax(0,1fr)_auto]", wide && "grid-cols-[calc(var(--aw-px)*100)_minmax(0,1fr)_auto]", "items-center gap-x-3 border-b border-l-4 px-3.5 py-2.5 outline-none last:border-b-0 hover:bg-muted/50 focus-visible:bg-muted/60", LINE[b.status])}
        >
          <b title={timeText(b)} className="truncate font-semibold tabular-nums">{timeShort(b)}</b>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{b.customerName}</span>
            <small className="truncate text-[calc(var(--aw-px)*12)] text-muted-foreground">
              {b.peopleCount} {b.peopleCount === 1 ? "person" : "people"}
              {b.optionName ? ` · ${b.optionName}` : ""}
            </small>
          </span>
          <StatusDot status={b.status} />
        </Link>
      ))}
    </div>
  );
}
