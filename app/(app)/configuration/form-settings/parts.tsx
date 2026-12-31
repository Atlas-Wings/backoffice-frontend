import { ruleBody, ruleDraft, ruleKey, ruleOf, ruleProblem, type PaymentRule, type RuleDraft } from "@/lib/payment-rule";
import { noticeFromHours, noticeHours, noticeKey, noticeProblem, type NoticeUnit } from "@/lib/notice";
import { isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

// Shared by the page and its loader (design/configuration/SPEC.md §7, adapted to the
// one-page booking form, design/booking-form/v2/SPEC.md). The owner's final MVP list:
// Date and time · Tickets · Languages · Help · Payment (batch 16: the Contact section is gone).

export const PAGE_TITLE = "Form settings";
export const PAGE_DESCRIPTION = "Settings for the booking form and the transfer form.";
export const API_PATH = "/config/form-settings";

/** Owner (batch 16c): Forms | General settings | Booking form | Transfer form. No ?tab = General settings (old links). */
export type Tab = "forms" | "general" | "booking" | "transfer";

/** ?tab= → the tab. Old links: "settings" (and none) → General settings. */
export function tabOf(v: unknown): Tab {
  return v === "forms" || v === "booking" || v === "transfer" ? v : "general";
}
/** Batch 11: version 3 adds `payment`. Sent as 2 (without `payment`) while the server has no payment section. */
export const FORMAT_VERSION = 3;
export const OLD_FORMAT_VERSION = 2;

/** GET /api/config/form-settings; PUT sends the full object (without updatedAt/updatedBy). */
export type FormSettings = {
  version: number;
  dates: { minNoticeHours: number; maxMonthsAhead: number; firstSlot: string; lastSlot: string; slotStepMinutes: number };
  tickets: { maxPerBooking: number; infantsCountTowardMax: boolean };
  /** Batch 16: no paste switch any more (the form always blocks paste in Confirm email). Save still sends allowPasteConfirmEmail: false, the server needs it. */
  contact: { languages: string[] };
  help: { whatsappNumber: string | null };
  /** Batch 11 (api-contract §1a). null = the server has no payment section yet (the rows are locked). */
  payment: {
    onlineEnabled: boolean;
    defaultRule: PaymentRule;
    /** Batch 16: the transfer form only (the booking form uses holdMinutes). */
    timeToPayMinutes: number;
    /** Batch 16 (spot-hold-contract): booking form hold = its time to pay. null = the server has no key yet. */
    holdMinutes: number | null;
  } | null;
  /** Batch 16c: the look of both public forms. null = the server has no appearance yet (the rows are locked). */
  appearance: Appearance | null;
  /** Owner (31 Dec): the booking form's price summary shows the flag of the chosen guide language. null = the server has no key yet (on, nothing is sent). */
  guideFlagOnReceipt: boolean | null;
  /** Read-only: onlineEnabled AND Stripe is set up on the server. */
  onlinePaymentAvailable: boolean;
  updatedAt: string | null;
  updatedBy: { id: string; displayName: string | null } | null;
};

/** Batch 16c (backend 79de911): accent "#rrggbb" (saved lower case), size 50 to 150 (%) in steps of 5, font id. Left out on PUT = kept. */
/**
 * `header`, `corners`, `background`: null = the server has no such key yet (that row is locked, nothing is sent).
 * `background` "default" = the server's null: each form keeps its own look (booking white, transfer warm).
 */
export type Appearance = { accent: string; accentText: AccentText; size: FormSize; font: FormFont; header: FormHeader | null; corners: FormCorners | null; background: FormBackground | null };
/** Owner (batch 16c): the corners of cards, chips and buttons on both forms. */
export const CORNERS = [
  { value: "sharp", label: "Sharp" },
  { value: "soft", label: "Soft" },
  { value: "round", label: "Round" },
] as const;
export type FormCorners = (typeof CORNERS)[number]["value"];
/** Owner (batch 16c): the page behind the form. `hex`: the swatch (the light look). */
export const BACKGROUNDS = [
  { value: "default", label: "Default", hex: "linear-gradient(135deg, #ffffff 50%, #f8f4ec 50%)", hint: "Booking form white, transfer form warm" },
  { value: "white", label: "White", hex: "#ffffff" },
  { value: "warm", label: "Warm", hex: "#f8f4ec" },
  { value: "grey", label: "Light grey", hex: "#f2f3f5" },
] as const;
export type FormBackground = (typeof BACKGROUNDS)[number]["value"];
/** Owner (batch 16c): the top of both forms shows the brand logo and name, or only the logo. */
export const HEADERS = [
  { value: "logo_name", label: "Logo and name" },
  { value: "logo_only", label: "Logo only" },
] as const;
export type FormHeader = (typeof HEADERS)[number]["value"];
/** Owner (30 Dec): the words and icons on the accent, chosen by the owner (no automatic switch). Missing in the answer = white. */
export const ACCENT_TEXTS = [
  { value: "white", label: "White", hex: "#ffffff" },
  { value: "dark", label: "Dark", hex: "#1d1d1f" },
] as const;
export type AccentText = (typeof ACCENT_TEXTS)[number]["value"];
/** The owner picks any size from 50% to 150%, in steps of 5 (the server checks the same). */
export const SIZE = { min: 50, max: 150, step: 5 } as const;
export type FormSize = number;
export const sizeOk = (n: number) => Number.isInteger(n) && n >= SIZE.min && n <= SIZE.max && n % SIZE.step === 0;
/** The fonts of the public forms; `css` is the next/font variable (lib/fonts.ts). */
export const FORM_FONTS = [
  { id: "jakarta", name: "Plus Jakarta Sans", css: "var(--font-jakarta)" },
  { id: "inter", name: "Inter", css: "var(--font-inter)" },
  { id: "dm-sans", name: "DM Sans", css: "var(--font-dm-sans)" },
  { id: "manrope", name: "Manrope", css: "var(--font-manrope)" },
  { id: "poppins", name: "Poppins", css: "var(--font-poppins)" },
  { id: "outfit", name: "Outfit", css: "var(--font-outfit)" },
  // Owner (26 Dec): ten more (the same ids on the server and the forms).
  { id: "figtree", name: "Figtree", css: "var(--font-figtree)" },
  { id: "montserrat", name: "Montserrat", css: "var(--font-montserrat)" },
  { id: "work-sans", name: "Work Sans", css: "var(--font-work-sans)" },
  { id: "source-sans-3", name: "Source Sans 3", css: "var(--font-source-sans-3)" },
  { id: "lexend", name: "Lexend", css: "var(--font-lexend)" },
  { id: "nunito", name: "Nunito", css: "var(--font-nunito)" },
  { id: "quicksand", name: "Quicksand", css: "var(--font-quicksand)" },
  { id: "rubik", name: "Rubik", css: "var(--font-rubik)" },
  { id: "lora", name: "Lora", css: "var(--font-lora)" },
  { id: "playfair", name: "Playfair Display", css: "var(--font-playfair)" },
] as const;
export type FormFont = (typeof FORM_FONTS)[number]["id"];
/** The preset accents: the current teal first. Any other "#rrggbb" can be saved too. */
export const ACCENTS = [
  { hex: "#008768", name: "Teal" },
  { hex: "#1d4ed8", name: "Blue" },
  { hex: "#6d28d9", name: "Violet" },
  { hex: "#be123c", name: "Rose" },
  { hex: "#c2410c", name: "Orange" },
  { hex: "#1f2937", name: "Ink" },
] as const;
export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v.trim());

