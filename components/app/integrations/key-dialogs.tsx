"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { PasswordInput } from "@/components/auth/password-input";
import { Notice } from "@/components/auth/auth-ui";
import { Field, HELP } from "@/components/app/config/sheet-kit";
import { Segmented } from "@/components/app/products/product-option-more";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ApiError, errorMessage } from "@/lib/api";
import { inSentence, SERVICE_COPY, type IntegrationKey, type KindInfo, type ServiceCatalog, type ServiceId } from "@/lib/integrations";
import { IconLockB } from "./icons";
import { ServiceLogo } from "./logos";

const KEY_INPUT = "font-mono text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]";

/**
 * The API's errors in plain words (contract): 400 invalid_key with its reasons,
 * 403 invalid_password with the tries left, 423 locked, 404 key_not_found.
 */
export function keyError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "invalid_password") {
      const left = Number(err.data?.attemptsLeft);
      return Number.isFinite(left) ? `Wrong password. ${left} ${left === 1 ? "try" : "tries"} left before your account is locked.` : "Wrong password.";
    }
    if (err.code === "locked") return "Too many wrong passwords: your account is locked for a while.";
    if (err.code === "key_not_found") return "This key is gone. Refresh the page.";
    if (err.code === "slot_active") return "This slot is in use. Switch to the other slot first.";
    const reasons = err.data?.reasons;
    if (err.code === "slot_incomplete") {
      // reasons: ["publishable_key: missing", …]
      const kinds = Array.isArray(reasons) ? reasons.map((r) => String(r).split(":")[0].replace(/_/g, " ")) : [];
      return kinds.length ? `This slot is missing the ${kinds.join(" and ")}. Add it first.` : "This slot is missing a key. Add it first.";
    }
    if (["invalid_key", "invalid_limits", "invalid_order"].includes(err.code) && Array.isArray(reasons) && reasons.length) return reasons.map((r) => sentence(String(r))).join(" ");
  }
  return errorMessage(err);
}
/** "name: already used for this kind" → "Name: already used for this kind." */
const sentence = (r: string) => {
  const t = r.charAt(0).toUpperCase() + r.slice(1);
  return /[.!?]$/.test(t) ? t : `${t}.`;
};

