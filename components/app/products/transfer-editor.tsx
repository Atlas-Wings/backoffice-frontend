"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Bone } from "@/components/app/data-table/parts";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconChevronDown, IconDanger, IconLoadError, IconRefresh } from "@/components/app/icons";
import { Textarea } from "@/components/app/textarea";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { slugify } from "@/lib/products";
import { ApiError } from "@/lib/api";
import { TRANSFER_KINDS, transferHref, TRANSFER_LIMITS, autoRoundTrip, transferApi, transferLink, transferReasonKey, type TransferDirection, type TransferKind, type TransferOptions, type TransferProduct, type TransferRequest, type TransferRoute, type TransferStatus } from "@/lib/transfer-products";
import { cn } from "@/lib/utils";
import {
  IconAddSquare,
  IconAirplane,
  IconArrowLeft,
  IconBag,
  IconBuildings,
  IconCopy,
  IconCross,
  IconGallery,
  IconGalleryAdd,
  IconLink,
  IconLocation,
  IconLock,
  IconMoon,
  IconPeople,
  IconRepeat,
  IconRoute,
  IconRules,
  IconSections,
  IconSend,
  IconTick,
  IconVehicleClasses,
} from "./icons";
import { Card, Err, Field, MoneyBox, NOTE, NumberBox, TimeSelect, type SectionIcon } from "./product-fields";
import { Segmented } from "./product-option-more";
import { emptyZones, TransferZonesBlock, zoneProblems, zoneReasonKey, zonesBody, zonesDraft, type ZonesDraft } from "./transfer-zones";
import { categoryOptions, useLoad } from "./parts";

// Products › New product › Transfer (design/transfer-product, owner v1): the same shell as the day-trip
// editor (header, sections with an icon, the section menu on the right). One fixed price per car class
// (no distance mode); the deposit comes from Transfer settings. Teal "From Transfer settings" = set once
// for all transfers: the product only picks from it or follows it.

type SecId = "info" | "route" | "vehicles" | "rules" | "publish";
const SECS: { id: SecId; label: string; icon: SectionIcon; sub: string }[] = [
  { id: "info", label: "Info and images", icon: IconGallery, sub: "What the customer sees first." },
  { id: "route", label: "Route", icon: IconRoute, sub: "Where this transfer goes. Places come from Transfer settings." },
  { id: "vehicles", label: "Vehicles and prices", icon: IconVehicleClasses, sub: "Which cars you offer and the price for each, in euros." },
  { id: "rules", label: "Rules", icon: IconRules, sub: "Leave “Same” to follow Transfer settings." },
  { id: "publish", label: "Publish", icon: IconSend, sub: "Save as a draft until everything is ready." },
];
const SETTINGS_HREF = "/configuration/form-settings?tab=transfer";

// ---------------- draft ----------------
type PriceDraft = { vehicleClassId: string; active: boolean; oneWay: string; /** null = follows one way × 2 − the discount. */ roundTrip: string | null };
/** A server photo (serverId) or a new one to upload (file). */
type Photo = { key: string; url: string; file?: File; serverId?: string };
type Draft = {
  id: string | null;
  status: TransferStatus;
  name: string;
  kind: TransferKind;
  categoryId: string | null;
  shortDescription: string;
  slug: string | null;
  route: Required<Omit<TransferRoute, "missing">>;
  /** Both zone types are kept while the kind changes; only the kind's own type is sent. */
  zones: ZonesDraft;
  /** GOLF: one price for the whole golf trip (there and back); no car class prices. */
  fixedPrice: string;
  prices: PriceDraft[];
  roundTripOn: boolean;
  nightExtraOn: boolean;
  /** null = "Same as settings". */
  serviceHours: { from: string; to: string } | null;
  minNoticeHours: string | null;
  freeCancellationHours: string | null;
  flightRequired: boolean;
  photos: Photo[];
};
const toNum = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
function emptyDraft(o: TransferOptions): Draft {
  return {
    id: null,
    status: "DRAFT",
    name: "",
    kind: o.kinds[0] ?? "AIRPORT",
    categoryId: null,
    shortDescription: "",
    slug: null,
    route: { airportId: o.airports[0]?.id ?? null, direction: "BOTH", areaIds: [], fromAreaId: null, toAreaId: null, bothWays: true, areaId: null, golfCourseId: null },
    zones: emptyZones(),
    fixedPrice: "",
    prices: o.vehicleClasses.filter((v) => v.active).map((v) => ({ vehicleClassId: v.id, active: false, oneWay: "", roundTrip: null })),
    roundTripOn: true,
    nightExtraOn: o.defaults.night.enabled,
    serviceHours: null,
    minNoticeHours: null,
    freeCancellationHours: null,
    flightRequired: o.defaults.flightRequired,
    photos: [],
  };
}
/** A saved transfer → the page's draft (prices: one row per active car class, plus any stored one). */
function fromProduct(p: TransferProduct, o: TransferOptions): Draft {
  const e = emptyDraft(o);
  const stored = new Map(p.prices.map((x) => [x.vehicleClassId, x]));
  const ids = [...e.prices.map((x) => x.vehicleClassId), ...p.prices.map((x) => x.vehicleClassId).filter((id) => !e.prices.some((x) => x.vehicleClassId === id))];
  const r = p.rules;
  return {
    id: p.id,
    status: p.status,
    name: p.name,
    kind: p.kind,
    categoryId: p.categoryId,
    shortDescription: p.shortDescription ?? "",
    slug: p.slug,
    // The other kinds' fields come back null: keep the page's defaults for them (e.g. bothWays on).
    route: { ...e.route, ...Object.fromEntries(Object.entries(p.route ?? {}).filter(([, v]) => v != null)) } as Draft["route"],
    zones: zonesDraft(p.zones),
    fixedPrice: p.fixedPrice == null ? "" : String(p.fixedPrice),
    prices: ids.map((id) => {
      const x = stored.get(id);
      return { vehicleClassId: id, active: x?.active ?? false, oneWay: x?.oneWay == null ? "" : String(x.oneWay), roundTrip: x?.roundTrip == null ? null : String(x.roundTrip) };
    }),
    roundTripOn: p.roundTripOn,
    nightExtraOn: p.nightExtraOn,
    serviceHours: r?.serviceHours ?? null,
    minNoticeHours: r?.minNoticeHours == null ? null : String(r.minNoticeHours),
    freeCancellationHours: r?.freeCancellation == null ? null : String(r.freeCancellation.hours ?? ""),
    flightRequired: r?.flightRequired ?? o.defaults.flightRequired,
    photos: [...p.images].sort((a, b) => a.position - b.position).map((im) => ({ key: im.id, url: im.url, serverId: im.id })),
  };
}
/** `missing` paths → what the page marks: the route fields and the car class / city ids at those places. */
type Missing = { route: Set<string>; areas: Set<string>; classes: Set<string> };
function missingOf(p: TransferProduct | null): Missing {
  const m: Missing = { route: new Set(), areas: new Set(), classes: new Set() };
  for (const path of p?.missing ?? []) {
    const area = /^route\.areaIds\[(\d+)\]/.exec(path);
    const price = /^prices\[(\d+)\]/.exec(path);
    if (area) {
      const id = p!.route.areaIds?.[Number(area[1])];
      if (id) m.areas.add(id);
    } else if (price) {
      const id = p!.prices[Number(price[1])]?.vehicleClassId;
      if (id) m.classes.add(id);
    } else if (path.startsWith("route.")) m.route.add(path.slice(6));
  }
  return m;
}
type Round = { discount: number; step: number };
/** The round trip the form uses when the owner types none (one way × 2 − the discount, the settings rounding). */
const autoRound = (oneWay: string, r: Round) => {
  const n = toNum(oneWay);
  return n == null || Number.isNaN(n) || n <= 0 ? "" : String(autoRoundTrip(n, r.discount, r.step));
};
function toBody(d: Draft, status: TransferStatus): TransferRequest {
  const r = d.route;
  // Only the fields of the chosen kind (the server drops the others too).
  const route: TransferRoute =
    d.kind === "AIRPORT"
      ? { airportId: r.airportId, direction: r.direction, areaIds: r.areaIds }
      : d.kind === "CITY_TO_CITY"
        ? { fromAreaId: r.fromAreaId, toAreaId: r.toAreaId, bothWays: r.bothWays }
        : d.kind === "GOLF"
          ? { fromAreaId: r.fromAreaId, golfCourseId: r.golfCourseId, bothWays: r.bothWays }
          : { areaId: r.areaId };
  return {
    status,
    name: d.name.trim(),
    kind: d.kind,
    categoryId: d.categoryId,
    shortDescription: d.shortDescription.trim(),
    slug: d.slug,
    labelIds: [],
    destinationIds: [],
    route,
    zones: zonesBody(d.kind, d.zones),
    // Only the classes with a one-way price (the server wants more than €0 on every row it gets).
    // A typed round trip is sent; an empty one = null (the form uses the settings discount).
    fixedPrice: d.kind === "GOLF" ? toNum(d.fixedPrice) : null,
    prices: d.kind === "GOLF" ? [] : d.prices.filter((x) => (toNum(x.oneWay) ?? 0) > 0).map((x) => ({ vehicleClassId: x.vehicleClassId, active: x.active, oneWay: toNum(x.oneWay), roundTrip: d.roundTripOn && x.roundTrip != null && x.roundTrip.trim() ? toNum(x.roundTrip) : null })),
    roundTripOn: d.roundTripOn,
    nightExtraOn: d.nightExtraOn,
    rules: {
      serviceHours: d.serviceHours,
      minNoticeHours: d.minNoticeHours == null ? null : toNum(d.minNoticeHours),
      freeCancellation: d.freeCancellationHours == null ? null : { hours: toNum(d.freeCancellationHours) },
      flightRequired: d.flightRequired,
    },
  };
}

