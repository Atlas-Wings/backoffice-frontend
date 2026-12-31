"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import { setFormAccent } from "@/components/app/products/car-panel";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCan } from "@/components/app/permissions";
import { Bone } from "@/components/app/data-table/parts";
import { IconDanger, IconInfo, IconLoadError, IconRefresh } from "@/components/app/icons";
import { PageHeader } from "@/components/app/page-ui";
import { usePageCrumbs } from "@/components/app/page-crumbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect, type SelectOption } from "@/components/app/data-table/option-select";
import { Switch } from "@/components/ui/switch";
import { api, ApiError, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { BONE, NOTE_LINE, ROWS, Row, Section } from "../../settings/general/parts";
import { PaymentRuleField } from "@/components/app/payment-rule-field";
import { ruleText, ruleBody } from "@/lib/payment-rule";
import { Flag } from "./flag";
import { TransferLoader } from "./transfer-tab";
import { NoticeField } from "./notice-field";
import { PhoneField } from "./phone-field";
import { AccentField, ChoiceField, CornerIcon, FontSelect, FormPreview, SizeField } from "./appearance-fields";
import { Segmented } from "@/components/app/products/product-option-more";
import {
  API_PATH,
  ACCENT_TEXTS,
  DEFAULTS,
  LANGUAGES,
  NUM_W,
  HEADERS,
  CORNERS,
  BACKGROUNDS,
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  STEPS,
  TIMES,
  changedKeys,
  tabOf,
  TAB_LABELS,
  normalize,
  problems,
  toBody,
  toDraft,
  type Draft,
  type DraftKey,
  type FormSettings,
} from "./parts";

// Configuration › Form settings (design/configuration/SPEC.md §7, shots 26–30), with
// the sections of the one-page booking form (design/booking-form/v2/SPEC.md). The page
// does not save each control by itself: changes wait in a sticky bar (Discard · Save).

/** A changed control: amber ring until it is saved or discarded. */
const CHANGED = "border-amber-500/70 ring-3 ring-amber-500/15 focus-visible:border-amber-500/70 focus-visible:ring-amber-500/25";

/** Owner (batch 16c): the settings are split over two tabs; one draft and one save bar for both. */
export type FormPart = "general" | "booking";
const PART_NAME: Record<FormPart, string> = { general: "General settings", booking: "Booking form" };
/** The fields shown on General settings; every other field is on Booking form. */
const GENERAL_KEYS: DraftKey[] = ["accent", "accentText", "size", "font", "header", "corners", "background", "languages", "helpCountry", "helpNumber", "holdMinutes"];
const partOf = (k: DraftKey): FormPart => (GENERAL_KEYS.includes(k) ? "general" : "booking");

export function FormSettingsView({ initial, tabs, part = "general", visible = true }: { initial: unknown; /** Forms | General settings | Booking form | Transfer form, under the header. */ tabs?: ReactNode; part?: FormPart; /** Owner (31 Dec): false while another tab is open (the saved toast goes away). */ visible?: boolean }) {
  const router = useRouter();
  // Without Form settings › Edit (permissions): read-only, no save bar.
  const canEdit = useCan("form-settings.edit");
  const first = initial ? normalize(initial) : null;
  const [saved, setSaved] = useState<FormSettings | null>(first);
  const [draft, setDraft] = useState<Draft | null>(first ? toDraft(first) : null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Owner (31 Dec): "Saved." is a toast that closes by itself (the old line stayed until a reload). A tab change removes it. */
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const [toastTab, setToastTab] = useState(`${part}:${visible}`);
  if (toastTab !== `${part}:${visible}`) {
    setToastTab(`${part}:${visible}`);
    setToast(null);
  }
  /** Field problems show after the first try to save (not while typing the first time). */
  const [tried, setTried] = useState(false);
  /** The server's own reasons (400 invalid_form_settings), by field, until that field changes. */
  const [server, setServer] = useState<Partial<Record<DraftKey, string>>>({});
  /** 409 time_slots_conflict: product options that use times outside the new range (nothing was saved). */
  const [conflicts, setConflicts] = useState<SlotConflict[]>([]);

  const savedDraft = useMemo(() => (saved ? toDraft(saved) : null), [saved]);
  const changed = draft && savedDraft ? changedKeys(draft, savedDraft) : [];
  const issues = draft ? problems(draft) : {};
  const blocked = Object.keys(issues).length > 0;

  // Leaving with unsaved changes asks first (reload, close, typed address).
  useEffect(() => {
    if (!changed.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  if (!saved || !draft || !savedDraft) {
    return (
      <div className="pb-4">
        <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
        {tabs}
        <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-16 text-center text-[calc(var(--aw-px)*12.5)]">
          <IconLoadError className="mb-1 size-10 text-destructive" />
          <b className="text-[calc(var(--aw-px)*13.5)] font-semibold">Could not load the form settings</b>
          <p className="mb-2 max-w-sm text-muted-foreground">The server did not answer. The forms keep working with the last saved settings.</p>
          <Button variant="outline" onClick={() => router.refresh()}>
            <IconRefresh />
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const set = <K extends DraftKey>(key: K, value: Draft[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
    const k: DraftKey = key === "helpCountry" ? "helpNumber" : key;
    setServer((s) => (s[k] ? { ...s, [k]: undefined } : s));
    if (key === "firstSlot" || key === "lastSlot" || key === "slotStepMinutes") {
      setConflicts([]);
      setError(null);
    }
  };

  async function save() {
    if (pending) return;
    setTried(true);
    if (blocked) return;
    setPending(true);
    setError(null);
    try {
      const next = normalize(await api<FormSettings>(API_PATH, { method: "PUT", body: toBody(draft!) }));
      setSaved(next);
      setDraft(toDraft(next));
      // Every vehicle class image draws its panel in this accent (car-panel.tsx): follow at once.
      if (next.appearance?.accent) setFormAccent(next.appearance.accent, next.appearance.font);
      setTried(false);
      setToast({ id: Date.now(), text: "Saved. All forms use the new settings now." });
      setConflicts([]);
    } catch (err) {
      if (err instanceof ApiError && err.code === "time_slots_conflict") {
        // Nothing is saved; the draft stays. The list shows under the Time slots row (Booking form tab).
        setConflicts(toConflicts(err.data?.conflicts));
        setError(part === "booking" ? "Some products use times outside the new range." : "Some products use times outside the new range. See Time slots on the Booking form tab.");
        setPending(false);
        return;
      }
      const fields = serverReasons(err);
      setServer(fields);
      setError(Object.keys(fields).length ? "Fix the fields in red." : errorMessage(err));
    }
    setPending(false);
  }

  function discard() {
    setDraft(savedDraft);
    setError(null);
    setTried(false);
    setServer({});
    setConflicts([]);
  }

  // Each language switch counts as its own change.
  const langDiff = LANGUAGES.filter((l) => draft.languages.includes(l.id) !== savedDraft.languages.includes(l.id)).length;
  const n = changed.length - (changed.includes("languages") ? 1 : 0) + langDiff;
  const showIssues = { ...server, ...(tried ? issues : {}) };
  // A problem only on the other tab: the bar names that tab (its fields are not on screen).
  const shownKeys = (Object.keys(showIssues) as DraftKey[]).filter((k) => showIssues[k]);
  const elsewhere = shownKeys.length && shownKeys.every((k) => partOf(k) !== part) ? partOf(shownKeys[0]) : null;
  return (
    <div className="pb-24 max-md:pb-36">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      {tabs}
      {!canEdit && (
        <p className={cn(NOTE_LINE, "mb-5")}>
          <IconInfo className="size-4 flex-none" />
          You can see these settings. Changing them needs the Form settings › Edit permission.
        </p>
      )}
      <fieldset disabled={!canEdit} className="min-w-0">
        <Body part={part} draft={draft} savedLanguages={savedDraft.languages} set={set} changed={changed} issues={showIssues} online={{ savedOn: saved.payment?.onlineEnabled ?? false, available: saved.onlinePaymentAvailable }} conflicts={conflicts} />
      </fieldset>

      {canEdit && n > 0 && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-20 mt-6 flex items-center justify-between gap-3 rounded-[calc(var(--radius)*1.2)] border bg-background py-2.5 pr-3 pl-3.5 text-[calc(var(--aw-px)*13)] shadow-lg max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:flex-col max-md:items-stretch"
        >
          <span className="inline-flex items-center gap-2">
            {error || (tried && blocked) ? <IconDanger className="size-4 flex-none text-destructive" /> : <IconInfo className="size-4 flex-none text-amber-500" />}
            {error ? (
              <span className="text-destructive">Not saved. {elsewhere && error === "Fix the fields in red." ? `Fix the fields in red on the ${PART_NAME[elsewhere]} tab.` : error}</span>
            ) : tried && blocked ? (
              <span className="text-destructive">Not saved. Fix the fields in red{elsewhere ? ` on the ${PART_NAME[elsewhere]} tab` : ""}.</span>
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
      <TableToast toast={toast} onClose={closeToast} />
    </div>
  );
}

/** 409 time_slots_conflict → one product option and the start times it uses outside the new range. */
type SlotConflict = { productId: string; productName: string; optionId: string; optionName: string; times: string[] };
function toConflicts(raw: unknown): SlotConflict[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object")
    .map((c) => ({
      productId: String(c.productId ?? ""),
      productName: String(c.productName ?? "A product"),
      optionId: String(c.optionId ?? ""),
      optionName: String(c.optionName ?? "an option"),
      times: Array.isArray(c.times) ? c.times.map(String) : [],
    }));
}

const MAX_TIMES = 6;

/** Under Time slots after a refused save: what blocks it, each product a link to its editor (new tab: the draft stays). */
function SlotConflicts({ conflicts }: { conflicts: SlotConflict[] }) {
  return (
    <div role="alert" className="rounded-[calc(var(--radius)*1.1)] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[calc(var(--aw-px)*12.5)]">
      <p className="flex items-start gap-2 font-medium text-destructive [&_svg]:mt-px [&_svg]:size-4 [&_svg]:shrink-0">
        <IconDanger />
        <span>Can&apos;t save: these products use times outside the new range.</span>
      </p>
      {conflicts.length > 0 && (
        <ul className="mt-1.5 ml-6 flex flex-col gap-1">
          {conflicts.map((c) => {
            const shown = c.times.slice(0, MAX_TIMES).join(", ");
            const more = c.times.length - MAX_TIMES;
            return (
              <li key={`${c.productId}:${c.optionId}`} className="min-w-0">
                {c.productId ? (
                  <Link href={`/products/${encodeURIComponent(c.productId)}`} target="_blank" className="rounded-sm font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {c.productName} › {c.optionName}
                  </Link>
                ) : (
                  <span className="font-medium">
                    {c.productName} › {c.optionName}
                  </span>
                )}
                <span className="text-muted-foreground tabular-nums">
                  : {shown}
                  {more > 0 && ` and ${more} more`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-1.5 ml-6 text-muted-foreground">Nothing is saved. Change the range here, or change those options first.</p>
    </div>
  );
}

const WHOLE_DAY = { first: "00:00", last: "23:45" };

/** Server field paths → the page's fields. */
const PATHS: Record<string, DraftKey> = {
  "dates.minNoticeHours": "minNoticeHours",
  "dates.maxMonthsAhead": "maxMonthsAhead",
  "dates.firstSlot": "firstSlot",
  "dates.lastSlot": "lastSlot",
  "dates.slotStepMinutes": "slotStepMinutes",
  "tickets.maxPerBooking": "maxPerBooking",
  "tickets.infantsCountTowardMax": "infantsCountTowardMax",
  "contact.languages": "languages",
  "help.whatsappNumber": "helpNumber",
  "payment.onlineEnabled": "payOnline",
  "payment.holdMinutes": "holdMinutes",
  appearance: "accent",
  "appearance.accent": "accent",
  "appearance.accentText": "accentText",
  "appearance.size": "size",
  "appearance.font": "font",
  "appearance.header": "header",
  "appearance.corners": "corners",
  "appearance.background": "background",
  "payment.defaultRule": "payRule",
  "payment.defaultRule.depositType": "payRule",
  "payment.defaultRule.depositValue": "payRule",
  "payment.defaultRule.allowFullPayment": "payRule",
  guideFlagOnReceipt: "guideFlag",
};

/** 400 {reasons: ["dates.lastSlot: must be after …"]} → { lastSlot: "Must be after …" }. */
function serverReasons(err: unknown): Partial<Record<DraftKey, string>> {
  const reasons = err instanceof ApiError ? (err.data?.reasons as unknown) : null;
  const out: Partial<Record<DraftKey, string>> = {};
  if (!Array.isArray(reasons)) return out;
  for (const r of reasons) {
    if (typeof r !== "string") continue;
    const at = r.indexOf(": ");
    const key = at > 0 ? PATHS[r.slice(0, at)] : undefined;
    if (key && !out[key]) out[key] = r.slice(at + 2).replace(/^./, (c) => c.toUpperCase()).replace(/([^.])$/, "$1.");
  }
  return out;
}

// ---------- the sections (the page, and the loader with `bones`) ----------

type BodyProps = {
  draft: Draft;
  /** The saved languages: a language row whose switch differs gets the amber ring. */
  savedLanguages?: string[];
  set?: <K extends DraftKey>(key: K, value: Draft[K]) => void;
  changed?: DraftKey[];
  issues?: Partial<Record<DraftKey, string>>;
  /** Batch 11: the saved switch and whether Stripe is set up on the server. */
  online?: { savedOn: boolean; available: boolean };
  bones?: boolean;
  /** Owner (batch 16c): General settings (shared by both forms: look, languages, help and hold time) or Booking form (booking form only, with its online payment). */
  part: FormPart;
  /** A refused save (409 time_slots_conflict): shown under Time slots. */
  conflicts?: SlotConflict[];
};

function Body({ draft, savedLanguages, set, changed = [], issues = {}, online, bones, part, conflicts = [] }: BodyProps) {
  const ch = (k: DraftKey) => changed.includes(k);
  // Whole day = 00:00 to 23:45. Turning it off brings back the owner's own first and last times.
  const wholeDay = draft.firstSlot === WHOLE_DAY.first && draft.lastSlot === WHOLE_DAY.last;
  const [ownTimes, setOwnTimes] = useState<{ first: string; last: string } | null>(null);
  const setWholeDay = (on: boolean) => {
    if (on) {
      setOwnTimes({ first: draft.firstSlot, last: draft.lastSlot });
      set?.("firstSlot", WHOLE_DAY.first);
      set?.("lastSlot", WHOLE_DAY.last);
    } else {
      const own = ownTimes ?? { first: DEFAULTS.dates.firstSlot, last: DEFAULTS.dates.lastSlot };
      set?.("firstSlot", own.first);
      set?.("lastSlot", own.last);
    }
  };
  const below = (...keys: DraftKey[]) => {
    const e = keys.map((k) => issues[k]).find(Boolean);
    return e ? <ErrorLine text={e} /> : undefined;
  };

  return (
    <>
      {part === "general" && (
      <>
      {/* Batch 16c: the look of both public forms (booking + transfer). */}
      <Section id="appearance" title="Appearance" aside={draft.appKnown ? undefined : <ComingSoon />}>
        {/* Owner: settings left (the page's normal row spacing), the preview right at the height of that column (it grows past it when its content is taller, e.g. size 150); stacked below lg with its natural height. */}
        <div className="grid gap-x-8 py-0! lg:grid-cols-[minmax(0,1fr)_calc(var(--aw-px)*340)]">
          <div className={ROWS}>
            <Row label="Accent colour" help="Buttons and chosen options on both forms." changed={ch("accent")} below={below("accent")}>
              {draft.appKnown ? <AccentField value={draft.accent} onChange={(v) => set?.("accent", v)} changed={ch("accent")} invalid={!!issues.accent} bones={bones} /> : <LockedNote />}
            </Row>
            <Row label="Text on the colour" help="The words and icons on buttons and chosen options, on both forms." changed={ch("accentText")} below={below("accentText")}>
              {draft.appKnown && <ChoiceField label="Text on the colour" value={draft.accentText} options={ACCENT_TEXTS} onChange={(t) => set?.("accentText", t)} changed={ch("accentText")} bones={bones} boneW={159} />}
            </Row>
            <Row label="Size" help="The size of text and controls on both forms, 50% to 150%." changed={ch("size")} below={below("size")}>
              {draft.appKnown && <SizeField value={Number(draft.size)} onChange={(n) => set?.("size", String(n))} changed={ch("size")} invalid={!!issues.size} bones={bones} />}
            </Row>
            <Row label="Font" help="The font of both forms." changed={ch("font")}>
              {draft.appKnown && <FontSelect value={draft.font} onChange={(v) => set?.("font", v)} changed={ch("font")} bones={bones} />}
            </Row>
            <Row label="Header" help="The top of both forms: the brand logo and its name, or only the logo." changed={ch("header")} below={below("header")}>
              {bones ? (
                <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*200)] rounded-lg max-md:h-11 max-md:w-full")} />
              ) : draft.appKnown && draft.headerKnown ? (
                <span className={cn("inline-flex rounded-lg max-md:w-full", ch("header") && "ring-3 ring-amber-500/25")}>
                  <Segmented label="Header" value={draft.header} options={HEADERS.map((h) => ({ value: h.value, label: h.label }))} onChange={(h) => set?.("header", h)} />
                </span>
              ) : (
                <LockedNote />
              )}
            </Row>
            <Row label="Corners" help="The corners of cards, choices and buttons on both forms." changed={ch("corners")} below={below("corners")}>
              {bones || (draft.appKnown && draft.cornersKnown) ? (
                <ChoiceField label="Corners" value={draft.corners} options={CORNERS.map((c) => ({ ...c, icon: <CornerIcon kind={c.value} /> }))} onChange={(c) => set?.("corners", c)} changed={ch("corners")} bones={bones} boneW={241} />
              ) : (
                <LockedNote />
              )}
            </Row>
            <Row label="Page background" help="The colour of the page behind both forms. Default: white." changed={ch("background")} below={below("background")}>
              {bones || (draft.appKnown && draft.backgroundKnown) ? (
                <ChoiceField label="Page background" value={draft.background} options={BACKGROUNDS} onChange={(b) => set?.("background", b)} changed={ch("background")} bones={bones} boneW={356} />
              ) : (
                <LockedNote />
              )}
            </Row>
          </div>
          {draft.appKnown && (
            <div className="flex flex-col pt-5 pb-4 max-lg:border-t lg:pt-4">
              <FormPreview accent={draft.accent} accentText={draft.accentText} size={Number(draft.size)} font={draft.font} header={draft.header} corners={draft.corners} background={draft.background} bones={bones} />
            </div>
          )}
        </div>
      </Section>

      <Section id="languages" title="Languages" below={issues.languages ? <div className="mt-2"><ErrorLine text={issues.languages} /></div> : undefined}>
        {LANGUAGES.map((l) => {
          const on = draft.languages.includes(l.id);
          return (
            <LanguageRow key={l.id} iso={l.region} name={l.name} bones={bones}>
              <Toggle
                label={`Offer ${l.name}`}
                checked={on}
                onChange={(v) => set?.("languages", LANGUAGES.map((x) => x.id).filter((id) => (id === l.id ? v : draft.languages.includes(id))))}
                changed={!!savedLanguages && on !== savedLanguages.includes(l.id)}
                bones={bones}
              />
            </LanguageRow>
          );
        })}
      </Section>

      </>
      )}

      {part === "booking" && (
      <>
      <Section id="dates" title="Date and time">
        <Row label="Minimum notice" help="How long before the time a customer can still book." below={below("minNoticeHours")}>
          <NoticeField id="min-notice" label="Minimum notice" value={draft.minNoticeHours} unit={draft.minNoticeUnit} onValue={(v) => set?.("minNoticeHours", v)} onUnit={(u) => set?.("minNoticeUnit", u)} changed={ch("minNoticeHours")} invalid={!!issues.minNoticeHours} bones={bones} />
        </Row>
        <Row label="Book up to" help="How far ahead a customer can book." below={below("maxMonthsAhead")}>
          <NumberField id="max-ahead" label="Book up to" unit="months" value={draft.maxMonthsAhead} onChange={(v) => set?.("maxMonthsAhead", v)} changed={ch("maxMonthsAhead")} invalid={!!issues.maxMonthsAhead} bones={bones} />
        </Row>
        <Row
          label="Time slots"
          help="The start times you can give a product option, from the first to the last."
          below={
            conflicts.length ? (
              <div className="flex flex-col gap-2">
                <SlotConflicts conflicts={conflicts} />
                {below("firstSlot", "lastSlot", "slotStepMinutes")}
              </div>
            ) : (
              below("firstSlot", "lastSlot", "slotStepMinutes")
            )
          }
        >
          <span className="flex flex-wrap items-center gap-2 text-[calc(var(--aw-px)*12.5)] text-muted-foreground max-md:grid max-md:grid-cols-[auto_1fr] max-md:gap-x-2.5 max-md:gap-y-2">
            {bones ? (
              <span className="mr-2 flex items-center max-md:col-span-2 max-md:mr-0 max-md:h-9">
                <span className={cn(BONE, "block h-[calc(var(--aw-px)*18)] w-[calc(var(--aw-px)*104)] rounded-[calc(var(--aw-px)*6)]")} />
              </span>
            ) : (
              <span className={cn("mr-2 inline-flex items-center gap-2 text-foreground max-md:col-span-2 max-md:mr-0 max-md:h-9")}>
                <span className={cn("inline-flex rounded-[calc(var(--aw-px)*10)]", (ch("firstSlot") || ch("lastSlot")) && "ring-3 ring-amber-500/25")}>
                  <Switch id="whole-day" checked={wholeDay} onCheckedChange={setWholeDay} />
                </span>
                <label htmlFor="whole-day" className="cursor-pointer select-none">
                  Whole day
                </label>
              </span>
            )}
            <span className="md:sr-only">From</span>
            <Select id="first-slot" label="First time" value={draft.firstSlot} onChange={(v) => set?.("firstSlot", v)} options={TIME_OPTIONS} changed={ch("firstSlot")} disabled={wholeDay} bones={bones} className="w-[calc(var(--aw-px)*96)] max-md:w-full" />
            <span>to</span>
            <Select id="last-slot" label="Last time" value={draft.lastSlot} onChange={(v) => set?.("lastSlot", v)} options={TIME_OPTIONS} changed={ch("lastSlot")} invalid={!!issues.lastSlot} disabled={wholeDay} bones={bones} className="w-[calc(var(--aw-px)*96)] max-md:w-full" />
            <span>every</span>
            <Select id="slot-step" label="Time between slots" value={String(draft.slotStepMinutes)} onChange={(v) => set?.("slotStepMinutes", Number(v))} options={STEP_OPTIONS} changed={ch("slotStepMinutes")} bones={bones} className="w-[calc(var(--aw-px)*96)] max-md:w-full" />
          </span>
        </Row>
      </Section>

      <Section id="tickets" title="Tickets">
        <Row label="Max tickets per booking" help="The highest total a customer can choose." below={below("maxPerBooking")}>
          <NumberField id="max-tickets" label="Max tickets per booking" unit="tickets" value={draft.maxPerBooking} onChange={(v) => set?.("maxPerBooking", v)} changed={ch("maxPerBooking")} invalid={!!issues.maxPerBooking} bones={bones} />
        </Row>
        <Row label="Infants count toward the max" help="Off: babies do not use one of the tickets." keepInline>
          <Toggle label="Infants count toward the max" checked={draft.infantsCountTowardMax} onChange={(v) => set?.("infantsCountTowardMax", v)} changed={ch("infantsCountTowardMax")} bones={bones} />
        </Row>
      </Section>

      {/* Owner (31 Dec): only the booking form has a guide, so its receipt setting is on this tab. A server without the key: on (locked, nothing is sent). */}
      <Section id="receipt" title="Receipt">
        <Row label="Language flag on the receipt" help="Shows the flag of the chosen guide language next to the guide in the price summary." keepInline changed={ch("guideFlag")} below={below("guideFlag")}>
          {draft.guideFlagKnown || bones ? <Toggle label="Language flag on the receipt" checked={draft.guideFlag} onChange={(v) => set?.("guideFlag", v)} changed={ch("guideFlag")} bones={bones} /> : <LockedNote />}
        </Row>
      </Section>

      {/* Batch 11 (design/batch-11-payments): online payment with Stripe. Owner (31 Dec): per form; this one is the booking form's. */}
      <Section id="payment" title="Online payment" aside={draft.payKnown ? undefined : <ComingSoon />}>
        {draft.payKnown && online?.savedOn && !online.available && (
          <p className={cn(NOTE_LINE, "mt-2 rounded-[calc(var(--radius)*1.1)] border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-amber-800 dark:text-amber-300")}>
            <IconInfo className="size-4 flex-none" />
            <span className="min-w-0">Stripe is not connected yet. The booking form ends with “Send request” until it is.</span>
          </p>
        )}
        <Row label="Online payment" help="On: the booking form asks for the deposit with Stripe. Off: it ends with “Send request”." keepInline changed={ch("payOnline")} below={below("payOnline")}>
          {draft.payKnown ? (
            <Toggle label="Online payment" checked={draft.payOnline} onChange={(v) => set?.("payOnline", v)} changed={ch("payOnline")} bones={bones} />
          ) : (
            <LockedNote />
          )}
        </Row>
        <Row
          label="Default deposit"
          help={`For products set to “Use the default”. Now: ${bones ? "30% now, or the full price" : ruleText(ruleBody(draft.payRule))}.`}
          changed={ch("payRule")}
          below={below("payRule")}
        >
          {draft.payKnown && <PaymentRuleField id="pay-rule" value={draft.payRule} onChange={(v) => set?.("payRule", v)} changed={ch("payRule")} invalid={!!issues.payRule} bones={bones} />}
        </Row>
      </Section>

      </>
      )}

      {part === "general" && (
      <>
      {/* Owner (31 Dec): the help number and the hold time, both shared by both forms (online payment is on each form's tab; Time to pay is gone). */}
      <Section id="help" title="Help and hold time">
        <Row label="Help on WhatsApp" help="The number behind the “Help on WhatsApp” button on both forms. Empty: both forms hide the button." below={below("helpNumber")}>
          {bones ? (
            <span className={cn(BONE, "block h-8 w-[calc(var(--aw-px)*320)] rounded-(--radius-control) max-md:h-11 max-md:w-full")} />
          ) : (
            <PhoneField
              id="help-whatsapp"
              country={draft.helpCountry}
              number={draft.helpNumber}
              onCountry={(c) => set?.("helpCountry", c)}
              onNumber={(n) => set?.("helpNumber", n)}
              changed={ch("helpNumber")}
              invalid={!!issues.helpNumber}
            />
          )}
        </Row>
        <Row
          label="Hold time"
          help="How long both forms keep the seats and the price for the client, and so how long the client has to pay. 5 to 60 minutes."
          changed={ch("holdMinutes")}
          below={below("holdMinutes")}
        >
          {(draft.payKnown && draft.holdKnown) || bones ? <NumberField id="hold-time" label="Hold time" unit="minutes" value={draft.holdMinutes} onChange={(v) => set?.("holdMinutes", v)} changed={ch("holdMinutes")} invalid={!!issues.holdMinutes} bones={bones} /> : <LockedNote />}
        </Row>
      </Section>
      </>
      )}
    </>
  );
}

// ---------- controls ----------

function ErrorLine({ text }: { text: string }) {
  return (
    <p role="alert" className={cn(NOTE_LINE, "text-destructive")}>
      <IconDanger />
      <span className="min-w-0">{text}</span>
    </p>
  );
}

function LockedNote() {
  return <span className="text-[calc(var(--aw-px)*11.5)] text-muted-foreground">Needs a server update.</span>;
}

function ComingSoon() {
  return <span className="inline-flex h-5 items-center rounded-full bg-muted px-2 text-[calc(var(--aw-px)*11)] font-medium whitespace-nowrap text-muted-foreground">Coming soon</span>;
}

/** One language: flag + name on the left, its switch on the right (a General-style row). */
function LanguageRow({ iso, name, bones, children }: { iso: string; name: string; bones?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-5">
      <span className="flex min-w-0 items-center gap-2.5 text-[calc(var(--aw-px)*13)] font-medium">
        <Flag iso={iso} className={cn(bones && "opacity-60")} />
        {name}
      </span>
      {children}
    </div>
  );
}

/** A whole number with its unit inside the box ("24 hours"). */
function NumberField({
  id,
  label,
  unit,
  value,
  onChange,
  changed,
  invalid,
  bones,
}: {
  id: string;
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  changed?: boolean;
  invalid?: boolean;
  bones?: boolean;
}) {
  if (bones) return <span className={cn(BONE, NUM_W, "block h-8 rounded-(--radius-control) max-md:h-11")} />;
  return (
    <span className={cn("relative block", NUM_W)}>
      <Input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
        aria-invalid={invalid || undefined}
        aria-label={`${label} (${unit})`}
        className={cn("pr-16 tabular-nums", changed && CHANGED)}
      />
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[calc(var(--aw-px)*12)] text-muted-foreground">
        {unit}
      </span>
    </span>
  );
}

function Select({
  id,
  label,
  value,
  onChange,
  options,
  changed,
  invalid,
  disabled,
  bones,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  changed?: boolean;
  invalid?: boolean;
  /** Greyed out but still shown (e.g. Whole day on). */
  disabled?: boolean;
  bones?: boolean;
  className?: string;
}) {
  if (bones) return <span className={cn(BONE, className, "block h-8 rounded-(--radius-control) max-md:h-11")} />;
  return <OptionSelect id={id} label={label} value={value} onChange={onChange} options={options} invalid={invalid} disabled={disabled} className={cn(className, changed && CHANGED, disabled && "opacity-60")} />;
}

const TIME_OPTIONS: SelectOption[] = TIMES.map((t) => ({ value: t, label: t }));
const STEP_OPTIONS: SelectOption[] = STEPS.map((m) => ({ value: String(m), label: `${m} min` }));

function Toggle({ label, checked, onChange, changed, bones }: { label: string; checked: boolean; onChange: (v: boolean) => void; changed?: boolean; bones?: boolean }) {
  if (bones) return <span className={cn(BONE, "block h-[calc(var(--aw-px)*18)] w-9 rounded-[calc(var(--aw-px)*6)]")} />;
  return (
    <span className={cn("inline-flex rounded-[calc(var(--aw-px)*10)]", changed && "ring-3 ring-amber-500/25")}>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
    </span>
  );
}

/** The route's loader: the same header, note, sections and rows; every control is a bone. */
/** The Forms | General settings | Booking form | Transfer form bar while the route loads (loading.tsx has no tabs): same box, same size. */
function TabsBone() {
  return (
    <div aria-hidden className="mb-4 inline-flex h-[calc(var(--aw-px)*30)] shrink-0 items-center gap-1 self-start rounded-(--radius-control) border bg-muted/50 p-0.5 max-md:mb-3 max-md:flex max-md:h-11 max-md:w-full">
      {[36, 92, 78, 104].map((w, i) => (
        <span key={i} className="grid h-full place-items-center px-2.5 max-md:flex-1">
          <Bone w={w} h={9} />
        </span>
      ))}
    </div>
  );
}

export function FormSettingsLoader({ tabs }: { tabs?: ReactNode } = {}) {
  // Owner (31 Dec): each tab loads with its own sections (?tab=booking / transfer); Forms and General: General's.
  const tab = tabOf(useSearchParams().get("tab"));
  // The breadcrumb names the tab while it loads too (the tabs page takes it over).
  usePageCrumbs([{ label: TAB_LABELS[tab] }]);
  if (tab === "transfer") return <TransferLoader tabs={tabs ?? <TabsBone />} />;
  return (
    <div className="pb-24" aria-busy="true" aria-label="Loading form settings">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      {tabs ?? <TabsBone />}
      <Body part={tab === "booking" ? "booking" : "general"} draft={toDraft(normalize(DEFAULTS))} bones />
    </div>
  );
}
