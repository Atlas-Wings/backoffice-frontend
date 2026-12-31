"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CountryCode } from "libphonenumber-js/min";
import { BrandLogo } from "@/components/app/config/brand-logo";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { Bone } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { ProductCombobox } from "@/components/app/product-combobox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useCan } from "@/components/app/permissions";
import { useIsMobile } from "@/hooks/use-mobile";
import { ApiError, errorMessage } from "@/lib/api";
import { Truncate } from "@/components/app/data-table/truncate";
import { bookingsApi, eur, openHoursText, peopleOf, startText, peopleText, SAFETY_NAME, warningText, type SafetyKind, type AvailabilityDay, type Booking, type BookingInput, type BookingLists, type FormProduct, type FormOption, type FormProductRow, type Quote } from "@/lib/bookings";
import { SafetyIcon } from "./safety-icons";
import { todayKey } from "@/lib/config";
import { carFits, guideLabel, passengersText, guideLanguagesText, guideText, guideTypeLabel, weekdayOf, GUIDE_LANGUAGES, type GuideLanguage, type GuideType } from "@/lib/products";
import { cn } from "@/lib/utils";
import { IconAdd, IconAddedBy, IconBack, IconCalendarB, IconInfo, IconMinus, IconNextM, IconPin, IconPrevM, IconWarn, Thumb, tripDayLong } from "./parts";
import { PhoneInput, splitPhone, toE164 } from "./phone-input";
import { Textarea } from "@/components/app/textarea";
import { CREATED_FLASH, createdLine } from "./actions";

/**
 * Pick one guide (design/multiple-guides): "No guide" first when none is included; else the first included guide is
 * the default. Each row: name (or type), type · languages · extra, the price or "Included". The chosen guide with
 * several languages asks for one. `kept`: the booking's own guide when it is no longer offered (kept as booked).
 */