type Problems = Partial<Record<string, string>>;
/** Every save: what is there must be valid. Publish: the checklist too (contract §5). */
function problems(d: Draft, publish: boolean): Problems {
  const p: Problems = {};
  if (!d.name.trim()) p.name = "Add a name.";
  if (!d.categoryId) p.category = "Pick a category.";
  for (const x of d.prices) {
    const n = toNum(x.oneWay);
    if (x.oneWay.trim() && (n == null || Number.isNaN(n) || n <= 0 || n > TRANSFER_LIMITS.oneWayMax)) p[`price:${x.vehicleClassId}`] = "One way: more than €0, at most €100,000.";
    const rt = x.roundTrip == null || !x.roundTrip.trim() ? null : toNum(x.roundTrip);
    if (rt != null && (Number.isNaN(rt) || rt < 0)) p[`price:${x.vehicleClassId}`] = "Round trip: €0 or more.";
  }
  if (d.minNoticeHours != null) {
    const n = toNum(d.minNoticeHours);
    if (n == null || !Number.isInteger(n) || n < 0 || n > 720) p.minNotice = "0 to 720 hours.";
  }
  if (d.freeCancellationHours != null) {
    const n = toNum(d.freeCancellationHours);
    if (n == null || !Number.isInteger(n) || n < 1 || n > 168) p.freeCancel = "1 to 168 hours.";
  }
  if (d.serviceHours && d.serviceHours.from >= d.serviceHours.to) p.hours = "“To” must be after “From”.";
  if (d.kind === "CITY_TO_CITY" && d.route.fromAreaId && d.route.fromAreaId === d.route.toAreaId) p.route = "Pick two different cities.";
  zoneProblems(d.kind, d.zones, p);
  const golf = d.kind === "GOLF";
  if (golf && d.fixedPrice.trim()) {
    const n = toNum(d.fixedPrice);
    if (n == null || Number.isNaN(n) || n <= 0 || n > TRANSFER_LIMITS.oneWayMax || Math.round(n * 100) !== n * 100) p.fixedPrice = "More than €0, at most €100,000, 2 decimals.";
  }
  if (!publish) return p;
  if (!d.photos.length) p.photos = "Add a cover photo.";
  if (!routeDone(d)) p.route = d.kind === "AIRPORT" ? "Choose the airport and at least one city." : d.kind === "CITY_TO_CITY" ? "Choose the from and to cities." : d.kind === "GOLF" ? "Choose the city and the golf course." : "Choose the city.";
  if (golf && !d.fixedPrice.trim()) p.fixedPrice = "Set the golf price.";
  if (!golf && !d.prices.some((x) => x.active && (toNum(x.oneWay) ?? 0) > 0)) p.vehicles = "Turn on at least one car class with a price.";
  return p;
}
function routeDone(d: Draft) {
  const r = d.route;
  if (d.kind === "AIRPORT") return Boolean(r.airportId && r.areaIds.length);
  if (d.kind === "CITY_TO_CITY") return Boolean(r.fromAreaId && r.toAreaId && r.fromAreaId !== r.toAreaId);
  if (d.kind === "GOLF") return Boolean(r.fromAreaId && r.golfCourseId);
  return Boolean(r.areaId);
}
const secOf = (key: string): SecId => (key === "name" || key === "category" || key === "photos" || key === "short" || key === "page" ? "info" : key === "route" || key === "zones" || key.startsWith("zone:") || key.startsWith("ring:") ? "route" : key === "vehicles" || key === "fixedPrice" || key.startsWith("price:") ? "vehicles" : "rules");
// ---------------- small parts ----------------
/** The teal chip: a value set once for all transfers, in Transfer settings. */
function FromSettings() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-500/12 px-2 py-0.5 text-[calc(var(--aw-px)*11)] font-medium text-teal-700 dark:text-teal-300">
      <IconLink className="size-3" />
      From Transfer settings
    </span>
  );
}
function LabelRow({ label, chip, aside, htmlFor }: { label: string; chip?: boolean; aside?: ReactNode; htmlFor?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <label htmlFor={htmlFor} className="text-[calc(var(--aw-px)*13)] font-medium">
        {label}
      </label>
      {chip && <FromSettings />}
      {aside && <span className="ml-auto">{aside}</span>}
    </span>
  );
}
/** Radio cards: the title, one muted line, the round mark on the right. */
function RadioCards<V extends string>({ label, value, options, onChange, cols = 3 }: { label: string; value: V; options: { value: V; title: string; line: string; icon?: ReactNode }[]; onChange: (v: V) => void; cols?: number }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2.5 max-md:grid-cols-1", cols === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-w-0 items-center gap-3 rounded-[calc(var(--radius)*1.1)] border px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-foreground ring-1 ring-foreground" : "hover:bg-muted/40"
            )}
          >
            {o.icon && <span className={cn("grid size-8 shrink-0 place-items-center rounded-md", on ? "bg-foreground text-background" : "bg-muted text-muted-foreground")}>{o.icon}</span>}
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="text-[calc(var(--aw-px)*13)] font-semibold">{o.title}</span>
              <Truncate text={o.line} className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground" />
            </span>
            <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-full border", on ? "border-foreground bg-foreground" : "border-muted-foreground/40")}>
              {on && <span className="size-1.5 rounded-full bg-background" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
/** A bordered row: icon, title (+ chip), one muted line, the control on the right. */
function OptionRow({ icon, title, chip, line, control }: { icon: ReactNode; title: string; chip?: boolean; line: string; control: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-[calc(var(--radius)*1.1)] border px-3.5 py-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
        <span className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*13)] font-semibold">
          {title}
          {chip && <FromSettings />}
        </span>
        <span className={NOTE}>{line}</span>
      </span>
      {control}
    </div>
  );
}
/** One rule: title + line on the left, the control on the right (stacked on phones). */
function RuleRow({ title, line, children, error }: { title: string; line: string; children: ReactNode; error?: string }) {
  return (
    <div className="flex flex-col gap-1.5 border-b px-3.5 py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-3 max-md:flex-col max-md:items-start">
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[calc(var(--aw-px)*13)] font-semibold">{title}</span>
          <span className={NOTE}>{line}</span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center gap-2">{children}</span>
      </div>
      {error && <Err text={error} />}
    </div>
  );
}

