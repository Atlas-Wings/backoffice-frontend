"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CarThumb } from "@/components/app/products/car-panel";
import { NoticeField } from "./notice-field";
import Link from "next/link";
import * as Isx from "iconsax-react";
import { RowMenu } from "@/components/app/config/kit";
import { PaymentRuleField } from "@/components/app/payment-rule-field";
import { ruleOf, ruleText } from "@/lib/payment-rule";
import { OptionSelect, type SelectOption } from "@/components/app/data-table/option-select";
import { Truncate } from "@/components/app/data-table/truncate";
import { IconDanger, IconInfo, IconLoadError, IconRefresh, IconSuccess } from "@/components/app/icons";
import { PageHeader } from "@/components/app/page-ui";
import { useCan } from "@/components/app/permissions";
import { useLoad } from "@/components/app/products/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api, ApiError, errorMessage } from "@/lib/api";
import { CONFIG_PATHS, toList, type Brand } from "@/lib/config";
import { legalApi, type LegalRow } from "@/lib/legal";
import { PRODUCT_PATHS, type VehicleClass } from "@/lib/products";
import {
  QUOTE_PATH,
  ROUNDING_STEPS,
  TF_LIMITS,
  TRANSFER_PATH,
  TRANSFER_DEFAULTS,
  TRUST_LINE_DEFAULT,
  TYPES,
  estimateKm,
  eur,
  legPrice,
  moneyOf,
  newKey,
  normalizeTransfer,
  parsePin,
  toTransferBody,
  toTransferDraft,
  transferChanges,
  transferProblems,
  transferServerReasons,
  type DPrice,
  type QuoteAnswer,
  type TransferDraft,
  type TransferSettings,
  type TransferType,
} from "@/lib/transfer-settings";
import { cn } from "@/lib/utils";
import { BONE, NOTE_LINE, Row, Section } from "../../settings/general/parts";
import { TIMES } from "./parts";
import { Textarea } from "@/components/app/textarea";

// Configuration › Form settings › Transfer form (design/transfer-form/SPEC.md §3, §5–6, api-contract.md (a),
// approved shots backoffice/b01–b41). The Settings tab's look: sections, label left / control right, and
// changes wait in a sticky bar (Discard · Save changes) with amber rings on changed controls.
// Places, fares and extras are small inline tables (phones: they scroll sideways in their box).

export const TRANSFER_TITLE = "Form settings";
export const TRANSFER_DESCRIPTION = "Settings for the booking forms on book.atlaswings.ma and the transfer form.";

const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";
const AREA = "min-h-16 w-full resize-y rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:opacity-50 max-md:text-base dark:bg-input/30";
const px = (n: number) => `calc(var(--aw-px)*${n})`;

/** `payDefault`: Form settings' default deposit rule, as text (the "Use the default" note). */
type Loaded = { settings: TransferSettings; classes: VehicleClass[]; legal: LegalRow[]; brands: Brand[]; payDefault: string | null };

/** The last answer (this browser tab): the tab opens at once from it, then asks again. */
let cache: Loaded | null = null;
async function loadAll(): Promise<Loaded> {
  const [settings, classes, legal, brands, payDefault] = await Promise.all([
    api<unknown>(TRANSFER_PATH).then(normalizeTransfer),
    api<unknown>(PRODUCT_PATHS.classes).then((d) => toList<VehicleClass>(d)).catch(() => cache?.classes ?? []),
    legalApi.list().catch(() => cache?.legal ?? []),
    api<unknown>(CONFIG_PATHS.brands).then((d) => toList<Brand>(d)).catch(() => cache?.brands ?? []),
    api<{ payment?: { defaultRule?: unknown } }>("/config/form-settings")
      .then((f) => (f.payment?.defaultRule ? ruleText(ruleOf(f.payment.defaultRule, "none")) : null))
      .catch(() => cache?.payDefault ?? null),
  ]);
  cache = { settings, classes, legal, brands, payDefault };
  return cache;
}
/** Asked when the Form settings page opens, so the tab is ready when it is picked. */
export const preloadTransfer = () => loadAll().catch(() => null);

/** Max bags per class (vehicle-classes API: 0..60, null = no limit). */
const bagsOf = (classes: VehicleClass[]) => Object.fromEntries(classes.map((c) => [c.id, c.maxBags ?? null]));

export function TransferTab({ tabs }: { tabs: ReactNode }) {
  const res = useLoad(loadAll, [], cache);
  if (!res.data) {
    if (res.error)
      return (
        <div className="pb-4">
          <PageHeader title={TRANSFER_TITLE} description={TRANSFER_DESCRIPTION} />
          {tabs}
          <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-16 text-center text-[calc(var(--aw-px)*12.5)]">
            <IconLoadError className="mb-1 size-10 text-destructive" />
            <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the transfer settings</b>
            <p className="mb-2 max-w-sm text-muted-foreground">The server did not answer. The transfer form keeps the last saved settings.</p>
            <Button variant="outline" onClick={res.reload}>
              <IconRefresh />
              Try again
            </Button>
          </div>
        </div>
      );
    return <TransferLoader tabs={tabs} />;
  }
  return <Editor loaded={res.data} tabs={tabs} />;
}