function GuidePicker({ d, set, option, kept, changed, error }: { d: Draft; set: (c: Partial<Draft>) => void; option: FormOption; kept: Booking["guide"] | null; changed: boolean; error?: string }) {
  const guides = (option.guides ?? []).filter((g) => g.id);
  if (!guides.length && !kept) return null;
  const incl = guides.find((g) => g.included);
  const startLang = (d.guideStart.split("|")[1] || null) as GuideLanguage | null;
  // Nothing picked: the server gives the first included guide (shown chosen), else no guide.
  const chosen = d.guideId ?? incl?.id ?? null;
  const row = (on: boolean) => cn("flex cursor-pointer items-start gap-3 rounded-(--radius) border px-3 py-2", on && "border-foreground/40");
  const meta = (g: { name?: string | null; type: GuideType | null; languages: GuideLanguage[]; otherLanguage?: string | null; extra?: string | null }) =>
    [g.name?.trim() ? guideTypeLabel(g.type) : null, guideLanguagesText(g), g.extra?.trim() || null].filter(Boolean).join(" · ");
  return (
    <Field label="Guide" changed={changed} error={error}>
      <div role="radiogroup" aria-label="Guide" className="space-y-2">
        {!incl && (
          <label className={row(chosen === null)}>
            <input type="radio" name="guide" checked={chosen === null} onChange={() => set({ guideId: null, guideLang: null })} className="mt-0.5 size-4 shrink-0 accent-primary" />
            <span className="flex min-w-0 flex-col leading-tight">
              <b className="text-sm font-semibold">No guide</b>
              <small className={HINT}>Explore on their own</small>
            </span>
          </label>
        )}
        {kept && (
          <label className={row(chosen === KEPT)}>
            <input type="radio" name="guide" checked={chosen === KEPT} onChange={() => set({ guideId: KEPT, guideLang: startLang })} className="mt-0.5 size-4 shrink-0 accent-primary" />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <b className="truncate text-sm font-semibold">{guideLabel(kept)}</b>
              <small className={cn(HINT, "truncate")}>{[meta(kept), "as booked (no longer offered)"].filter(Boolean).join(" · ")}</small>
            </span>
            <span className="shrink-0 text-sm tabular-nums">{kept.included ? "Included" : kept.price != null ? `+${eur(kept.price)}` : ""}</span>
          </label>
        )}
        {guides.map((g) => {
          const on = chosen === g.id;
          return (
            <div key={g.id} className={row(on)} onClick={() => !on && set({ guideId: g.id!, guideLang: g.languages.length === 1 ? g.languages[0] : null })}>
              <input type="radio" name="guide" aria-label={guideLabel(g)} checked={on} onChange={() => set({ guideId: g.id!, guideLang: g.languages.length === 1 ? g.languages[0] : null })} className="mt-0.5 size-4 shrink-0 accent-primary" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5 leading-tight">
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-sm font-semibold" title={guideLabel(g)}>
                    {guideLabel(g)}
                  </b>
                  <small className={cn(HINT, "truncate")} title={meta(g)}>
                    {meta(g)}
                  </small>
                </span>
                {on && g.languages.length > 1 && (
                  <span role="radiogroup" aria-label="Guide language" className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {g.languages.map((l) => {
                      const lOn = (d.guideId === g.id || (d.guideId === null && chosen === g.id) ? d.guideLang : null) === l;
                      return (
                        <button key={l} type="button" role="radio" aria-checked={lOn} onClick={() => set({ guideId: g.id!, guideLang: l })} className={cn("h-7 rounded-full border px-2.5 text-xs", lOn ? "border-foreground/50 bg-muted font-semibold" : "text-muted-foreground hover:text-foreground", error && !d.guideLang && "border-destructive")}>
                          {l === "other" ? g.otherLanguage || "Other" : (GUIDE_LANGUAGES.find((x) => x.value === l)?.label ?? l)}
                        </button>
                      );
                    })}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-sm tabular-nums">{g.included ? "Included" : `+${eur(g.price ?? 0)}`}</span>
            </div>
          );
        })}
      </div>
    </Field>
  );
}

/** The products map (client-only, Leaflet), for a drop-off point inside the option's rings (batch 13). */
const ZoneMap = dynamic(() => import("@/components/app/products/pickup-map"), { ssr: false, loading: () => <span aria-hidden className="block h-full w-full animate-pulse bg-muted motion-reduce:animate-none" /> });
const RING_COLOURS = ["#16a34a", "#2563eb", "#9333ea", "#ea580c", "#db2777"];
/** Km between two points (haversine), as the server measures from the zone's center. */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
/** The smallest ring holding the point (the server's pick), or null = outside every ring. */
function ringFor(z: NonNullable<FormOption["dropoffRadius"]>, p: { lat: number; lng: number }) {
  const d = kmBetween(z.center, p);
  return [...z.rings].sort((a, b) => a.radiusKm - b.radiusKm).find((r) => d <= r.radiusKm) ?? null;
}

// Contract limits (api-contract.md, BookingInput).
const NAME_MAX = 100;
const NOTE_MAX = 2000;
const PICKUP_MAX = 200;
const FLIGHT_MAX = 40;
const LABEL = "flex items-center gap-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium";
const HINT = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
const FIELD = "h-9 max-md:h-11";
// The quote is for the price and the seats. The real API still checks the customer
// there (price null for an empty one): until Backend fixes it, a neutral customer
// is sent, and customer problems are not shown (the save checks the real one).
const QUOTE_CUSTOMER = { fullName: "Price check", phone: "+212650123456", email: null };

type Draft = {
  productId: string;
  optionId: string;
  month: string;
  date: string;
  time: string;
  people: Record<string, number>;
  extras: Record<string, number>;
  /** Batch 19: Safety items chosen (kind → quantity). */
  safety: Partial<Record<SafetyKind, number>>;
  /** Batch 20: a price agreed by hand: on, the total and the deposit (text as typed; deposit "" = the normal rule). */
  custom: boolean;
  customTotal: string;
  customDeposit: string;
  /** The booking had one when the page opened (switching it off removes it). */
  hadCustom: boolean;
  /**
   * The booking's pickup address when its product has no address field (pickup by zones): sent back as it is,
   * so an edit never clears what the client gave on the form. A new product = null.
   */
  keepPickup: string | null;
  /**
   * The guide picked (design/multiple-guides): an id of the option's guides, KEPT (the booking's own copy of a
   * guide with no id, or one turned off since), or null (no guide). An older server: the one guide, by id-less KEPT.
   */
  guideId: string | null;
  /** Its ONE language (null = not picked; a guide with one language needs none). */
  guideLang: GuideLanguage | null;
  /** "id|lang" at the start: unchanged on an edit = left out, so the stored copy stays (two languages too). */
  guideStart: string;
  pickup: string;
  /** Batch 13: the drop-off point when the option's drop-off is by radius (null = not set). */
  dropoff: { lat: number; lng: number; address: string } | null;
  flight: string;
  name: string;
  country: CountryCode;
  phone: string;
  email: string;
  channelId: string;
  brandId: string;
  status: "NEW" | "CONFIRMED";
  note: string;
  /** batch-6 §2: the vehicle picked ("By vehicle" options). */
  vehicleClassId: string;
  /** The booking's own car (edit): kept even under its min passengers when staff lower the people (a warning only). */
  keepVehicle: string;
};

const monthOf = (k: string) => k.slice(0, 7);
function addMonth(m: string, n: number) {
  const [y, mm] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mm - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
const monthName = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T12:00:00Z`));
const shortDay = (k: string) => tripDayLong(k).replace(/ \d{4}$/, "");

function fromBooking(b: Booking): Draft {
  const { country, number } = splitPhone(b.customer.phone);
  return {
    productId: b.product.id,
    optionId: b.optionId,
    month: monthOf(b.tripDate),
    date: b.tripDate,
    time: b.startTime ?? "",
    people: Object.fromEntries(b.people.map((p) => [p.code, p.count])),
    extras: Object.fromEntries(b.price.extras.map((e) => [e.id, e.quantity])),
    safety: Object.fromEntries((b.price.safety ?? []).map((x) => [x.kind, x.quantity])),
    ...(() => {
      // Taken = included, or a price was added (an older booking keeps a copy of a guide it did not take).
      const taken = b.guide && (b.guide.included || b.price.guidePrice != null) ? b.guide : null;
      const guideId = taken ? (taken.id ?? KEPT) : null;
      const guideLang = taken?.languages.length === 1 ? taken.languages[0] : null;
      return { guideId, guideLang, guideStart: `${guideId}|${guideLang}` };
    })(),
    pickup: b.pickupAddress ?? "",
    dropoff: b.dropoffZone?.lat != null && b.dropoffZone.lng != null ? { lat: b.dropoffZone.lat, lng: b.dropoffZone.lng, address: b.dropoff?.address ?? b.dropoffZone.zone ?? "" } : null,
    flight: b.flight ?? "",
    name: b.customer.fullName,
    country,
    phone: number,
    email: b.customer.email ?? "",
    channelId: b.channel?.id ?? "",
    brandId: b.brand?.id ?? "",
    status: "CONFIRMED",
    note: b.internalNote ?? "",
    vehicleClassId: b.vehicleClass?.id ?? "",
    keepVehicle: b.vehicleClass?.id ?? "",
    custom: b.price.customTotal != null,
    customTotal: b.price.customTotal != null ? String(b.price.customTotal) : "",
    customDeposit: b.price.customDeposit != null ? String(b.price.customDeposit) : "",
    hadCustom: b.price.customTotal != null,
    keepPickup: b.pickupAddress ?? null,
  };
}
function blank(l: BookingLists): Draft {
  return {
    productId: "",
    optionId: "",
    month: monthOf(todayKey()),
    date: "",
    time: "",
    people: {},
    extras: {},
    safety: {},
    guideId: null,
    guideLang: null,
    guideStart: "null|null",
    pickup: "",
    dropoff: null,
    flight: "",
    name: "",
    country: "MA",
    phone: "",
    email: "",
    channelId: l.channels.find((c) => c.name === "Phone")?.id ?? "",
    brandId: l.brands[0]?.id ?? "",
    // A booking added by hand is Confirmed by default (owner).
    status: "CONFIRMED",
    note: "",
    vehicleClassId: "",
    keepVehicle: "",
    custom: false,
    customTotal: "",
    customDeposit: "",
    hadCustom: false,
    keepPickup: null,
  };
}
type CarRow = { vehicleClassId: string; maxPeople: number; minPeople?: number | null; price: number };
/** Does the car take this many people? Its max, and its min passengers when set (owner 2026-12-31). The booking's own
 *  car (`keep`) stays offered under its minimum (the server keeps it with a warning), never over its max. */
const takes = (v: CarRow, people: number, keep = "") => carFits(people, v.maxPeople, v.minPeople) || (v.vehicleClassId === keep && people <= v.maxPeople);
/** No car fits only because of the minimums: the smallest minimum of the cars that would hold the group (else null). */
function minNeeded(vehicles: CarRow[], people: number): number | null {
  const mins = vehicles.filter((v) => people <= v.maxPeople && v.minPeople != null && people < v.minPeople).map((v) => v.minPeople!);
  return mins.length ? Math.min(...mins) : null;
}
/** "By vehicle": the picked class if it still fits the people, else the cheapest that fits (null = none fits). */
export function vehicleFor(vehicles: CarRow[], people: number, picked: string, keep = ""): string | null {
  const fit = vehicles.filter((v) => takes(v, people, keep)).sort((a, b) => a.price - b.price);
  return fit.find((v) => v.vehicleClassId === picked)?.vehicleClassId ?? fit[0]?.vehicleClassId ?? null;
}
/** The booking's own guide copy (no id, or turned off since): kept as it is unless another one is picked. */
const KEPT = "__kept";
/** The option's guide when it can be added for a price (provided, not included): an older server's checkbox. */
const paidGuide = (p: FormProduct | null, optionId: string) => {
  const g = p?.options.find((o) => o.id === optionId)?.guide;
  return g?.provided && !g.included ? g : null;
};
/**
 * The guide part of the request. Unchanged → left out (the stored copy stays, or the server gives a new booking
 * the first included guide). Several guides: guideId + its one language; none = guide:false. An older server
 * (no `guides`): the old guide:true/false for a paid guide.
 */
function guideInput(d: Draft, p: FormProduct | null): Pick<BookingInput, "guide" | "guideId" | "guideLanguages"> {
  const o = p?.options.find((x) => x.id === d.optionId);
  if (!o || `${d.guideId}|${d.guideLang}` === d.guideStart) return {};
  if (!o.guidesLive) return paidGuide(p, d.optionId) ? { guide: d.guideId !== null } : {};
  const g = o.guides?.find((x) => x.id && x.id === d.guideId);
  if (g?.id) return { guideId: g.id, ...(d.guideLang && g.languages.includes(d.guideLang) ? { guideLanguages: [d.guideLang] } : {}) };
  return d.guideId === null ? { guide: false } : {};
}

/** batch-6 §1: does this option offer this perk? (no list = every perk, as before) */
const offers = (p: FormProduct | null, optionId: string, extraId: string) => {
  const ids = p?.options.find((o) => o.id === optionId)?.perkIds;
  return !ids || ids.includes(extraId);
};

/** The draft as the API's input (the quote takes an empty customer). */
/** "250", "250,5" → 250.5; "" or not a price → null. */
const money = (s: string) => {
  const t = s.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
};
/** Batch 20: the agreed price to send: only when it is valid (the quote follows it); off after one = remove it. */
function customOf(d: Draft): BookingInput["customPrice"] {
  if (!d.custom) return d.hadCustom ? { total: null, deposit: null } : undefined;
  const total = money(d.customTotal);
  const deposit = d.customDeposit.trim() ? money(d.customDeposit) : null;
  if (total == null || total <= 0 || (d.customDeposit.trim() && (deposit == null || deposit > total))) return undefined;
  return { total, deposit };
}
function toInput(d: Draft, p: FormProduct | null): BookingInput {
  return {
    ...(customOf(d) !== undefined ? { customPrice: customOf(d) } : {}),
    productId: d.productId,
    optionId: d.optionId,
    tripDate: d.date,
    // Open hours (batch-6 §4) and "no time" (owner 2026-12-30): no start time.
    startTime: (() => {
      const o = p?.options.find((x) => x.id === d.optionId);
      return o?.openHours || o?.noTime ? null : d.time;
    })(),
    ...(() => {
      const vs = p?.options.find((o) => o.id === d.optionId)?.vehicles;
      return vs ? { vehicleClassId: vehicleFor(vs, Object.values(d.people).reduce((a, n) => a + n, 0), d.vehicleClassId, d.keepVehicle) } : {};
    })(),
    people: Object.fromEntries((p ? peopleOf(p, d.optionId) : []).map((t) => [t.code, d.people[t.code] ?? 0])),
    // Only the perks this option offers (batch-6 §1): ticked ones of another option are left out.
    extras: Object.entries(d.extras)
      .filter(([id, q]) => q > 0 && offers(p, d.optionId, id))
      .map(([id, quantity]) => ({ id, quantity })),
    // Batch 19: only the chosen option's active safety items.
    safety: Object.entries(d.safety)
      .filter(([k, q]) => (q ?? 0) > 0 && p?.options.find((o) => o.id === d.optionId)?.safety?.some((x) => x.kind === k))
      .map(([kind, quantity]) => ({ kind: kind as SafetyKind, quantity: quantity ?? 0 })),
    ...guideInput(d, p),
    pickupAddress: p?.pickup ? d.pickup.trim() || null : d.keepPickup,
    // Batch 13: only for an option whose drop-off is by radius; left out on an edit = the stored point stays.
    ...(p?.options.find((o) => o.id === d.optionId)?.dropoffRadius && d.dropoff ? { dropoff: { lat: d.dropoff.lat, lng: d.dropoff.lng, address: d.dropoff.address.trim() || null } } : {}),
    flight: p?.transfer ? d.flight.trim() || null : null,
    customer: { fullName: d.name.trim(), phone: toE164(d.country, d.phone) ?? d.phone.trim(), email: d.email.trim() || null },
    brandId: d.brandId || null,
    channelId: d.channelId || null,
    status: d.status,
    internalNote: d.note.trim() || null,
  };
}

// ---------------- small parts ----------------
function Card({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`nb-s${n}`} className="rounded-[calc(var(--radius)*1.2)] border bg-card">
      <header className="px-5 pt-4 pb-1 max-md:px-4">
        <h2 id={`nb-s${n}`} className="flex items-center gap-2.5 text-[length:calc(calc(var(--aw-px)*15)*var(--aw-text-scale))] font-semibold">
          <span aria-hidden className="inline-grid size-[calc(var(--aw-px)*22)] place-items-center rounded-full bg-muted text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-semibold">
            {n}
          </span>
          {title}
        </h2>
      </header>
      <div className="space-y-4 px-5 pt-2 pb-5 max-md:px-4">{children}</div>
    </section>
  );
}

function Field({ id, label, hint, error, optional, changed, children }: { id?: string; label: string; hint?: ReactNode; error?: string | null; optional?: boolean; changed?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">Optional</span>}
        {changed && <span className="rounded-full bg-amber-500/15 px-1.5 py-px text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] font-semibold text-amber-800 dark:text-amber-300">Changed</span>}
      </label>
      {children}
      {error ? (
        <p id={id ? `${id}-error` : undefined} className="flex items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-destructive">
          <IconWarn className="size-3" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={id ? `${id}-help` : undefined} className={HINT}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function Stepper({ label, sub, price, value, onChange, min = 0, max, bad, name }: { label: string; sub?: string; price?: ReactNode; value: number; onChange: (n: number) => void; min?: number; max: number; bad?: boolean; name: string }) {
  const btn = "inline-grid size-8 place-items-center rounded-(--radius-control) border bg-background outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 max-md:size-10 [&_svg]:size-3.5";
  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5", bad && "bg-destructive/5")}>
      {label && (
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <b className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{label}</b>
          {sub && <small className={HINT}>{sub}</small>}
        </span>
      )}
      {price !== undefined && <span className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] text-muted-foreground tabular-nums">{price}</span>}
      <span className="flex items-center gap-2">
        <button type="button" className={btn} aria-label={`One ${name} less`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <IconMinus />
        </button>
        <b aria-live="polite" className={cn("w-5 text-center font-semibold tabular-nums", bad && "text-destructive")}>
          {value}
        </b>
        <button type="button" className={btn} aria-label={`One ${name} more`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <IconAdd />
        </button>
      </span>
    </div>
  );
}

/** The small month: day price under each day; Full and Closed days can't be picked (design 12). */
function MiniCal({ month, days, value, onPick, onMonth }: { month: string; days: AvailabilityDay[] | null; value: string; onPick: (d: AvailabilityDay) => void; onMonth: (m: string) => void }) {
  const first = new Date(`${month}-01T12:00:00Z`).getUTCDay();
  const lead = (first + 6) % 7;
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const today = todayKey();
  const nav = "inline-grid size-7 place-items-center rounded-(--radius-control) border outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 max-md:size-10 [&_svg]:size-3.5";
  return (
    <div className="rounded-(--radius) border p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={nav} aria-label="Month before" disabled={month <= monthOf(today)} onClick={() => onMonth(addMonth(month, -1))}>
          <IconPrevM />
        </button>
        <b className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{monthName(month)}</b>
        <button type="button" className={nav} aria-label="Next month" onClick={() => onMonth(addMonth(month, 1))}>
          <IconNextM />
        </button>
      </div>
      <div role="grid" aria-label={monthName(month)} aria-busy={!days} className="grid grid-cols-7 gap-0.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} aria-hidden className="py-1 text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] text-muted-foreground">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = days?.[i];
          if (!d)
            return (
              <span key={i} className="grid h-11 place-items-center">
                <Bone w={18} h={10} />
              </span>
            );
          const on = d.date === value;
          const can = d.state === "OPEN";
          const changed = d.price !== null && d.basePrice !== null && d.price !== d.basePrice;
          const tag = d.state === "FULL" ? "Full" : d.state === "CLOSED" ? "Closed" : d.state === "PAST" || d.price === null ? "" : eur(d.price);
          return (
            <button
              key={d.date}
              type="button"
              role="gridcell"
              aria-selected={on}
              aria-label={`${tripDayLong(d.date)}${d.state === "OPEN" ? (d.price !== null ? `, ${eur(d.price)}` : "") : `, ${d.state.toLowerCase()}`}`}
              disabled={!can}
              onClick={() => onPick(d)}
              className={cn(
                "flex h-11 flex-col items-center justify-center rounded-[calc(var(--radius-control)*0.8)] outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-12",
                can && !on && "hover:bg-muted",
                on && "bg-foreground text-background",
                d.state === "PAST" && "text-muted-foreground/50",
                d.state === "FULL" && "bg-destructive/8 text-destructive",
                d.state === "CLOSED" && "bg-[repeating-linear-gradient(135deg,transparent_0_calc(var(--aw-px)*4),var(--border)_calc(var(--aw-px)*4)_calc(var(--aw-px)*5))] text-muted-foreground"
              )}
            >
              <b className={cn("text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-semibold tabular-nums", d.date === today && !on && "underline underline-offset-4")}>{Number(d.date.slice(8))}</b>
              {tag && <small className={cn("text-[length:calc(calc(var(--aw-px)*9.5)*var(--aw-text-scale))] leading-none tabular-nums", changed && can ? "font-bold" : !on && "text-muted-foreground", on && "text-background/80")}>{tag}</small>}
            </button>
          );
        })}
      </div>
      <div aria-hidden className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] text-muted-foreground">
        <span className="flex items-center gap-1">
          <b className="text-foreground">€</b>Day price (bold = changed)
        </span>
        <span className="flex items-center gap-1">
          <i className="size-2 rounded-full bg-destructive/60" />
          Full
        </span>
        <span className="flex items-center gap-1">
          <i className="size-2 rounded-full bg-[repeating-linear-gradient(135deg,transparent_0_calc(var(--aw-px)*2),var(--muted-foreground)_calc(var(--aw-px)*2)_calc(var(--aw-px)*3))]" />
          Closed
        </span>
      </div>
    </div>
  );
}

function ProductPicker({ products, value, onChange, invalid }: { products: FormProductRow[]; value: string; onChange: (id: string) => void; invalid?: boolean }) {
  // The shared searchable product list (batch-6 §3).
  return (
    <ProductCombobox
      id="nb-product"
      products={products.map((p) => ({ id: p.id, name: p.name, path: p.categoryPath.join(" › "), imageUrl: p.imageUrl }))}
      value={value}
      onChange={(id) => id && onChange(id)}
      invalid={invalid}
      thumbs
    />
  );
}

/** "By vehicle" (batch-6 §2): the classes that take this many people, cheapest first. None fits = WhatsApp. */
function VehiclePick({ vehicles, people, value, keep, onChange, error, perSeat }: { vehicles: NonNullable<FormProduct["options"][number]["vehicles"]>; people: number; value: string; /** The booking's own car (edit). */ keep: string; onChange: (id: string) => void; error?: string | null; /** batch-10 §3: the price is per seat (× people). */ perSeat?: boolean }) {
  // Only the cars that fit (max, and min passengers when set): one under its minimum is hidden, not greyed.
  const fit = vehicles.filter((v) => takes(v, people, keep)).sort((a, b) => a.price - b.price);
  const need = fit.length ? null : minNeeded(vehicles, people);
  return (
    <Field id="nb-vehicle" label="Vehicle" error={error ?? null}>
      {fit.length === 0 ? (
        <p className="rounded-(--radius) border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
          {need ? `No vehicle for ${people} ${people === 1 ? "person" : "people"}: the cars start at ${need} people.` : `No vehicle takes ${people} people. The booking form says “Contact us on WhatsApp”.`}
        </p>
      ) : (
        <div role="radiogroup" aria-label="Vehicle" className="flex flex-col gap-1.5">
          {fit.map((v, i) => {
            const on = v.vehicleClassId === (fit.some((x) => x.vehicleClassId === value) ? value : fit[0].vehicleClassId);
            return (
              <label key={v.vehicleClassId} className={cn("flex cursor-pointer items-center gap-3 rounded-(--radius) border px-3 py-2", on && "border-foreground bg-muted/60")}>
                <input type="radio" name="vehicle" checked={on} onChange={() => onChange(v.vehicleClassId)} className="size-4 shrink-0 accent-primary" />
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <b className="truncate font-semibold" title={v.name}>
                    {v.name}
                  </b>
                  <small className={HINT}>{passengersText(v.maxPeople, v.minPeople)} people</small>
                  {/* The booking's own car, kept under its minimum: said, not blocked (the server warns the same). */}
                  {v.minPeople != null && people < v.minPeople && (
                    <small className="text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-amber-700 dark:text-amber-400">Under its minimum of {v.minPeople} people: kept for this booking.</small>
                  )}
                </span>
                {perSeat ? (
                  <span className="flex shrink-0 flex-col items-end leading-tight tabular-nums">
                    <b className="font-semibold">{eur(v.price * Math.max(1, people))}</b>
                    <small className={HINT}>
                      {eur(v.price)} per seat × {Math.max(1, people)}
                    </small>
                  </span>
                ) : (
                  <span className="shrink-0 font-semibold tabular-nums">{eur(v.price)}</span>
                )}
                {i === 0 && <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-px text-[calc(var(--aw-px)*10.5)] font-semibold text-emerald-800 dark:text-emerald-300">Cheapest</span>}
              </label>
            );
          })}
        </div>
      )}
    </Field>
  );
}

function SumRow({ a, b, c, strong }: { a: ReactNode; b?: ReactNode; c: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)_auto_calc(var(--aw-px)*64)] items-center gap-2 border-b px-3 py-2 last:border-b-0", strong && "bg-muted/50")}>
      <span className="min-w-0 truncate">{a}</span>
      <span className="text-right tabular-nums">{b}</span>
      <b className="text-right font-semibold tabular-nums">{c}</b>
    </div>
  );
}

// ---------------- the page ----------------
/**
 * New booking / Edit (design 12–15, 45): 4 numbered cards + a sticky Summary
 * (phone: one column + a sticky "Total · Create booking" bar). Same rules as the
 * booking form; the server's quote gives the live total and the "not enough
 * seats" problem. Edit: prices stay unless the date, option or people change.
 */
export function BookingEditor({ bookingId, me }: { bookingId?: string; me: string }) {
  const router = useRouter();
  const phone = useIsMobile();
  // Batch 20: setting the price by hand needs Bookings › Edit (also on create).
  const canSetPrice = useCan("bookings.edit");
  const [lists, setLists] = useState<BookingLists | null>(null);
  const [orig, setOrig] = useState<Booking | null>(null);
  const [d, setD] = useState<Draft | null>(null);
  const [product, setProduct] = useState<FormProduct | null>(null);
  const [days, setDays] = useState<{ key: string; list: AvailabilityDay[] } | null>(null);
  const [quote, setQuote] = useState<{ key: string; q: Quote } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fresh, setFresh] = useState(0);
  // Edit: "Workspace › Bookings › AW-7K3P9 › Edit" in the top bar.
  usePageCrumbs(orig ? [{ label: orig.reference, href: `/bookings/${orig.id}` }, { label: "Edit" }] : null);

  useEffect(() => {
    let live = true;
    Promise.all([bookingsApi.lists(todayKey()), bookingId ? bookingsApi.get(bookingId) : Promise.resolve(null)]).then(
      ([l, b]) => {
        if (!live) return;
        setLists(l);
        setOrig(b);
        setD(b ? fromBooking(b) : blank(l));
      },
      (err) => live && setLoadError(errorMessage(err))
    );
    return () => {
      live = false;
    };
  }, [bookingId]);

  // The chosen product's options, people types and extras.
  const productId = d?.productId ?? "";
  useEffect(() => {
    if (!productId) return;
    let live = true;
    bookingsApi.product(productId).then(
      (p) => {
        if (!live) return;
        setProduct(p);
        // A new pick: its first option and 2 people of the first type.
        setD((x) =>
          x && x.productId === p.id && !x.optionId && p.options[0]
            ? { ...x, optionId: p.options[0].id, people: Object.keys(x.people).length ? x.people : { [peopleOf(p, p.options[0].id)[0]?.code ?? "adult"]: Math.min(2, p.maxPeople) } }
            : x
        );
      },
      (err) => live && setAlert(errorMessage(err))
    );
    return () => {
      live = false;
    };
  }, [productId]);
  const prod = product && product.id === productId ? product : null;
  const option = prod?.options.find((o) => o.id === d?.optionId) ?? null;

  // The month: day prices, open / full / closed, seats left.
  // Seats are per option (V34): the chosen option's days.
  const monthKey = productId && d ? `${productId}|${d.month}|${fresh}|${d.optionId}` : "";
  useEffect(() => {
    if (!monthKey) return;
    let live = true;
    const [p, m, , o] = monthKey.split("|");
    bookingsApi.month(p, m, o || null).then(
      (list) => live && setDays({ key: monthKey, list }),
      () => live && setDays({ key: monthKey, list: [] })
    );
    return () => {
      live = false;
    };
  }, [monthKey]);
  // Days the option doesn't run (its schedule's weekdays) are closed on the small calendar.
  const runs = option?.weekdays;
  const monthDays = days?.key === monthKey ? (runs ? days.list.map((x) => (x.state === "OPEN" && !runs.includes(weekdayOf(x.date)) ? { ...x, state: "CLOSED" as const } : x)) : days.list) : null;
  const dayInfo = monthDays?.find((x) => x.date === d?.date) ?? null;

  // The live quote (server rules and prices), 250 ms after the last change.
  const input = useMemo(() => (d && prod ? toInput(d, prod) : null), [d, prod]);
  const quoteKey = input && input.optionId && input.tripDate ? JSON.stringify({ ...input, customer: null, internalNote: null, brandId: null, channelId: null, status: null, f: fresh }) : "";
  useEffect(() => {
    if (!quoteKey || !input) return;
    let live = true;
    const t = setTimeout(() => {
      bookingsApi.quote({ ...input, customer: QUOTE_CUSTOMER }, bookingId).then(
        (q) => live && setQuote({ key: quoteKey, q }),
        () => undefined
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // The key holds everything the quote depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey, bookingId]);
  const q = quote?.key === quoteKey ? quote.q : null;
  const lastQ = quote?.q ?? null;

  const types = useMemo(() => (prod ? peopleOf(prod, d?.optionId) : []), [prod, d?.optionId]);
  const seatsChosen = prod && d ? types.reduce((s, t) => s + (t.countsSeat ? (d.people[t.code] ?? 0) : 0), 0) : 0;
  const seatsLeft = q?.seatsLeft ?? dayInfo?.seatsLeft ?? null;
  const notEnough = Boolean(d?.time && seatsLeft !== null && seatsChosen > seatsLeft);
  // Min / max people are the option's (V33), else the product's.
  const maxPeople = option?.maxPeople ?? prod?.maxPeople ?? 0;
  const tooMany = Boolean(prod && seatsChosen > maxPeople);
  // "tripDate: this day is stopped" (Module 5) goes on the date; seats and times have their own place.
  const dateProblem = (q?.problems ?? []).find((x) => x.startsWith("tripDate:"))?.replace(/^tripDate:\s*/, "") ?? null;
  const otherProblems = (q?.problems ?? []).filter((x) => !/seats? left/.test(x) && !/start times/.test(x) && !x.startsWith("tripDate:") && !x.startsWith("customer."));
  const warnings = q?.warnings ?? [];
  const blocked = notEnough || tooMany || Boolean(dateProblem);

  // Edit: what changed (the "Changed" tags and the save bar).
  const total = q?.price?.total ?? lastQ?.price?.total ?? 0;
  const changes = useMemo(() => {
    if (!orig || !d) return [] as { key: string; text: string }[];
    const o = fromBooking(orig);
    const out: { key: string; text: string }[] = [];
    if (o.date !== d.date || o.time !== d.time) out.push({ key: "date", text: `Date ${shortDay(o.date)} ${o.time} → ${d.date ? shortDay(d.date) : "—"} ${d.time}` });
    if (o.optionId !== d.optionId) out.push({ key: "option", text: `Option ${orig.optionName} → ${option?.name ?? "—"}` });
    const now = types.map((t) => ({ label: t.label, count: d.people[t.code] ?? 0 }));
    if (prod && peopleText(orig.people) !== peopleText(now)) out.push({ key: "people", text: `People ${peopleText(orig.people)} → ${peopleText(now)}` });
    const ex = (x: Record<string, number>) => JSON.stringify(Object.entries(x).filter(([, n]) => n > 0).sort());
    if (ex(o.extras) !== ex(d.extras)) out.push({ key: "extras", text: "Experience add-ons" });
    if (ex(o.safety as Record<string, number>) !== ex(d.safety as Record<string, number>)) out.push({ key: "safety", text: "Safety" });
    if (o.custom !== d.custom || (d.custom && (money(o.customTotal) !== money(d.customTotal) || money(o.customDeposit) !== money(d.customDeposit)))) out.push({ key: "price", text: "Price set by hand" });
    if (`${d.guideId}|${d.guideLang}` !== d.guideStart) out.push({ key: "guide", text: d.guideId === null ? "Guide removed" : o.guideId === null ? "Guide added" : "Guide changed" });
    if (o.pickup !== d.pickup || o.flight !== d.flight) out.push({ key: "pickup", text: "Pickup" });
    if (JSON.stringify(o.dropoff) !== JSON.stringify(d.dropoff)) out.push({ key: "dropoff", text: "Drop-off" });
    if (o.name !== d.name || o.phone !== d.phone || o.country !== d.country || o.email !== d.email) out.push({ key: "customer", text: "Customer" });
    if (o.channelId !== d.channelId || o.brandId !== d.brandId) out.push({ key: "source", text: "Channel or brand" });
    if (o.note !== d.note) out.push({ key: "note", text: "Internal note" });
    if (q?.price && orig.price.total !== q.price.total) out.push({ key: "total", text: `Total ${eur(orig.price.total)} → ${eur(q.price.total)}` });
    return out;
  }, [orig, d, q, option, prod, types]);
  const changed = (k: string) => changes.some((c) => c.key === k);

  if (loadError)
    return (
      <p role="alert" className="flex items-center gap-2 rounded-(--radius) bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
        <IconWarn className="size-4" />
        {loadError}
      </p>
    );
  if (!lists || !d) return <EditorSkeleton edit={Boolean(bookingId)} />;
  if (orig && (orig.locked || orig.status === "CANCELLED" || orig.status === "DONE"))
    return (
      <div className="mx-auto max-w-[calc(var(--aw-px)*560)] space-y-3 py-10 text-center">
        <p className="text-sm font-semibold">{orig.reference} can&apos;t be changed.</p>
        <p className="text-sm text-muted-foreground">{orig.locked ? "It is locked after the trip." : `It is ${orig.status === "DONE" ? "done" : "cancelled"}.`}</p>
        <Link href={`/bookings?open=${orig.id}`} className="text-sm font-medium text-primary hover:underline">
          Back to the booking
        </Link>
      </div>
    );

  const set = (p: Partial<Draft>) => {
    setD((x) => (x ? { ...x, ...p } : x));
    setAlert(null);
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(p)) delete next[k];
      return next;
    });
  };
  const pickProduct = (id: string) => set({ productId: id, optionId: "", date: "", time: "", people: {}, extras: {}, safety: {}, keepPickup: null });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!d || pending) return;
    const errs: Record<string, string> = {};
    if (!d.productId) errs.productId = "Choose a product.";
    if (d.productId && !d.date) errs.date = "Choose a day.";
    if (d.date && !d.time && !option?.openHours && !option?.noTime) errs.time = "Choose a start time.";
    if (option?.vehicles && !vehicleFor(option.vehicles, seatsChosen, d.vehicleClassId, d.keepVehicle)) {
      const need = minNeeded(option.vehicles, seatsChosen);
      errs.vehicle = need ? `The cars of this option start at ${need} people.` : "No vehicle takes this many people.";
    }
    if (option?.dropoffRadius) {
      if (!d.dropoff) errs.dropoff = "Set the drop-off point on the map.";
      else if (!ringFor(option.dropoffRadius, d.dropoff)) errs.dropoff = "This point is outside the drop-off zones.";
      else if (d.dropoff.address.trim().length > 200) errs.dropoff = "Use 200 characters or fewer.";
    }
    if (prod && seatsChosen < 1) errs.people = "Add at least one person.";
    // A guide picked with several languages: one language (the server takes one only).
    const pickedGuide = option?.guidesLive ? option.guides?.find((g) => g.id && g.id === d.guideId) : undefined;
    if (pickedGuide && pickedGuide.languages.length > 1 && `${d.guideId}|${d.guideLang}` !== d.guideStart && !d.guideLang) errs.guide = "Pick a language for the guide.";
    if (d.name.trim().length < 2) errs.name = d.name.trim() ? "Use 2 characters or more." : "Enter the customer's name.";
    const e164 = toE164(d.country, d.phone);
    if (!e164) errs.phone = d.phone.trim() ? "This phone number is not valid." : "Enter a phone number.";
    if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) errs.email = "This email is not valid.";
    // Batch 20: the price set by hand (deposit ≤ total).
    if (d.custom) {
      const t = money(d.customTotal);
      if (t == null || t <= 0) errs.customTotal = d.customTotal.trim() ? "Enter a price more than €0, like 250 or 249.50." : "Enter the price the client pays.";
      const dep = d.customDeposit.trim() ? money(d.customDeposit) : null;
      if (d.customDeposit.trim() && dep == null) errs.customDeposit = "Enter an amount, like 50, or leave it empty.";
      else if (dep != null && t != null && dep > t) errs.customDeposit = `The deposit can't be more than the total (${eur(t)}).`;
    }
    setErrors(errs);
    setAlert(null);
    if (Object.keys(errs).length) {
      const first = ["productId", "date", "time", "people", "name", "phone", "email"].find((k) => errs[k]);
      document.getElementById(`nb-${first === "productId" ? "product" : first}`)?.focus();
      return;
    }
    if (blocked || !prod) return;
    setPending(true);
    try {
      const saved = await bookingsApi.save(orig?.id ?? null, toInput(d, prod));
      // A new booking: the next page says whether the client's email went out (owner 2026-12-31).
      const line = orig ? null : createdLine(saved);
      if (line)
        try {
          window.sessionStorage.setItem(CREATED_FLASH, line);
        } catch {
          // No storage (private mode): no toast, the booking is saved anyway.
        }
      router.push(phone ? `/bookings/${saved.id}` : `/bookings?open=${saved.id}`);
    } catch (err) {
      setPending(false);
      if (err instanceof ApiError && err.code === "not_enough_seats") setFresh((n) => n + 1);
      const reasons = err instanceof ApiError && Array.isArray(err.data?.reasons) ? (err.data.reasons as string[]) : [];
      const onDate = reasons.find((r) => r.startsWith("tripDate:"));
      if (onDate) setErrors((x) => ({ ...x, date: onDate.replace(/^tripDate:\s*/, "") }));
      // Batch 19: "safety[0].kind: not offered on this option" / "safety[0].quantity: 1 to 3", in plain words under Safety.
      const onSafety = reasons.filter((r) => r.startsWith("safety"));
      if (onSafety.length) {
        const sent = toInput(d, prod).safety ?? [];
        const text = onSafety
          .map((r) => {
            const m = /^safety\[(\d+)\]\.(\w+):\s*(.*)$/.exec(r);
            const name = m ? (SAFETY_NAME[sent[Number(m[1])]?.kind] ?? "This item") : "A safety item";
            if (m?.[2] === "kind") return `${name} is not offered on this option.`;
            if (m?.[2] === "quantity") return `${name}: choose ${m[3]}.`;
            return r;
          })
          .join(" ");
        setErrors((x) => ({ ...x, safety: text }));
      }
      // Batch 20: "customPrice.total: …" / "customPrice.deposit: 0 to 250.00" under the fields.
      const onTotal = reasons.find((r) => r.startsWith("customPrice.total"));
      const onDeposit = reasons.find((r) => r.startsWith("customPrice.deposit"));
      if (onTotal) {
        const paidM = /at least the ([\d.]+) EUR already paid/.exec(onTotal);
        setErrors((x) => ({ ...x, customTotal: paidM ? `At least ${eur(Number(paidM[1]))}: the client already paid that.` : "Enter a price more than €0, 2 decimals at most." }));
      }
      if (onDeposit) setErrors((x) => ({ ...x, customDeposit: `The deposit must be ${onDeposit.replace(/^customPrice\.deposit:\s*0 to /, "€0 to €")}.` }));
      if (reasons.some((r) => r.startsWith("customPrice:"))) setErrors((x) => ({ ...x, customTotal: "You can't set the price by hand. Ask the owner (Bookings › Edit)." }));
      const onGuide = reasons.find((r) => /^guide(Id|Languages)?\b/.test(r));
      if (onGuide) setErrors((x) => ({ ...x, guide: /languages/i.test(onGuide) ? "Pick one language for the guide." : "This guide is not offered on this option any more. Pick another one." }));
      const onDrop = reasons.find((r) => r.startsWith("dropoff"));
      if (onDrop) setErrors((x) => ({ ...x, dropoff: onDrop.replace(/^dropoff[\w.]*:\s*/, "").replace(/^./, (c) => c.toUpperCase()) }));
      // Reasons shown under their own fields: one plain line on top; others keep the server's text.
      const placed = (r: string) => /^(customPrice|safety|tripDate|dropoff|guide)/.test(r);
      setAlert(err instanceof ApiError && err.code === "invalid_booking" && reasons.length ? (reasons.every(placed) ? "Check the fields in red." : `${errorMessage(err)} (${reasons.filter((r) => !placed(r)).join(", ")})`) : errorMessage(err));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const title = orig ? `Edit ${orig.reference}` : "New booking";
  const submitLabel = pending ? (orig ? "Saving…" : "Creating…") : orig ? "Save changes" : "Create booking";
  const shownPrice = q?.price ?? lastQ?.price ?? null;
  const unitOf = (code: string) => shownPrice?.people.find((l) => l.code === code);

  // Batch 20: the computed price (lines, promo) for reference next to the price set by hand.
  const productPrice = shownPrice?.computedTotal ?? shownPrice?.total ?? 0;
  const summary = (
    <aside aria-label="Summary" className={cn("space-y-3 rounded-[calc(var(--radius)*1.2)] border bg-card p-4", !phone && "sticky top-4")}>
      <h2 className="text-[length:calc(calc(var(--aw-px)*15)*var(--aw-text-scale))] font-semibold">Summary</h2>
      {prod ? (
        <div className="flex items-center gap-3">
          <Thumb url={prod.imageUrl} size={40} />
          <span className="flex min-w-0 flex-col leading-tight">
            <b className="line-clamp-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{prod.name}</b>
            <small className={HINT}>{option?.name}</small>
          </span>
        </div>
      ) : (
        <p className={HINT}>Choose a product to see the price.</p>
      )}
      {d.date && (
        <p className="flex items-center gap-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
          <IconCalendarB className="size-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">Date</span>
          <b className="ml-2 font-semibold">{tripDayLong(d.date)}</b>
          {d.time && !option?.noTime && !option?.openHours && <span className="tabular-nums">· {startText(d.time, option?.nextDayTimes?.includes(d.time))}</span>}
        </p>
      )}
      {shownPrice && d.date && (
        <div aria-busy={!q} className={cn("overflow-hidden rounded-(--radius) border text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] transition-opacity", !q && "opacity-60")}>
          {shownPrice.people
            .filter((p) => p.count > 0)
            .map((p) => (
              <SumRow
                key={p.code}
                a={
                  <>
                    {p.label} <span className="text-muted-foreground">× {p.count}</span>
                  </>
                }
                b={
                  p.unitPrice === 0 ? (
                    "Free"
                  ) : p.basePrice !== p.unitPrice ? (
                    <>
                      <s className="text-muted-foreground">{eur(p.basePrice)}</s> {eur(p.unitPrice)}
                    </>
                  ) : (
                    eur(p.unitPrice)
                  )
                }
                c={eur(p.amount)}
              />
            ))}
          {shownPrice.extras.map((e) => (
            <SumRow key={e.id} a={`${e.name}${e.pricing === "perGroup" && e.quantity > 1 ? ` × ${e.quantity}` : ""}`} c={e.pricing === "included" ? "Included" : eur(e.amount)} />
          ))}
          {(shownPrice.safety ?? []).map((x) => (
            <SumRow key={x.kind} a={`${x.name}${x.quantity > 1 ? ` × ${x.quantity}` : ""}`} c={x.amount === 0 ? "Free" : eur(x.amount)} />
          ))}
          {shownPrice.guidePrice != null && <SumRow a="Guide (per booking)" c={eur(shownPrice.guidePrice)} />}
          {/* Batch 17: an edit keeps the booking's promo (re-applied by the server). */}
          {shownPrice.promo && (
            <SumRow
              a={<span className="font-semibold text-emerald-700 dark:text-emerald-400">Promo {shownPrice.promo.code} {shownPrice.promo.type === "percent" ? `−${shownPrice.promo.value}%` : ""}</span>}
              c={<span className="text-emerald-700 dark:text-emerald-400">−{eur(shownPrice.promo.discount)}</span>}
            />
          )}
          <SumRow
            a={<b>Total</b>}
            c={
              orig && orig.price.total !== total ? (
                <>
                  <s className="font-normal text-muted-foreground">{eur(orig.price.total)}</s> {eur(total)}
                </>
              ) : (
                eur(total)
              )
            }
            strong
          />
        </div>
      )}
      {/* Batch 20: a price agreed with the client (bookings.edit). */}
      {canSetPrice && prod && d.date && (
        <div className="space-y-2.5 rounded-(--radius) border px-3 py-2.5">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium">Set the price by hand</span>
            <Switch checked={d.custom} onCheckedChange={(on) => set({ custom: on, ...(on && !d.customTotal ? { customTotal: String(productPrice) } : {}) })} aria-label="Set the price by hand" />
          </label>
          {d.custom && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <label htmlFor="nb-custom-total" className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-medium">
                    Total price (€)
                  </label>
                  <Input id="nb-custom-total" inputMode="decimal" value={d.customTotal} onChange={(e) => set({ customTotal: e.target.value.replace(/[^\d.,]/g, "").slice(0, 10) })} aria-invalid={Boolean(errors.customTotal) || undefined} aria-describedby="nb-custom-help" className="h-9 tabular-nums" />
                </div>
                <div className="min-w-0 space-y-1">
                  <label htmlFor="nb-custom-deposit" className="text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-medium">
                    Deposit (€) <span className="font-normal text-muted-foreground">optional</span>
                  </label>
                  <Input id="nb-custom-deposit" inputMode="decimal" value={d.customDeposit} placeholder="Normal rule" onChange={(e) => set({ customDeposit: e.target.value.replace(/[^\d.,]/g, "").slice(0, 10) })} aria-invalid={Boolean(errors.customDeposit) || undefined} className="h-9 tabular-nums" />
                </div>
              </div>
              {(errors.customTotal || errors.customDeposit) && (
                <p role="alert" className="flex items-start gap-1 text-xs text-destructive">
                  <IconWarn className="mt-0.5 size-3 shrink-0" />
                  {[errors.customTotal, errors.customDeposit].filter(Boolean).join(" ")}
                </p>
              )}
              <p className={cn(HINT, "flex items-center justify-between gap-2")}>
                <span>Product price</span>
                <s className="tabular-nums">{eur(productPrice)}</s>
              </p>
              <p id="nb-custom-help" className={cn(HINT, "flex items-start gap-1.5")}>
                <IconInfo className="mt-px size-3 shrink-0" />
                The client pays this price. The product price is kept for reference.
              </p>
            </>
          )}
        </div>
      )}
      {d.date && (
        <p className={cn(HINT, "flex items-start gap-1.5")}>
          <IconInfo className="mt-px size-3" />
          {orig ? "Prices stay as when booked. A new date, option or people use that day's price." : `The price is fixed now, with the day price of ${shortDay(d.date)}.`}
        </p>
      )}
      {!phone && (
        <Button type="submit" form="nb-form" size="lg" className="h-10 w-full" disabled={pending || blocked}>
          {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
          {submitLabel}
        </Button>
      )}
      {!orig && (
        <p className={cn(HINT, "flex items-center gap-1.5")}>
          <IconAddedBy className="size-3" />
          Marked as manual · added by {me}
        </p>
      )}
    </aside>
  );

  return (
    <div className={cn("mx-auto w-full max-w-[calc(var(--aw-px)*1120)]", phone ? "pb-24" : orig && changes.length ? "pb-20" : "pb-6")}>
      <div className="mb-5 space-y-1">
        <Link href={orig ? `/bookings?open=${orig.id}` : "/bookings"} className="inline-flex items-center gap-1 rounded-sm text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          <IconBack className="size-3.5" />
          {orig ? orig.reference : "Bookings"}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{orig ? "Same rules as the booking form: calendar, seats, prices and extras." : "For a booking by phone, email or in person. Same rules as the booking form."}</p>
      </div>
      {(notEnough || alert || otherProblems.length > 0) && (
        <p role="alert" className="mb-4 flex items-start gap-2.5 rounded-(--radius) bg-destructive/10 px-3.5 py-3 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] text-destructive">
          <IconWarn className="mt-px size-4 shrink-0" />
          <span>
            {notEnough ? (
              <>
                <b>Not enough seats.</b> Only {seatsLeft} {seatsLeft === 1 ? "seat is" : "seats are"} left on {shortDay(d.date)}. You chose {seatsChosen} people. Pick another day, or fewer people.
              </>
            ) : (
              (alert ?? otherProblems.join(" "))
            )}
          </span>
        </p>
      )}
      {warnings.length > 0 && (
        <p role="status" className="mb-4 flex items-start gap-2.5 rounded-(--radius) bg-amber-500/12 px-3.5 py-3 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
          <IconInfo className="mt-px size-4 shrink-0 text-amber-600" />
          <span>{warnings.map(warningText).join(" ")}</span>
        </p>
      )}
      <form id="nb-form" onSubmit={onSubmit} noValidate aria-busy={pending} className={cn("grid items-start gap-5", !phone && "lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*320)]")}>
        <div className="min-w-0 space-y-5">
          <Card n={1} title="Trip">
            <Field id="nb-product" label="Product" error={errors.productId}>
              <ProductPicker products={lists.products} value={d.productId} onChange={pickProduct} invalid={Boolean(errors.productId)} />
            </Field>
            {d.productId && !prod && (
              <div className="space-y-2">
                <Bone w={60} h={10} />
                <Bone w="100%" h={52} r={10} />
              </div>
            )}
            {prod && (
              <Field label="Option" changed={changed("option")}>
                <div role="radiogroup" aria-label="Option" className={cn("grid gap-2", !phone && prod.options.length > 1 && "grid-cols-2")}>
                  {prod.options.map((o) => {
                    const on = o.id === d.optionId;
                    const paid = Object.values(o.prices).filter((x) => x > 0);
                    return (
                      <label key={o.id} className={cn("flex cursor-pointer items-center gap-3 rounded-(--radius) border px-3 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50", on && "border-foreground bg-muted/60")}>
                        <input
                          type="radio"
                          name="option"
                          checked={on}
                          onChange={() => {
                            // Its own people: the counts of the types it shares; else 2 of its first type.
                            const next = peopleOf(prod, o.id);
                            const kept = Object.fromEntries(next.filter((t) => (d.people[t.code] ?? 0) > 0).map((t) => [t.code, d.people[t.code]]));
                            const people = Object.keys(kept).length ? kept : next[0] ? { [next[0].code]: Math.min(2, o.maxPeople ?? prod.maxPeople) } : {};
                            // Another option = its own guides: none picked yet (the server gives an included one).
                            set({ optionId: o.id, time: o.startTimes.includes(d.time) ? d.time : "", people, ...(o.id !== d.optionId ? { guideId: null, guideLang: null } : {}) });
                          }}
                          className="size-4 shrink-0 accent-primary"
                        />
                        <span className="flex min-w-0 flex-col leading-tight">
                          <b className="truncate text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{o.name}</b>
                          <small className={HINT}>
                            {[o.sub, paid.length ? `from ${eur(Math.min(...paid))}` : ""].filter(Boolean).join(" · ")}
                          </small>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </Field>
            )}
            {prod && option && (
              <div className={cn("grid gap-5", !phone && "lg:grid-cols-[minmax(0,calc(var(--aw-px)*300))_minmax(0,1fr)]")}>
                <Field id="nb-date" label="Date" error={errors.date ?? dateProblem} changed={changed("date")}>
                  <MiniCal month={d.month} days={monthDays} value={d.date} onMonth={(month) => set({ month })} onPick={(x) => set({ date: x.date, time: option.startTimes.includes(d.time) ? d.time : (option.startTimes[0] ?? "") })} />
                </Field>
                <div className="space-y-4">
                  <Field
                    id="nb-time"
                    label="Start time"
                    error={errors.time}
                    hint={d.date && seatsLeft !== null ? `${seatsLeft} ${seatsLeft === 1 ? "seat" : "seats"} left on ${shortDay(d.date)}.` : undefined}
                  >
                    {option.noTime ? (
                      // Owner 2026-12-30: an option with no time: the booking has the date only.
                      <p className={HINT}>No time: this option is booked for the day only.</p>
                    ) : option.openHours ? (
                      // batch-6 §4: open hours, no start time to pick ("Time slot 18:00–03:00 (next day)").
                      <Truncate text={openHoursText(option.openHours)} className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium tabular-nums" />
                    ) : d.date ? (
                      <div role="radiogroup" aria-label="Start time" className="flex flex-wrap gap-2">
                        {/* In the order of the evening: the times after midnight come last, marked "next day". */}
                        {option.startTimes.map((t) => {
                          const on = t === d.time;
                          const next = option.nextDayTimes?.includes(t);
                          return (
                            <button
                              key={t}
                              id={on ? "nb-time" : undefined}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => set({ time: t })}
                              aria-label={next ? startText(t, true) : undefined}
                              className={cn(
                                "min-w-[calc(var(--aw-px)*68)] rounded-(--radius-control) border px-3 py-2 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                                on && "border-foreground bg-muted/70",
                                on && notEnough && "border-destructive bg-destructive/8 text-destructive"
                              )}
                            >
                              {t}
                              {next && <small className="block text-[length:calc(calc(var(--aw-px)*10.5)*var(--aw-text-scale))] leading-tight font-normal text-muted-foreground">next day</small>}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className={HINT}>Choose a day first.</p>
                    )}
                  </Field>
                  <Field
                    id="nb-people"
                    label="People"
                    changed={changed("people")}
                    error={errors.people ?? (tooMany ? `At most ${maxPeople} people per booking.` : notEnough ? `Only ${seatsLeft} ${seatsLeft === 1 ? "seat" : "seats"} left that day.` : null)}
                  >
                    <div id="nb-people" tabIndex={-1} className={cn("divide-y rounded-(--radius) border outline-none", (notEnough || tooMany) && "border-destructive/50")}>
                      {types.map((t) => {
                        const n = d.people[t.code] ?? 0;
                        const line = unitOf(t.code);
                        const base = option.prices[t.code] ?? 0;
                        const unit = line?.unitPrice ?? base;
                        return (
                          <Stepper
                            key={t.code}
                            name={t.label.toLowerCase()}
                            label={t.label}
                            sub={t.ages}
                            price={option.vehicles?.length ? undefined : unit === 0 ? "Free" : eur(unit)}
                            value={n}
                            max={Math.min(t.maxCount, t.countsSeat ? n + Math.max(0, maxPeople - seatsChosen) : t.maxCount)}
                            bad={(notEnough || tooMany) && t.countsSeat && n > 0}
                            onChange={(v) => set({ people: { ...d.people, [t.code]: v } })}
                          />
                        );
                      })}
                    </div>
                  </Field>
                  {option.vehicles && (
                    // batch-6 §2: the vehicles that fit the people, cheapest first; staff may pick another.
                    <VehiclePick vehicles={option.vehicles} people={seatsChosen} value={d.vehicleClassId} keep={d.keepVehicle} onChange={(vehicleClassId) => set({ vehicleClassId })} error={errors.vehicle} perSeat={option.vehicleCharge === "SEAT"} />
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card n={2} title="Pickup and extras">
            {!prod ? (
              <p className={HINT}>Choose a product first.</p>
            ) : (
              <>
                {prod.pickup && (
                  <Field id="nb-pickup" label="Hotel or pickup address" hint={prod.pickupHint} changed={changed("pickup")}>
                    <span className="relative block">
                      <IconPin className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input id="nb-pickup" value={d.pickup} onChange={(e) => set({ pickup: e.target.value })} maxLength={PICKUP_MAX} placeholder="Hotel or address" className={cn(FIELD, "pl-8")} />
                    </span>
                  </Field>
                )}
                {/* Batch 13: the option's drop-off is by radius → a point inside its rings (its ring price is added). */}
                {option?.dropoffRadius && (() => {
                  const z = option.dropoffRadius;
                  const ring = d.dropoff ? ringFor(z, d.dropoff) : null;
                  const pin = (lat: number, lng: number, name?: string) => set({ dropoff: { lat, lng, address: name ?? d.dropoff?.address ?? "" } });
                  const sorted = [...z.rings].sort((a, b) => a.radiusKm - b.radiusKm);
                  return (
                    <Field id="nb-dropoff" label="Drop-off point" error={errors.dropoff} changed={changed("dropoff")} hint="Click the map or search. The ring's price is added to the total.">
                      <div className="flex flex-col gap-2">
                        <div className={cn("relative z-0 h-[calc(var(--aw-px)*260)] overflow-hidden rounded-[calc(var(--radius)*1.1)] border", errors.dropoff && "border-destructive")}>
                          <ZoneMap
                            mode="radius"
                            pins={d.dropoff ? [{ key: "dropoff", n: 1, lat: d.dropoff.lat, lng: d.dropoff.lng, name: d.dropoff.address || "Drop-off" }] : []}
                            active={null}
                            center={z.center}
                            rings={sorted.map((r, i) => ({ km: r.radiusKm, label: `${i ? sorted[i - 1].radiusKm : 0}–${r.radiusKm} km · ${r.price ? eur(r.price) : "Free"}`, colour: RING_COLOURS[i % RING_COLOURS.length] }))}
                            onPick={(lat, lng) => pin(lat, lng)}
                            onFound={(f) => pin(f.lat, f.lng, f.name)}
                            onPinClick={() => document.getElementById("nb-dropoff-address")?.focus()}
                            onCenterMove={() => undefined}
                            centerFixed
                            label="Map: click to set the drop-off point"
                            searchLabel="Search the drop-off: a hotel, an address…"
                            fitLabel="Fit to the drop-off zones"
                          />
                        </div>
                        {d.dropoff && (
                          <>
                            <span className={cn("text-xs tabular-nums", ring ? "text-muted-foreground" : "font-medium text-destructive")}>
                              {ring ? `In the ${ring.radiusKm} km ring · ${ring.price ? eur(ring.price) : "Free"}` : "Outside every drop-off ring"} · {d.dropoff.lat.toFixed(4)}, {d.dropoff.lng.toFixed(4)}
                            </span>
                            <Input id="nb-dropoff-address" value={d.dropoff.address} onChange={(e) => d.dropoff && set({ dropoff: { ...d.dropoff, address: e.target.value } })} maxLength={220} placeholder="Hotel or address (optional)" aria-label="Drop-off address (optional)" className={FIELD} />
                          </>
                        )}
                      </div>
                    </Field>
                  );
                })()}
                {prod.transfer && (
                  <Field id="nb-flight" label="Flight" optional hint="Number and landing time, e.g. AT 811 · lands 14:05.">
                    <Input id="nb-flight" value={d.flight} onChange={(e) => set({ flight: e.target.value })} maxLength={FLIGHT_MAX} placeholder="Flight number (optional)" className={FIELD} />
                  </Field>
                )}
                {/* Several guides (design/multiple-guides): pick one guide and its language. An older server: the
                    option's one guide, as before (not included → "Add a guide (+€X)"; included → shown). */}
                {option && !option.guidesLive && option.guide?.provided && (
                  <Field label="Guide" changed={changed("guide")}>
                    {option.guide.included ? (
                      <p className="flex items-center gap-2 rounded-(--radius) border px-3 py-2 text-sm">
                        <span className="font-medium">Guide included</span>
                        <span className={HINT}>{guideText(option.guide)}</span>
                      </p>
                    ) : (
                      <label className={cn("flex cursor-pointer items-center gap-3 rounded-(--radius) border px-3 py-2", d.guideId !== null && "border-foreground/40")}>
                        <input type="checkbox" checked={d.guideId !== null} onChange={(e) => set({ guideId: e.target.checked ? KEPT : null, guideLang: null })} className="size-4 shrink-0 accent-primary" />
                        <span className="flex min-w-0 flex-col leading-tight">
                          <b className="text-sm font-semibold">Add a guide (+{eur(option.guide.price ?? 0)})</b>
                          <small className={HINT}>{guideText(option.guide)} · once per booking</small>
                        </span>
                      </label>
                    )}
                  </Field>
                )}
                {option?.guidesLive && <GuidePicker d={d} set={set} option={option} kept={orig && orig.optionId === d.optionId && orig.guide && d.guideStart.split("|")[0] !== "null" && !option.guides?.some((g) => g.id && g.id === orig.guide?.id) ? orig.guide : null} changed={changed("guide")} error={errors.guide} />}
                {/* Batch 19: Safety (Booster seat, Child seat) before the add-ons, in the owner's order. */}
                {option?.safety && option.safety.length > 0 && (
                  <Field label="Safety" changed={changed("safety")} error={errors.safety}>
                    <div className="space-y-2">
                      {option.safety.map((x) => {
                        const qn = d.safety[x.kind] ?? 0;
                        const max = x.maxQuantity ?? 20;
                        return (
                          <div key={x.kind} className={cn("flex items-center gap-3 rounded-(--radius) border px-3 py-2", qn > 0 && "border-foreground/40")}>
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-0.5">
                              <input type="checkbox" checked={qn > 0} onChange={(e) => set({ safety: { ...d.safety, [x.kind]: e.target.checked ? 1 : 0 } })} className="size-4 shrink-0 accent-primary" />
                              <SafetyIcon kind={x.kind} className="size-5 text-muted-foreground" />
                              <span className="flex min-w-0 flex-col leading-tight">
                                <b className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{x.name}</b>
                                <small className={HINT}>
                                  {x.price === 0 ? "Free" : `${eur(x.price)} each`}
                                  {x.maxQuantity != null ? ` · up to ${x.maxQuantity}` : ""}
                                </small>
                              </span>
                            </label>
                            {qn > 0 && (
                              <span className="-my-1 -mr-2">
                                <Stepper name={x.name.toLowerCase()} label="" value={qn} min={1} max={max} onChange={(v) => set({ safety: { ...d.safety, [x.kind]: v } })} />
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </Field>
                )}
                {prod.extras.some((x) => offers(prod, d.optionId, x.id)) ? (
                  <Field label="Experience add-ons" changed={changed("extras")}>
                    <div className="space-y-2">
                      {prod.extras.filter((x) => offers(prod, d.optionId, x.id)).map((x) => {
                        const qn = d.extras[x.id] ?? 0;
                        return (
                          <div key={x.id} className={cn("flex items-center gap-3 rounded-(--radius) border px-3 py-2", qn > 0 && "border-foreground/40")}>
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-0.5">
                              <input type="checkbox" checked={qn > 0} onChange={(e) => set({ extras: { ...d.extras, [x.id]: e.target.checked ? 1 : 0 } })} className="size-4 shrink-0 accent-primary" />
                              <span className="flex min-w-0 flex-col leading-tight">
                                <b className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-semibold">{x.name}</b>
                                <small className={HINT}>{x.sub}</small>
                              </span>
                            </label>
                            {/* Per group: a quantity (1–20). Per person and Included (V45): always 1; Included adds nothing to the total. */}
                            {qn > 0 && x.pricing === "perGroup" && (
                              <span className="-my-1 -mr-2">
                                <Stepper name={x.name.toLowerCase()} label="" value={qn} min={1} max={20} onChange={(v) => set({ extras: { ...d.extras, [x.id]: v } })} />
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </Field>
                ) : (
                  !prod.pickup && !prod.transfer && <p className={HINT}>No pickup or add-ons for this product.</p>
                )}
              </>
            )}
          </Card>

          <Card n={3} title="Customer">
            <div className={cn("grid gap-4", phone ? "grid-cols-1" : "grid-cols-2")}>
              <Field id="nb-name" label="Full name" error={errors.name} changed={changed("customer") && d.name !== orig?.customer.fullName}>
                <Input
                  id="nb-name"
                  value={d.name}
                  onChange={(e) => set({ name: e.target.value })}
                  maxLength={NAME_MAX}
                  placeholder="Full name"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.name) || undefined}
                  aria-describedby={errors.name ? "nb-name-error" : undefined}
                  className={FIELD}
                />
              </Field>
              <Field id="nb-phone" label="Phone (WhatsApp)" error={errors.phone}>
                <PhoneInput
                  id="nb-phone"
                  country={d.country}
                  number={d.phone}
                  onCountry={(country) => set({ country })}
                  onNumber={(p) => set({ phone: p })}
                  invalid={Boolean(errors.phone)}
                  describedBy={errors.phone ? "nb-phone-error" : undefined}
                />
              </Field>
            </div>
            <Field id="nb-email" label="Email" optional error={errors.email} hint={orig ? undefined : d.email.trim() ? "We send the booking to this address when you save." : "No email: the client gets nothing."}>
              <Input id="nb-email" type="email" value={d.email} onChange={(e) => set({ email: e.target.value })} maxLength={254} placeholder="name@example.com" autoComplete="off" aria-invalid={Boolean(errors.email) || undefined} className={FIELD} />
            </Field>
          </Card>

          <Card n={4} title="Booking">
            <div className={cn("grid gap-4", phone ? "grid-cols-1" : "grid-cols-2")}>
              <Field id="nb-channel" label="Channel" hint="Where the booking came from." changed={changed("source") && d.channelId !== (orig?.channel?.id ?? "")}>
                <OptionSelect id="nb-channel" value={d.channelId} onChange={(channelId) => set({ channelId })} options={[{ value: "", label: "None" }, ...lists.channels.map((c) => ({ value: c.id, label: c.name }))]} placeholder="Choose a channel" className={cn("w-full", FIELD)} />
              </Field>
              <Field id="nb-brand" label="Brand" changed={changed("source") && d.brandId !== (orig?.brand?.id ?? "")}>
                <OptionSelect id="nb-brand" value={d.brandId} onChange={(brandId) => set({ brandId })} options={[{ value: "", label: "None" }, ...lists.brands.map((c) => ({ value: c.id, label: c.name, icon: <BrandLogo brand={c} size={16} /> }))]} placeholder="Choose a brand" className={cn("w-full", FIELD)} />
              </Field>
            </div>
            {!orig && (
              <Field label="Status when created">
                <div role="radiogroup" aria-label="Status when created" className="inline-flex h-9 rounded-(--radius-control) border bg-muted/50 p-0.5 max-md:h-11">
                  {(["NEW", "CONFIRMED"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={d.status === s}
                      onClick={() => set({ status: s })}
                      className={cn("rounded-[calc(var(--radius-control)*0.8)] px-4 text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", d.status === s && "bg-background text-foreground shadow-xs")}
                    >
                      {s === "NEW" ? "New" : "Confirmed"}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field id="nb-note" label="Internal note" optional changed={changed("note")} hint="Only the team sees it.">
              <Textarea
                id="nb-note"
                value={d.note}
                onChange={(e) => set({ note: e.target.value })}
                maxLength={NOTE_MAX}
                rows={2}
                placeholder="A note for the team"
                className="block w-full resize-none rounded-(--radius-control) border bg-background px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-md:text-base dark:bg-input/30"
              />
            </Field>
          </Card>
          {phone && summary}
        </div>
        {!phone && summary}
      </form>

      {phone && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <span className="flex flex-col leading-tight">
            <small className={HINT}>Total</small>
            <b className="text-lg font-semibold tabular-nums">{eur(total)}</b>
          </span>
          <Button type="submit" form="nb-form" size="lg" className="ml-auto h-11 flex-1" disabled={pending || blocked}>
            {submitLabel}
          </Button>
        </div>
      )}
      {!phone && orig && changes.length > 0 && (
        <div className="sticky bottom-4 z-10 mt-5 flex items-center gap-3 rounded-(--radius) border bg-popover px-4 py-2.5 shadow-lg">
          <IconInfo className="size-4 text-amber-600" />
          <span className="min-w-0 flex-1 truncate text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))]">
            <b>
              {changes.filter((c) => c.key !== "total").length || 1} {changes.filter((c) => c.key !== "total").length === 1 ? "change" : "changes"}
            </b>{" "}
            not saved · {changes.map((c) => c.text).join(" · ")}
          </span>
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => setD(fromBooking(orig))}>
            Discard
          </Button>
          <Button type="submit" form="nb-form" size="sm" disabled={pending || blocked}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Same frame as the page (cards and summary), with bones. */
export function EditorSkeleton({ edit }: { edit?: boolean }) {
  return (
    <div aria-busy className="mx-auto w-full max-w-[calc(var(--aw-px)*1120)]">
      <div className="mb-5 space-y-2">
        <Bone w={70} h={10} />
        <Bone w={edit ? 170 : 160} h={22} />
        <Bone w={320} h={10} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*320)]">
        <div className="space-y-5">
          {[5, 3, 3, 3].map((n, i) => (
            <div key={i} className="space-y-4 rounded-[calc(var(--radius)*1.2)] border bg-card p-5">
              <Bone w={110} h={14} />
              {Array.from({ length: n }, (_, k) => (
                <div key={k} className="space-y-2">
                  <Bone w={80} h={9} />
                  <Bone w="100%" h={34} r={8} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-[calc(var(--radius)*1.2)] border bg-card p-4 max-md:hidden">
          <Bone w={80} h={14} />
          <Bone w="100%" h={40} r={8} />
          <Bone w="100%" h={120} r={8} />
          <Bone w="100%" h={40} r={8} />
        </div>
      </div>
    </div>
  );
}