// ---------------- page ----------------
/** New (no id) or a saved transfer (/products/transfer/{id}). */
export function TransferEditor({ id = null }: { id?: string | null }) {
  const options = useLoad<TransferOptions>(() => transferApi.options());
  const product = useLoad<TransferProduct | null>(() => (id ? transferApi.get(id) : Promise.resolve(null)), [id]);
  const failed = options.error ?? product.error;
  if (failed)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <div className="flex max-w-sm flex-col items-center gap-3 text-center">
          <IconLoadError className="size-8 text-muted-foreground" />
          <p className="font-semibold">Could not load the transfer page</p>
          <p className="text-sm text-muted-foreground">{failed}</p>
          <Button
            variant="outline"
            onClick={() => {
              options.reload();
              product.reload();
            }}
          >
            <IconRefresh />
            Try again
          </Button>
        </div>
      </div>
    );
  if (!options.data || (id && !product.data)) return <TransferSkeleton />;
  return <Editor key={product.data?.id ?? "new"} o={options.data} product={product.data} />;
}

function Editor({ o, product }: { o: TransferOptions; product: TransferProduct | null }) {
  const router = useRouter();
  const start = useMemo(() => (product ? fromProduct(product, o) : emptyDraft(o)), [o, product]);
  // Removed from Transfer settings or the car class is off (field paths, Backend a8c7721).
  const [missing, setMissing] = useState<Missing>(() => missingOf(product));
  const [d, setD] = useState<Draft>(start);
  const [saved, setSaved] = useState<Draft>(start);
  const [tried, setTried] = useState<"draft" | "publish" | null>(null);
  /** The server's 400 reasons, by field (cleared by the next save). */
  const [server, setServer] = useState<Problems>({});
  const [pending, setPending] = useState<TransferStatus | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = (text: ReactNode) => setToast({ id: ++seq.current, text });
  const s = o.defaults;
  const round: Round = { discount: s.roundTripDiscountPercent, step: s.roundingStep };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setRoute = (c: Partial<Draft["route"]>) => setD((x) => ({ ...x, route: { ...x.route, ...c } }));
  const setPrice = (id: string, c: Partial<PriceDraft>) => setD((x) => ({ ...x, prices: x.prices.map((p) => (p.vehicleClassId === id ? { ...p, ...c } : p)) }));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);

  const all = problems(d, tried === "publish");
  const shown: Problems = { ...(tried ? all : {}), ...server };
  const badBy: Partial<Record<SecId, number>> = {};
  for (const k of Object.keys(shown)) badBy[secOf(k)] = (badBy[secOf(k)] ?? 0) + 1;

  // Leaving with unsaved changes asks first (the browser too).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const cancel = () => (dirty ? setLeaving(true) : router.push("/products"));

  const save = async (status: TransferStatus) => {
    const mode = status === "PUBLISHED" ? "publish" : "draft";
    setTried(mode);
    setServer({});
    const p = problems(d, mode === "publish");
    if (Object.keys(p).length) {
      document.getElementById(`sec-${secOf(Object.keys(p)[0])}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setPending(status);
    const body = toBody(d, status);
    try {
      const files = d.photos.flatMap((f) => (f.file ? [f.file] : []));
      const kept = d.photos.flatMap((f) => (f.serverId ? [f.serverId] : []));
      const before = saved.photos.flatMap((f) => (f.serverId ? [f.serverId] : []));
      const removed = before.filter((x) => !kept.includes(x));
      const order = JSON.stringify(kept) !== JSON.stringify(before.filter((x) => kept.includes(x))) ? kept : null;
      const out = await transferApi.save(d.id, body, { files, removed, order }, (newId) => {
        // Created: the next save updates it (and the address shows the transfer's own page).
        setD((x) => ({ ...x, id: newId }));
        window.history.replaceState(window.history.state, "", transferHref(newId));
      });
      // The server's view is the truth now (its photo ids, the stored rules, the missing fields).
      const next = fromProduct(out, o);
      setD(next);
      setSaved(next);
      setMissing(missingOf(out));
      setTried(null);
      if (!d.id) window.history.replaceState(window.history.state, "", transferHref(out.id));
      const off = out.warnings?.includes("transfer_form_off") ? " The Transfer form is off in Form settings, so customers can't book it yet." : "";
      say(`${status === "PUBLISHED" ? `“${next.name}” is published.` : `“${next.name}” is saved as a draft.`}${off}`);
    } catch (e) {
      // 400 invalid_product / cannot_publish: each reason under its field (contract §5).
      const reasons = e instanceof ApiError && Array.isArray(e.data?.reasons) ? (e.data.reasons as unknown[]).filter((r): r is string => typeof r === "string") : [];
      if (reasons.length) {
        const map: Problems = {};
        for (const r of reasons) {
          // "prices[i]" counts the rows that were sent (only the priced ones).
          const k0 = transferReasonKey(r, body.prices);
          const k = k0.startsWith("zones") ? zoneReasonKey(k0, d.zones) : k0;
          const text = r.includes(":") ? r.slice(r.indexOf(":") + 1).trim() : r;
          map[k] = map[k] ? `${map[k]} ${text}` : text.charAt(0).toUpperCase() + text.slice(1) + (text.endsWith(".") ? "" : ".");
        }
        setServer(map);
        document.getElementById(`sec-${secOf(Object.keys(map)[0])}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else say(e instanceof Error ? e.message : "Not saved. Try again.");
    } finally {
      setPending(null);
    }
  };

  const spy = useSpy();
  const slug = d.slug ?? (slugify(d.name) || "your-transfer");
  const airport = o.airports.find((a) => a.id === d.route.airportId);
  const areaName = (id: string | null) => o.areas.find((a) => a.id === id)?.name ?? "";
  const areaOpts = o.areas.map((a) => ({ value: a.id, label: a.name }));
  const nightLine = s.night.enabled ? `${s.night.type === "percent" ? `+${s.night.value}%` : `+€${s.night.value}`} when the pickup is between ${s.night.from} and ${s.night.to}.` : "Off in Transfer settings.";
  const checklist = [
    { ok: Boolean(d.name.trim() && d.photos.length), text: "Name, kind and a cover photo" },
    { ok: routeDone(d), text: d.kind === "AIRPORT" ? "An airport and at least one city" : d.kind === "CITY_TO_CITY" ? "Two different cities" : d.kind === "GOLF" ? "The city and the golf course" : "A city" },
    d.kind === "GOLF" ? { ok: (toNum(d.fixedPrice) ?? 0) > 0, text: "The golf price" } : { ok: d.prices.some((x) => x.active && (toNum(x.oneWay) ?? 0) > 0), text: "At least one car class on, with a price" },
  ];

  const actions = (
    <>
      <Button variant="ghost" onClick={cancel} className="max-md:hidden">
        Cancel
      </Button>
      <Button variant="outline" onClick={() => void save("DRAFT")} disabled={Boolean(pending)}>
        {pending === "DRAFT" ? "Saving…" : "Save draft"}
      </Button>
      <Button onClick={() => void save("PUBLISHED")} disabled={Boolean(pending)}>
        {pending === "PUBLISHED" ? "Publishing…" : "Publish"}
      </Button>
    </>
  );

  return (
    <div className="pb-24 max-md:pb-28">
      {/* Header: like the day-trip editor (back link, title, one meta line); Cancel · Save draft · Publish. */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={cancel} className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9">
            <IconArrowLeft className="size-3.5" />
            Products
          </button>
          <h1 className="flex min-w-0 items-center gap-2.5 text-2xl font-semibold tracking-tight">
            <Truncate text={saved.id ? saved.name : "New transfer"} />
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[calc(var(--aw-px)*11.5)] font-medium", saved.status === "PUBLISHED" ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-800 dark:text-amber-300")}>
              {saved.status === "PUBLISHED" ? "Published" : "Draft"}
            </span>
          </h1>
          <p className="mt-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">A transfer goes from point A to point B: airport, city to city, inside a city or golf.</p>
        </div>
        <div className="flex gap-2 max-md:hidden">{actions}</div>
      </div>

      {tried && Object.keys(shown).length > 0 && (
        <p role="alert" className="mb-4 flex items-start gap-2.5 rounded-[calc(var(--radius)*1.1)] border border-destructive/40 bg-destructive/5 px-3.5 py-3 text-[calc(var(--aw-px)*13)]">
          <IconDanger className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            <b className="font-semibold">{tried === "publish" ? "Not ready to publish." : "Please check the page."}</b> {Object.values(shown).join(" ")}
          </span>
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*240)] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*200)] max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-(--aw-section-gap)">
          {/* ---- Info and images ---- */}
          <Card id="info" title="Info and images" icon={IconGallery} sub={SECS[0].sub} bad={badBy.info}>
            <Field id="t-name" help="The customer sees this name on datetrip.ma and on the form." error={shown.name}>
              <LabelRow label="Name" htmlFor="t-name" aside={<span className={cn(NOTE, "tabular-nums")}>{d.name.length} / {TRANSFER_LIMITS.name}</span>} />
              <Input id="t-name" value={d.name} maxLength={TRANSFER_LIMITS.name} placeholder="e.g. Marrakech Airport ↔ Hotel transfer" aria-invalid={shown.name ? true : undefined} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <LabelRow label="Kind" />
              <RadioCards
                label="Kind"
                value={d.kind}
                onChange={(kind: TransferKind) => set("kind", kind)}
                cols={o.kinds.length > 3 ? 2 : 3}
                options={TRANSFER_KINDS.filter((k) => o.kinds.includes(k.id)).map((k) => ({ value: k.id, title: k.name, line: k.help, icon: k.id === "AIRPORT" ? <IconAirplane className="size-4" /> : k.id === "CITY_TO_CITY" ? <IconRoute className="size-4" /> : <IconLocation className="size-4" /> }))}
              />
              <p className={NOTE}>The kind decides the Route fields and the zones below.</p>
            </div>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <Field id="t-category" label="Category" error={shown.category}>
                <OptionSelect id="t-category" value={d.categoryId ?? ""} onChange={(v) => set("categoryId", v || null)} options={categoryOptions(o.categories)} label="Category" placeholder="Pick a category" invalid={Boolean(shown.category)} />
              </Field>
              <div className="flex min-w-0 flex-col gap-1.5">
                <LabelRow label="Booking form" chip />
                <span className="flex h-8 items-center gap-2 rounded-lg border bg-muted/40 px-2.5 text-[calc(var(--aw-px)*13)] text-muted-foreground max-md:h-10">
                  <Truncate text="Transfer form · transfer.atlaswings.ma" className="min-w-0 flex-1" />
                  <IconLock className="size-3.5 shrink-0" aria-label="Set in Transfer settings" />
                </span>
              </div>
            </div>
            <Photos files={d.photos} onChange={(photos) => set("photos", photos)} error={shown.photos} />
            <Field id="t-short" label="Short description" optional error={shown.short}>
              <Textarea
                id="t-short"
                value={d.shortDescription}
                maxLength={TRANSFER_LIMITS.shortDescription}
                rows={3}
                placeholder="e.g. Private car between the airport and your hotel or riad. Fixed price, no meter."
                onChange={(e) => set("shortDescription", e.target.value)}
                className="w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              />
            </Field>
          </Card>

          {/* ---- Route ---- */}
          <Card id="route" title="Route" icon={IconRoute} sub={SECS[1].sub} bad={badBy.route} error={shown.route}>
            {(missing.route.size > 0 || missing.areas.size > 0) && (
              <p role="note" className="flex items-start gap-2 rounded-[calc(var(--radius)*1.1)] border border-amber-500/40 bg-amber-500/8 px-3 py-2 text-[calc(var(--aw-px)*12.5)] text-amber-800 dark:text-amber-300">
                <IconDanger className="mt-0.5 size-4 shrink-0" />
                <span>
                  {[
                    missing.route.has("airportId") && "the airport",
                    missing.areas.size > 0 && (missing.areas.size === 1 ? "1 city" : `${missing.areas.size} cities`),
                    (missing.route.has("fromAreaId") || missing.route.has("toAreaId") || missing.route.has("areaId")) && "a city",
                  ]
                    .filter(Boolean)
                    .join(" and ")
                    .replace(/^./, (c) => c.toUpperCase())}{" "}
                  {missing.route.size + missing.areas.size === 1 ? "was" : "were"} removed from Transfer settings. Pick others (or remove them) before you publish.
                </span>
              </p>
            )}
            {d.kind === "AIRPORT" ? (
              <>
                <div className="grid grid-cols-2 items-start gap-4 max-md:grid-cols-1">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <LabelRow label="Airport" chip htmlFor="t-airport" />
                    <OptionSelect id="t-airport" value={d.route.airportId ?? ""} onChange={(v) => setRoute({ airportId: v || null })} options={o.airports.map((a) => ({ value: a.id, label: `${a.name} · ${a.code}` }))} label="Airport" placeholder="Pick an airport" />
                    {airport && <p className={NOTE}>{airport.fee ? `Airport fee €${airport.fee} (Transfer settings) is not added: the fixed price is what the customer pays.` : "No airport fee (set in Transfer settings)."}</p>}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <LabelRow label="Direction" />
                    <Segmented<TransferDirection>
                      label="Direction"
                      value={d.route.direction}
                      onChange={(direction) => setRoute({ direction })}
                      options={[
                        { value: "BOTH", label: "Both ways" },
                        { value: "FROM_AIRPORT", label: "From the airport" },
                        { value: "TO_AIRPORT", label: "To the airport" },
                      ]}
                      className="self-start"
                    />
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <LabelRow label="Cities served" chip />
                  <CityChips value={d.route.areaIds} options={o.areas} gone={missing.areas} onChange={(areaIds) => setRoute({ areaIds })} />
                  <p className={NOTE}>Only cities from the service area. A place outside them shows “Ask us on WhatsApp”.</p>
                </div>
              </>
            ) : d.kind === "CITY_TO_CITY" ? (
              <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <LabelRow label="From" chip htmlFor="t-from" />
                  <OptionSelect id="t-from" value={d.route.fromAreaId ?? ""} onChange={(v) => setRoute({ fromAreaId: v || null })} options={areaOpts} label="From" placeholder="Pick a city" />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <LabelRow label="To" chip htmlFor="t-to" />
                  <OptionSelect id="t-to" value={d.route.toAreaId ?? ""} onChange={(v) => setRoute({ toAreaId: v || null })} options={areaOpts.filter((a) => a.value !== d.route.fromAreaId)} label="To" placeholder="Pick a city" />
                </div>
                <div className="col-span-full">
                  <OptionRow
                    icon={<IconRepeat className="size-4" />}
                    title="Both ways"
                    line={
                      d.route.fromAreaId && d.route.toAreaId
                        ? d.route.bothWays
                          ? `${areaName(d.route.fromAreaId)} → ${areaName(d.route.toAreaId)} and ${areaName(d.route.toAreaId)} → ${areaName(d.route.fromAreaId)}, same prices.`
                          : `Only ${areaName(d.route.fromAreaId)} → ${areaName(d.route.toAreaId)}.`
                        : "On: the customer can also go from the second city to the first."
                    }
                    control={<Switch checked={d.route.bothWays} onCheckedChange={(bothWays) => setRoute({ bothWays })} aria-label="Both ways" />}
                  />
                </div>
              </div>
            ) : d.kind === "GOLF" ? (
              <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <LabelRow label="Hotel city" chip htmlFor="t-from" />
                  <OptionSelect id="t-from" value={d.route.fromAreaId ?? ""} onChange={(v) => setRoute({ fromAreaId: v || null })} options={areaOpts} label="Hotel city" placeholder="Pick a city" />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <LabelRow label="Golf course" chip htmlFor="t-golf" />
                  <OptionSelect id="t-golf" value={d.route.golfCourseId ?? ""} onChange={(v) => setRoute({ golfCourseId: v || null })} options={(o.golfCourses ?? []).map((g) => ({ value: g.id, label: g.name }))} label="Golf course" placeholder="Pick a golf course" />
                </div>
                <p className={cn(NOTE, "col-span-full")}>This product always goes to this golf course: the client does not choose one. Golf bags count as 2 bags.</p>
              </div>
            ) : (
              <div className="flex max-w-[calc(var(--aw-px)*420)] min-w-0 flex-col gap-1.5">
                <LabelRow label="City" chip htmlFor="t-area" />
                <OptionSelect id="t-area" value={d.route.areaId ?? ""} onChange={(v) => setRoute({ areaId: v || null })} options={areaOpts} label="City" placeholder="Pick a city" />
                <p className={NOTE}>Both places must be inside this city (the “In the city” limit in Transfer settings).</p>
              </div>
            )}
            <p className={cn(NOTE, "inline-flex items-center gap-1.5")}>
              <IconTick className="size-3.5" />
              {d.kind === "GOLF" ? "Price: one fixed price for the whole golf trip (see below)." : "Price: one fixed price per car class, whatever the distance."}
            </p>
            <div id="t-zones" className="flex flex-col gap-2 border-t pt-4">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[calc(var(--aw-px)*13)] font-medium">Zones</span>
