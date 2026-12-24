"use client";

import { useState } from "react";
import { Notice } from "@/components/auth/auth-ui";
import { Field } from "@/components/app/config/sheet-kit";
import { Input } from "@/components/ui/input";
import { inSentence, SERVICE_COPY, testable } from "@/lib/integrations";
import { kindOf, missingLabels, SLOT_LABEL, type SlotCard, type SlotId, type SlotValue } from "@/lib/integrations-v2";
import { FormDialog, PasswordField, useSave, ValueField } from "./key-dialogs";
import { IconLockB } from "./icons";

/** What a value starts with, per slot (Stripe: by mode; the server checks it). */
function hint(card: SlotCard, slot: SlotId, kind: string) {
  const tested = testable({ service: card.service, kind }) ? " We test it when you save." : "";
  if (card.service === "stripe") {
    const p = { secret_key: `sk_${slot}_ or rk_${slot}_`, publishable_key: `pk_${slot}_`, webhook_secret: "whsec_" }[kind];
    if (p) return `Starts with ${p}.${tested}`;
  }
  const p = SERVICE_COPY[card.service].prefix[kind];
  const start = p ? (/^(digits|32)/.test(p) ? `${p.charAt(0).toUpperCase()}${p.slice(1)}.` : `Starts with ${p}.`) : "";
  return `${start}${tested}`.trim();
}