export const DEFAULTS: Omit<FormSettings, "updatedAt" | "updatedBy" | "onlinePaymentAvailable"> = {
  version: FORMAT_VERSION,
  dates: { minNoticeHours: 24, maxMonthsAhead: 6, firstSlot: "08:00", lastSlot: "20:00", slotStepMinutes: 15 },
  tickets: { maxPerBooking: 15, infantsCountTowardMax: true },
  contact: { languages: ["en", "fr", "ar", "es"] },
  help: { whatsappNumber: null },
  payment: { onlineEnabled: false, defaultRule: { depositType: "none", depositValue: null, allowFullPayment: true }, timeToPayMinutes: 30, holdMinutes: 15 },
  appearance: { accent: "#008768", accentText: "white", size: 90, font: "jakarta", header: "logo_name", corners: "soft", background: "default" },
  guideFlagOnReceipt: true,
};

// ---------- limits and choices (the backend checks the same) ----------

export const LIMITS = {
  minNoticeHours: [0, 720],
  maxMonthsAhead: [1, 24],
  maxPerBooking: [1, 50],
  timeToPayMinutes: [30, 1440],
  holdMinutes: [5, 60],
} as const;
export const STEPS = [15, 30, 60] as const;
/** The form's languages, in page order; the flag is the usual one for that language. */
export const LANGUAGES = [
  { id: "en", name: "English", region: "GB" },
  { id: "fr", name: "French", region: "FR" },
  { id: "ar", name: "Arabic", region: "MA" },
  { id: "es", name: "Spanish", region: "ES" },
  { id: "de", name: "German", region: "DE" },
  { id: "it", name: "Italian", region: "IT" },
  { id: "pt", name: "Portuguese", region: "PT" },
  { id: "nl", name: "Dutch", region: "NL" },
] as const;