<span className={NOTE}>
                  {d.kind === "AIRPORT" || d.kind === "IN_CITY"
                    ? "Draw each zone on the map, with a name and an extra price per leg. When zones overlap, the first one in the list wins. No zones = no zone check."
                    : d.kind === "GOLF"
                      ? "The pickup area: a ring around one center. No price on the ring. No ring = no zone check."
                      : "Rings around one center; each ring's price is added per leg. No rings = no zone check."}
                </span>
              </span>
              <TransferZonesBlock kind={d.kind} value={d.zones} onChange={(zones) => set("zones", zones)} err={(k) => shown[k]} invalid={Boolean(shown.zones)} />
              {shown.zones && <Err text={shown.zones} />}
            </div>
          </Card>

          {/* ---- Vehicles and prices ---- */}
          <Card id="vehicles" title={d.kind === "GOLF" ? "Price" : "Vehicles and prices"} icon={IconVehicleClasses} sub={d.kind === "GOLF" ? "One price for the whole golf trip, in euros." : SECS[2].sub} bad={badBy.vehicles} error={shown.vehicles}>
            {d.kind === "GOLF" ? (
              <Field id="t-golf-price" help="The whole golf trip: from the hotel to the golf course and back. Not per km, no car class prices." error={shown.fixedPrice}>
                <LabelRow label="Price" htmlFor="t-golf-price" />
                <MoneyBox value={d.fixedPrice} onChange={(v) => set("fixedPrice", v)} placeholder="e.g. 120" label="Golf price" invalid={Boolean(shown.fixedPrice)} className="max-w-[calc(var(--aw-px)*200)]" />
              </Field>
            ) : (
              <>
            <PriceTable d={d} o={o} round={round} setPrice={setPrice} shown={shown} gone={missing.classes} />
            <OptionRow
              icon={<IconRepeat className="size-4" />}
              title="Round trip"
              line={s.roundTrip ? `Round trip prices: one way × 2 – ${s.roundTripDiscountPercent}% (Transfer settings). Type your own to change one.` : "Off in Transfer settings: no round trips on the form."}
              control={<Switch checked={s.roundTrip && d.roundTripOn} disabled={!s.roundTrip} onCheckedChange={(v) => set("roundTripOn", v)} aria-label="Round trip" />}
            />
            <OptionRow icon={<IconMoon className="size-4" />} title="Night extra" chip line={nightLine} control={<Switch checked={s.night.enabled && d.nightExtraOn} disabled={!s.night.enabled} onCheckedChange={(v) => set("nightExtraOn", v)} aria-label="Night extra" />} />
              </>
            )}
            <OptionRow
              icon={<IconAddSquare className="size-4" />}
              title="Extras"
              chip
              line={s.extras.length ? s.extras.map((x) => `${x.name} ${x.price ? `€${x.price}` : "free"}`).join(" · ") : "None in Transfer settings."}
              control={
                <Link href={SETTINGS_HREF} className="shrink-0 rounded-sm text-[calc(var(--aw-px)*12.5)] font-medium underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring">
                  Edit
                </Link>
              }
            />
          </Card>

          {/* ---- Rules ---- */}
          <Card id="rules" title="Rules" icon={IconRules} sub={SECS[3].sub} bad={badBy.rules}>
            <div className="rounded-[calc(var(--radius)*1.1)] border">
              <RuleRow title="Service hours" line="Pickup times the form offers for this transfer." error={shown.hours}>
                <Segmented<"same" | "own">
                  label="Service hours"
                  value={d.serviceHours ? "own" : "same"}
                  onChange={(v) => set("serviceHours", v === "same" ? null : { ...s.serviceHours })}
                  options={[
                    { value: "same", label: `Same as settings · ${s.serviceHours.from === "00:00" && s.serviceHours.to >= "23:59" ? "24 h" : `${s.serviceHours.from}–${s.serviceHours.to}`}` },
                    { value: "own", label: "Set hours" },
                  ]}
                />
                {d.serviceHours && (
                  <span className="flex items-center gap-1.5">
                    <TimeSelect value={d.serviceHours.from} slots={null} onChange={(from) => set("serviceHours", { ...d.serviceHours!, from })} label="Service hours from" className="w-[calc(var(--aw-px)*92)]" />
                    <span className="text-xs text-muted-foreground">to</span>
                    <TimeSelect value={d.serviceHours.to} slots={null} onChange={(to) => set("serviceHours", { ...d.serviceHours!, to })} label="Service hours to" invalid={Boolean(shown.hours)} className="w-[calc(var(--aw-px)*92)]" />
                  </span>
                )}
              </RuleRow>
              <RuleRow title="Minimum notice" line="How long before the pickup a customer can still book." error={shown.minNotice}>
                <SameOrOwn label="Minimum notice" same={`Same · ${s.minNoticeHours} h`} value={d.minNoticeHours} fallback={String(s.minNoticeHours)} unit="h" onChange={(v) => set("minNoticeHours", v)} invalid={Boolean(shown.minNotice)} />
              </RuleRow>
              <RuleRow title="Luggage" line="Max bags per car comes from the car class. Golf bags count as 2.">
                <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
                  <IconBag className="size-3.5" />
                  From the car class
                </span>
              </RuleRow>
              <RuleRow title="Flight number" line="For pickups at the airport.">
                <OptionSelect
                  value={d.flightRequired ? "required" : "optional"}
                  onChange={(v) => set("flightRequired", v === "required")}
                  options={[
                    { value: "required", label: "Required" },
                    { value: "optional", label: "Optional" },
                  ]}
                  label="Flight number"
                  className="w-[calc(var(--aw-px)*140)]"
                />
              </RuleRow>
              <RuleRow title="Free cancellation" line="Shown on the form and in the summary." error={shown.freeCancel}>
                <SameOrOwn
                  label="Free cancellation"
                  same={s.freeCancellationHours ? `Same · ${s.freeCancellationHours} h before` : "Same · none"}
                  value={d.freeCancellationHours}
                  fallback={String(s.freeCancellationHours ?? 24)}
                  unit="h before"
                  onChange={(v) => set("freeCancellationHours", v)}
                  invalid={Boolean(shown.freeCancel)}
                />
              </RuleRow>
            </div>
            <p className={NOTE}>“Same” follows Transfer settings: if you change them there, this transfer changes too. The deposit comes from Transfer settings.</p>
          </Card>

          {/* ---- Publish ---- */}
          <Card id="publish" title="Publish" icon={IconSend} sub={SECS[4].sub}>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <div className="flex flex-col gap-2 rounded-[calc(var(--radius)*1.1)] border px-3.5 py-3">
                <span className="text-[calc(var(--aw-px)*13)] font-semibold">Status</span>
                <span className={NOTE}>{saved.status === "PUBLISHED" ? "Published: on datetrip.ma, the link works." : "Draft: hidden on datetrip.ma and the link does not work yet."}</span>
                <Segmented<TransferStatus>
                  label="Status"
                  value={saved.status}
                  onChange={(v) => v !== saved.status && void save(v)}
                  options={[
                    { value: "DRAFT", label: "Draft" },
                    { value: "PUBLISHED", label: "Published" },
                  ]}
                  className="self-start"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-2 rounded-[calc(var(--radius)*1.1)] border px-3.5 py-3">
                <span className="text-[calc(var(--aw-px)*13)] font-semibold">Booking link</span>
                <span className={NOTE}>The Book button on datetrip.ma opens the form with this transfer.</span>
                <span className="flex h-9 min-w-0 items-center gap-2 rounded-lg border bg-muted/30 pr-1 pl-2.5">
                  <Truncate text={transferLink(slug)} className="min-w-0 flex-1 font-mono text-[calc(var(--aw-px)*12)]" />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(`https://${transferLink(slug)}`).then(() => say("Link copied."), () => say("Could not copy the link."));
                    }}
                  >
                    <IconCopy />
                    Copy
                  </Button>
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2 rounded-[calc(var(--radius)*1.1)] border px-3.5 py-3">
              <span className="text-[calc(var(--aw-px)*13)] font-semibold">Before you publish</span>
              <ul className="flex flex-col gap-1.5 text-[calc(var(--aw-px)*12.5)]">
                {checklist.map((c) => (
                  <li key={c.text} className="flex items-center gap-2">
                    <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-full", c.ok ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "border border-muted-foreground/40")}>
                      {c.ok && <IconTick className="size-2.5" />}
                    </span>
                    <span className={c.ok ? undefined : "text-muted-foreground"}>
                      {c.text}
                      <span className="sr-only">{c.ok ? " (done)" : " (to do)"}</span>
                    </span>
                  </li>
                ))}
                {!o.formActive && (
                  <li className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <IconDanger className="size-4 shrink-0" />
                    <span>
                      The Transfer form is off in Form settings.{" "}
                      <Link href={SETTINGS_HREF} className="underline underline-offset-2 hover:no-underline">
                        Turn it on
                      </Link>{" "}
                      so customers can book (you can still publish).
                    </span>
                  </li>
                )}
              </ul>
            </div>
          </Card>
        </div>
        <OnThisPage spy={spy} bad={badBy} />
      </div>

      {/* Phone: Save draft and Publish stay at the bottom. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),calc(var(--aw-px)*12))] backdrop-blur md:hidden [&>*]:flex-1">{actions}</div>

      <TableToast toast={toast} onClose={() => setToast(null)} />
      {leaving && (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setLeaving(false)}
          title="Leave without saving?"
          description="Your changes to this transfer are not saved. They will be lost."
          confirmLabel="Leave"
          pendingLabel="Leaving…"
          destructive
          onConfirm={async () => {
            setLeaving(false);
            setSaved(d);
            setTimeout(() => router.push("/products"), 0);
          }}
        />
      )}
    </div>
  );
}

/** "Same · 12 h" / "Own" (+ the number box when own). */
function SameOrOwn({ label, same, value, fallback, unit, onChange, invalid }: { label: string; same: string; value: string | null; fallback: string; unit: string; onChange: (v: string | null) => void; invalid?: boolean }) {
  return (
    <>
      <Segmented<"same" | "own">
        label={label}
        value={value == null ? "same" : "own"}
        onChange={(v) => onChange(v === "same" ? null : fallback)}
        options={[
          { value: "same", label: same },
          { value: "own", label: "Own" },
        ]}
      />
      {value != null && <NumberBox value={value} onChange={onChange} unit={unit} label={`${label}, own value`} invalid={invalid} className="w-[calc(var(--aw-px)*128)]" />}
    </>
  );
}

/** Cities served: chips (× removes) and "+ Add a city" from the service area. */
function CityChips({ value, options, gone, onChange }: { value: string[]; options: { id: string; name: string }[]; gone: Set<string>; onChange: (v: string[]) => void }) {
  const free = options.filter((a) => !value.includes(a.id));
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5">
      {value.map((id) => {
        const found = options.find((a) => a.id === id);
        const removed = gone.has(id) || !found;
        const name = found?.name ?? "Removed city";
        return (
          <span key={id} title={removed ? "Removed from Transfer settings" : undefined} className={cn("inline-flex h-7 items-center gap-1 rounded-md pr-1 pl-2.5 text-[calc(var(--aw-px)*12.5)] font-medium max-md:h-9", removed ? "border border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300" : "bg-muted")}>
            {name}
            <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((x) => x !== id))} className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground max-md:size-7">
              <IconCross className="size-3" />
            </button>
          </span>
        );
      })}
      {free.length > 0 && (
        <OptionSelect value="" onChange={(v) => v && onChange([...value, v])} options={free.map((a) => ({ value: a.id, label: a.name }))} label="Add a city" placeholder="+ Add a city" className="h-7 w-auto border-dashed text-muted-foreground max-md:h-9" />
      )}
    </div>
  );
}

