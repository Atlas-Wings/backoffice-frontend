// In-memory backend for Settings › Integrations (lib/integrations.ts, INTEGRATIONS_MOCK).
// Same shapes and errors as design/batch-15/integrations-contract.md; resets on a full reload.
// The data is the design v3 mock. Try the errors: a value with "bad" in it fails its test;
// the password "wrong" gives 403 invalid_password; any other non-empty password works.

import { ApiError } from "./api";
import { CATALOG, testable, type AddKeyInput, type IntegrationKey, type ServiceCatalog, type ServiceId } from "./integrations";

const ME = { id: "u-owner", name: "Hicham Owner" };
const SARA = { id: "u-sara", name: "Sara Bennani" };
const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
let seq = 100;
const iso = (s: string) => new Date(s).toISOString();
const labelOf = (service: ServiceId, kind: string) => CATALOG.find((c) => c.service === service)?.kinds.find((k) => k.kind === kind)?.label ?? kind;
const OK = (at: string, message = "The service accepted the key.") => ({ at: iso(at), ok: true, message });

function key(service: ServiceId, kind: string, name: string, last4: string, updated: string, by = ME, active = false, extra: Partial<IntegrationKey> = {}): IntegrationKey {
  return {
    id: `k${++seq}`,
    service,
    kind,
    kindLabel: labelOf(service, kind),
    name,
    last4,
    active,
    createdAt: iso(updated),
    updatedAt: iso(updated),
    updatedBy: by,
    lastTest: active ? OK("2026-12-22T09:30:00") : null,
    ...extra,
  };
}

// Built on first use (not when the module loads: lib/integrations.ts imports this file).
let db: IntegrationKey[] = [];
let seeded = false;
const bad = new Set<string>();
function seed() {
  if (seeded) return;
  seeded = true;
  // Resend: the main key + a backup + 21 monthly keys (rotated) → 2 pages.
  const MONTHS = ["Nov", "Oct", "Sep", "Aug", "Jul", "Jun", "May", "Apr", "Mar", "Feb", "Jan"];
  const NUM: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11" };
  const OLD = Array.from({ length: 21 }, (_, i) => {
    const y = i < 10 ? 2026 : 2025;
    const m = MONTHS[i % 11];
    const hex = ((i * 2654435761 + 40503) >>> 0).toString(16).padStart(4, "0").slice(-4);
    const name = `Monthly key · ${m} ${y}${i === 2 ? " (rotated after the September security review, kept for the audit)" : ""}`;
    return key("resend", "api_key", name, hex, `${y}-${NUM[m]}-01T09:00:00`, i % 3 ? ME : SARA);
  });

  db = [
    key("stripe", "secret_key", "Live key", "8c1d", "2026-12-20T09:12:00", ME, true, { mode: "live", lastTest: OK("2026-12-22T09:30:00", "Stripe accepted the key (live mode)") }),
    key("stripe", "webhook_secret", "Live webhook", "91c0", "2026-12-20T09:14:00", ME, true),
    key("stripe", "publishable_key", "Live publishable", "Lk2Q", "2026-12-20T09:13:00", ME, true, { mode: "live" }),
    key("stripe", "secret_key", "Test key", "4f2a", "2026-12-12T10:42:00", ME, false, { mode: "test" }),
    key("stripe", "webhook_secret", "Test webhook", "3b6f", "2026-12-12T10:44:00"),
    key("stripe", "secret_key", "Old live key (Nov)", "a07e", "2026-11-03T17:55:00", ME, false, { mode: "live" }),
    key("resend", "api_key", "Main key", "7b3e", "2026-12-03T09:15:00", ME, true, { lastTest: { at: iso("2026-12-22T14:05:00"), ok: false, message: "401 · API key is invalid" } }),
    key("resend", "api_key", "Backup key", "d41c", "2026-12-03T09:20:00"),
    ...OLD,
    key("maps", "browser_key", "Production", "Qx9k", "2026-12-18T16:20:00", ME, true),
    key("maps", "server_key", "Production server", "Hm4v", "2026-12-18T16:24:00", ME, true),
    key("maps", "browser_key", "Local tests", "7mPt", "2026-12-18T16:31:00"),
    key("turnstile", "site_key", "Main site key", "Kx3P", "2026-11-28T11:02:00", ME, true),
    key("turnstile", "secret_key", "Main secret key", "e21d", "2026-11-28T11:02:00", ME, true),
  ];
  for (const k of db) if (k.lastTest && !k.lastTest.ok) bad.add(k.id);
}

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
function find(id: string) {
  const k = db.find((x) => x.id === id);
  if (!k) throw new ApiError(404, "key_not_found", "This key is gone. Refresh the page.");
  return k;
}
function checkPassword(password: string) {
  if (!password || password === "wrong") throw new ApiError(403, "invalid_password", "Wrong password.", { attemptsLeft: 4 });
}
function checkName(service: ServiceId, kind: string, name: string, id?: string) {
  const n = name.trim();
  const reasons: string[] = [];
  if (n.length < 1 || n.length > 80) reasons.push("name: 1 to 80 characters");
  if (db.some((k) => k.service === service && k.kind === kind && k.id !== id && k.name.toLowerCase() === n.toLowerCase())) reasons.push("name: already used for this kind");
  return reasons;
}
function checkValue(service: ServiceId, kind: string, value: string) {
  const v = value.trim();
  if (v.length < 8 || v.length > 500 || /\s/.test(v)) return ["value: 8 to 500 characters, no spaces"];
  if (service === "stripe" && kind === "secret_key" && !/^(sk|rk)_(test|live)_/.test(v)) return ["value: a Stripe secret key starts with sk_test_, sk_live_, rk_test_ or rk_live_"];
  if (service === "resend" && !v.startsWith("re_")) return ["value: a Resend API key starts with re_"];
  return [];
}
function fail(reasons: string[]) {
  if (reasons.length) throw new ApiError(400, "invalid_key", "The key is not valid.", { reasons });
}
function setValue(k: IntegrationKey, value: string) {
  const v = value.trim();
  k.last4 = v.slice(-4);
  k.mode = k.service === "stripe" && k.kind !== "webhook_secret" ? (/_live_/.test(v) ? "live" : "test") : undefined;
  k.value = CATALOG.find((c) => c.service === k.service)?.kinds.find((x) => x.kind === k.kind)?.showFull ? v : undefined;
  k.updatedAt = new Date().toISOString();
  k.updatedBy = ME;
  if (/bad/i.test(v)) bad.add(k.id);
  else bad.delete(k.id);
}
function runTest(k: IntegrationKey) {
  if (!testable(k)) {
    k.lastTest = { at: new Date().toISOString(), ok: true, message: "Format checked. It can't be tested online." };
    return;
  }
  if (k.service === "whatsapp" && !bad.has(k.id)) {
    k.lastTest = { at: new Date().toISOString(), ok: true, message: "+212 6 61 23 45 67 · Atlas Wings · quality: green" };
    return;
  }
  k.lastTest = bad.has(k.id)
    ? { at: new Date().toISOString(), ok: false, message: "401 · API key is invalid" }
    : { at: new Date().toISOString(), ok: true, message: k.mode ? `Stripe accepted the key (${k.mode} mode)` : "The service accepted the key." };
}
function turnOn(k: IntegrationKey) {
  for (const x of db) if (x.service === k.service && x.kind === k.kind) x.active = x.id === k.id;
}