/** Every 15 minutes, 00:00 to 23:45 (the first and last time lists). */
export const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);

// ---------- the page's draft (what the controls hold) ----------

export type Draft = {
  /** In the unit shown (hours or days); saved as hours. */
  minNoticeHours: string;
  minNoticeUnit: NoticeUnit;
  maxMonthsAhead: string;
  firstSlot: string;
  lastSlot: string;
  slotStepMinutes: number;
  maxPerBooking: string;
  infantsCountTowardMax: boolean;
  languages: string[];
  /** The help number as typed, and the country picked (or found from a typed "+212…"). */
  helpCountry: CountryCode;
  helpNumber: string;
  /** Batch 11: false = the server has no payment section yet (the rows are locked, nothing is sent). */
  payKnown: boolean;
  payOnline: boolean;
  payRule: RuleDraft;
  timeToPay: string;
  /** Batch 16: false = the server has no holdMinutes yet (the row is locked, nothing is sent). */
  holdKnown: boolean;
  holdMinutes: string;
  /** Batch 16c: false = the server has no appearance yet (the rows are locked, nothing is sent). */
  appKnown: boolean;
  /** As typed (may be half a hex code); only a full #rrggbb can be saved. */
  accent: string;
  accentText: AccentText;
  size: string;
  font: FormFont;
  /** Batch 16c: false = the server sends no appearance.header yet (the row is locked, nothing is sent). */
  headerKnown: boolean;
  header: FormHeader;
  cornersKnown: boolean;
  corners: FormCorners;
  backgroundKnown: boolean;
  background: FormBackground;
  /** Owner (31 Dec): false = the server sends no guideFlagOnReceipt yet (the switch shows on, nothing is sent). */
  guideFlagKnown: boolean;
  guideFlag: boolean;
};
export type DraftKey = keyof Draft;

/** Any answer (old saves, missing parts) → complete settings. */
export function normalize(raw: unknown): FormSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const d = DEFAULTS;
  return {
    version: FORMAT_VERSION,
    dates: { ...d.dates, ...(r.dates ?? {}) },
    tickets: { ...d.tickets, ...(r.tickets ?? {}) },
    contact: {
      languages: Array.isArray(r.contact?.languages) && r.contact.languages.length ? r.contact.languages : d.contact.languages,
    },
    help: { whatsappNumber: r.help?.whatsappNumber || null },
    payment:
      r.payment && typeof r.payment === "object"
        ? {
            onlineEnabled: Boolean(r.payment.onlineEnabled),
            defaultRule: ruleOf(r.payment.defaultRule, "none"),
            timeToPayMinutes: typeof r.payment.timeToPayMinutes === "number" ? r.payment.timeToPayMinutes : 30,
            holdMinutes: typeof r.payment.holdMinutes === "number" ? r.payment.holdMinutes : null,
          }
        : null,
    appearance:
      r.appearance && typeof r.appearance === "object"
        ? {
            accent: typeof r.appearance.accent === "string" && isHex(r.appearance.accent) ? r.appearance.accent.toLowerCase() : d.appearance!.accent,
            accentText: r.appearance.accentText === "dark" ? "dark" : "white",
            size: sizeOk(Number(r.appearance.size)) ? Number(r.appearance.size) : d.appearance!.size,
            font: FORM_FONTS.some((f) => f.id === r.appearance.font) ? r.appearance.font : d.appearance!.font,
            header: HEADERS.some((h) => h.value === r.appearance.header) ? r.appearance.header : null,
            corners: CORNERS.some((c) => c.value === r.appearance.corners) ? r.appearance.corners : null,
            // Key there: null (or an unknown value) = Default. Key missing: null = locked.
            background: !("background" in r.appearance) ? null : BACKGROUNDS.some((b) => b.value === r.appearance.background && b.value !== "default") ? r.appearance.background : "default",
          }
        : null,
    guideFlagOnReceipt: typeof r.guideFlagOnReceipt === "boolean" ? r.guideFlagOnReceipt : null,
    onlinePaymentAvailable: Boolean(r.onlinePaymentAvailable),
    updatedAt: r.updatedAt ?? null,
    updatedBy: r.updatedBy ?? null,
  };
}