/** Photos: up to 10, the first is the cover. New ones show at once and upload on save. */
function Photos({ files, onChange, error }: { files: Photo[]; onChange: (f: Photo[]) => void; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const room = TRANSFER_LIMITS.photos - files.length;
    const picked = [...list].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type)).slice(0, room);
    // Uploaded when the transfer is saved (shared with day trips: POST /products/{id}/images).
    onChange([...files, ...picked.map((f, i) => ({ key: `ph-${Date.now()}-${i}`, url: URL.createObjectURL(f), file: f }))]);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline gap-2">
        <span className="text-[calc(var(--aw-px)*13)] font-medium">Photos</span>
        <span className={NOTE}>
          {files.length} of {TRANSFER_LIMITS.photos} · the first one is the cover
        </span>
      </span>
      <div className="grid grid-cols-5 gap-2.5 max-md:grid-cols-3">
        {files.map((f, i) => (
          <span key={f.key} className="group relative aspect-[4/3] overflow-hidden rounded-[calc(var(--radius)*0.9)] border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob:) */}
            <img src={f.url} alt={i === 0 ? "Cover photo" : `Photo ${i + 1}`} className="size-full object-cover" />
            {i === 0 && <span className="absolute top-1.5 left-1.5 rounded-full bg-background/90 px-2 py-0.5 text-[calc(var(--aw-px)*11)] font-semibold">Cover</span>}
            <Tip label="Remove">
              <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(files.filter((x) => x.key !== f.key))} className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-background/90 text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:size-8 max-md:opacity-100">
                <IconCross className="size-3" />
              </button>
            </Tip>
          </span>
        ))}
        {files.length < TRANSFER_LIMITS.photos && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={cn("flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-[calc(var(--radius)*0.9)] border border-dashed text-[calc(var(--aw-px)*12)] text-muted-foreground outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring", error && "border-destructive")}
          >
            <IconGalleryAdd className="size-5" />
            Add photos
            <span className="text-[calc(var(--aw-px)*11)]">JPG or PNG</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
      {error && <Err text={error} />}
    </div>
  );
}