export async function services(): Promise<ServiceCatalog[]> {
  seed();
  await wait(200);
  // The real server answers the logo from the company's site; through the mock it 404s, so the letter tile shows.
  return copy(CATALOG).map((c) => ({ ...c, logoUrl: `/api/integrations/services/${c.service}/logo` }));
}

export async function keys(service: ServiceId): Promise<IntegrationKey[]> {
  seed();
  await wait(500);
  return copy(db.filter((k) => k.service === service).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true })));
}

export async function add(body: AddKeyInput): Promise<IntegrationKey> {
  seed();
  await wait(900);
  checkPassword(body.password);
  fail([...checkName(body.service, body.kind, body.name), ...checkValue(body.service, body.kind, body.value)]);
  const k = key(body.service, body.kind, body.name.trim(), "", new Date().toISOString());
  setValue(k, body.value);
  db = [k, ...db];
  if (body.active || !db.some((x) => x.id !== k.id && x.service === k.service && x.kind === k.kind && x.active)) turnOn(k);
  runTest(k);
  return copy(k);
}

export async function replace(id: string, value: string, password: string): Promise<IntegrationKey> {
  seed();
  await wait(900);
  checkPassword(password);
  const k = find(id);
  fail(checkValue(k.service, k.kind, value));
  setValue(k, value);
  runTest(k);
  return copy(k);
}

export async function rename(id: string, name: string): Promise<IntegrationKey> {
  seed();
  await wait();
  const k = find(id);
  fail(checkName(k.service, k.kind, name, id));
  k.name = name.trim();
  return copy(k);
}

export async function setActive(id: string, active: boolean, password: string): Promise<IntegrationKey> {
  seed();
  await wait();
  checkPassword(password);
  const k = find(id);
  if (active) turnOn(k);
  else k.active = false;
  return copy(k);
}

export async function remove(id: string, password: string): Promise<void> {
  seed();
  await wait();
  checkPassword(password);
  find(id);
  db = db.filter((x) => x.id !== id);
  bad.delete(id);
}

export async function test(id: string): Promise<IntegrationKey> {
  seed();
  await wait(900);
  const k = find(id);
  runTest(k);
  return copy(k);
}