export function toDraft(s: FormSettings): Draft {
  const p = s.help.whatsappNumber ? parsePhoneNumberFromString(s.help.whatsappNumber) : undefined;
  return {
    minNoticeHours: noticeFromHours(s.dates.minNoticeHours).value,
    minNoticeUnit: noticeFromHours(s.dates.minNoticeHours).unit,
    maxMonthsAhead: String(s.dates.maxMonthsAhead),
    firstSlot: s.dates.firstSlot,
    lastSlot: s.dates.lastSlot,
    slotStepMinutes: s.dates.slotStepMinutes,
    maxPerBooking: String(s.tickets.maxPerBooking),
    infantsCountTowardMax: s.tickets.infantsCountTowardMax,
    languages: LANGUAGES.map((l) => l.id).filter((id) => s.contact.languages.includes(id)),
    helpCountry: p?.country ?? "MA",
    helpNumber: p ? p.formatNational() : (s.help.whatsappNumber ?? ""),
    payKnown: s.payment !== null,
    payOnline: s.payment?.onlineEnabled ?? false,
    payRule: ruleDraft(s.payment?.defaultRule ?? DEFAULTS.payment!.defaultRule),
    timeToPay: String(s.payment?.timeToPayMinutes ?? 30),
    holdKnown: typeof s.payment?.holdMinutes === "number",
    holdMinutes: String(s.payment?.holdMinutes ?? 15),
    appKnown: s.appearance !== null,
    accent: s.appearance?.accent ?? DEFAULTS.appearance!.accent,
    accentText: s.appearance?.accentText ?? "white",
    size: String(s.appearance?.size ?? DEFAULTS.appearance!.size),
    font: s.appearance?.font ?? DEFAULTS.appearance!.font,
    headerKnown: !!s.appearance?.header,
    header: s.appearance?.header ?? "logo_name",
    cornersKnown: !!s.appearance?.corners,
    corners: s.appearance?.corners ?? DEFAULTS.appearance!.corners!,
    backgroundKnown: !!s.appearance?.background,
    background: s.appearance?.background ?? DEFAULTS.appearance!.background!,
    guideFlagKnown: s.guideFlagOnReceipt !== null,
    guideFlag: s.guideFlagOnReceipt ?? true,
  };
}

/** The help number in E.164, or null when empty. `undefined` = typed but not a real number. */
export function helpE164(d: Pick<Draft, "helpCountry" | "helpNumber">): string | null | undefined {
  const typed = d.helpNumber.trim();
  if (!typed) return null;
  const p = parsePhoneNumberFromString(typed, d.helpCountry);
  return p && isValidPhoneNumber(p.number) ? p.number : undefined;
}

export function toBody(d: Draft) {
  return {
    version: d.payKnown ? FORMAT_VERSION : OLD_FORMAT_VERSION,
    dates: {
      minNoticeHours: noticeHours(d.minNoticeHours, d.minNoticeUnit),
      maxMonthsAhead: Number(d.maxMonthsAhead),
      firstSlot: d.firstSlot,
      lastSlot: d.lastSlot,
      slotStepMinutes: d.slotStepMinutes,
    },
    tickets: { maxPerBooking: Number(d.maxPerBooking), infantsCountTowardMax: d.infantsCountTowardMax },
    // The server still needs this key (400 without it); the form always blocks paste now.
    contact: { languages: d.languages, allowPasteConfirmEmail: false },
    help: { whatsappNumber: helpE164(d) ?? null },
    ...(d.payKnown
      ? { payment: { onlineEnabled: d.payOnline, defaultRule: ruleBody(d.payRule), timeToPayMinutes: Number(d.timeToPay), ...(d.holdKnown ? { holdMinutes: Number(d.holdMinutes) } : {}) } }
      : {}),
    ...(d.appKnown
      ? {
          appearance: {
            accent: d.accent.trim().toLowerCase(),
            accentText: d.accentText,
            size: Number(d.size),
            font: d.font,
            ...(d.headerKnown ? { header: d.header } : {}),
            ...(d.cornersKnown ? { corners: d.corners } : {}),
            ...(d.backgroundKnown ? { background: d.background === "default" ? null : d.background } : {}),
          },
        }
      : {}),
    ...(d.guideFlagKnown ? { guideFlagOnReceipt: d.guideFlag } : {}),
  };
}