/** Car classes: on/off, people, bags, one way and round trip (cards on phones). */
function PriceTable({ d, o, round, setPrice, shown, gone }: { d: Draft; o: TransferOptions; round: Round; setPrice: (id: string, c: Partial<PriceDraft>) => void; shown: Problems; gone: Set<string> }) {
  // A stored class no longer in the list (removed) still shows, so its price can be switched off.
  const rows = d.prices.map((p) => ({ p, v: o.vehicleClasses.find((v) => v.id === p.vehicleClassId) ?? { id: p.vehicleClassId, name: "Removed car class", active: false, maxPeople: null, maxBags: null, imageUrl: null } }));
  const roundOn = d.roundTripOn && o.defaults.roundTrip;
  const money = (p: PriceDraft, which: "oneWay" | "roundTrip", label: string) => {
    const value = which === "oneWay" ? p.oneWay : (p.roundTrip ?? autoRound(p.oneWay, round));
    return (
      <MoneyBox
        value={value}
        onChange={(v) => setPrice(p.vehicleClassId, which === "oneWay" ? { oneWay: v } : { roundTrip: v })}
        label={label}
        disabled={!p.active || (which === "roundTrip" && !roundOn)}
        invalid={which === "oneWay" && Boolean(shown[`price:${p.vehicleClassId}`])}
        placeholder={which === "roundTrip" && !roundOn ? "Off" : "0"}
      />
    );
  };
  return (
    <div className="overflow-hidden rounded-[calc(var(--radius)*1.1)] border">
      <div className="grid grid-cols-[calc(var(--aw-px)*52)_minmax(0,1fr)_calc(var(--aw-px)*84)_calc(var(--aw-px)*60)_calc(var(--aw-px)*124)_calc(var(--aw-px)*124)] items-center gap-x-3 border-b bg-muted/40 px-3.5 py-2 text-[calc(var(--aw-px)*12)] text-muted-foreground max-lg:grid-cols-[calc(var(--aw-px)*52)_minmax(0,1fr)_calc(var(--aw-px)*72)_calc(var(--aw-px)*48)_calc(var(--aw-px)*104)_calc(var(--aw-px)*104)] max-md:hidden">
        <span>On</span>
        <span>Car class</span>
        <span>People</span>
        <span>Bags</span>
        <span>One way</span>
        <span>Round trip</span>
      </div>
      {rows.map(({ p, v }) => (
        <div key={p.vehicleClassId} className="border-b last:border-b-0">
          <div
            className={cn(
              "grid grid-cols-[calc(var(--aw-px)*52)_minmax(0,1fr)_calc(var(--aw-px)*84)_calc(var(--aw-px)*60)_calc(var(--aw-px)*124)_calc(var(--aw-px)*124)] items-center gap-x-3 px-3.5 py-2.5 max-lg:grid-cols-[calc(var(--aw-px)*52)_minmax(0,1fr)_calc(var(--aw-px)*72)_calc(var(--aw-px)*48)_calc(var(--aw-px)*104)_calc(var(--aw-px)*104)]",
              "max-md:grid-cols-2 max-md:gap-y-2.5"
            )}
          >
            <span className="max-md:order-2 max-md:justify-self-end">
              <Switch checked={p.active} onCheckedChange={(active) => setPrice(p.vehicleClassId, { active })} aria-label={`Offer ${v!.name}`} />
            </span>
            <span className={cn("flex min-w-0 items-center gap-2.5 max-md:order-1", !p.active && "text-muted-foreground")}>
              <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
                {v!.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the class photo (already sized)
                  <img src={v!.imageUrl} alt="" className="size-full object-cover" />
                ) : (
                  <IconVehicleClasses className="size-4" />
                )}
              </span>
              <Truncate text={v!.name} className="text-[calc(var(--aw-px)*13)] font-semibold" />
            </span>
            <span className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:order-3">
              <IconPeople className="size-3.5" />
              {v!.maxPeople ? `up to ${v!.maxPeople}` : "—"}
            </span>
            <span className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:order-4">
              <IconBag className="size-3.5" />
              {v!.maxBags ?? "—"}
              <span className="md:hidden">bags</span>
            </span>
            <span className="flex flex-col gap-1 max-md:order-5">
              <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground md:hidden">One way</span>
              {money(p, "oneWay", `${v!.name}, one way price`)}
            </span>
            <span className="flex flex-col gap-1 max-md:order-6">
              <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground md:hidden">Round trip</span>
              {money(p, "roundTrip", `${v!.name}, round trip price`)}
            </span>
          </div>
          {shown[`price:${p.vehicleClassId}`] ? (
            <div className="px-3.5 pb-2.5">
              <Err text={shown[`price:${p.vehicleClassId}`]!} />
            </div>
          ) : gone.has(p.vehicleClassId) || !v!.active ? (
            <p role="note" className="flex items-center gap-1.5 px-3.5 pb-2.5 text-[calc(var(--aw-px)*11.5)] text-amber-700 dark:text-amber-400">
              <IconDanger className="size-3.5 shrink-0" />
              This car class was removed or is off in Vehicle classes. Switch it off here, or turn it back on there.
            </p>
          ) : null}
        </div>
      ))}
      <p className={cn(NOTE, "flex items-center gap-1.5 border-t bg-muted/20 px-3.5 py-2")}>
        <IconBuildings className="size-3.5 shrink-0" />
        <Truncate text="Car classes, photos, people and bags come from Products › Vehicle classes. Off = not offered for this transfer." />
      </p>
    </div>
  );
}