/** A dialog with a form (design/dialogs.md): md, the shared X, Cancel + the main action. */
export function FormDialog({
  title,
  text,
  logo,
  pending,
  error,
  icon,
  submitLabel,
  pendingLabel,
  destructive,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  text: ReactNode;
  /** The service (its logo before the title). */
  logo?: { label: string; logoUrl?: string | null };
  pending: boolean;
  error: string | null;
  icon?: ReactNode;
  submitLabel: string;
  pendingLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent size="md" closeDisabled={pending}>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!pending) onSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {logo && (
                <span className="grid size-7 shrink-0 place-items-center rounded-[calc(var(--radius)*0.8)] border bg-card">
                  <ServiceLogo name={logo.label} url={logo.logoUrl} size={18} />
                </span>
              )}
              <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
            </DialogTitle>
            <DialogDescription>{text}</DialogDescription>
          </DialogHeader>
          {children}
          {error && <Notice tone="danger">{error}</Notice>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
              {icon}
              {pending ? pendingLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Pending + error + "tried" (field messages show after the first click), around one async save. */
export function useSave(onClose: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const run = async (ok: boolean, save: () => Promise<void>) => {
    setTried(true);
    if (!ok) return;
    setPending(true);
    setError(null);
    try {
      await save();
      onClose();
    } catch (err) {
      setError(keyError(err));
    } finally {
      setPending(false);
    }
  };
  return { pending, error, tried, run };
}

/** "Your password": every add, replace, on/off and remove asks for it (contract). */
export function PasswordField({ id, value, onChange, error }: { id: string; value: string; onChange: (v: string) => void; error?: string | null }) {
  return (
    <Field id={id} label="Your password" help="To confirm it is you. Written to the Action log." error={error}>
      <PasswordInput id={id} autoComplete="current-password" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} />
    </Field>
  );
}

/** The value: hidden with an eye for secrets; plain for ids shown in full. */
export function ValueField({ id, kind, label, value, onChange, help, error }: { id: string; kind: KindInfo; label: string; value: string; onChange: (v: string) => void; help: string; error?: string | null }) {
  const props = { id, autoComplete: "off", spellCheck: false, value, onChange: (e: { target: { value: string } }) => onChange(e.target.value), "aria-invalid": Boolean(error), className: KEY_INPUT };
  return (
    <Field id={id} label={label} help={help} error={error}>
      {kind.showFull ? <Input {...props} inputMode="numeric" /> : <PasswordInput {...props} />}
    </Field>
  );
}

const hintOf = (service: ServiceId, kind: KindInfo) => {
  const p = SERVICE_COPY[service].prefix[kind.kind];
  const start = p ? (/^(digits|32)/.test(p) ? `${p.charAt(0).toUpperCase()}${p.slice(1)}.` : `Starts with ${p}.`) : "";
  return `${start} We test it when you save.`.trim();
};

export type AddKeyValues = { kind: string; name: string; value: string; active: boolean; password: string };

/** Add a key: kind (if more than one) + name + value + "Use this key now" + your password. */
export function AddKeyDialog({
  catalog,
  inUse,
  onClose,
  onSave,
}: {
  catalog: ServiceCatalog;
  /** The key in use per kind (its name): "… is turned off when you save". */
  inUse: Record<string, string | undefined>;
  onClose: () => void;
  onSave: (v: AddKeyValues) => Promise<void>;
}) {
  const service = catalog.service;
  const [v, setV] = useState<AddKeyValues>({ kind: catalog.kinds[0]?.kind ?? "", name: "", value: "", active: true, password: "" });
  const { pending, error, tried, run } = useSave(onClose);
  const set = (patch: Partial<AddKeyValues>) => setV((p) => ({ ...p, ...patch }));
  const kind = catalog.kinds.find((k) => k.kind === v.kind) ?? catalog.kinds[0];
  const missing = { name: !v.name.trim() ? "Type a name." : null, value: !v.value.trim() ? `Paste the ${inSentence(kind.label)}.` : null, password: !v.password ? "Type your password." : null };
  const current = inUse[v.kind];
  const one = catalog.kinds.length === 1;
  // The first key of a kind is on by itself (contract): the switch then has nothing to say.
  const first = !current;

  return (
    <FormDialog
      logo={catalog}
      title={one ? `Add a ${catalog.label} ${inSentence(kind.label)}` : `Add a ${catalog.label} key`}
      text={`Get it from ${SERVICE_COPY[service].where}. ${kind.showFull ? "This ID is shown in full." : "After you save, only its last 4 characters are shown."}`}
      pending={pending}
      error={error}
      icon={<IconLockB />}
      submitLabel="Save key"
      pendingLabel="Saving and testing…"
      onClose={onClose}
      onSubmit={() =>
        void run(!missing.name && !missing.value && !missing.password, () => onSave({ ...v, active: first ? true : v.active, name: v.name.trim(), value: v.value.trim() }))
      }
    >
      {!one && (
        <div className="space-y-1.5">
          <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] font-medium">Kind</p>
          <Segmented label="Kind" value={v.kind} options={catalog.kinds.map((k) => ({ value: k.kind, label: k.label }))} onChange={(k) => set({ kind: k, value: "" })} className="flex-wrap" />
        </div>
      )}
      <Field id="ik-name" label="Name" help="So you know which key is which (up to 80 characters)." error={tried ? missing.name : null}>
        <Input id="ik-name" autoComplete="off" value={v.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} aria-invalid={Boolean(tried && missing.name)} />
      </Field>
      <ValueField id="ik-value" kind={kind} label={kind.label} value={v.value} onChange={(value) => set({ value })} help={hintOf(service, kind)} error={tried ? missing.value : null} />
      <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius)] border px-3 py-2.5">
        <Switch checked={first || v.active} disabled={first} onCheckedChange={(active) => set({ active })} aria-label="Use this key now" className="mt-0.5" />
        <span className="flex min-w-0 flex-col">
          <span className="text-[length:calc(calc(var(--aw-px)*13)*var(--aw-text-scale))] font-medium">Use this key now</span>
          <span className={HELP}>
            {first
              ? `It is the first ${inSentence(kind.label)}, so it is in use.`
              : v.active
                ? `On: “${current}” is turned off when you save.`
                : `Off: “${current}” stays in use.`}
          </span>
        </span>
      </label>
      <PasswordField id="ik-pw" value={v.password} onChange={(password) => set({ password })} error={tried ? missing.password : null} />
    </FormDialog>
  );
}

