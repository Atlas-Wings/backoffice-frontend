// Settings › Integrations (design/batch-14/integrations/v3): the keys of the outside services.
// Owner only (403 for others). Backend contract: design/batch-15/integrations-contract.md
// (backend branch "integrations"). Until that backend is running, INTEGRATIONS_MOCK sends every
// call to lib/integrations-mock.ts (same shapes, in memory, resets on a full reload). When it
// is live: set INTEGRATIONS_MOCK = false and delete the mock file.

import { api } from "./api";
import * as mock from "./integrations-mock";

export const INTEGRATIONS_MOCK = true;

/** The tabs, in page order. */
export const SERVICES = ["stripe", "resend", "maps", "turnstile", "whatsapp"] as const;
export type ServiceId = (typeof SERVICES)[number];

// ---------------- the contract's shapes ----------------

export type KindInfo = { kind: string; label: string; secret: boolean; showFull: boolean };
export type ServiceCatalog = {
  service: ServiceId;
  label: string;
  kinds: KindInfo[];
  /** /api/integrations/services/{service}/logo: fetched live from the company's site, never stored (owner). */
  logoUrl?: string | null;
};

export type TestResult = { at: string; ok: boolean; message: string | null };

export type IntegrationKey = {
  id: string;
  service: ServiceId;
  kind: string;
  kindLabel: string;
  name: string;
  last4: string;
  active: boolean;
  /** Stripe secret and publishable keys only. */
  mode?: "test" | "live" | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: { id: string; name: string } | null;
  lastTest: TestResult | null;
  /** Only for ids shown in full (WhatsApp phone number ID, business account ID). */
  value?: string | null;
};

export type AddKeyInput = { service: ServiceId; kind: string; name: string; value: string; active?: boolean; password: string };

/** "Secret key" → "secret key", but "API key" and "WhatsApp Business Account ID" keep their capitals (in a sentence). */
export const inSentence = (label: string) => (/^[A-Z][a-z]/.test(label) && !/^WhatsApp/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label);

/** A wrong or missing ?tab= → Stripe. */
export const toService = (v: unknown): ServiceId => (typeof v === "string" && (SERVICES as readonly string[]).includes(v) ? (v as ServiceId) : "stripe");

// ---------------- our words per service (not in the API) ----------------

export type ServiceCopy = {
  /** One line: what the back office uses it for. */
  purpose: string;
  /** Where to get a key (the Add dialog). */
  where: string;
  /** What stops working without it (turn off, remove). */
  without: string;
  /** What a key starts with, per kind (a hint; the server checks the format). */
  prefix: Record<string, string>;
};

export const SERVICE_COPY: Record<ServiceId, ServiceCopy> = {
  stripe: {
    purpose: "Online payments: deposits and full payments on the booking forms.",
    where: "dashboard.stripe.com › Developers › API keys (and Webhooks)",
    without: "Online payments use the server's built-in key again.",
    prefix: { secret_key: "sk_live_ or sk_test_", webhook_secret: "whsec_", publishable_key: "pk_live_ or pk_test_" },
  },
  resend: {
    purpose: "Sends the emails: invites, password links, booking requests.",
    where: "resend.com › API keys",
    without: "Emails use the server's built-in key again.",
    prefix: { api_key: "re_" },
  },
  maps: {
    purpose: "Address search and distances on the transfer form.",
    where: "console.cloud.google.com › APIs & Services › Credentials",
    without: "Address search and distances use the built-in key again.",
    prefix: { browser_key: "AIza", server_key: "AIza" },
  },
  turnstile: {
    purpose: "Stops bots on the booking forms and the login page (Cloudflare).",
    where: "dash.cloudflare.com › Turnstile",
    without: "The bot check uses the built-in key again.",
    prefix: {},
  },
  whatsapp: {
    purpose: "WhatsApp Business messages (Meta Cloud API). Stored and tested only: nothing sends messages yet.",
    where: "developers.facebook.com › your app › WhatsApp › API setup",
    without: "Nothing uses it yet.",
    prefix: { access_token: "EAA", app_secret: "32 letters a–f and digits", phone_number_id: "digits only", business_account_id: "digits only" },
  },
};

/** Used before GET /services answers (and by the mock). The server's catalog wins. */
export const CATALOG: ServiceCatalog[] = [
  {
    service: "stripe",
    label: "Stripe",
    kinds: [
      { kind: "secret_key", label: "Secret key", secret: true, showFull: false },
      { kind: "webhook_secret", label: "Webhook secret", secret: true, showFull: false },
      { kind: "publishable_key", label: "Publishable key", secret: false, showFull: false },
    ],
  },
  { service: "resend", label: "Resend", kinds: [{ kind: "api_key", label: "API key", secret: true, showFull: false }] },
  {
    service: "maps",
    label: "Google Maps",
    kinds: [
      { kind: "browser_key", label: "Browser key", secret: false, showFull: false },
      { kind: "server_key", label: "Server key", secret: true, showFull: false },
    ],
  },
  {
    service: "turnstile",
    label: "Turnstile",
    kinds: [
      { kind: "site_key", label: "Site key", secret: false, showFull: false },
      { kind: "secret_key", label: "Secret key", secret: true, showFull: false },
    ],
  },
  {
    service: "whatsapp",
    label: "WhatsApp Business",
    kinds: [
      { kind: "access_token", label: "Access token", secret: true, showFull: false },
      { kind: "app_secret", label: "App secret", secret: true, showFull: false },
      { kind: "phone_number_id", label: "Phone number ID", secret: false, showFull: true },
      { kind: "business_account_id", label: "WhatsApp Business Account ID", secret: false, showFull: true },
    ],
  },
];

