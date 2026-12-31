import { api } from "./api";
import { bookingsApi } from "./bookings";
import * as mock from "./email-templates-mock";

// Configuration › Email templates (design/batch-22/email-templates-contract.md, "FINAL"). The emails
// the system sends, each with a built-in default (subject + HTML) and an optional saved override.
// Owner only (like Integrations). Syntax: {{var}} · {{#if var}}…{{/if}} · {{block.name}}.
//
// EMAIL_TEMPLATES_MOCK = true sends every call to the in-memory mock (lib/email-templates-mock.ts)
// until the backend is live. Keep it false in production commits once the API is there.

export const EMAIL_TEMPLATES_MOCK = true;

const BASE = "/email-templates";
const one = (key: string) => `${BASE}/${encodeURIComponent(key)}`;

/** Who gets the email: the customer, the staff, or a back-office user (invite, password…). */
export type Audience = "customer" | "staff" | "user";
export const AUDIENCES: { value: Audience; label: string }[] = [
  { value: "customer", label: "Customer" },
  { value: "staff", label: "Staff" },
  { value: "user", label: "User" },
];
export const audienceLabel = (a: Audience) => AUDIENCES.find((x) => x.value === a)?.label ?? a;

type By = { id: string; name: string } | null;

/** GET /api/email-templates: one row per email. */
export type TemplateRow = {
  key: string;
  name: string;
  audience: Audience;
  /** When it is sent, in a few words. */
  trigger: string;
  /** true = a saved override is used; false = the built-in default. */
  customised: boolean;
  updatedAt: string | null;
  updatedBy: By;
};

/** A value: {{name}} (escaped; empty when missing), also usable in {{#if name}}…{{/if}}. */
export type TemplateVar = { name: string; description: string; sample: string };
/** A ready-made piece of HTML: {{block.name}} (the receipt lines, the totals…). HTML only. */
export type TemplateBlock = { name: string; description: string };
export type TemplateContent = { subject: string; html: string };

/** GET /api/email-templates/{key}. `customised`/`updatedAt`/`updatedBy` may be left out (then: from `override`, unknown). */
export type TemplateDetail = {
  key: string;
  name: string;
  audience: Audience;
  trigger: string;
  default: TemplateContent;
  override: TemplateContent | null;
  variables: TemplateVar[];
  blocks: TemplateBlock[];
  sample: Record<string, unknown>;
  customised?: boolean;
  updatedAt?: string | null;
  updatedBy?: By;
};

/** POST /{key}/preview: the rendered email (sample data, or a booking's). */
export type Rendered = { subject: string; html: string; text: string };
/** A booking for "Preview with a booking". */
export type BookingChoice = { id: string; label: string };

export const SUBJECT_MAX = 200;
/** The server's 200 KB limit, as characters (close enough for the counter). */
export const HTML_MAX = 200_000;
/** Only these emails can be previewed and tested with a real booking. */
export const WITH_BOOKING = ["booking_confirmed", "booking_received", "booking_new_staff"];

/** "header" or "block.header" → "{{block.header}}". */
export const blockTag = (name: string) => `{{block.${name.replace(/^block\./, "")}}}`;

export const emailTemplatesApi = {
  list: (): Promise<TemplateRow[]> => (EMAIL_TEMPLATES_MOCK ? mock.list() : api<TemplateRow[]>(BASE)),
  get: (key: string): Promise<TemplateDetail> => (EMAIL_TEMPLATES_MOCK ? mock.get(key) : api<TemplateDetail>(one(key))),
  /** Saves the override. 400 invalid_template {reasons, allowed}. */
  save: (key: string, body: TemplateContent): Promise<TemplateDetail> => (EMAIL_TEMPLATES_MOCK ? mock.save(key, body) : api<TemplateDetail>(one(key), { method: "PUT", body })),
  /** Reset to default: removes the override (204). */
  reset: (key: string): Promise<void> => (EMAIL_TEMPLATES_MOCK ? mock.reset(key) : api<void>(one(key), { method: "DELETE" })),
  /** Renders the draft (not saved) with sample data, or with a booking (WITH_BOOKING only). 400 invalid_template. */
  preview: (key: string, body: TemplateContent & { bookingId?: string | null }): Promise<Rendered> =>
    EMAIL_TEMPLATES_MOCK ? mock.preview(key, body) : api<Rendered>(`${one(key)}/preview`, { method: "POST", body: clean(body) }),
  /** Sends the draft to the current user (204), subject "[Test] …". */
  test: (key: string, body: TemplateContent & { bookingId?: string | null }): Promise<void> =>
    EMAIL_TEMPLATES_MOCK ? mock.test(key, body) : api<void>(`${one(key)}/test`, { method: "POST", body: clean(body) }),
  /** The latest bookings, for "Preview with a booking". */
  bookings: async (): Promise<BookingChoice[]> => {
    if (EMAIL_TEMPLATES_MOCK) return mock.bookings();
    const page = await bookingsApi.list({});
    return (page.items ?? []).slice(0, 20).map((b) => ({ id: b.id, label: `${b.reference} · ${b.customerName} · ${b.product.name}` }));
  },
};

/** Leaves out an empty bookingId. */
function clean(body: TemplateContent & { bookingId?: string | null }) {
  const { bookingId, ...rest } = body;
  return bookingId ? { ...rest, bookingId } : rest;
}