function Editor({ loaded, tabs }: { loaded: Loaded; tabs: ReactNode }) {
  const canEdit = useCan("form-settings.edit");
  const canBags = useCan("vehicle-classes.edit");
  const [classes, setClasses] = useState(loaded.classes);
  const [saved, setSaved] = useState(loaded.settings);
  const savedDraft = useMemo(() => toTransferDraft(saved, bagsOf(classes)), [saved, classes]);
  const [draft, setDraft] = useState<TransferDraft>(savedDraft);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});

  const offered = (id: string) => classes.some((c) => c.id === id && c.active && c.capacity);
  const changes = transferChanges(draft, savedDraft);
  const issues = transferProblems(draft, offered);
  const blocked = Object.keys(issues).length > 0;
  const n = changes.size;

  useEffect(() => {
    if (!n) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [n]);

  const set = (patch: Partial<TransferDraft>, ...paths: string[]) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDone(false);
    const keys = paths.length ? paths : Object.keys(patch);
    setServer((s) => (keys.some((k) => s[k]) ? Object.fromEntries(Object.entries(s).filter(([k]) => !keys.some((p) => k === p || k.startsWith(`${p}.`)))) : s));
  };

  async function save() {
    if (pending) return;
    setTried(true);
    if (blocked) return;
    setPending(true);
    setError(null);
    try {
      const next = normalizeTransfer(await api<unknown>(TRANSFER_PATH, { method: "PUT", body: toTransferBody(draft) }));
      // Max bags live on the vehicle classes (their own API): one PUT per changed class.
      const failed: string[] = [];
      let nextClasses = classes;
      for (const c of classes) {
        const typed = draft.bags[c.id] ?? "";
        if (typed === (savedDraft.bags[c.id] ?? "")) continue;
        try {
          const done = await api<VehicleClass>(PRODUCT_PATHS.classItem(c.id), { method: "PUT", body: { name: c.name, description: c.description, capacity: c.capacity ?? null, maxBags: typed.trim() ? Number(typed) : null } });
          nextClasses = nextClasses.map((x) => (x.id === c.id ? { ...x, ...done } : x));
        } catch {
          failed.push(c.name);
        }
      }
      setClasses(nextClasses);
      setSaved(next);
      const fresh = toTransferDraft(next, bagsOf(nextClasses));
      setDraft(failed.length ? { ...fresh, bags: draft.bags } : fresh);
      if (cache) cache = { ...cache, settings: next, classes: nextClasses };
      setTried(false);
      setServer({});
      if (failed.length) setError(`The settings are saved, but not the max bags of ${failed.join(", ")}. Try again.`);
      else setDone(true);
    } catch (err) {
      const { fields, other } = transferServerReasons(err, draft);
      setServer(fields);
      setError(Object.keys(fields).length || other.length ? `Fix the fields in red.${other.length ? ` ${other.join(", ")}` : ""}` : errorMessage(err));
    }
    setPending(false);
  }

  function discard() {
    setDraft(savedDraft);
    setError(null);
    setTried(false);
    setServer({});
  }

  const shown = { ...server, ...(tried ? issues : {}) };
  return (
    <div className="pb-24 max-md:pb-36">
      <PageHeader title={TRANSFER_TITLE} description={TRANSFER_DESCRIPTION} />
      {tabs}
      {done && !n ? (
        <p role="status" className={cn(NOTE_LINE, "mb-5")}>
          <IconSuccess className="text-emerald-600 dark:text-emerald-400" />
          Saved. The transfer form uses the new settings now.
        </p>
      ) : (
        <p className="mb-5 flex items-start gap-2.5 rounded-[calc(var(--radius)*1.1)] border bg-muted/50 px-3.5 py-2.5 text-[calc(var(--aw-px)*12.5)]">
          <IconInfo className="mt-px size-4 flex-none text-sky-600 dark:text-sky-400" />
          <span>
            These settings are only for <b className="font-semibold">transfer.atlaswings.ma</b>. The server works out every price again, so a changed price is safe at once.
          </span>
        </p>
      )}
      {!canEdit && (
        <p className={cn(NOTE_LINE, "mb-5")}>
          <IconInfo className="size-4 flex-none" />
          You can see these settings. Changing them needs the Form settings › Edit permission.
        </p>
      )}
      <fieldset disabled={!canEdit || pending} className="min-w-0">
        <Body
          d={draft}
          set={set}
          changes={changes}
          issues={shown}
          classes={classes}
          legal={loaded.legal}
          canBags={canBags}
          payDefault={loaded.payDefault}
          tryBox={<TryPrice d={draft} saved={savedDraft} changed={n > 0} classes={classes} brand={loaded.brands.find((b) => b.active)?.publicId ?? loaded.brands[0]?.publicId ?? null} />}
        />
      </fieldset>

      {canEdit && n > 0 && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-20 mt-6 flex items-center justify-between gap-3 rounded-[calc(var(--radius)*1.2)] border bg-background py-2.5 pr-3 pl-3.5 text-[calc(var(--aw-px)*13)] shadow-lg max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:flex-col max-md:items-stretch"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            {error || (tried && blocked) ? <IconDanger className="size-4 flex-none text-destructive" /> : <IconInfo className="size-4 flex-none text-amber-500" />}
            {error ? (
              <span className="text-destructive">Not saved. {error}</span>
            ) : tried && blocked ? (
              <span className="text-destructive">Not saved. Fix the fields in red.</span>
            ) : (
              <span>
                <b className="font-semibold">{n === 1 ? "1 change" : `${n} changes`}</b> not saved
              </span>
            )}
          </span>
          <span className="flex gap-1.5 max-md:[&>*]:flex-1">
            <Button variant="ghost" size="sm" onClick={discard} disabled={pending}>
              Discard
            </Button>
            <Button size="sm" onClick={save} disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </span>
        </div>
      )}
      {canEdit && !n && error && (
        <p role="alert" className={cn(NOTE_LINE, "mt-4 text-destructive")}>
          <IconDanger />
          {error}
        </p>
      )}
    </div>
  );
}

// ---------- the sections (the page, and the loader with `bones`) ----------

type BodyProps = {
  d: TransferDraft;
  set?: (patch: Partial<TransferDraft>, ...paths: string[]) => void;
  changes?: Set<string>;
  issues?: Record<string, string>;
  classes: VehicleClass[];
  legal?: LegalRow[];
  canBags?: boolean;
  /** Form settings' default deposit rule, as text. */
  payDefault?: string | null;
  /** "Try a price", at the end of Prices. */
  tryBox?: ReactNode;
  bones?: boolean;
};

const TYPE_ICON: Record<TransferType, typeof Isx.Airplane> = { airport: Isx.Airplane, cityToCity: Isx.Routing2, inCity: Isx.Building, golf: Isx.Flag };
const STEP_OPTIONS: SelectOption[] = ROUNDING_STEPS.map((s) => ({ value: String(s), label: s < 1 ? `€${s.toFixed(2)}` : `€${s}` }));
const TIME_OPTIONS: SelectOption[] = TIMES.map((t) => ({ value: t, label: t }));
const LAST_TIME_OPTIONS: SelectOption[] = [...TIME_OPTIONS, { value: "23:59", label: "23:59" }];

