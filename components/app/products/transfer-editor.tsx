"use client";

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { OptionSelect } from "@/components/app/data-table/option-select";
import { Bone } from "@/components/app/data-table/parts";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconDanger, IconInfo, IconLoadError, IconRefresh } from "@/components/app/icons";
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
  IconCross,
  IconGallery,
  IconLink,
  IconLocation,
  IconMoon,
  IconPeople,
  IconRepeat,
  IconRoute,
  IconRules,
  IconTick,
  IconVehicleClasses,
} from "./icons";
import { BlockTitle, Card, Err, Field, MoneyBox, NOTE, NumberBox, TimeSelect } from "./product-fields";
import { CarThumb } from "@/components/app/products/car-panel";
import { Segmented } from "./product-option-more";
import { emptyZones, TransferZonesBlock, zoneProblems, zoneReasonKey, zonesBody, zonesDraft, type ZonesDraft } from "./transfer-zones";
import { categoryOptions, useLoad } from "./parts";
import { usePrefs } from "@/components/app/preferences-provider";
import { EditorFrame, TabsFlag, useEditorNav, useLeaveGuard, type ShellSection } from "./editor-shell";
import { useBookingLink, type LinkProduct } from "./booking-link";
import { fileItems, ImageGallery } from "./image-gallery";
import type { ImageItem } from "./product-model";

// Products › New product › Transfer (design/transfer-product, owner v1): the day-trip editor's shell (editor-shell.tsx:
// header, sections with an icon, the section menu on the right, "Product page in tabs" = one section at a time in a
// fixed frame with Previous / Next; the same Info grid with the cover card on the right). One fixed price per car class
// (no distance mode); the deposit comes from Form settings › Transfer form. Teal "From Transfer settings" = set once
// for all transfers: the product only picks from it or follows it.

type SecId = "info" | "route" | "vehicles" | "rules";
const SECS: (ShellSection<SecId> & { sub: string })[] = [
  { id: "info", label: "Info and images", icon: IconGallery, sub: "What the customer sees first." },
  { id: "route", label: "Route", icon: IconRoute, sub: "Where this transfer goes. Places come from Transfer settings." },
  { id: "vehicles", label: "Vehicles and prices", icon: IconVehicleClasses, sub: "Which cars you offer and the price for each, in euros." },
  { id: "rules", label: "Rules", icon: IconRules, sub: "Leave “Same” to follow Transfer settings." },
];
const SETTINGS_HREF = "/configuration/form-settings?tab=transfer";

// ---------------- draft ----------------
type PriceDraft = { vehicleClassId: string; active: boolean; oneWay: string; /** null = follows one way × 2. */ roundTrip: string | null };
type Draft = {
  id: string | null;
  status: TransferStatus;
  name: string;
  kind: TransferKind;
  categoryId: string | null;
  shortDescription: string;
  /** A short message at the top of the transfer form ("" = no box). */
  infoBox: string;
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
  /** The day-trip gallery's items: "ok" = on the server (id), "staged" = a new file, uploaded on save. */
  photos: ImageItem[];
  /** Show the cover photo on the transfer form. null = the server has no such key yet: no switch, nothing sent. */
  showPhoto: boolean | null;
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
    infoBox: "",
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
    showPhoto: true,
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
    infoBox: p.infoBox ?? "",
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
    photos: [...p.images].sort((a, b) => a.position - b.position).map((im) => ({ key: im.id, id: im.id, url: im.url, state: "ok" as const })),
    showPhoto: typeof p.showPhotoOnForm === "boolean" ? p.showPhotoOnForm : null,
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
type Round = { step: number };
/** The round trip the form uses when the owner types none: one way × 2 (owner 2026-12-31, server 4de479d: no discount any more). */
const autoRound = (oneWay: string, r: Round) => {
  const n = toNum(oneWay);
  return n == null || Number.isNaN(n) || n <= 0 ? "" : String(autoRoundTrip(n, 0, r.step));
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
    infoBox: d.infoBox.trim() || null,
    slug: d.slug,
    labelIds: [],
    destinationIds: [],
    route,
    zones: zonesBody(d.kind, d.zones),
    // Only the classes with a one-way price (the server wants more than €0 on every row it gets).
    // A typed round trip is sent; an empty one = null (the form uses one way × 2).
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
    // Saved transfer: sent when the server knows the key. New one: only "off" is sent (on is the server's
    // default), so a server without the key still takes a normal create.
    ...(d.showPhoto === null || (d.id === null && d.showPhoto) ? {} : { showPhotoOnForm: d.showPhoto }),
  };
}