// ---------------- section menu ----------------
/** The box that scrolls the page (the app shell may scroll an inner box, not the window). */
function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement as HTMLElement;
}
/** The app's sticky top bar height, so the menu sticks just under it. */
function useBarHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const bar = [...document.querySelectorAll("header")].find((e) => getComputedStyle(e).position === "sticky");
    if (!bar) return;
    const ro = new ResizeObserver(() => setH(Math.round(bar.getBoundingClientRect().height)));
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);
  return h;
}
type Spy = { current: SecId; jump: (id: SecId) => void };
/** The section on screen: the last one whose top passed under the top bar (a click wins until the user scrolls). */
function useSpy(): Spy {
  const [current, setCurrent] = useState<SecId>("info");
  const pinned = useRef(false);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (pinned.current) return;
      let on: SecId = "info";
      let box: HTMLElement | null = null;
      for (const s of SECS) {
        const el = document.getElementById(`sec-${s.id}`);
        if (el && el.getBoundingClientRect().top <= 140) on = s.id;
        if (el && !box) box = scrollParent(el);
      }
      // At the bottom of the page: the last section (it may never reach the line).
      if (box && box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 4) on = SECS[SECS.length - 1].id;
      setCurrent(on);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const release = () => {
      pinned.current = false;
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchstart", release, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
    };
  }, []);
  return {
    current,
    jump: (id) => {
      pinned.current = true;
      setCurrent(id);
      document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  };
}

