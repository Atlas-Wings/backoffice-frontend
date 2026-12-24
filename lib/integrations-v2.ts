// Settings › Integrations v2 (design/batch-24/integrations-v2-contract.md, FINAL V75): ONE page, one
// card per service. Stripe, Resend, Turnstile and WhatsApp have a Test slot and a Live slot (one value
// per kind in each) and a Test | Live switch: exactly one slot is active. Google Maps keeps its list of
// keys (writes through the batch-15 API in lib/integrations.ts). Owner only.

import { api } from "./api";
import { shownValue, type IntegrationKey, type KindInfo, type ServiceId, type TestResult } from "./integrations";

/** The default card order (the server sends the user's own). */
export const CARDS = ["stripe", "resend", "turnstile", "maps", "whatsapp"] as const satisfies readonly ServiceId[];
export type CardId = (typeof CARDS)[number];
export type SlotService = Exclude<ServiceId, "maps">;
export type SlotId = "test" | "live";
export const SLOTS: SlotId[] = ["test", "live"];
export const SLOT_LABEL: Record<SlotId, string> = { test: "Test", live: "Live" };

export type CardKind = KindInfo & { required: boolean };

export type SlotValue = {
  kind: string;
  kindLabel: string;
  required: boolean;
  set: boolean;
  last4?: string;
  /** Stripe secret / publishable keys. */
  mode?: "test" | "live";
  /** Ids shown in full (WhatsApp phone number ID, business account ID). */
  value?: string;
  updatedAt?: string;
  updatedBy?: { id: string; name: string };
  lastTest?: TestResult;
};

export type Slot = { slot: SlotId; active: boolean; complete: boolean; missing: string[]; values: SlotValue[] };

/** Resend only. Absent fields = null (see the contract). */
export type ResendUsage = {
  dailyLimit?: number | null;
  monthlyLimit: number;
  dailyUsed?: number | null;
  monthlyUsed?: number | null;
  dailyLeft?: number | null;
  monthlyLeft?: number | null;
  asOf?: string | null;
  quotaReached?: "daily" | "monthly" | null;
};

export type SlotCard = {
  service: SlotService;
  label: string;
  logoUrl?: string | null;
  slotted: true;
  activeSlot: SlotId;
  kinds: CardKind[];
  slots: Record<SlotId, Slot>;
  usage?: ResendUsage | null;
};
export type MapsCard = { service: "maps"; label: string; logoUrl?: string | null; slotted: false; kinds: CardKind[]; keys: IntegrationKey[] };
export type Card = SlotCard | MapsCard;

/** The value labels per slot before the server answers (the loader's rows). */
export const SLOT_KINDS: Record<SlotService, string[]> = {
  stripe: ["Secret key", "Webhook secret", "Publishable key"],
  resend: ["API key"],
  turnstile: ["Site key", "Secret key"],
  whatsapp: ["Access token", "App secret", "Phone number ID", "WhatsApp Business Account ID"],
};

/** The card's name before the server answers. */
export const CARD_LABEL: Record<ServiceId, string> = { stripe: "Stripe", resend: "Resend", turnstile: "Cloudflare Turnstile", maps: "Google Maps", whatsapp: "WhatsApp Business" };

/** The kind's info from the card (label, secret, shown in full). */
export const kindOf = (card: Card, kind: string): CardKind => card.kinds.find((k) => k.kind === kind) ?? { kind, label: kind, secret: true, showFull: false, required: false };

/** What a slot value shows: the whole id, or the start + "••••••" + the last 4; null when empty. */
export function shownOf(service: SlotService, v: SlotValue): string | null {
  if (!v.set) return null;
  if (v.value) return v.value;
  return shownValue({ service, kind: v.kind, mode: v.mode ?? null, last4: v.last4 ?? "", value: null } as IntegrationKey);
}

/** The labels of the kinds a slot still needs. */
export const missingLabels = (card: SlotCard, slot: Slot) => slot.missing.map((k) => kindOf(card, k).label);

/** The slot's test to show: the newest failure if any, else the newest test. */
export function slotTest(slot: Slot): TestResult | null {
  const tests = slot.values.filter((v) => v.set && v.lastTest).map((v) => v.lastTest!);
  const bad = tests.filter((t) => !t.ok);
  return [...(bad.length ? bad : tests)].sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
}

/** A saved order made safe: unknown ids dropped, missing ones added in the default place. */
export function normalizeOrder(saved: readonly string[] | null | undefined): CardId[] {
  const known = (saved ?? []).filter((id, i, all): id is CardId => (CARDS as readonly string[]).includes(id) && all.indexOf(id) === i);
  return [...known, ...CARDS.filter((id) => !known.includes(id))];
}

const BASE = "/integrations";

export const cardsApi = {
  /** Every card, in the signed-in user's order. */
  list: (): Promise<Card[]> => api<Card[]>(BASE),
  get: (service: ServiceId): Promise<Card> => api<Card>(`${BASE}/${service}`),
  /** Set or replace one value (used at once in the active slot), then tested. */
  set: (service: SlotService, slot: SlotId, kind: string, value: string, password: string): Promise<SlotCard> =>
    api<SlotCard>(`${BASE}/${service}/slots/${slot}/${kind}`, { method: "PUT", body: { value, password } }),
  /** 409 slot_active when the slot is in use. */
  remove: (service: SlotService, slot: SlotId, kind: string, password: string): Promise<SlotCard> =>
    api<SlotCard>(`${BASE}/${service}/slots/${slot}/${kind}/remove`, { method: "POST", body: { password } }),
  test: (service: SlotService, slot: SlotId, kind: string): Promise<SlotCard> => api<SlotCard>(`${BASE}/${service}/slots/${slot}/${kind}/test`, { method: "POST" }),
  /** The Test | Live switch. 409 slot_incomplete {reasons}. */
  mode: (service: SlotService, slot: SlotId, password: string): Promise<SlotCard> => api<SlotCard>(`${BASE}/${service}/mode`, { method: "POST", body: { slot, password } }),
  /** The user's own card order (may be partial); answers the full order. */
  order: (services: CardId[]): Promise<CardId[]> => api<{ services: string[] }>(`${BASE}/order`, { method: "PUT", body: { services } }).then((r) => normalizeOrder(r.services)),
  /** Resend plan limits; daily null = none. No password. */
  resendLimits: (dailyLimit: number | null, monthlyLimit: number): Promise<SlotCard> => api<SlotCard>(`${BASE}/resend/limits`, { method: "PUT", body: { dailyLimit, monthlyLimit } }),
};