/** Add or replace one value of a slot. The old value is never shown. */
export function SetSlotValueDialog({ card, slot, value: v, onClose, onSave }: { card: SlotCard; slot: SlotId; value: SlotValue; onClose: () => void; onSave: (value: string, password: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [password, setPassword] = useState("");
  const { pending, error, tried, run } = useSave(onClose);
  const kind = kindOf(card, v.kind);
  const missing = { value: !value.trim() ? `Paste the ${inSentence(kind.label)}.` : null, password: !password ? "Type your password." : null };
  const inUse = card.activeSlot === slot;
  const label = `${SLOT_LABEL[slot]} ${inSentence(kind.label)}`;
  return (
    <FormDialog
      logo={card}
      title={v.set ? `Replace the ${label}` : `Add the ${label}`}
      text={`Get it from ${SERVICE_COPY[card.service].where}. ${v.set ? (inUse ? "This slot is in use: the new value works at once." : "This slot is not in use: nothing changes now.") : kind.showFull ? "This ID is shown in full." : "After you save, only its last 4 characters are shown."}`}
      pending={pending}
      error={error}
      icon={<IconLockB />}
      submitLabel="Save"
      pendingLabel={testable({ service: card.service, kind: v.kind }) ? "Saving and testing…" : "Saving…"}
      onClose={onClose}
      onSubmit={() => void run(!missing.value && !missing.password, () => onSave(value.trim(), password))}
    >
      <ValueField id="sv-value" kind={kind} label={v.set ? `New ${inSentence(kind.label)}` : kind.label} value={value} onChange={setValue} help={hint(card, slot, v.kind)} error={tried ? missing.value : null} />
      <PasswordField id="sv-pw" value={password} onChange={setPassword} error={tried ? missing.password : null} />
    </FormDialog>
  );
}

/** Remove one value (only from the slot that is not in use). */
export function RemoveSlotValueDialog({ card, slot, value: v, onClose, onRemove }: { card: SlotCard; slot: SlotId; value: SlotValue; onClose: () => void; onRemove: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const { pending, error, tried, run } = useSave(onClose);
  const missing = !password ? "Type your password." : null;
  return (
    <FormDialog
      logo={card}
      title={`Remove the ${SLOT_LABEL[slot]} ${inSentence(kindOf(card, v.kind).label)}?`}
      text={`The ${SLOT_LABEL[slot]} slot is not in use, so nothing changes now.${v.required ? ` You can't switch ${card.label} to ${SLOT_LABEL[slot]} until you add it again.` : ""}`}
      pending={pending}
      error={error}
      destructive
      submitLabel="Remove"
      pendingLabel="Removing…"
      onClose={onClose}
      onSubmit={() => void run(!missing, () => onRemove(password))}
    >
      <PasswordField id="rv-pw" value={password} onChange={setPassword} error={tried ? missing : null} />
    </FormDialog>
  );
}

/** Test | Live: the app uses only the active slot's keys, at once. Written to the Action log. */
export function SwitchSlotDialog({ card, to, onClose, onSave }: { card: SlotCard; to: SlotId; onClose: () => void; onSave: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const { pending, error, tried, run } = useSave(onClose);
  const missing = missingLabels(card, card.slots[to]);
  const need = !password ? "Type your password." : null;
  const text =
    card.service === "stripe"
      ? to === "live"
        ? "Real payments start: customers are charged with the Live keys."
        : "Payments on the booking forms use the Test keys: no real money is taken."
      : `${card.label} uses the ${SLOT_LABEL[to]} keys from now on.`;
  return (
    <FormDialog
      logo={card}
      title={`Switch ${card.label} to ${SLOT_LABEL[to]}?`}
      text={`${text} The ${SLOT_LABEL[to === "live" ? "test" : "live"]} keys stay saved.`}
      pending={pending}
      error={error}
      submitLabel={`Switch to ${SLOT_LABEL[to]}`}
      pendingLabel="Switching…"
      onClose={onClose}
      onSubmit={() => void run(!need && !missing.length, () => onSave(password))}
    >
      {missing.length > 0 && <Notice tone="danger">{`Add the ${SLOT_LABEL[to]} ${missing.map(inSentence).join(" and ")} first.`}</Notice>}
      <PasswordField id="ss-pw" value={password} onChange={setPassword} error={tried ? need : null} />
    </FormDialog>
  );
}

const MAX = 100_000_000;
const toLimit = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** Resend's plan limits (the "emails left" counts use them). Daily empty = no daily limit. No password. */
export function ResendLimitsDialog({ card, onClose, onSave }: { card: SlotCard; onClose: () => void; onSave: (daily: number | null, monthly: number) => Promise<void> }) {
  const u = card.usage;
  const [daily, setDaily] = useState(u?.dailyLimit != null ? String(u.dailyLimit) : "");
  const [monthly, setMonthly] = useState(u?.monthlyLimit != null ? String(u.monthlyLimit) : "");
  const { pending, error, tried, run } = useSave(onClose);
  const d = daily.trim() ? toLimit(daily) : null;
  const m = toLimit(monthly);
  const bad = {
    daily: d !== null && !(d >= 1 && d <= MAX) ? "Leave it empty, or a whole number from 1 to 100,000,000." : null,
    monthly: !(m >= 1 && m <= MAX) ? "A whole number from 1 to 100,000,000." : null,
  };
  return (
    <FormDialog
      logo={card}
      title="Resend email limits"
      text="Your Resend plan's limits. The emails left are counted from them. Free plan: 100 a day, 3,000 a month."
      pending={pending}
      error={error}
      submitLabel="Save limits"
      pendingLabel="Saving…"
      onClose={onClose}
      onSubmit={() => void run(!bad.daily && !bad.monthly, () => onSave(d, m))}
    >
      <Field id="rl-month" label="Emails a month" help="1 to 100,000,000." error={tried ? bad.monthly : null}>
        <Input id="rl-month" inputMode="numeric" autoComplete="off" value={monthly} onChange={(e) => setMonthly(e.target.value)} aria-invalid={Boolean(tried && bad.monthly)} />
      </Field>
      <Field id="rl-day" label="Emails a day" help="Leave it empty when your plan has no daily limit (paid plans)." error={tried ? bad.daily : null}>
        <Input id="rl-day" inputMode="numeric" autoComplete="off" placeholder="No daily limit" value={daily} onChange={(e) => setDaily(e.target.value)} aria-invalid={Boolean(tried && bad.daily)} />
      </Field>
    </FormDialog>
  );
}