/** "On this page" (like the day-trip editor's section menu) and what the teal chip means. */
function OnThisPage({ spy: { current, jump }, bad }: { spy: Spy; bad: Partial<Record<SecId, number>> }) {
  const [open, setOpen] = useState(true);
  const bar = useBarHeight();
  return (
    <aside style={{ top: bar + 16 }} className="sticky flex flex-col gap-5 max-md:hidden">
      <nav aria-label="On this page">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((x) => !x)}
          className="flex h-9 w-full items-center gap-2.5 rounded-(--radius-control) px-1 text-[calc(var(--aw-px)*13)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconSections className="size-4" />
          <span className="flex-1 text-left">On this page</span>
          <IconChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
        {open && (
          <ul className="mt-1 ml-[calc(var(--aw-px)*9)] border-l">
            {SECS.map((s) => {
              const on = current === s.id;
              const Icon = s.icon;
              return (
                <li key={s.id} className="relative">
                  {on && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-px w-0.5 rounded-full bg-foreground" />}
                  <button
                    type="button"
                    onClick={() => jump(s.id)}
                    aria-current={on ? "true" : undefined}
                    className={cn("flex h-9 w-full items-center gap-2.5 rounded-(--radius-control) pr-1 pl-4 text-left text-[calc(var(--aw-px)*13)] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", on ? "font-medium text-foreground" : "text-muted-foreground")}
                  >
                    <Icon className="size-4" strong={on} />
                    <Truncate text={s.label} className="min-w-0 flex-1" />
                    {bad[s.id] ? (
                      <span aria-label={`${bad[s.id]} to fix`} className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*12)] font-semibold text-destructive tabular-nums">
                        <IconDanger className="size-3.5" />
                        {bad[s.id]}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
      <div className="flex flex-col items-start gap-1.5 border-t pt-4">
        <FromSettings />
        <p className={NOTE}>= set once for all transfers, in Configuration › Form settings › Transfer.</p>
        <Link href={SETTINGS_HREF} className="rounded-sm text-[calc(var(--aw-px)*12.5)] font-medium underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring">
          Open Transfer settings
        </Link>
      </div>
    </aside>
  );
}

// ---------------- loader ----------------
/** The loader: the same header, sections and menu as the page, as bones. */
export function TransferSkeleton() {
  const title = (w: number) => (
    <span className="flex items-center gap-3">
      <span className="flex items-center gap-2">
        <Bone w={16} h={16} r={4} />
        <Bone w={w} h={13} />
      </span>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </span>
  );
  const field = (w: number, h = 32, i = 0) => (
    <span key={i} className="flex min-w-0 flex-col gap-2">
      <Bone w={w} h={10} />
      <Bone w="100%" h={h} r={8} />
    </span>
  );
  return (
    <div className="pb-24" aria-busy="true" aria-label="Loading the transfer page">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Bone w={70} h={10} />
          <span className="flex items-center gap-2.5">
            <Bone w={170} h={22} />
            <Bone w={44} h={18} r={9} />
          </span>
          <Bone w={340} h={10} />
        </div>
        <span className="flex gap-2 max-md:hidden">
          <Bone w={64} h={32} r={8} />
          <Bone w={92} h={32} r={8} />
          <Bone w={72} h={32} r={8} />
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*240)] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*200)] max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-(--aw-section-gap)">
          <div className="flex flex-col gap-4">
            {title(120)}
            <Bone w={160} h={9} />
            {field(44)}
            <span className="flex flex-col gap-2">
              <Bone w={32} h={10} />
              <span className="grid grid-cols-3 gap-2.5 max-md:grid-cols-1">
                {[0, 1, 2].map((i) => (
                  <Bone key={i} w="100%" h={54} r={10} />
                ))}
              </span>
            </span>
            <span className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              {field(64, 32, 1)}
              {field(90, 32, 2)}
            </span>
            <span className="flex flex-col gap-2">
              <Bone w={120} h={10} />
              <span className="grid grid-cols-5 gap-2.5 max-md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="aspect-[4/3] animate-pulse rounded-[calc(var(--radius)*0.9)] border border-dashed bg-muted/30 motion-reduce:animate-none" />
                ))}
              </span>
            </span>
            {field(110, 76, 3)}
          </div>
          <div className="flex flex-col gap-4">
            {title(56)}
            <span className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              {field(60, 32, 4)}
              {field(70, 32, 5)}
            </span>
            {field(96, 40, 6)}
          </div>
          <div className="flex flex-col gap-4">
            {title(140)}
            <span className="flex flex-col overflow-hidden rounded-[calc(var(--radius)*1.1)] border">
              {[0, 1, 2].map((i) => (
                <span key={i} className="flex items-center gap-3 border-b px-3.5 py-3 last:border-b-0">
                  <Bone w={36} h={20} r={10} />
                  <Bone w={32} h={32} r={6} />
                  <Bone w={90} h={11} />
                  <span className="flex-1" />
                  <span className="flex gap-3 max-md:hidden">
                    <Bone w={110} h={32} r={8} />
                    <Bone w={110} h={32} r={8} />
                  </span>
                </span>
              ))}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-2 max-md:hidden">
          <Bone w={110} h={12} />
          {SECS.map((s, i) => (
            <span key={s.id} className="ml-4 flex items-center gap-2.5 py-2">
              <Bone w={16} h={16} r={4} />
              <Bone w={70 + ((i * 23) % 50)} h={11} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
