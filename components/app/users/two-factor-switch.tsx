"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Tip } from "@/components/app/tip";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { userName, type UserSummary } from "@/lib/users";
import { ConfirmPopover, PopoverSwitch } from "@/components/app/popover-switch";

/**
 * The "Two-factor" column (users v4 §1, option B): only the Owner turns it on or
 * off for other users. ON logs them out now and their next login is the setup
 * screen; OFF lets them keep working until they log out. Both ask first, in the
 * small popover on the switch (owner), like "Turn off": On = dark, Off = red.
 * The Owner's own row is locked (Settings › Security).
 */
export function TwoFactorSwitch({ user, me, say }: { user: UserSummary; me: { id: string; role: string }; say: (text: string) => void }) {
  const router = useRouter();
  const name = userName(user);
  const [value, setValue] = useState(Boolean(user.twoFactorRequired));
  const [asking, setAsking] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  // Only the owner changes it (permissions API: owner only); a manager sees it read-only.
  const locked =
    me.role !== "OWNER" ? "Only the owner can change it" : user.id === me.id ? "Change yours on Settings › Security" : user.status === "DISABLED" ? "This user is disabled" : null;
  // Required but not set up yet: only "not set up" (owner), no prefix, no icon.
  const status = !value ? "Off" : user.twoFactorEnabled ? "On" : "not set up";
  const sw = (
    <span ref={anchor} className="inline-flex">
      <Switch checked={value} disabled={Boolean(locked) || saving} aria-label={`Two-factor for ${name}`} onCheckedChange={(next) => setAsking(next)} />
    </span>
  );
  return (
    <span className="inline-flex min-w-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {locked ? <Tip label={locked}>{sw}</Tip> : sw}
      <span className="flex min-w-0 items-center gap-1 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">
        <span className="truncate">{status}</span>
      </span>
      <ConfirmPopover
        anchor={anchor}
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking ? `Turn on two-factor for ${name}?` : `Turn off two-factor for ${name}?`}
        text={asking ? "They are logged out now. At their next login, they must set it up first." : "From their next login, they use only a password."}
        confirmLabel={asking ? "Turn on" : "Turn off"}
        destructive={asking === false}
        onConfirm={() => {
          const on = Boolean(asking);
          void (async () => {
            setSaving(true);
            try {
              await api(`/users/${user.id}/two-factor`, { method: "PUT", body: { required: on } });
              setValue(on);
              say(on ? `Two-factor is on for ${name}. They set it up at their next login.` : `Two-factor is off for ${name}.`);
              router.refresh();
            } catch {
              say("Could not save. Try again.");
            } finally {
              setSaving(false);
            }
          })();
        }}
      />
    </span>
  );
}

/** "Forgot password" allowed (opened row, §3c). Owner only, never on their own account. */
export function ForgotPasswordSwitch({ user, me, say }: { user: UserSummary; me: { id: string; role: string }; say: (text: string) => void }) {
  const name = userName(user);
  const locked = me.role !== "OWNER" ? "Only the owner can change it" : user.id === me.id ? "Not on your own account" : null;
  return (
    <PopoverSwitch
      value={user.passwordResetAllowed !== false}
      label={`Forgot password allowed for ${name}`}
      lockedReason={locked}
      confirmTitle={`Turn off “Forgot password” for ${name}?`}
      confirmText="They cannot reset their password by themselves. Only the Owner can do it for them."
      save={(allowed) => api(`/users/${user.id}/password-reset`, { method: "PUT", body: { allowed } })}
      onText={`${name} can reset their own password again.`}
      offText={`Only you can reset ${name}'s password now.`}
      note={(on) => (on ? "Allowed · they can reset their own password by email" : "Off · only the Owner can reset it")}
      say={say}
    />
  );
}