function Body({ d, set, changes = new Set(), issues = {}, classes, legal = [], canBags, payDefault, tryBox, bones }: BodyProps) {
  const ch = (k: string) => changes.has(k);
  const chAny = (k: string) => [...changes].some((c) => c === k || c.startsWith(`${k}.`));
  const err = (...keys: string[]) => {
    const e = keys.map((k) => issues[k]).find(Boolean);
    return e ? <ErrorLine text={e} /> : undefined;
  };
  /** The first problem of a table (its rows' fields). */
  const tableErr = (prefix: string) => {
    const k = Object.keys(issues).find((x) => x === prefix || x.startsWith(`${prefix}.`));
    return k ? <ErrorLine text={issues[k]} /> : undefined;
  };
  const counts = `${d.airports.length} ${d.airports.length === 1 ? "airport" : "airports"} · ${d.golfCourses.length} ${d.golfCourses.length === 1 ? "golf course" : "golf courses"}`;

  return (
    <>
      <Section id="tf-general" title="General">
        <Row label="Transfer form" help="Off: transfer.atlaswings.ma shows the message below and takes no requests." keepInline changed={ch("active")}>
          <Toggle label="Transfer form on" checked={d.active} onChange={(v) => set?.({ active: v })} changed={ch("active")} bones={bones} />
        </Row>
        <Row label="Message when the form is off" help="Shown on the page instead of the form." changed={ch("offMessage")} below={<>
          <TextArea id="tf-off" label="Message when the form is off" value={d.offMessage} max={TF_LIMITS.offMessage} rows={2} onChange={(v) => set?.({ offMessage: v })} changed={ch("offMessage")} invalid={!!issues.offMessage} bones={bones} />
          {err("offMessage")}
        </>} />
        <Row label="Transfer types" help="Turn off a type to hide it from the form." changed={chAny("types")} below={<>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {TYPES.map((t) => {
              const Icon = TYPE_ICON[t.id];
              const on = d.types[t.id];
              return (
                <label key={t.id} className={cn("flex min-w-0 cursor-pointer items-center gap-3 rounded-[calc(var(--radius)*1.1)] border px-3 py-2.5 transition-colors has-disabled:cursor-default", on ? "bg-background" : "bg-muted/40 text-muted-foreground", ch(`types.${t.id}`) && "border-amber-500/70 ring-3 ring-amber-500/15")}>
                  <span className={cn("grid size-[calc(var(--aw-px)*32)] flex-none place-items-center rounded-[calc(var(--radius)*0.9)] bg-muted", bones && BONE)}>{!bones && <Icon size="18" variant="Linear" color="currentColor" />}</span>
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <b className="text-[calc(var(--aw-px)*13)] font-medium text-foreground">{t.name}</b>
                    <small className="truncate text-[calc(var(--aw-px)*11.5)] text-muted-foreground">{t.help}</small>
                  </span>
                  <Toggle label={`${t.name} on`} checked={on} onChange={(v) => set?.({ types: { ...d.types, [t.id]: v } }, "types")} bones={bones} />
                </label>
              );
            })}
          </div>
          {err("types")}
        </>} />
        <Row label="Round trip" help="The customer can book the way back in the same request." keepInline changed={ch("roundTrip")}>
          <Toggle label="Round trip on" checked={d.roundTrip} onChange={(v) => set?.({ roundTrip: v })} changed={ch("roundTrip")} bones={bones} />
        </Row>
        <Row label="Round-trip discount" help="Taken off the two legs together. 0 = no discount." changed={ch("discount")} below={err("discount")}>
          <Num id="tf-discount" label="Round-trip discount" unit="%" value={d.discount} onChange={(v) => set?.({ discount: v })} changed={ch("discount")} invalid={!!issues.discount} disabled={!d.roundTrip} bones={bones} w={110} />
        </Row>
        <Row label="Currency" help="Every transfer price is set and shown in euros.">
          <span className="inline-flex items-center gap-[calc(var(--aw-px)*5)] text-[calc(var(--aw-px)*11.5)] text-muted-foreground">
            <Isx.Lock1 size="12" color="currentColor" />
            EUR · € (owner&apos;s decision)
          </span>
        </Row>
        <Row label="Round prices to" help="Each leg and the total are rounded to this step." changed={ch("roundingStep")}>
          <Sel id="tf-step" label="Round prices to" value={String(d.roundingStep)} options={STEP_OPTIONS} onChange={(v) => set?.({ roundingStep: Number(v) })} changed={ch("roundingStep")} bones={bones} w={120} />
        </Row>
      </Section>

      <Section id="tf-window" title="Booking window">
        <Row label="Minimum notice" help="How long before the pickup a customer can still book." changed={ch("minNoticeHours")} below={err("minNoticeHours")}>
          <NoticeField id="tf-notice" label="Minimum notice" value={d.minNoticeHours} unit={d.minNoticeUnit} onValue={(v) => set?.({ minNoticeHours: v })} onUnit={(u) => set?.({ minNoticeUnit: u })} changed={ch("minNoticeHours")} invalid={!!issues.minNoticeHours} bones={bones} />
        </Row>
        <Row label="Book up to" help="How far ahead a customer can book." changed={ch("maxMonthsAhead")} below={err("maxMonthsAhead")}>
          <Num id="tf-ahead" label="Book up to" unit="months" value={d.maxMonthsAhead} onChange={(v) => set?.({ maxMonthsAhead: v })} changed={ch("maxMonthsAhead")} invalid={!!issues.maxMonthsAhead} bones={bones} />
        </Row>
        <Row label="Service hours" help="Pickup times the form offers. Outside: “Ask us on WhatsApp”." changed={ch("allDay") || ch("hoursFrom") || ch("hoursTo")} below={err("hoursTo")}>
          <span className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:w-full">
            <Seg label="Service hours" value={d.allDay ? "all" : "set"} options={[{ value: "all", label: "24 hours" }, { value: "set", label: "Set hours" }]} onChange={(v) => set?.({ allDay: v === "all" })} changed={ch("allDay")} bones={bones} />
            {!d.allDay && (
              <>
                <Sel id="tf-from" label="First pickup time" value={d.hoursFrom} options={TIME_OPTIONS} onChange={(v) => set?.({ hoursFrom: v }, "hoursTo")} changed={ch("hoursFrom")} bones={bones} w={96} />
                <span>to</span>
                <Sel id="tf-to" label="Last pickup time" value={d.hoursTo} options={LAST_TIME_OPTIONS} onChange={(v) => set?.({ hoursTo: v })} changed={ch("hoursTo")} invalid={!!issues.hoursTo} bones={bones} w={96} />
              </>
            )}
          </span>
        </Row>
      </Section>

      <Section id="tf-places" title="Places" aside={<span className="text-[calc(var(--aw-px)*11.5)] whitespace-nowrap text-muted-foreground max-md:hidden">{counts}</span>}>
        <Row label="Airports" help="The airport list on the form. The fee is added to every leg from or to it." changed={chAny("airports")} below={<>
          <MiniTable
            cols={[["Airport", "minmax(calc(var(--aw-px)*180),1fr)"], ["Code", px(76)], ["Map pin", px(190)], ["Airport fee", px(112)], ["On", px(56)], ["", px(36)]]}
            add={d.airports.length < TF_LIMITS.airports ? { label: "Add an airport", onClick: () => set?.({ airports: [...d.airports, { key: newKey(), code: "", name: "", pin: "", fee: "0", active: true }] }) } : undefined}
            bones={bones}
            rows={d.airports.map((a, i) => {
              const at = `airports.${a.key}`;
              const up = (patch: Partial<typeof a>) => set?.({ airports: d.airports.map((x) => (x.key === a.key ? { ...x, ...patch } : x)) }, at);
              return {
                key: a.key,
                new: !a.id && ch(at),
                faded: !a.active,
                cells: [
                  <Cell key="n" label={`Airport ${i + 1} name`} value={a.name} onChange={(v) => up({ name: v })} max={TF_LIMITS.placeName} changed={ch(`${at}.name`)} invalid={!!issues[`${at}.name`]} bones={bones} placeholder="e.g. Agadir Al Massira" />,
                  <Cell key="c" label={`${a.name || "Airport"} code`} value={a.code} onChange={(v) => up({ code: v.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) })} changed={ch(`${at}.code`)} invalid={!!issues[`${at}.code`]} bones={bones} mono placeholder="AGA" />,
                  <PinCell key="p" label={`${a.name || "Airport"} map pin`} value={a.pin} onChange={(v) => up({ pin: v })} changed={ch(`${at}.pin`)} invalid={!!issues[`${at}.pin`]} bones={bones} />,
                  <Cell key="f" label={`${a.name || "Airport"} fee`} pre="€" value={a.fee} onChange={(v) => up({ fee: money(v) })} changed={ch(`${at}.fee`)} invalid={!!issues[`${at}.fee`]} bones={bones} numeric />,
                  <Toggle key="o" label={`${a.name || "Airport"} on`} checked={a.active} onChange={(v) => up({ active: v })} changed={ch(`${at}.active`)} bones={bones} />,
                  a.id ? <span key="r" /> : <Remove key="r" name={a.name || "this new airport"} bones={bones} onRemove={() => set?.({ airports: d.airports.filter((x) => x.key !== a.key) }, at)} />,
                ],
              };
            })}
            empty="No airport. The Airport type needs at least one."
          />
          {tableErr("airports")}
        </>} />
        <Row label="Golf courses" help="The list for “Golf” transfers." changed={chAny("golfCourses")} below={<>
          <MiniTable
            cols={[["Golf course", "minmax(calc(var(--aw-px)*180),1fr)"], ["Map pin", px(190)], ["On", px(56)], ["", px(36)]]}
            add={d.golfCourses.length < TF_LIMITS.golfCourses ? { label: "Add a golf course", onClick: () => set?.({ golfCourses: [...d.golfCourses, { key: newKey(), name: "", pin: "", active: true }] }) } : undefined}
            bones={bones}
            rows={d.golfCourses.map((a, i) => {
              const at = `golfCourses.${a.key}`;
              const up = (patch: Partial<typeof a>) => set?.({ golfCourses: d.golfCourses.map((x) => (x.key === a.key ? { ...x, ...patch } : x)) }, at);
              return {
                key: a.key,
                new: !a.id && ch(at),
                faded: !a.active,
                cells: [
                  <Cell key="n" label={`Golf course ${i + 1} name`} value={a.name} onChange={(v) => up({ name: v })} max={TF_LIMITS.placeName} changed={ch(`${at}.name`)} invalid={!!issues[`${at}.name`]} bones={bones} placeholder="e.g. Royal Golf Marrakech" />,
                  <PinCell key="p" label={`${a.name || "Golf course"} map pin`} value={a.pin} onChange={(v) => up({ pin: v })} changed={ch(`${at}.pin`)} invalid={!!issues[`${at}.pin`]} bones={bones} />,
                  <Toggle key="o" label={`${a.name || "Golf course"} on`} checked={a.active} onChange={(v) => up({ active: v })} changed={ch(`${at}.active`)} bones={bones} />,
                  a.id ? <span key="r" /> : <Remove key="r" name={a.name || "this new golf course"} bones={bones} onRemove={() => set?.({ golfCourses: d.golfCourses.filter((x) => x.key !== a.key) }, at)} />,
                ],
              };
            })}
            empty="No golf course yet. Add one for “Golf” transfers."
          />
          {tableErr("golfCourses")}
        </>} />
        <Row label="Service area" help="Cities and regions we drive in: a center and a radius. A place outside shows “Ask us on WhatsApp”. Airports and golf courses are always inside." changed={chAny("serviceArea")} below={<>
          <MiniTable
            cols={[["City or region", "minmax(calc(var(--aw-px)*160),1fr)"], ["Center pin", px(190)], ["Radius", px(112)], ["On", px(56)], ["", px(36)]]}
            add={d.serviceArea.length < TF_LIMITS.serviceArea ? { label: "Add a city or region", onClick: () => set?.({ serviceArea: [...d.serviceArea, { key: newKey(), name: "", pin: "", radiusKm: "30", active: true }] }, "serviceArea") } : undefined}
            bones={bones}
            rows={d.serviceArea.map((a, i) => {
              const at = `serviceArea.${a.key}`;
              const up = (patch: Partial<typeof a>) => set?.({ serviceArea: d.serviceArea.map((x) => (x.key === a.key ? { ...x, ...patch } : x)) }, at);
              return {
                key: a.key,
                new: !a.id && ch(at),
                faded: !a.active,
                cells: [
                  <Cell key="n" label={`Area ${i + 1} name`} value={a.name} onChange={(v) => up({ name: v })} max={TF_LIMITS.areaName} changed={ch(`${at}.name`)} invalid={!!issues[`${at}.name`]} bones={bones} placeholder="e.g. Essaouira" />,
                  <PinCell key="p" label={`${a.name || "Area"} center pin`} value={a.pin} onChange={(v) => up({ pin: v })} changed={ch(`${at}.pin`)} invalid={!!issues[`${at}.pin`]} bones={bones} />,
                  <Cell key="k" label={`${a.name || "Area"} radius`} suf="km" value={a.radiusKm} onChange={(v) => up({ radiusKm: v.replace(/\D/g, "").slice(0, 3) })} changed={ch(`${at}.radiusKm`)} invalid={!!issues[`${at}.radiusKm`]} bones={bones} numeric />,
                  <Toggle key="o" label={`${a.name || "Area"} on`} checked={a.active} onChange={(v) => set?.({ serviceArea: d.serviceArea.map((x) => (x.key === a.key ? { ...x, active: v } : x)) }, at, "serviceArea")} changed={ch(`${at}.active`)} bones={bones} />,
                  a.id ? <span key="r" /> : <Remove key="r" name={a.name || "this new area"} bones={bones} onRemove={() => set?.({ serviceArea: d.serviceArea.filter((x) => x.key !== a.key) }, at, "serviceArea")} />,
                ],
              };
            })}
            empty="No area. Add at least one city or region."
          />
          {tableErr("serviceArea")}
        </>} />
        <Row label="“In the city” up to" help="Longer “In the city” trips are refused: the customer picks “City to city”." changed={ch("inCityMaxKm")} below={err("inCityMaxKm")}>
          <Num id="tf-incity" label="In the city up to" unit="km" value={d.inCityMaxKm} onChange={(v) => set?.({ inCityMaxKm: v })} changed={ch("inCityMaxKm")} invalid={!!issues.inCityMaxKm} bones={bones} />
        </Row>
      </Section>

      <Section id="tf-prices" title="Prices" aside={<span className="truncate text-[calc(var(--aw-px)*11.5)] text-muted-foreground max-md:hidden">price = max(minimum, base + km × per km) + night + airport fee + extras</span>}>
        <Row label="Price per car class" help="Car classes, photos and Max people come from Products › Vehicle classes. Here: max bags and the fares, in euros. Off = not offered." changed={chAny("prices") || chAny("bags")} below={<>
          <PriceTable d={d} set={set} ch={ch} issues={issues} classes={classes} canBags={canBags} bones={bones} />
          {tableErr("prices") ?? tableErr("bags")}
        </>} />
        <Row label="Night extra" help="Added to a leg when its pickup is in these hours." changed={["nightOn", "nightFrom", "nightTo", "nightType", "nightValue"].some(ch)} below={err("nightValue", "nightTo")}>
          <span className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:w-full">
            <Toggle label="Night extra on" checked={d.nightOn} onChange={(v) => set?.({ nightOn: v })} changed={ch("nightOn")} bones={bones} />
            <Sel id="tf-night-from" label="Night from" value={d.nightFrom} options={TIME_OPTIONS} onChange={(v) => set?.({ nightFrom: v }, "nightTo")} changed={ch("nightFrom")} disabled={!d.nightOn} bones={bones} w={96} />
            <span>to</span>
            <Sel id="tf-night-to" label="Night to" value={d.nightTo} options={TIME_OPTIONS} onChange={(v) => set?.({ nightTo: v })} changed={ch("nightTo")} invalid={!!issues.nightTo} disabled={!d.nightOn} bones={bones} w={96} />
            <Seg label="Night extra in" value={d.nightType} options={[{ value: "percent", label: "%" }, { value: "fixed", label: "€" }]} onChange={(v) => set?.({ nightType: v as "percent" | "fixed" }, "nightValue")} changed={ch("nightType")} disabled={!d.nightOn} bones={bones} />
            <Num id="tf-night" label="Night extra" unit={d.nightType === "percent" ? "%" : "€"} value={d.nightValue} onChange={(v) => set?.({ nightValue: money(v) })} changed={ch("nightValue")} invalid={!!issues.nightValue} disabled={!d.nightOn} bones={bones} w={96} decimal />
          </span>
        </Row>
        <Row label="Extras" help="Shown in step 2 of the form, charged once per request. Price 0 = free." changed={chAny("extras")} below={<>
          <MiniTable
            cols={[["Extra", "minmax(calc(var(--aw-px)*160),1fr)"], ["Price", px(112)], ["Max", px(80)], ["On", px(56)], ["", px(36)]]}
            /* Owner rule: no Delete. A saved extra is turned off with its switch; only a new row that is not saved yet can be taken out. */
            add={d.extras.length < TF_LIMITS.extras ? { label: "Add an extra", onClick: () => set?.({ extras: [...d.extras, { key: newKey(), name: "", price: "0", maxQuantity: "1", active: true }] }) } : undefined}
            bones={bones}
            rows={d.extras.map((x, i) => {
              const at = `extras.${x.key}`;
              const up = (patch: Partial<typeof x>) => set?.({ extras: d.extras.map((e) => (e.key === x.key ? { ...e, ...patch } : e)) }, at);
              return {
                key: x.key,
                new: !x.id && ch(at),
                faded: !x.active,
                cells: [
                  <Cell key="n" label={`Extra ${i + 1} name`} value={x.name} onChange={(v) => up({ name: v })} max={TF_LIMITS.extraName} changed={ch(`${at}.name`)} invalid={!!issues[`${at}.name`]} bones={bones} placeholder="e.g. Child seat" />,
                  <Cell key="p" label={`${x.name || "Extra"} price`} pre="€" value={x.price} onChange={(v) => up({ price: money(v) })} changed={ch(`${at}.price`)} invalid={!!issues[`${at}.price`]} bones={bones} numeric />,
                  <Cell key="m" label={`${x.name || "Extra"} max quantity`} value={x.maxQuantity} onChange={(v) => up({ maxQuantity: v.replace(/\D/g, "").slice(0, 2) })} changed={ch(`${at}.maxQuantity`)} invalid={!!issues[`${at}.maxQuantity`]} bones={bones} numeric />,
                  <Toggle key="o" label={`${x.name || "Extra"} on`} checked={x.active} onChange={(v) => up({ active: v })} changed={ch(`${at}.active`)} bones={bones} />,
                  x.id ? <span key="r" /> : <Remove key="r" name={x.name || "this new extra"} bones={bones} onRemove={() => set?.({ extras: d.extras.filter((e) => e.key !== x.key) }, at)} />,
                ],
              };
            })}
            empty="No extras. Add a child seat, a name sign, waiting time…"
          />
          {tableErr("extras")}
        </>} />
        {bones ? <Row label="Try a price" help="Check your fares before you save." below={<span className={cn(BONE, "block h-[calc(var(--aw-px)*96)] w-full rounded-[calc(var(--radius)*1.1)]")} />} /> : tryBox}
      </Section>

      <Section id="tf-rules" title="Rules">
        <Row label="Flight number for airport pickups" help="Required: the customer can't go on without it. Always optional when going to the airport." changed={ch("flightRequired")}>
          <Sel id="tf-flight" label="Flight number for airport pickups" value={d.flightRequired ? "yes" : "no"} options={[{ value: "yes", label: "Required" }, { value: "no", label: "Optional" }]} onChange={(v) => set?.({ flightRequired: v === "yes" })} changed={ch("flightRequired")} bones={bones} w={140} />
        </Row>
        <Row label="Free cancellation" help="Shown on the form and in the summary. Empty = no free cancellation." changed={ch("freeCancel")} below={err("freeCancel")}>
          <span className="flex items-center gap-2 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:w-full">
            <span>Until</span>
            <Num id="tf-cancel" label="Free cancellation until" unit="hours" value={d.freeCancel} onChange={(v) => set?.({ freeCancel: v })} changed={ch("freeCancel")} invalid={!!issues.freeCancel} bones={bones} w={120} placeholder="None" />
            <span>before</span>
          </span>
        </Row>
        <Row label="Deposit" help={`What the customer pays online with Stripe. Online payment must be on in Settings › Online payment.${d.pay.type === "none" ? " No deposit: the form ends with “Send request”." : ""}`} changed={ch("pay")} below={err("pay")}>
          <PaymentRuleField id="tf-pay" value={d.pay} onChange={(v) => set?.({ pay: v })} withDefault defaultNote={payDefault ?? undefined} changed={ch("pay")} invalid={!!issues.pay} bones={bones} />
        </Row>
      </Section>

      <Section id="tf-texts" title="Texts">
        <Row label="Trust line" help="Under the form on step 1. Keep only what is true for every trip." changed={ch("trustLine")} below={<>
          <TextLine id="tf-trust" label="Trust line" value={d.trustLine} max={TF_LIMITS.trustLine} placeholder={TRUST_LINE_DEFAULT} onChange={(v) => set?.({ trustLine: v })} changed={ch("trustLine")} invalid={!!issues.trustLine} bones={bones} />
          {err("trustLine")}
        </>} />
        <Row label="Intro text" help="Under the title on step 1." changed={ch("intro")} below={<>
          <TextArea id="tf-intro" label="Intro text" value={d.intro} max={TF_LIMITS.text} rows={2} placeholder="e.g. A fixed price for your trip, not a meter." onChange={(v) => set?.({ intro: v })} changed={ch("intro")} invalid={!!issues.intro} bones={bones} />
          {err("intro")}
        </>} />
        <Row label="Info box" help="Optional. A short note on top of the form, e.g. for a holiday." changed={ch("infoBox")} below={<>
          <TextArea id="tf-info" label="Info box" value={d.infoBox} max={TF_LIMITS.text} rows={2} placeholder="e.g. On 31 Dec, book at least 24 hours before." onChange={(v) => set?.({ infoBox: v })} changed={ch("infoBox")} invalid={!!issues.infoBox} bones={bones} />
          {err("infoBox")}
        </>} />
        <Row label="Thank-you message" help="On the “Request sent” page." changed={ch("thankYou")} below={<>
          <TextArea id="tf-thanks" label="Thank-you message" value={d.thankYou} max={TF_LIMITS.text} rows={2} placeholder="e.g. Thank you! We confirm by email or WhatsApp, usually within 1 hour." onChange={(v) => set?.({ thankYou: v })} changed={ch("thankYou")} invalid={!!issues.thankYou} bones={bones} />
          {err("thankYou")}
        </>} />
        <Row label="Terms link" help="The legal page linked under the Send button." changed={ch("terms")}>
          <Sel
            id="tf-terms"
            label="Terms link"
            value={d.terms}
            options={[{ value: "", label: "No link" }, ...legal.filter((l) => l.active || l.id === d.terms).map((l) => ({ value: l.id, label: l.brand ? `${l.title} · ${l.brand.name}` : l.title }))]}
            onChange={(v) => set?.({ terms: v })}
            changed={ch("terms")}
            bones={bones}
            w={240}
          />
        </Row>
      </Section>
    </>
  );
}