/** Replace the value of a row (same name). Tested again when saved. */
export function ReplaceKeyDialog({ k, kind, catalog, onClose, onSave }: { k: IntegrationKey; kind: KindInfo; catalog: ServiceCatalog; onClose: () => void; onSave: (value: string, password: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [password, setPassword] = useState("");
  const { pending, error, tried, run } = useSave(onClose);
  const missing = { value: !value.trim() ? `Paste the new ${inSentence(kind.label)}.` : null, password: !password ? "Type your password." : null };
  return (
    <FormDialog
      logo={catalog}
      title={`Replace “${k.name}”`}
      text={`The new ${inSentence(kind.label)} takes the place of the one ending in ${k.last4}. ${k.active ? "It is in use: the new one works at once." : "It is off: nothing changes now."}`}
      pending={pending}
      error={error}
      icon={<IconLockB />}
      submitLabel="Save key"
      pendingLabel="Saving and testing…"
      onClose={onClose}
      onSubmit={() => void run(!missing.value && !missing.password, () => onSave(value.trim(), password))}
    >
      <ValueField id="rk-value" kind={kind} label={`New ${inSentence(kind.label)}`} value={value} onChange={setValue} help={hintOf(k.service, kind)} error={tried ? missing.value : null} />
      <PasswordField id="rk-pw" value={password} onChange={setPassword} error={tried ? missing.password : null} />
    </FormDialog>
  );
}

/** Rename: no password (contract). */
export function RenameKeyDialog({ k, onClose, onSave }: { k: IntegrationKey; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(k.name);
  const { pending, error, tried, run } = useSave(onClose);
  const missing = !name.trim() ? "Type a name." : null;
  return (
    <FormDialog
      title={`Rename “${k.name}”`}
      text="Only the name changes. The key stays the same."
      pending={pending}
      error={error}
      submitLabel="Save name"
      pendingLabel="Saving…"
      onClose={onClose}
      onSubmit={() => void run(!missing, () => onSave(name.trim()))}
    >
      <Field id="nk-name" label="Name" help="Up to 80 characters." error={tried ? missing : null}>
        <Input id="nk-name" autoFocus autoComplete="off" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(tried && missing)} />
      </Field>
    </FormDialog>
  );
}

/**
 * Turn a key on or off (both need the password, contract). On: the other key of the kind
 * goes off; Stripe Live ↔ Test says what changes for payments. Off: red (it ends the use).
 */
export function SwitchKeyDialog({
  catalog,
  k,
  on,
  from,
  onClose,
  onSave,
}: {
  catalog: ServiceCatalog;
  k: IntegrationKey;
  on: boolean;
  /** On: the key in use now (turned off). */
  from: IntegrationKey | null;
  onClose: () => void;
  onSave: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const { pending, error, tried, run } = useSave(onClose);
  const missing = !password ? "Type your password." : null;
  const modeSwitch = on && k.service === "stripe" && k.mode && from?.mode && from.mode !== k.mode ? k.mode : null;
  const title = modeSwitch ? `Switch Stripe to ${modeSwitch === "test" ? "Test" : "Live"} mode?` : on ? `Use “${k.name}”?` : `Turn off “${k.name}”?`;
  const text = modeSwitch
    ? modeSwitch === "test"
      ? `Payments on the booking forms use “${k.name}”: no real money is taken. “${from!.name}” is turned off. Check the other Stripe keys too.`
      : `Real payments start: customers are charged with “${k.name}”. “${from!.name}” is turned off. Check the other Stripe keys too.`
    : on
      ? from
        ? `It becomes the ${inSentence(k.kindLabel)} in use. “${from.name}” is turned off. We test it right after.`
        : `It becomes the ${inSentence(k.kindLabel)} in use. We test it right after.`
      : `${SERVICE_COPY[k.service].without} No ${inSentence(k.kindLabel)} of yours is in use until you turn another one on.`;
  return (
    <FormDialog
      logo={catalog}
      title={title}
      text={text}
      pending={pending}
      error={error}
      destructive={!on}
      submitLabel={modeSwitch ? `Switch to ${modeSwitch === "test" ? "Test" : "Live"}` : on ? "Use this key" : "Turn off"}
      pendingLabel={on ? "Switching…" : "Turning off…"}
      onClose={onClose}
      onSubmit={() => void run(!missing, () => onSave(password))}
    >
      <PasswordField id="sw-pw" value={password} onChange={setPassword} error={tried ? missing : null} />
    </FormDialog>
  );
}

/** Remove (red, it deletes): what stops working, then your password. */
export function RemoveKeyDialog({ k, onClose, onRemove }: { k: IntegrationKey; onClose: () => void; onRemove: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const { pending, error, tried, run } = useSave(onClose);
  const missing = !password ? "Type your password." : null;
  return (
    <FormDialog
      title={`Remove “${k.name}”?`}
      text={
        k.active
          ? `It is in use. ${SERVICE_COPY[k.service].without} You cannot get the key back from here.`
          : "It is off, so nothing changes now. You cannot get the key back from here."
      }
      pending={pending}
      error={error}
      destructive
      submitLabel="Remove"
      pendingLabel="Removing…"
      onClose={onClose}
      onSubmit={() => void run(!missing, () => onRemove(password))}
    >
      <PasswordField id="rm-pw" value={password} onChange={setPassword} error={tried ? missing : null} />
    </FormDialog>
  );
}