/** The fields that differ from the saved settings (the help number counts as one). */
export function changedKeys(d: Draft, saved: Draft): DraftKey[] {
  const keys: DraftKey[] = (Object.keys(d) as DraftKey[]).filter(
    (k) => !["helpCountry", "helpNumber", "payKnown", "holdKnown", "appKnown", "headerKnown", "cornersKnown", "backgroundKnown", "guideFlagKnown", "payRule", "minNoticeHours", "minNoticeUnit"].includes(k)
  );
  const out = keys.filter((k) => JSON.stringify(d[k]) !== JSON.stringify(saved[k]));
  // Minimum notice: the same number of hours is no change (24 hours = 1 day).
  if (noticeKey(d.minNoticeHours, d.minNoticeUnit) !== noticeKey(saved.minNoticeHours, saved.minNoticeUnit)) out.push("minNoticeHours");
  if (ruleKey(d.payRule) !== ruleKey(saved.payRule)) out.push("payRule");
  const now = helpE164(d);
  if ((now === undefined ? d.helpNumber.trim() : now) !== helpE164(saved)) out.push("helpNumber");
  return out;
}

const whole = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);

/** Problems that stop the save, by field (plain A1 English). */
export function problems(d: Draft): Partial<Record<DraftKey, string>> {
  const p: Partial<Record<DraftKey, string>> = {};
  const range = (k: "minNoticeHours" | "maxMonthsAhead" | "maxPerBooking", unit: string) => {
    const n = whole(d[k]);
    const [lo, hi] = LIMITS[k];
    if (!(n >= lo && n <= hi)) p[k] = `Enter a whole number from ${lo} to ${hi} ${unit}.`;
  };
  const notice = noticeProblem(d.minNoticeHours, d.minNoticeUnit);
  if (notice) p.minNoticeHours = notice;
  range("maxMonthsAhead", "months");
  range("maxPerBooking", "tickets");
  if (d.firstSlot >= d.lastSlot) p.lastSlot = "The last time must be after the first time.";
  if (d.languages.length === 0) p.languages = "Turn on at least 1 language.";
  if (d.payKnown) {
    const n = whole(d.timeToPay);
    const [lo, hi] = LIMITS.timeToPayMinutes;
    if (!(n >= lo && n <= hi)) p.timeToPay = `Enter a whole number from ${lo} to ${hi} minutes.`;
    if (d.holdKnown) {
      const h = whole(d.holdMinutes);
      const [hlo, hhi] = LIMITS.holdMinutes;
      if (!(h >= hlo && h <= hhi)) p.holdMinutes = `Enter a whole number from ${hlo} to ${hhi} minutes.`;
    }
    const rule = ruleProblem(d.payRule);
    if (rule) p.payRule = rule;
  }
  if (d.appKnown && !isHex(d.accent)) p.accent = "Enter a colour code like #008768.";
  if (d.appKnown && !sizeOk(Number(d.size))) p.size = `Pick a size from ${SIZE.min}% to ${SIZE.max}%, in steps of ${SIZE.step}%.`;
  if (helpE164(d) === undefined) p.helpNumber = "This is not a valid phone number for that country. Check it, or leave it empty.";
  return p;
}

// ---------- shared look ----------

/** The right-side controls: fixed widths on desktop, full width on phones. */
export const NUM_W = "w-[calc(var(--aw-px)*150)] max-md:w-full";
export const SELECT_W = "w-[calc(var(--aw-px)*220)] max-md:w-full";