/** Max bags + fares per vehicle class: every active class is a row; classes without Max people are locked. */
function PriceTable({ d, set, ch, issues, classes, canBags, bones }: { d: TransferDraft; set?: BodyProps["set"]; ch: (k: string) => boolean; issues: Record<string, string>; classes: VehicleClass[]; canBags?: boolean; bones?: boolean }) {
  const shown = classes.filter((c) => c.active || d.prices.some((p) => p.vehicleClassId === c.id));
  const rowOf = (id: string): DPrice => d.prices.find((p) => p.vehicleClassId === id) ?? { key: id, vehicleClassId: id, baseFare: "", perKm: "", minimumFare: "", active: false };
  const up = (id: string, patch: Partial<DPrice>) => {
    const has = d.prices.some((p) => p.vehicleClassId === id);
    const next = has ? d.prices.map((p) => (p.vehicleClassId === id ? { ...p, ...patch } : p)) : [...d.prices, { ...rowOf(id), ...patch }];
    set?.({ prices: next }, `prices.${id}`, "prices");
  };
  return (
    <MiniTable
      cols={[["Car class", "minmax(calc(var(--aw-px)*190),1fr)"], ["Max people", px(88)], ["Max bags", px(88)], ["Base fare", px(104)], ["Per km", px(104)], ["Minimum", px(104)], ["On", px(56)]]}
      bones={bones}
      empty={
        <>
          No vehicle class yet.{" "}
          <Link href="/products/vehicle-classes" className="underline underline-offset-2">
            Add one in Products › Vehicle classes
          </Link>
          .
        </>
      }
      rows={shown.map((c) => {
        const r = rowOf(c.id);
        const at = `prices.${r.key}`;
        const noCap = !c.capacity;
        const cover = c.images?.[0]?.url;
        return {
          key: c.id,
          faded: !r.active || noCap || !c.active,
          cells: [
            <span key="c" className="flex min-w-0 items-center gap-2.5">
              {/* The car on the panel the back office draws (car-panel.tsx), 3:2. */}
              {bones || !cover ? (
                <span className={cn("grid h-[calc(var(--aw-px)*36)] w-[calc(var(--aw-px)*54)] flex-none place-items-center overflow-hidden rounded-[calc(var(--radius)*0.8)] bg-muted text-muted-foreground", bones && BONE)}>
                  {!bones && <Isx.Car size="16" color="currentColor" />}
                </span>
              ) : (
                <CarThumb url={cover} size={36} />
              )}
              <span className="flex min-w-0 flex-col leading-tight">
                <Truncate text={c.name} className="text-[calc(var(--aw-px)*13)] font-medium" />
                {noCap ? (
                  <Link href="/products/vehicle-classes" className="truncate text-[calc(var(--aw-px)*11.5)] text-amber-700 underline-offset-2 hover:underline dark:text-amber-400">
                    Set Max people first
                  </Link>
                ) : (
                  c.description && <Truncate text={c.description} className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground" />
                )}
              </span>
            </span>,
            <span key="p" className="inline-flex items-center gap-1 text-[calc(var(--aw-px)*13)] text-muted-foreground tabular-nums">
              <Isx.Lock1 size="12" color="currentColor" />
              {c.capacity ?? "—"}
            </span>,
            <Cell key="b" label={`${c.name} max bags`} value={d.bags[c.id] ?? ""} onChange={(v) => set?.({ bags: { ...d.bags, [c.id]: v.replace(/\D/g, "").slice(0, 2) } }, `bags.${c.id}`)} changed={ch(`bags.${c.id}`)} invalid={!!issues[`bags.${c.id}`]} disabled={!canBags} bones={bones} numeric placeholder="Any" />,
            <Cell key="f" label={`${c.name} base fare`} pre="€" value={r.baseFare} onChange={(v) => up(c.id, { baseFare: money(v) })} changed={ch(`${at}.baseFare`)} invalid={!!issues[`${at}.baseFare`]} disabled={noCap} bones={bones} numeric />,
            <Cell key="k" label={`${c.name} price per km`} pre="€" value={r.perKm} onChange={(v) => up(c.id, { perKm: money(v) })} changed={ch(`${at}.perKm`)} invalid={!!issues[`${at}.perKm`]} disabled={noCap} bones={bones} numeric />,
            <Cell key="m" label={`${c.name} minimum fare`} pre="€" value={r.minimumFare} onChange={(v) => up(c.id, { minimumFare: money(v) })} changed={ch(`${at}.minimumFare`)} invalid={!!issues[`${at}.minimumFare`]} disabled={noCap} bones={bones} numeric />,
            <Toggle key="o" label={`Offer ${c.name}`} checked={r.active && !noCap} onChange={(v) => up(c.id, { active: v })} changed={ch(`${at}.active`) || (ch(at) && r.active)} disabled={noCap} bones={bones} />,
          ],
        };
      })}
    />
  );
}