/** The tab's name (short): the catalog says "WhatsApp Business", the tab says "WhatsApp" (pilot). */
export const TAB_LABEL: Partial<Record<ServiceId, string>> = { whatsapp: "WhatsApp" };

/** Kinds the server only checks for format: no online test (contract). */
const FORMAT_ONLY = new Set(["stripe.webhook_secret", "stripe.publishable_key", "turnstile.site_key", "whatsapp.app_secret", "whatsapp.business_account_id"]);
export const testable = (k: { service: ServiceId; kind: string }) => !FORMAT_ONLY.has(`${k.service}.${k.kind}`);

// ---------------- derived ----------------

export type ServiceStatus = "ok" | "none" | "error";

/** Connected / Not set / Error, from the keys in use and their last test. */
export function statusOf(keys: IntegrationKey[] | null | undefined): ServiceStatus {
  const on = (keys ?? []).filter((k) => k.active);
  if (!on.length) return "none";
  return on.some((k) => testable(k) && k.lastTest && !k.lastTest.ok) ? "error" : "ok";
}

/** The newest test of the keys in use (the head's "Test worked · today, 09:30"). */
export function lastTestOf(keys: IntegrationKey[] | null | undefined): TestResult | null {
  const tests = (keys ?? []).filter((k) => k.active && k.lastTest && testable(k)).map((k) => k.lastTest!);
  if (tests.some((t) => !t.ok)) return tests.filter((t) => !t.ok).sort((a, b) => b.at.localeCompare(a.at))[0];
  return tests.sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
}

/** Stripe: Live or Test, from the secret key in use. */
export const stripeMode = (keys: IntegrationKey[] | null | undefined) => (keys ?? []).find((k) => k.active && k.kind === "secret_key")?.mode ?? null;

/** What the table shows: the whole id, or the start + "••••••" + the last 4. */
export function shownValue(k: IntegrationKey): string {
  if (k.value) return k.value;
  const start =
    k.service === "stripe"
      ? ({ secret_key: k.mode === "test" ? "sk_test_" : "sk_live_", publishable_key: k.mode === "test" ? "pk_test_" : "pk_live_", webhook_secret: "whsec_" }[k.kind] ?? "")
      : k.service === "resend"
        ? "re_"
        : k.service === "maps"
          ? "AIza"
          : k.kind === "access_token"
            ? "EAA"
            : "";
  return `${start}••••••${k.last4}`;
}

// ---------------- calls ----------------

const BASE = "/integrations";

export const integrationsApi = {
  services: (): Promise<ServiceCatalog[]> => (INTEGRATIONS_MOCK ? mock.services() : api<ServiceCatalog[]>(`${BASE}/services`)),
  keys: (service: ServiceId): Promise<IntegrationKey[]> => (INTEGRATIONS_MOCK ? mock.keys(service) : api<IntegrationKey[]>(`${BASE}/keys?service=${service}`)),
  /** 201 key, already tested (lastTest). The first key of a kind is on by itself. */
  add: (body: AddKeyInput): Promise<IntegrationKey> => (INTEGRATIONS_MOCK ? mock.add(body) : api<IntegrationKey>(`${BASE}/keys`, { method: "POST", body })),
  /** Replace the value; tested again. */
  replace: (id: string, value: string, password: string): Promise<IntegrationKey> =>
    INTEGRATIONS_MOCK ? mock.replace(id, value, password) : api<IntegrationKey>(`${BASE}/keys/${id}/value`, { method: "PUT", body: { value, password } }),
  rename: (id: string, name: string): Promise<IntegrationKey> => (INTEGRATIONS_MOCK ? mock.rename(id, name) : api<IntegrationKey>(`${BASE}/keys/${id}`, { method: "PATCH", body: { name } })),
  /** On: the others of the kind go off. */
  activate: (id: string, password: string): Promise<IntegrationKey> =>
    INTEGRATIONS_MOCK ? mock.setActive(id, true, password) : api<IntegrationKey>(`${BASE}/keys/${id}/activate`, { method: "POST", body: { password } }),
  deactivate: (id: string, password: string): Promise<IntegrationKey> =>
    INTEGRATIONS_MOCK ? mock.setActive(id, false, password) : api<IntegrationKey>(`${BASE}/keys/${id}/deactivate`, { method: "POST", body: { password } }),
  remove: (id: string, password: string): Promise<void> => (INTEGRATIONS_MOCK ? mock.remove(id, password) : api<void>(`${BASE}/keys/${id}/remove`, { method: "POST", body: { password } })),
  /** The key with its new lastTest. */
  test: (id: string): Promise<IntegrationKey> => (INTEGRATIONS_MOCK ? mock.test(id) : api<IntegrationKey>(`${BASE}/keys/${id}/test`, { method: "POST" })),
};
