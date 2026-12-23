import { api } from "./api";
import * as mock from "./email-templates-mock";

// Configuration › Email templates (design/batch-22/email-templates-contract.md). Every email the
// system sends, each with a built-in default (subject + HTML) and an optional saved override.
// Owner only (like Integrations).
//
// EMAIL_TEMPLATES_MOCK = true sends every call to the in-memory mock (lib/email-templates-mock.ts)
// until the backend API is live. The shapes below follow the contract; the exact field names
// are not final yet (the pilot forwards them).

export const EMAIL_TEMPLATES_MOCK = true;

const BASE = "/email-templates";

/** Who gets the email: the customer, the staff (new booking…), or a back-office user (invite, password…). */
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
  /** When it is sent, in a few words ("When a customer books"). */
  trigger: string;
  /** true = a saved override is used; false = the built-in default. */
  customised: boolean;
  updatedAt: string | null;
  updatedBy: By;
};

/** One allowed variable. `block`: a ready-made piece of HTML (e.g. the receipt lines), not a single value. */
export type TemplateVar = { name: string; label: string; example: string; block?: boolean };
export type TemplateContent = { subject: string; html: string };

/** GET /api/email-templates/{key}: the default, the override (null = none) and the allowed variables with sample values. */
export type TemplateDetail = TemplateRow & { default: TemplateContent; override: TemplateContent | null; variables: TemplateVar[] };

/** POST /{key}/test: where the test went. */
export type TestSent = { to: string };

export const SUBJECT_MAX = 200;
export const HTML_MAX = 100_000;

/** Every {{name}} in a text, in order, without repeats. */
export function varsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** The variables used that this template does not have (the server says 400 unknown_variable for them). */
export function unknownVars(t: TemplateContent, allowed: TemplateVar[]): string[] {
  const names = new Set(allowed.map((v) => v.name));
  return [...varsIn(t.subject), ...varsIn(t.html)].filter((n, i, all) => !names.has(n) && all.indexOf(n) === i);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The live preview, in the browser: each {{name}} → its sample value (blocks as HTML, values escaped).
 * An unknown name shows as a red mark, so the owner sees it in place.
 */
export function renderSample(text: string, vars: TemplateVar[], html = true): string {
  const byName = new Map(vars.map((v) => [v.name, v]));
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (all, name: string) => {
    const v = byName.get(name);
    if (!v) return html ? `<mark style="background:#fee2e2;color:#b91c1c;border-radius:3px;padding:0 2px">${esc(all)}</mark>` : all;
    if (!html) return v.example;
    return v.block ? v.example : esc(v.example);
  });
}

export const emailTemplatesApi = {
  list: (): Promise<TemplateRow[]> => (EMAIL_TEMPLATES_MOCK ? mock.list() : api<TemplateRow[]>(BASE)),
  get: (key: string): Promise<TemplateDetail> => (EMAIL_TEMPLATES_MOCK ? mock.get(key) : api<TemplateDetail>(`${BASE}/${encodeURIComponent(key)}`)),
  /** Saves the override. 400 unknown_variable {reasons} when a {{name}} is not allowed. */
  save: (key: string, body: TemplateContent): Promise<TemplateDetail> =>
    EMAIL_TEMPLATES_MOCK ? mock.save(key, body) : api<TemplateDetail>(`${BASE}/${encodeURIComponent(key)}`, { method: "PUT", body }),
  /** Reset to default: removes the override. */
  reset: (key: string): Promise<TemplateDetail> => (EMAIL_TEMPLATES_MOCK ? mock.reset(key) : api<TemplateDetail>(`${BASE}/${encodeURIComponent(key)}`, { method: "DELETE" })),
  /** Sends the given (not yet saved) subject + HTML, filled with sample data, to the current user's email. */
  test: (key: string, body: TemplateContent): Promise<TestSent> =>
    EMAIL_TEMPLATES_MOCK ? mock.test(key, body) : api<TestSent>(`${BASE}/${encodeURIComponent(key)}/test`, { method: "POST", body }),
};
