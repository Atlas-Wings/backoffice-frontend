"use client";

import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { SIDE_SHEET_WIDTH } from "@/components/app/side-sheet";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { applyChange, changeText, dayTimes, productTimes, dayStatus, isCustom, type CalendarDay } from "@/lib/product-calendar";
import { euro, type Product } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconCalendar, IconCopy, IconCross, IconEye, IconLock, IconMoneyChange, IconPeople, IconRotateLeft, IconTicket, IconTickSquare, IconUnlock } from "../icons";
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

const H4 = "mt-1 text-[11.5px] font-semibold tracking-[0.04em] text-muted-foreground uppercase";

/** Click a day: a side sheet (40%, at least 480px); a bottom sheet on phone. */
export function DayPanel({ day, product, today, onClose, actions }: { day: CalendarDay | null; product: Product | null; today: string; onClose: () => void; actions: DayActions }) {
  const phone = useIsMobile();
  const open = !!day;
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        showCloseButton={false}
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
      <div className="flex shrink-0 items-start gap-3 px-6 pt-5 pb-3 max-md:px-4">
        <IconCalendar className="mt-0.5 size-7 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <SheetTitle className="text-[17px] leading-snug font-semibold">{longDay(d.date)}</SheetTitle>
          <SheetDescription className="mt-0.5 truncate text-[12.5px]">{product?.name ?? "…"}</SheetDescription>
        </div>
        {!phone && (
          <Tip label="Close">
            <SheetClose render={<Button variant="ghost" size="icon-sm" aria-label="Close" className="-mt-1 -mr-1 text-muted-foreground" />}>
              <IconCross className="size-[18px]" />
            </SheetClose>
          </Tip>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 pb-6 max-md:px-4">
        <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]", `ks-${st}`)}>
          {st === "full" && <span className="rounded-full bg-destructive px-2 py-px text-[11px] font-semibold text-white">Full</span>}
          {!d.active && <InactiveTag />}
          <span className="tabular-nums">
            <b className="font-semibold">{d.seatsTaken}</b> of {d.seatsLimit} seats
          </span>
          <span className="text-muted-foreground tabular-nums">· {bookingsText(d.bookings)}</span>
          {d.price != null && <span className="text-muted-foreground tabular-nums">· from {euro(d.price)}</span>}
        </div>
        <span className={cn("awc-bar h-1.5", st === "full" && "full", st === "warn" && "warn")} aria-hidden>
          <i style={{ width: `${Math.min(100, d.seatsLimit ? (d.seatsTaken / d.seatsLimit) * 100 : 0)}%` }} />
        </span>

        {changes.length > 0 && (
          <div className="flex flex-col rounded-[var(--radius)] border border-primary/35 bg-primary/[0.04] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2 pb-1.5 text-[13px]">
              <Ring />
              <b className="font-semibold">Custom for this day</b>
              {!past && (
                <Button variant="ghost" size="sm" className="ml-auto h-7 gap-1.5 text-[12.5px]" onClick={() => actions.reset(one)}>
                  <IconRotateLeft className="size-3.5" />
                  Reset to the product settings
                </Button>
              )}
            </div>
            {changes.map(([icon, k, v, was]) => (
              <div key={k} className="grid grid-cols-[20px_110px_auto_minmax(0,1fr)] items-center gap-2 border-t border-dashed py-1.5 text-[13px] max-md:grid-cols-[20px_minmax(0,1fr)_auto]">
                <span className="text-muted-foreground [&_svg]:size-[15px]">{icon}</span>
                <span>{k}</span>
                <b className="font-semibold tabular-nums">{v}</b>
                <span className="text-right text-[12px] text-muted-foreground tabular-nums max-md:col-span-2 max-md:col-start-2 max-md:text-left">{was}</span>
              </div>
            ))}
          </div>
        )}

        <h4 className={H4}>Prices this day</h4>
        <div className="overflow-hidden rounded-[var(--radius)] border text-[13px]">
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
                      {now !== p.price && <s className="ml-1 text-[12px] text-muted-foreground">{euro(p.price)}</s>}
                    </span>
                  );
                })}
            </div>
          ))}
          {!product && <p className="px-3.5 py-2.5 text-muted-foreground">…</p>}
        </div>

        <h4 className={H4}>Start times</h4>
        <div className="overflow-hidden rounded-[var(--radius)] border text-[13px]">
          {dayTimes(d, times).map((s) => (
            <div key={s.time} className={cn("grid grid-cols-[56px_minmax(0,1fr)_70px_80px] items-center gap-3 border-b px-3.5 py-2.5 last:border-b-0", `ks-${st}`)}>
              <b className="font-semibold tabular-nums">{s.time}</b>
              <Bar value={s.seats} max={d.seatsLimit} />
              <span className="text-[12px] tabular-nums">{seatsText(s.seats)}</span>
              <span className="text-[12px] text-muted-foreground tabular-nums">{bookingsText(s.bookings)}</span>
            </div>
          ))}
          {!times.length && <p className="px-3.5 py-2.5 text-muted-foreground">No start times.</p>}
        </div>

        <h4 className={H4}>Bookings</h4>
        <div className="flex flex-col items-center gap-1.5 rounded-[var(--radius)] border border-dashed px-6 py-7 text-center">
          <IconTicket className="size-[30px] text-muted-foreground" />
          <b className="text-[13px] font-semibold">Bookings come with Module 4</b>
          <p className="max-w-sm text-[12.5px] text-muted-foreground">This list will show each booking of the day: time, name, people, option and status.</p>
        </div>
      </div>
      <div className={cn("flex shrink-0 flex-wrap gap-2 border-t px-6 py-3.5 max-md:px-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))] max-md:[&_button]:h-11 max-md:[&_button]:flex-1")}>
        {past ? (
          <p className="text-[12.5px] text-muted-foreground">Past days can&apos;t change.</p>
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
  const sub = many ? "" : `${day.seatsTaken}/${day.seatsLimit} seats`;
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
        <SheetContent side="bottom" showCloseButton={false} className="awc gap-0 rounded-t-[calc(var(--radius)*1.8)] p-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" />
          <div className="flex items-baseline justify-between gap-3 px-4 pt-3 pb-2">
            <SheetTitle className="text-[15px] font-semibold">{title}</SheetTitle>
            <SheetDescription className="text-[12px] tabular-nums">{sub}</SheetDescription>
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
                  className="flex min-h-12 items-center gap-3 rounded-md px-3 text-left text-[14px] outline-none focus-visible:bg-muted disabled:opacity-45 [&_svg]:size-[18px] [&_svg]:text-muted-foreground"
                >
                  {it.icon}
                  <span className="flex-1">{it.text}</span>
                  {it.hint && <small className="text-[11px] text-muted-foreground">{it.hint}</small>}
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
          <Menu.Popup className="awc w-[300px] origin-(--transform-origin) overflow-hidden rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
            <div className="flex items-baseline justify-between gap-3 border-b px-2 pt-1.5 pb-2 text-[12.5px]">
              <b className="font-semibold">{title}</b>
              <span className="text-muted-foreground tabular-nums">{sub}</span>
            </div>
            {items.map((it, i) =>
              it ? (
                <DropdownMenuItem key={it.text} disabled={it.off} onClick={it.on} className="gap-2.5 py-1.5 text-[13px] [&_svg]:size-[15px] [&_svg]:text-muted-foreground">
                  {it.icon}
                  <span className="flex-1">{it.text}</span>
                  {it.hint && <small className="rounded border px-1 text-[10px] text-muted-foreground">{it.hint}</small>}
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
