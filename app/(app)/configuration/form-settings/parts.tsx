import { isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

// Shared by the page and its loader (design/configuration/SPEC.md §7, adapted to the
// one-page booking form, design/booking-form/v2/SPEC.md). The owner's final MVP list:
// Date and time · Tickets · Languages · Contact · Help · Payment (coming soon).

export const PAGE_TITLE = "Form settings";
export const PAGE_DESCRIPTION = "Settings for every booking form on book.atlaswings.ma.";
export const API_PATH = "/config/form-settings";
export const FORMAT_VERSION = 2;

/** GET /api/config/form-settings; PUT sends the full object (without updatedAt/updatedBy). */
export type FormSettings = {
  version: number;
  dates: { minNoticeHours: number; maxMonthsAhead: number; firstSlot: string; lastSlot: string; slotStepMinutes: number };
  tickets: { maxPerBooking: number; infantsCountTowardMax: boolean };
  contact: { languages: string[]; allowPasteConfirmEmail: boolean };
  help: { whatsappNumber: string | null };
  updatedAt: string | null;
  updatedBy: { id: string; displayName: string | null } | null;
};

export const DEFAULTS: Omit<FormSettings, "updatedAt" | "updatedBy"> = {
  version: FORMAT_VERSION,
  dates: { minNoticeHours: 24, maxMonthsAhead: 6, firstSlot: "08:00", lastSlot: "20:00", slotStepMinutes: 15 },
  tickets: { maxPerBooking: 15, infantsCountTowardMax: true },
  contact: { languages: ["en", "fr", "ar", "es"], allowPasteConfirmEmail: true },
  help: { whatsappNumber: null },
};

// ---------- limits and choices (the backend checks the same) ----------

export const LIMITS = {
  minNoticeHours: [0, 720],
  maxMonthsAhead: [1, 24],
  maxPerBooking: [1, 50],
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
  minNoticeHours: string;
  maxMonthsAhead: string;
  firstSlot: string;
  lastSlot: string;
  slotStepMinutes: number;
  maxPerBooking: string;
  infantsCountTowardMax: boolean;
  languages: string[];
  allowPasteConfirmEmail: boolean;
  /** The help number as typed, and the country picked (or found from a typed "+212…"). */
  helpCountry: CountryCode;
  helpNumber: string;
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
      allowPasteConfirmEmail: r.contact?.allowPasteConfirmEmail ?? d.contact.allowPasteConfirmEmail,
    },
    help: { whatsappNumber: r.help?.whatsappNumber || null },
    updatedAt: r.updatedAt ?? null,
    updatedBy: r.updatedBy ?? null,
  };
}

export function toDraft(s: FormSettings): Draft {
  const p = s.help.whatsappNumber ? parsePhoneNumberFromString(s.help.whatsappNumber) : undefined;
  return {
    minNoticeHours: String(s.dates.minNoticeHours),
    maxMonthsAhead: String(s.dates.maxMonthsAhead),
    firstSlot: s.dates.firstSlot,
    lastSlot: s.dates.lastSlot,
    slotStepMinutes: s.dates.slotStepMinutes,
    maxPerBooking: String(s.tickets.maxPerBooking),
    infantsCountTowardMax: s.tickets.infantsCountTowardMax,
    languages: LANGUAGES.map((l) => l.id).filter((id) => s.contact.languages.includes(id)),
    allowPasteConfirmEmail: s.contact.allowPasteConfirmEmail,
    helpCountry: p?.country ?? "MA",
    helpNumber: p ? p.formatNational() : s.help.whatsappNumber ?? "",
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
    version: FORMAT_VERSION,
    dates: {
      minNoticeHours: Number(d.minNoticeHours),
      maxMonthsAhead: Number(d.maxMonthsAhead),
      firstSlot: d.firstSlot,
      lastSlot: d.lastSlot,
      slotStepMinutes: d.slotStepMinutes,
    },
    tickets: { maxPerBooking: Number(d.maxPerBooking), infantsCountTowardMax: d.infantsCountTowardMax },
    contact: { languages: d.languages, allowPasteConfirmEmail: d.allowPasteConfirmEmail },
    help: { whatsappNumber: helpE164(d) ?? null },
  };
}

/** The fields that differ from the saved settings (the help number counts as one). */
export function changedKeys(d: Draft, saved: Draft): DraftKey[] {
  const keys: DraftKey[] = (Object.keys(d) as DraftKey[]).filter((k) => k !== "helpCountry" && k !== "helpNumber");
  const out = keys.filter((k) => JSON.stringify(d[k]) !== JSON.stringify(saved[k]));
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
  range("minNoticeHours", "hours");
  range("maxMonthsAhead", "months");
  range("maxPerBooking", "tickets");
  if (d.firstSlot >= d.lastSlot) p.lastSlot = "The last time must be after the first time.";
  if (d.languages.length === 0) p.languages = "Turn on at least 1 language.";
  if (helpE164(d) === undefined) p.helpNumber = "This is not a valid phone number for that country. Check it, or leave it empty.";
  return p;
}

// ---------- shared look ----------

/** The right-side controls: fixed widths on desktop, full width on phones. */
export const NUM_W = "w-[calc(var(--aw-px)*150)] max-md:w-full";
export const SELECT_W = "w-[calc(var(--aw-px)*220)] max-md:w-full";