// ---------- Try a price ----------

type Place = { key: string; label: string; kind: "airport" | "golf" | "area"; id?: string; lat: number; lng: number; fee: number; code?: string };

const QUOTE_WHY: Record<string, string> = {
  off: "this transfer type is off",
  outside_area: "this place is outside the service area",
  too_soon: "the date is too soon (minimum notice)",
  too_far: "the date is too far ahead",
  outside_hours: "the time is outside the service hours",
  too_far_for_in_city: "the trip is too long for “In the city”",
  not_offered: "this car is not offered",
};

function TryPrice({ d, saved, changed, classes, brand }: { d: TransferDraft; saved: TransferDraft; changed: boolean; classes: VehicleClass[]; brand: string | null }) {
  const places: Place[] = useMemo(
    () => [
      ...d.airports.flatMap((a) => (parsePin(a.pin) ? [{ key: a.key, label: a.code ? `${a.code} · ${a.name}` : a.name || "Airport", kind: "airport" as const, id: a.id, ...parsePin(a.pin)!, fee: moneyOf(a.fee) || 0, code: a.code }] : [])),
      ...d.golfCourses.flatMap((a) => (parsePin(a.pin) ? [{ key: a.key, label: a.name || "Golf course", kind: "golf" as const, id: a.id, ...parsePin(a.pin)!, fee: 0 }] : [])),
      ...d.serviceArea.flatMap((a) => (parsePin(a.pin) ? [{ key: a.key, label: a.name || "Area", kind: "area" as const, id: a.id, ...parsePin(a.pin)!, fee: 0 }] : [])),
    ],
    [d.airports, d.golfCourses, d.serviceArea]
  );
  const cars = classes.filter((c) => c.capacity && d.prices.some((p) => p.vehicleClassId === c.id && p.active));
  const [fromKey, setFrom] = useState("");
  const [toKey, setTo] = useState("");
  const [carId, setCar] = useState("");
  const [date, setDate] = useState(() => new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10));
  const [time, setTime] = useState("14:30");

  const from = places.find((p) => p.key === fromKey) ?? places.find((p) => p.kind === "airport") ?? places[0];
  const toChoices = places.filter((p) => p.key !== from?.key && (from?.kind === "area" ? true : p.kind === "area"));
  const to = toChoices.find((p) => p.key === toKey) ?? toChoices[0];
  const car = cars.find((c) => c.id === carId) ?? cars[0];
  const type: TransferType = from?.kind === "airport" || to?.kind === "airport" ? "airport" : from?.kind === "golf" || to?.kind === "golf" ? "golf" : "cityToCity";

  // Ask the public quote (the saved settings) when the trip changes; the draft's fares are worked out here.
  const [quote, setQuote] = useState<{ key: string; answer: QuoteAnswer | null; why: string | null } | null>(null);
  const savedPlace = (p: Place | undefined) => !!p && (p.kind === "area" || !!p.id);
  const savedFares = car && saved.prices.some((p) => p.vehicleClassId === car.id && p.active);
  const askKey = from && to && car ? JSON.stringify([from.key, to.key, car.id, date, time, brand]) : "";
  const seq = useRef(0);
  useEffect(() => {
    if (!askKey || !from || !to || !car) return;
    if (!brand || !savedPlace(from) || !savedPlace(to) || !savedFares) {
      const why = !brand ? "no brand to ask with" : !savedFares ? "this car has no saved fares yet" : "a place is not saved yet";
      const t = setTimeout(() => setQuote({ key: askKey, answer: null, why }), 0);
      return () => clearTimeout(t);
    }
    const n = ++seq.current;
    const end = (p: Place) => (p.kind === "airport" ? { kind: "airport", airportId: p.id } : p.kind === "golf" ? { kind: "golf", golfCourseId: p.id } : { kind: "address", label: p.label, lat: p.lat, lng: p.lng });
    const t = setTimeout(() => {
      api<QuoteAnswer>(QUOTE_PATH(brand), { method: "POST", body: { type, tripType: "oneWay", from: end(from), to: end(to), pickup: { date, time }, adults: 1, children: 0, bags: 0, golfBags: 0 } }).then(
        (answer) => n === seq.current && setQuote({ key: askKey, answer, why: null }),
        (e) => {
          if (n !== seq.current) return;
          let why = errorMessage(e);
          if (e instanceof ApiError && (e.code === "transfer_form_off" || e.status === 410)) why = "the form is off";
          else if (e instanceof ApiError && e.data?.reasons && typeof e.data.reasons === "object") {
            const codes = Object.values(e.data.reasons as Record<string, string>);
            why = codes.map((c) => QUOTE_WHY[c] ?? c.replace(/_/g, " ")).join(", ");
          }
          setQuote({ key: askKey, answer: null, why });
        }
      );
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askKey]);

  const fresh = quote?.key === askKey ? quote : null;
  const row = car ? d.prices.find((p) => p.vehicleClassId === car.id) : undefined;
  const leg = fresh?.answer?.route.outbound;
  const km = leg?.km ?? (from && to ? estimateKm(from, to) : 0);
  const fee = (from?.kind === "airport" ? from.fee : 0) + (to?.kind === "airport" ? to.fee : 0);
  const mine = row && from && to ? legPrice(d, row, km, time, fee) : null;
  const theirs = fresh?.answer?.vehicles.find((v) => v.vehicleClassId === car?.id)?.price.outbound.total;
  const ready = mine && [row?.baseFare, row?.perKm, row?.minimumFare].every((v) => v !== undefined && !Number.isNaN(moneyOf(v)));

  const opt = (p: Place): SelectOption => ({ value: p.key, label: p.label });
  return (
    <Row label="Try a price" help="Check your fares before you save: the km come from the server's route, the price from the fares on this page." below={
        places.length < 2 || !cars.length ? (
          <p className={cn(NOTE_LINE, "text-muted-foreground")}>
            <IconInfo />
            {!cars.length ? "Turn on a car class with fares to try a price." : "Add places with a map pin to try a price."}
          </p>
        ) : (
          <div className="flex flex-col gap-3 rounded-[calc(var(--radius)*1.1)] border bg-muted/40 p-3.5">
            <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:grid-cols-1">
              <OptionSelect id="try-from" label="From" value={from?.key ?? ""} options={places.map(opt)} onChange={setFrom} className="w-[calc(var(--aw-px)*210)] max-md:w-full" />
              <Isx.ArrowRight size="14" color="currentColor" className="text-muted-foreground max-md:hidden" />
              <OptionSelect id="try-to" label="To" value={to?.key ?? ""} options={toChoices.map(opt)} onChange={setTo} className="w-[calc(var(--aw-px)*190)] max-md:w-full" />
              <OptionSelect id="try-car" label="Car" value={car?.id ?? ""} options={cars.map((c) => ({ value: c.id, label: c.name }))} onChange={setCar} className="w-[calc(var(--aw-px)*150)] max-md:w-full" />
              <Input type="date" aria-label="Pickup date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-[calc(var(--aw-px)*150)] max-md:w-full" />
              <OptionSelect id="try-time" label="Pickup time" value={time} options={TIME_OPTIONS} onChange={setTime} className="w-[calc(var(--aw-px)*96)] max-md:w-full" />
            </div>
            {ready && mine && row ? (
              <div className="flex items-end justify-between gap-4 max-md:flex-col max-md:items-start max-md:gap-1.5">
                <div className="flex min-w-0 flex-col gap-1 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">
                  <span className="tabular-nums [overflow-wrap:anywhere]">
                    max({eur(moneyOf(row.minimumFare))}, {eur(moneyOf(row.baseFare))} + {km} km × {eur(moneyOf(row.perKm))} = {eur(mine.distanceFare)})
                    {mine.night > 0 && ` + night ${eur(mine.night)}`}
                    {mine.airportFee > 0 && ` + airport fee ${eur(mine.airportFee)}`}
                  </span>
                  <span className="text-[calc(var(--aw-px)*11.5)]">
                    {leg ? `${leg.km} km · ${leg.minutes} min · ${leg.source === "google" ? "Google route" : "estimate (no Google key yet)"}` : !fresh ? "Asking the server…" : `${km} km, estimate here: ${fresh.why ?? "no answer"}.`}
                    {theirs !== undefined && changed && theirs !== mine.total && ` · Saved fares: ${eur(theirs)}. Save to use the new price.`}
                  </span>
                </div>
                <b aria-live="polite" className="text-[calc(var(--aw-px)*20)] font-semibold whitespace-nowrap tabular-nums">= {eur(mine.total)}</b>
              </div>
            ) : (
              <p className={cn(NOTE_LINE, "text-muted-foreground")}>
                <IconInfo />
                Enter the fares of this car to see the price.
              </p>
            )}
          </div>
        )
      } />
  );
}

// ---------- controls ----------

const money = (v: string) => v.replace(",", ".").replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 8);