type Problems = Partial<Record<string, string>>;
/** Every save (owner: no draft, a transfer is public once created): what a published transfer needs (contract §5). */
function problems(d: Draft): Problems {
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
  if (d.infoBox.trim().length > TRANSFER_LIMITS.infoBox) p.infoBox = `${TRANSFER_LIMITS.infoBox} characters at most.`;
  if (!d.photos.some((i) => i.state !== "bad")) p.photos = "Add a cover photo.";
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
const secOf = (key: string): SecId => (key === "name" || key === "category" || key === "photos" || key === "short" || key === "infoBox" || key === "page" ? "info" : key === "route" || key === "zones" || key.startsWith("zone:") || key.startsWith("ring:") ? "route" : key === "vehicles" || key === "fixedPrice" || key.startsWith("price:") ? "vehicles" : "rules");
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
/** Each kind's icon (the Kind select, in the trigger and the list). */
function kindIcon(kind: TransferKind) {
  return kind === "AIRPORT" ? <IconAirplane className="size-4" /> : kind === "CITY_TO_CITY" ? <IconRoute className="size-4" /> : <IconLocation className="size-4" />;
}
/** A flat row (owner: no cards, like the day-trip editor): icon + title (+ chip), one muted line, the control on the
 *  right; rows in a group are split by a thin line. */
function OptionRow({ icon, title, chip, line, control }: { icon: ReactNode; title: string; chip?: boolean; line: string; control: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b py-3 first:pt-0 last:border-b-0 last:pb-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
        <span className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*13)] font-semibold">
          <span className="text-muted-foreground [&>svg]:size-4">{icon}</span>
          {title}
          {chip && <FromSettings />}
        </span>
        <span className={NOTE}>{line}</span>
      </span>
      {control}
    </div>
  );
}
/** One rule (flat): title + line on the left, the control on the right (stacked on phones); a thin line between rules. */
function RuleRow({ title, line, children, error }: { title: string; line: string; children: ReactNode; error?: string }) {
  return (
    <div className="flex flex-col gap-1.5 border-b py-3 first:pt-0 last:border-b-0 last:pb-0">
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

/** Owner (30 Dec): beside the cover photo, whether the transfer form shows it. Without a photo: off-limits. */
function PhotoOnForm({ on, hasPhoto, changed, onChange }: { on: boolean; hasPhoto: boolean; changed?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="mt-2 flex items-center gap-3 border-t pt-3">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
        <label htmlFor="t-photo-on-form" className={cn("flex items-center gap-1.5 text-[calc(var(--aw-px)*13)] font-semibold", !hasPhoto && "text-muted-foreground")}>
          Show the photo on the form
          {changed && <span role="img" aria-label="Not saved" className="size-[calc(var(--aw-px)*5)] shrink-0 rounded-full bg-amber-500" />}
        </label>
        <span className={NOTE}>{hasPhoto ? "Off: the transfer form hides it. The photo stays saved for your websites." : "Add a photo first."}</span>
      </span>
      <span className={cn("inline-flex shrink-0 rounded-[calc(var(--aw-px)*10)]", changed && "ring-3 ring-amber-500/25")}>
        <Switch id="t-photo-on-form" checked={on} disabled={!hasPhoto} onCheckedChange={onChange} />
      </span>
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
  const [tried, setTried] = useState(false);
  /** The server's 400 reasons, by field (cleared by the next save). */
  const [server, setServer] = useState<Problems>({});
  const [pending, setPending] = useState(false);
  /**
   * Owner: no draft. A new transfer is made public by its first save; if that save stopped half way (created, but a
   * photo did not upload), it stays switched off and the next save publishes it. A saved transfer keeps its on/off
   * (the Active switch in the products table): saving never switches it back on.
   */
  const [goLive, setGoLive] = useState(!product);
  const createdId = useRef<string | null>(null);
  /** Where "Leave without saving?" goes (a link or ← Products). */
  const [leaving, setLeaving] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const seq = useRef(0);
  const say = (text: ReactNode) => setToast({ id: ++seq.current, text });
  const link = useBookingLink(say, { preload: true });
  const s = o.defaults;
  const round: Round = { step: s.roundingStep };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setRoute = (c: Partial<Draft["route"]>) => setD((x) => ({ ...x, route: { ...x.route, ...c } }));
  const setPrice = (id: string, c: Partial<PriceDraft>) => setD((x) => ({ ...x, prices: x.prices.map((p) => (p.vehicleClassId === id ? { ...p, ...c } : p)) }));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);

  const all = problems(d);
  const shown: Problems = { ...(tried ? all : {}), ...server };
  const badBy: Partial<Record<SecId, number>> = {};
  for (const k of Object.keys(shown)) badBy[secOf(k)] = (badBy[secOf(k)] ?? 0) + 1;

  // The day-trip editor's shell: the section menu / tabs, Previous / Next, the fixed frame (editor-shell.tsx).
  const editor = useEditorNav(SECS);
  const { tabs, nav, only, top } = editor;
  // Leaving with unsaved changes asks first: the browser, and every link inside the app.
  useLeaveGuard(dirty, (href) => setLeaving(href));
  const cancel = () => (dirty ? setLeaving("/products") : router.push("/products"));
  // New photos stay in the browser (a preview) and go up on save; `cover` = the first one replaces the cover.
  const upload = (files: File[], opts?: { cover?: boolean }) => {
    const shown = d.photos.filter((i) => i.state !== "bad");
    const old = opts?.cover ? shown[0] : undefined;
    const room = TRANSFER_LIMITS.photos - shown.length + (old ? 1 : 0);
    const { items } = fileItems(files.slice(0, Math.max(0, room)), true);
    setD((x) => ({ ...x, photos: opts?.cover ? [...items, ...x.photos.filter((i) => i.key !== old?.key)] : [...x.photos, ...items] }));
  };

  const save = async () => {
    if (pending) return;
    const status: TransferStatus = goLive ? "PUBLISHED" : saved.status;
    setTried(true);
    setServer({});
    const p = problems(d);
    if (Object.keys(p).length) {
      // The first section with a problem (tabs: open it; one page: scroll to it).
      const first = SECS.find((x) => Object.keys(p).some((k) => secOf(k) === x.id));
      if (first) nav.jump(first.id);
      return;
    }
    setPending(true);
    const body = toBody(d, status);
    try {
      const files = d.photos.flatMap((f) => (f.state === "staged" && f.file ? [f.file] : []));
      const kept = d.photos.flatMap((f) => (f.state === "ok" && f.id ? [f.id] : []));
      const before = saved.photos.flatMap((f) => (f.id ? [f.id] : []));
      const removed = before.filter((x) => !kept.includes(x));
      const order = JSON.stringify(kept) !== JSON.stringify(before.filter((x) => kept.includes(x))) ? kept : null;
      const slots = d.photos.flatMap((f) => (f.state === "ok" && f.id ? [f.id] : f.state === "staged" && f.file ? [null] : []));
      const out = await transferApi.save(d.id, body, { files, removed, order, slots }, (newId) => {
        // Created (switched off until its photos are up): the next save updates it, and the address shows its page.
        createdId.current = newId;
        setD((x) => ({ ...x, id: newId }));
        setSaved((x) => ({ ...x, id: newId }));
        window.history.replaceState(window.history.state, "", transferHref(newId));
      });
      // The server's view is the truth now (its photo ids, the stored rules, the missing fields).
      const next = fromProduct(out, o);
      setD(next);
      setSaved(next);
      setMissing(missingOf(out));
      setTried(false);
      setGoLive(false);
      if (!d.id) window.history.replaceState(window.history.state, "", transferHref(out.id));
      const off = out.warnings?.includes("transfer_form_off") ? " The Transfer form is off in Form settings, so customers can't book it yet." : "";
      say(`${goLive ? `“${next.name}” is created.` : out.status === "PUBLISHED" ? "Saved." : `Saved. “${next.name}” stays off (turn it on in the products list).`}${off}`);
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
        nav.jump(secOf(Object.keys(map)[0]));
      } else if (goLive && createdId.current) {
        // Created, but a photo did not upload: it stays switched off (never public without its cover).
        say(`“${d.name.trim()}” is saved but stays off: a photo did not upload (${e instanceof Error ? e.message : "error"}). Save again to finish and make it public.`);
      } else say(e instanceof Error ? e.message : "Not saved. Try again.");
    } finally {
      setPending(false);
    }
  };

  const slug = d.slug ?? (slugify(d.name) || "your-transfer");
  // The booking link (live bug: the Transfer form needs the brand): the day-trip link logic (booking-link.tsx):
  // one active brand = its link; several = Copy asks which brand; none = said so.
  const linkProduct: LinkProduct = {
    id: d.id ?? "new",
    name: d.name.trim() || "This transfer",
    active: saved.status === "PUBLISHED",
    link: (brand) => transferLink(slug, brand),
  };
  const airport = o.airports.find((a) => a.id === d.route.airportId);
  const areaName = (id: string | null) => o.areas.find((a) => a.id === id)?.name ?? "";
  const areaOpts = o.areas.map((a) => ({ value: a.id, label: a.name }));
  const nightLine = s.night.enabled ? `${s.night.type === "percent" ? `+${s.night.value}%` : `+€${s.night.value}`} when the pickup is between ${s.night.from} and ${s.night.to}.` : "Off in Transfer settings.";

  // The unsaved-changes bar (the day-trip editor's): under the page (one page) or under Previous / Next (tabs).
  // Phones keep their own bottom bar (the one main button).
  const blocked = tried && Object.keys(shown).length > 0;
  const badCount = Object.keys(badBy).length;
  const discard = () => {
    setD(saved);
    setTried(false);
    setServer({});
  };
  // The day-trip editor's labels: "Create product" first, then "Save" (header) / "Save changes" (the bar).
  const isNew = !saved.id || goLive;
  const saveBar = (dirty || blocked) && (
    <div
      role="region"
      aria-label="Unsaved changes"
      className={cn("z-20 flex items-center justify-between gap-3 rounded-[calc(var(--radius)*1.2)] border bg-background py-2.5 pr-3 pl-3.5 text-[calc(var(--aw-px)*13)] shadow-lg max-md:hidden", tabs ? "mt-3 md:shadow-sm" : "sticky bottom-4 mt-6 mr-[calc(var(--aw-px)*264)] max-lg:mr-[calc(var(--aw-px)*224)]")}
    >
      <span className="inline-flex items-center gap-2">
        {blocked ? <IconDanger className="size-4 flex-none text-destructive" /> : <IconInfo className="size-4 flex-none text-amber-500" />}
        {blocked ? (
          <span>
            <b className="font-semibold">{badCount === 1 ? "1 section" : `${badCount} sections`} to fix</b> before saving
          </span>
        ) : (
          <span>
            <b className="font-semibold">Changes</b> not saved
          </span>
        )}
      </span>
      <span className="flex gap-1.5">
        <Button variant="ghost" size="sm" onClick={discard} disabled={Boolean(pending)}>
          Discard
        </Button>
        <Button size="sm" onClick={() => void save()} disabled={pending || blocked}>
          {pending ? "Saving…" : isNew ? "Create product" : "Save changes"}
        </Button>
      </span>
    </div>
  );

  const actions = (
    <>
      <Button variant="ghost" onClick={cancel} className="max-md:hidden">
        Cancel
      </Button>
      {saved.id && !goLive && (
        <Tip label="Open booking form">
          <Button variant="outline" size="icon" aria-label="Open booking form" onClick={() => void link.open(linkProduct)} className="max-md:hidden">
            <IconLink />
          </Button>
        </Tip>
      )}
      <Button onClick={() => void save()} disabled={pending || (!isNew && !dirty)}>
        {pending ? (isNew ? "Creating…" : "Saving…") : isNew ? "Create product" : "Save"}
      </Button>
    </>
  );

  return (
    // data-aw-product-tabs: the day-trip editor's frame (shell.css): tab mode fills the screen, only the content scrolls.
    <div className={cn(tabs ? "flex flex-1 flex-col pb-4 md:min-h-0" : "pb-24", "max-md:pb-28")} style={{ "--sec-offset": `${top.offset}px` } as CSSProperties} data-aw-product-tabs={tabs || undefined}>
      {/* Header: like the day-trip editor (back link, title, one meta line); Cancel · booking form · Create / Save. */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={cancel} className="mb-1.5 inline-flex items-center gap-1 rounded-sm text-[calc(var(--aw-px)*12.5)] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9">
            <IconArrowLeft className="size-3.5" />
            Products
          </button>
          <h1 className="flex min-w-0 items-center gap-2.5 text-2xl font-semibold tracking-tight">
            <Truncate text={saved.id && !goLive ? saved.name : "New transfer"} />
          </h1>
          {/* The day-trip editor's meta line: on / off (the products list's Active switch), else what a transfer is. */}
          <p className="mt-1 flex min-w-0 items-center gap-1 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap text-muted-foreground">
            {saved.id && !goLive ? (
              <>
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <span className={cn("size-2 rounded-full", saved.status === "PUBLISHED" ? "bg-emerald-500" : "bg-muted-foreground/50")} />
                  {saved.status === "PUBLISHED" ? "Active" : "Off"}
                </span>
                <span className="min-w-0 truncate">· {TRANSFER_KINDS.find((k) => k.id === saved.kind)?.name ?? "Transfer"}</span>
              </>
            ) : (
              <span className="min-w-0 truncate">Not saved yet. A transfer goes from point A to point B: airport, city to city, inside a city or golf.</span>
            )}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5 max-md:hidden">
          <div className="flex gap-2">{actions}</div>
          {!o.formActive && <FormOffLine />}
        </div>
      </div>
      {!o.formActive && <FormOffLine className="-mt-3 mb-4 md:hidden" />}
      {/* Created, but a photo did not upload: switched off until the next save finishes (never public without its cover). */}
      {goLive && saved.id && (
        <p role="status" className="mb-4 flex items-start gap-2.5 rounded-[calc(var(--radius)*1.1)] border border-amber-500/40 bg-amber-500/8 px-3.5 py-3 text-[calc(var(--aw-px)*13)] text-amber-800 dark:text-amber-300">
          <IconDanger className="mt-0.5 size-4 shrink-0" />
          <span>
            <b className="font-semibold">Saved, but switched off.</b> A photo did not upload, so the transfer is not public yet. Check the photos and press Create product again.
          </span>
        </p>
      )}

      {tried && Object.keys(shown).length > 0 && (
        <p role="alert" className="mb-4 flex items-start gap-2.5 rounded-[calc(var(--radius)*1.1)] border border-destructive/40 bg-destructive/5 px-3.5 py-3 text-[calc(var(--aw-px)*13)]">
          <IconDanger className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            <b className="font-semibold">Please check the page.</b> {Object.values(shown).join(" ")}
          </span>
        </p>
      )}

      <EditorFrame
        sections={SECS}
        editor={editor}
        bad={badBy}
        navTitle="On this page"
        saveBar={saveBar}
        aside={
          <div className="flex flex-col items-start gap-1.5 border-t pt-4">
            <FromSettings />
            <p className={NOTE}>= set once for all transfers, in Configuration › Form settings › Transfer form.</p>
            <Link href={SETTINGS_HREF} className="rounded-sm text-[calc(var(--aw-px)*12.5)] font-medium underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring">
              Open Transfer settings
            </Link>
          </div>
        }
      >
          {/* ---- Info and images ---- */}
          <div className={only("info")}>
          <Card id="info" title="Info and images" icon={IconGallery} sub={SECS[0].sub} bad={badBy.info}>
            {/* The day-trip Info grid (owner): the fields left (2/3), the cover card and the photos right (1/3). */}
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch gap-6 max-md:grid-cols-1 max-md:gap-5">
            <div className="flex min-w-0 flex-col gap-4">
            <Field id="t-name" help="The customer sees this name on daytrip.ma and on the form." error={shown.name}>
              <LabelRow label="Name" htmlFor="t-name" aside={<span className={cn(NOTE, "tabular-nums")}>{d.name.length} / {TRANSFER_LIMITS.name}</span>} />
              <Input id="t-name" value={d.name} maxLength={TRANSFER_LIMITS.name} placeholder="e.g. Marrakech Airport ↔ Hotel transfer" aria-invalid={shown.name ? true : undefined} onChange={(e) => set("name", e.target.value)} />
            </Field>
            {/* Owner 2026-12-31: Category then Kind on one row (stacked on phones in that order). The booking
                form is chosen on the Add button, so its locked field is gone. */}
            <div className="grid grid-cols-2 items-start gap-4 max-md:grid-cols-1">
              <Field id="t-category" label="Category" error={shown.category}>
                <OptionSelect id="t-category" value={d.categoryId ?? ""} onChange={(v) => set("categoryId", v || null)} options={categoryOptions(o.categories)} label="Category" placeholder="Pick a category" invalid={Boolean(shown.category)} />
              </Field>
              <div className="flex min-w-0 flex-col gap-1.5">
                <LabelRow label="Kind" htmlFor="t-kind" />
                {/* Owner 2026-12-25: our standard select (was 4 cards); each kind keeps its icon. */}
                <OptionSelect
                  id="t-kind"
                  value={d.kind}
                  onChange={(v) => set("kind", v as TransferKind)}
                  label="Kind"
                  options={TRANSFER_KINDS.filter((k) => o.kinds.includes(k.id)).map((k) => ({ value: k.id, label: k.name, icon: kindIcon(k.id) }))}
                  item={(opt) => (
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid size-4 shrink-0 place-items-center">{opt.icon}</span>
                      <span className="flex min-w-0 flex-col leading-tight">
                        <span>{opt.label}</span>
                        <Truncate text={TRANSFER_KINDS.find((k) => k.id === opt.value)?.help ?? ""} className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground" />
                      </span>
                    </span>
                  )}
                />
                <p className={NOTE}>The kind decides the Route fields and the zones below.</p>
              </div>
            </div>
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
            <Field id="t-info-box" label="Info box" optional help="A short message shown at the top of the transfer form. Empty = no box." error={shown.infoBox}>
              <Textarea
                id="t-info-box"
                value={d.infoBox}
                maxLength={TRANSFER_LIMITS.infoBox}
                rows={3}
                placeholder="e.g. Your driver waits in the arrivals hall with a name sign."
                onChange={(e) => set("infoBox", e.target.value)}
                aria-invalid={shown.infoBox ? true : undefined}
                className="w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              />
            </Field>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <ImageGallery list={d.photos} setList={(next) => setD((x) => ({ ...x, photos: typeof next === "function" ? next(x.photos) : next }))} upload={upload} canUpload={false} max={TRANSFER_LIMITS.photos} createWord="the transfer" wrapSub className="md:flex-1" stagedSub={`They upload when you save. JPG, PNG or WebP, 5 MB, ${TRANSFER_LIMITS.photos} at most.`} />
              {shown.photos && <Err text={shown.photos} />}
              {d.showPhoto !== null && <PhotoOnForm on={d.showPhoto} hasPhoto={d.photos.some((i) => i.state !== "bad")} changed={saved.showPhoto !== null && saved.showPhoto !== d.showPhoto} onChange={(v) => set("showPhoto", v)} />}
            </div>
            </div>
          </Card>
          </div>

          {/* ---- Route ---- */}
          <div className={only("route")}>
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
                  {missing.route.size + missing.areas.size === 1 ? "was" : "were"} removed from Transfer settings. Pick others (or remove them) before you save.
                </span>
              </p>
            )}
            {d.kind === "AIRPORT" ? (
              <>
                <div className="grid grid-cols-2 items-start gap-4 max-lg:grid-cols-1">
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
            <div id="t-zones" className="flex flex-col gap-3">
              <BlockTitle
                icon={<IconLocation className="size-4 text-muted-foreground" />}
                title="Zones"
                sub={
                  d.kind === "AIRPORT" || d.kind === "IN_CITY"
                    ? "Draw each zone on the map, with a name and an extra price per leg. When zones overlap, the first one in the list wins. No zones = no zone check."
                    : d.kind === "GOLF"
                      ? "The pickup area: a ring around one center. No price on the ring. No ring = no zone check."
                      : "Rings around one center; each ring's price is added per leg. No rings = no zone check."
                }
              />
              <TransferZonesBlock kind={d.kind} value={d.zones} onChange={(zones) => set("zones", zones)} err={(k) => shown[k]} invalid={Boolean(shown.zones)} />
              {shown.zones && <Err text={shown.zones} />}
            </div>
          </Card>
          </div>

          {/* ---- Vehicles and prices ---- */}
          <div className={only("vehicles")}>
          <Card id="vehicles" title={d.kind === "GOLF" ? "Price" : "Vehicles and prices"} icon={IconVehicleClasses} sub={d.kind === "GOLF" ? "One price for the whole golf trip, in euros." : SECS[2].sub} bad={badBy.vehicles} error={shown.vehicles}>
            {d.kind === "GOLF" ? (
              <Field id="t-golf-price" help="The whole golf trip: from the hotel to the golf course and back. Not per km, no car class prices." error={shown.fixedPrice}>
                <LabelRow label="Price" htmlFor="t-golf-price" />
                <MoneyBox value={d.fixedPrice} onChange={(v) => set("fixedPrice", v)} placeholder="e.g. 120" label="Golf price" invalid={Boolean(shown.fixedPrice)} className="max-w-[calc(var(--aw-px)*200)]" />
              </Field>
            ) : (
              <>
            <PriceTable d={d} o={o} round={round} setPrice={setPrice} shown={shown} gone={missing.classes} />
              </>
            )}
            <BlockTitle icon={<IconAddSquare className="size-4 text-muted-foreground" />} title="Options" />
            <div className="flex flex-col">
            {d.kind !== "GOLF" && (
              <>
            <OptionRow
              icon={<IconRepeat className="size-4" />}
              title="Round trip"
              // The round trip belongs to each product now (server 4de479d): no setting can turn it off.
              line={d.roundTripOn ? "Round trip prices: one way × 2, type your own to change one." : "Off: this transfer is one way only on the form."}
              control={<Switch checked={d.roundTripOn} onCheckedChange={(v) => set("roundTripOn", v)} aria-label="Round trip" />}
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
            </div>
          </Card>
          </div>

          {/* ---- Rules ---- */}
          <div className={only("rules")}>
          <Card id="rules" title="Rules" icon={IconRules} sub={SECS[3].sub} bad={badBy.rules}>
            <div className="flex flex-col">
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
                <span className="inline-flex h-8 items-center gap-1.5 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
                  <IconBag className="size-3.5" />
                  From the car class
                </span>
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
            <p className={NOTE}>“Same” follows Transfer settings: if you change them there, this transfer changes too. The deposit comes from Form settings › Transfer form.</p>
          </Card>
          </div>

      </EditorFrame>
      {!tabs && saveBar}

      {/* Phone: the main button stays at the bottom. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),calc(var(--aw-px)*12))] backdrop-blur md:hidden [&>*]:flex-1">{actions}</div>

      <TableToast toast={toast} onClose={() => setToast(null)} />
      {link.dialog}
      {leaving && (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setLeaving(null)}
          title="Leave without saving?"
          description="Your changes to this transfer are not saved. They will be lost."
          confirmLabel="Leave"
          pendingLabel="Leaving…"
          destructive
          onConfirm={async () => {
            const to = leaving;
            setLeaving(null);
            setD(saved);
            setTimeout(() => router.push(to), 0);
          }}
        />
      )}
    </div>
  );
}

/** The Transfer form is off in Form settings: the booking link would not work (near the save button). */
function FormOffLine({ className }: { className?: string }) {
  return (
    <p role="note" className={cn("flex items-center gap-1.5 text-[calc(var(--aw-px)*12)] text-amber-700 dark:text-amber-400", className)}>
      <IconDanger className="size-3.5 shrink-0" />
      <span>
        The Transfer form is off: the link does not work.{" "}
        {/* Owner (30 Dec): the on/off is only in the Forms tab. */}
        <Link href="/configuration/form-settings?tab=forms" className="underline underline-offset-2 hover:no-underline">
          Turn it on in Forms
        </Link>
      </span>
    </p>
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

/** Car classes: on/off, people, bags, one way and round trip (cards on phones). */
function PriceTable({ d, o, round, setPrice, shown, gone }: { d: Draft; o: TransferOptions; round: Round; setPrice: (id: string, c: Partial<PriceDraft>) => void; shown: Problems; gone: Set<string> }) {
  // A stored class no longer in the list (removed) still shows, so its price can be switched off.
  const rows = d.prices.map((p) => ({ p, v: o.vehicleClasses.find((v) => v.id === p.vehicleClassId) ?? { id: p.vehicleClassId, name: "Removed car class", active: false, maxPeople: null, maxBags: null, imageUrl: null } }));
  const roundOn = d.roundTripOn;
  const money = (p: PriceDraft, which: "oneWay" | "roundTrip", label: string) => {
    const value = which === "oneWay" ? p.oneWay : (p.roundTrip ?? autoRound(p.oneWay, round));
    return (
      <MoneyBox
        value={value}
        onChange={(v) => setPrice(p.vehicleClassId, which === "oneWay" ? { oneWay: v } : { roundTrip: v })}
        label={label}
        disabled={!p.active || (which === "roundTrip" && !roundOn)}
        invalid={which === "oneWay" && Boolean(shown[`price:${p.vehicleClassId}`])}
        placeholder={which === "roundTrip" ? (!roundOn ? "Off" : autoRound(p.oneWay, round) || "0") : "0"}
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
              <CarThumb url={v!.imageUrl} size={36} />
              <Truncate text={v!.name} className="text-[calc(var(--aw-px)*13)] font-semibold" />
              {/* Min passengers of the class (owner 2026-12-31): information only, set in Vehicle classes. */}
              {v!.minCapacity != null && (
                <span title="Min passengers, set in Vehicle classes: the form shows this car from this many people." className="shrink-0 text-[calc(var(--aw-px)*11.5)] font-normal whitespace-nowrap text-muted-foreground tabular-nums">
                  from {v!.minCapacity} people
                </span>
              )}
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

// ---------------- loader ----------------
/**
 * The loader: the same header, frame and menu as the page, as bones (the day-trip editor's look). Tab mode: one
 * section (Info and images) and the footer; one page: Info, Route and the car list.
 */
export function TransferSkeleton() {
  const tabs = usePrefs().prefs.productTabs;
  const title = (w: number) => (
    <span className="flex items-center gap-3">
      <span className="flex items-center gap-2">
        <Bone w={16} h={16} r={4} />
        <Bone w={w} h={13} />
      </span>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </span>
  );
  const info = (h: number, hm: number, w: number, help?: boolean) => (
    <span className="flex h-(--h) min-w-0 flex-col gap-1.5 max-md:h-(--hm)" style={{ "--h": `calc(var(--aw-px)*${h})`, "--hm": `calc(var(--aw-px)*${hm})` } as CSSProperties}>
      <span className="flex h-[calc(var(--aw-px)*19.5)] shrink-0 items-center">
        <Bone w={w} h={10} />
      </span>
      <span className="min-h-0 flex-1 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
      {help && (
        <span className="flex h-[calc(var(--aw-px)*15.8)] shrink-0 items-center">
          <Bone w="60%" h={9} />
        </span>
      )}
    </span>
  );
  const field = (w: number, h = 32, i = 0) => (
    <span key={i} className="flex min-w-0 flex-col gap-2">
      <Bone w={w} h={10} />
      <Bone w="100%" h={h} r={8} />
    </span>
  );
  return (
    <div className={cn(tabs ? "flex flex-1 flex-col pb-4 md:min-h-0" : "pb-24", "max-md:pb-28")} aria-busy="true" aria-label="Loading the transfer page" data-aw-product-tabs={tabs || undefined}>
      {tabs && <TabsFlag />}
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
      <div className="-mx-4 mb-3 flex gap-1.5 overflow-hidden px-4 py-2 md:hidden">
        {[104, 64, 132, 56].map((w, i) => (
          <Bone key={i} w={w} h={36} r={18} />
        ))}
      </div>
      <div className={cn("grid grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*240)] items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*200)] max-md:grid-cols-1", tabs && "md:min-h-0 md:flex-1")}>
        <div className="flex min-w-0 flex-col gap-(--aw-section-gap)">
          {/* Info and images: the fields left (2/3), the cover card right (1/3), stacked on phones. */}
          <div className="flex flex-col gap-4">
            {title(120)}
            <Bone w={160} h={9} />
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch gap-6 max-md:grid-cols-1 max-md:gap-5">
              {/* Each field as high as the loaded one (desktop / phone, aw-px): label, control, help line. */}
              <div className="flex min-w-0 flex-col gap-4">
                {info(83.8, 95.8, 44, true)}
                {/* Category, then Kind with its help line (one row; stacked on phones). */}
                <span className="grid grid-cols-2 items-start gap-4 max-md:grid-cols-1">
                  {info(58.4, 69.4, 64)}
                  {info(79.2, 91.2, 36, true)}
                </span>
                {info(119.1, 139.2, 110)}
                {info(140.9, 161, 64, true)}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Bone w={56} h={10} />
                <Bone w="85%" h={9} />
                <span className="mt-1 min-h-44 flex-1 animate-pulse rounded-[calc(var(--radius)*0.9)] border border-dashed bg-muted/30 motion-reduce:animate-none" />
                {/* Show the photo on the form. */}
                <span className="mt-2 flex items-center gap-3 border-t pt-3">
                  <span className="flex h-[calc(var(--aw-px)*50)] min-w-0 flex-1 flex-col justify-center gap-1.5">
                    <Bone w={150} h={10} />
                    <Bone w="95%" h={9} />
                    <Bone w="55%" h={9} />
                  </span>
                  <Bone w={32} h={18} />
                </span>
              </div>
            </div>
          </div>
          {!tabs && (
            <>
              <div className="flex flex-col gap-4">
                {title(56)}
                <span className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
                  {field(60, 32, 5)}
                  {field(70, 32, 6)}
                </span>
                {field(96, 40, 7)}
              </div>
              <div className="flex flex-col gap-4">
                {title(140)}
                <span className="flex flex-col overflow-hidden rounded-[calc(var(--radius)*1.1)] border">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="flex items-center gap-3 border-b px-3.5 py-3 last:border-b-0">
                      <Bone w={36} h={20} r={10} />
                      <Bone w={36} h={36} r={6} />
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
            </>
          )}
        </div>
        <div className="flex flex-col max-md:hidden">
          <span className="flex h-9 items-center gap-2.5 px-1">
            <Bone w={16} h={16} r={4} />
            <Bone w={80} h={10} />
          </span>
          <div className="mt-1 ml-[calc(var(--aw-px)*9)] border-l">
            {SECS.map((x, i) => (
              <span key={x.id} className="flex h-9 items-center gap-2.5 pl-4">
                <Bone w={16} h={16} r={4} />
                <Bone w={60 + ((i * 29) % 70)} h={10} />
              </span>
            ))}
          </div>
        </div>
      </div>
      {tabs && (
        <div className="mt-4 flex items-center justify-end border-t pt-4 max-md:hidden">
          <Bone w={150} h={32} r={8} />
        </div>
      )}
    </div>
  );
}