function ErrorLine({ text }: { text: string }) {
  return (
    <p role="alert" className={cn(NOTE_LINE, "mt-2 text-destructive")}>
      <IconDanger />
      <span className="min-w-0">{text}</span>
    </p>
  );
}

function Toggle({ label, checked, onChange, changed, disabled, bones }: { label: string; checked: boolean; onChange: (v: boolean) => void; changed?: boolean; disabled?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-[calc(var(--aw-px)*18)] w-9 rounded-[calc(var(--aw-px)*6)]")} />;
  return (
    <span className={cn("inline-flex rounded-[calc(var(--aw-px)*10)]", changed && "ring-3 ring-amber-500/25")}>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </span>
  );
}

/** A number with its unit inside the box ("6 hours"). */
function Num({ id, label, unit, value, onChange, changed, invalid, disabled, bones, w = 150, decimal, placeholder }: { id: string; label: string; unit: string; value: string; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; disabled?: boolean; bones?: boolean; w?: number; decimal?: boolean; placeholder?: string }) {
  const width = { "--w": px(w) } as CSSProperties;
  if (bones) return <span style={width} className={cn(BONE, "block h-8 w-(--w) rounded-(--radius-control) max-md:h-11 max-md:w-full")} />;
  return (
    <span style={width} className="relative block w-(--w) max-md:w-full max-md:flex-1">
      <Input
        id={id}
        inputMode={decimal ? "decimal" : "numeric"}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(decimal ? money(e.target.value) : e.target.value.replace(/\D/g, "").slice(0, 4))}
        aria-invalid={invalid || undefined}
        aria-label={`${label} (${unit})`}
        className={cn("pr-14 tabular-nums", changed && CHANGED)}
      />
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*12)] text-muted-foreground">
        {unit}
      </span>
    </span>
  );
}

function Sel({ id, label, value, options, onChange, changed, invalid, disabled, bones, w }: { id: string; label: string; value: string; options: SelectOption[]; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; disabled?: boolean; bones?: boolean; w: number }) {
  const width = { "--w": px(w) } as CSSProperties;
  if (bones) return <span style={width} className={cn(BONE, "block h-8 w-(--w) rounded-(--radius-control) max-md:h-11 max-md:w-full")} />;
  return (
    <span style={width} className="block w-(--w) max-md:w-full max-md:flex-1">
      <OptionSelect id={id} label={label} value={value} onChange={onChange} options={options} invalid={invalid} disabled={disabled} className={cn("w-full", changed && CHANGED)} />
    </span>
  );
}

/** Two or three choices side by side ("24 hours | Set hours", "% | €"). */
function Seg({ label, value, options, onChange, changed, disabled, bones }: { label: string; value: string; options: SelectOption[]; onChange: (v: string) => void; changed?: boolean; disabled?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*150)] rounded-(--radius-control) max-md:h-11")} />;
  return (
    <span role="radiogroup" aria-label={label} className={cn("inline-flex gap-0.5 rounded-(--radius-control) border p-0.5", changed && "border-amber-500/70 ring-3 ring-amber-500/15", disabled && "opacity-50")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-[calc(var(--aw-px)*26)] rounded-[calc(var(--radius-control)-calc(var(--aw-px)*2))] px-2.5 text-[calc(var(--aw-px)*12.5)] whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10 max-md:min-w-11",
            value === o.value && "bg-muted font-medium text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

function TextArea({ id, label, value, max, rows, placeholder, onChange, changed, invalid, bones }: { id: string; label: string; value: string; max: number; rows: number; placeholder?: string; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-16 w-full rounded-lg")} />;
  return (
    <div>
      <Textarea id={id} aria-label={label} rows={rows} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined} className={cn(AREA, changed && CHANGED)} />
    </div>
  );
}

function TextLine({ id, label, value, max, placeholder, onChange, changed, invalid, bones }: { id: string; label: string; value: string; max: number; placeholder?: string; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-8 w-full rounded-lg max-md:h-11")} />;
  return <Input id={id} aria-label={label} value={value} maxLength={max + 20} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined} className={cn(changed && CHANGED)} />;
}

/** A small input inside a table row (an optional € before or unit after). */
function Cell({ label, value, onChange, changed, invalid, disabled, bones, pre, suf, numeric, mono, max, placeholder }: { label: string; value: string; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; disabled?: boolean; bones?: boolean; pre?: string; suf?: string; numeric?: boolean; mono?: boolean; max?: number; placeholder?: string }) {
  if (bones) return <span className={cn(BONE, "block h-8 w-full rounded-lg max-md:h-11")} />;
  return (
    <span className="relative block min-w-0">
      {pre && <span aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*12)] text-muted-foreground">{pre}</span>}
      <Input
        aria-label={label}
        title={value.length > 18 ? value : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={max ? max + 10 : undefined}
        inputMode={numeric ? "decimal" : undefined}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={cn("truncate", pre && "pl-6", suf && "pr-9", numeric && "tabular-nums", mono && "font-mono uppercase", changed && CHANGED)}
      />
      {suf && <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*12)] text-muted-foreground">{suf}</span>}
    </span>
  );
}

/** A map pin as "lat, lng" (paste it from Google Maps: right-click the place → the first line). */
function PinCell(props: { label: string; value: string; onChange: (v: string) => void; changed?: boolean; invalid?: boolean; bones?: boolean }) {
  const ok = parsePin(props.value);
  if (props.bones) return <span className={cn(BONE, "block h-8 w-full rounded-lg max-md:h-11")} />;
  return (
    <span className="relative block min-w-0">
      <Isx.Location size="14" variant={ok ? "Bold" : "Linear"} color="currentColor" aria-hidden className={cn("pointer-events-none absolute top-1/2 left-2 -translate-y-1/2", ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")} />
      <Input
        aria-label={props.label}
        title={ok ? `${props.value} · paste a new pin from Google Maps to move it` : "Paste the pin from Google Maps, like 31.6069, -8.0363"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder="Paste from Google Maps"
        aria-invalid={props.invalid || undefined}
        className={cn("truncate pl-7 tabular-nums", props.changed && CHANGED)}
      />
    </span>
  );
}

function Remove({ name, onRemove, bones }: { name: string; onRemove: () => void; bones?: boolean }) {
  if (bones) return <span />;
  return <RowMenu name={name} items={[{ label: "Remove", icon: <Isx.Trash size="16" color="currentColor" />, destructive: true, onClick: onRemove }]} />;
}

type MiniRow = { key: string; cells: ReactNode[]; faded?: boolean; new?: boolean };
/** A small inline table: a grid with a header, rows and an "Add …" line. Phones: it scrolls sideways in its box. */
function MiniTable({ cols, rows, add, empty, bones }: { cols: [string, string][]; rows: MiniRow[]; add?: { label: string; onClick: () => void }; empty?: ReactNode; bones?: boolean }) {
  const grid = { gridTemplateColumns: cols.map((c) => c[1]).join(" ") } as CSSProperties;
  return (
    <div className="overflow-x-auto rounded-[calc(var(--radius)*1.1)] border">
      <div className="min-w-max md:min-w-0">
        <div style={grid} className="grid items-center gap-3 border-b bg-muted/50 px-3 py-2 text-[calc(var(--aw-px)*11.5)] font-medium text-muted-foreground">
          {cols.map(([label], i) => (
            <span key={i} className="truncate">
              {label}
            </span>
          ))}
        </div>
        {rows.length === 0 && empty && <p className="px-3 py-3 text-[calc(var(--aw-px)*12.5)] text-muted-foreground">{empty}</p>}
        {rows.map((r) => (
          <div key={r.key} style={grid} className={cn("grid items-center gap-3 border-b px-3 py-2 last:border-b-0 has-[+button]:border-b", r.faded && "[&>*:not(:last-child)]:opacity-55", r.new && "bg-amber-500/5")}>
            {r.cells}
          </div>
        ))}
        {add && (
          <button type="button" onClick={add.onClick} disabled={bones} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[calc(var(--aw-px)*12.5)] font-medium outline-none hover:bg-muted/50 focus-visible:bg-muted/60 disabled:text-transparent max-md:min-h-11">
            <Isx.Add size="15" color="currentColor" />
            {add.label}
          </button>
        )}
      </div>
    </div>
  );
}

/** The tab's loader: the same header, note, sections, rows and tables; every control is a bone. */
export function TransferLoader({ tabs }: { tabs?: ReactNode }) {
  const d = toTransferDraft(TRANSFER_DEFAULTS);
  const classes = [1, 2, 3, 4].map((i) => ({ id: `bone-${i}`, name: ["Sedan", "Premium sedan", "Van", "Minibus"][i - 1], description: "Mercedes or similar", displayOrder: i, active: true, capacity: 3 }) as VehicleClass);
  return (
    <div className="pb-24" aria-busy="true" aria-label="Loading transfer settings">
      <PageHeader title={TRANSFER_TITLE} description={TRANSFER_DESCRIPTION} />
      {tabs}
      <span className={cn(BONE, "mb-5 block h-[calc(var(--aw-px)*40)] w-full rounded-[calc(var(--radius)*1.1)]")} />
      <div className="pointer-events-none select-none [&_b]:text-transparent [&_h2]:text-foreground [&_small]:text-transparent">
        <Body d={{ ...d, golfCourses: [{ key: "g1", name: "", pin: "", active: true }, { key: "g2", name: "", pin: "", active: true }], extras: [{ key: "x1", name: "", price: "", maxQuantity: "", active: true }, { key: "x2", name: "", price: "", maxQuantity: "", active: true }] }} classes={classes} bones />
      </div>
    </div>
  );
}

