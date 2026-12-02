"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Tip } from "@/components/app/tip";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api, ApiError, errorMessage } from "@/lib/api";
import { userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";

/**
 * A per-user setting switch (Users SPEC §3b, §3c): On saves at once; Off asks
 * first, in a small popover on the switch. While saving it is disabled; on an
 * error it goes back and the toast explains. `lockedReason` = read-only, with
 * the reason as a tooltip.
 */
function SettingSwitch({
  value: initial,
  label,
  lockedReason,
  confirmTitle,
  confirmText,
  save,
  onText,
  offText,
  note,
  say,
}: {
  value: boolean;
  label: string;
  lockedReason?: string | null;
  confirmTitle: string;
  confirmText: string;
  save: (on: boolean) => Promise<unknown>;
  onText: string;
  offText: string;
  note?: (on: boolean) => string | null;
  say: (text: string) => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);

  async function run(on: boolean) {
    setSaving(true);
    setValue(on);
    try {
      await save(on);
      say(on ? onText : offText);
      router.refresh();
    } catch (err) {
      setValue(!on);
      say(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const sw = (
    <span ref={anchor} className="inline-flex">
      <Switch checked={value} disabled={Boolean(lockedReason) || saving} aria-label={label} onCheckedChange={(next) => (next ? void run(true) : setAsking(true))} />
    </span>
  );
  const text = note?.(value);

  return (
    <span className="inline-flex min-w-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {lockedReason ? <Tip label={lockedReason}>{sw}</Tip> : sw}
      {text && <span className="truncate text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">{text}</span>}
      <Popover.Root open={asking} onOpenChange={(o) => !o && setAsking(false)}>
        <Popover.Portal>
          <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={8} className="isolate z-50 outline-none">
            <Popover.Popup
              aria-label={confirmTitle}
              className={cn(
                "w-[268px] rounded-[calc(var(--radius)*1.1)] bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
                "duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
              )}
            >
              <p className="text-[length:calc(12.5px*var(--aw-text-scale))] font-semibold">{confirmTitle}</p>
              <p className="mt-1 text-xs leading-normal text-muted-foreground">{confirmText}</p>
              <div className="mt-2.5 flex justify-end gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setAsking(false);
                    void run(false);
                  }}
                >
                  Turn off
                </Button>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </span>
  );
}

/**
 * The "Two-factor" column (users v4 §1, option B): only the Owner turns it on or
 * off for other users. ON logs them out now and their next login is the setup
 * screen; OFF lets them keep working until they log out. Both ask first. The
 * Owner's own row is locked (Settings › Security); Managers only see it.
 */
export function TwoFactorSwitch({ user, me, say }: { user: UserSummary; me: { id: string; role: string }; say: (text: string) => void }) {
  const router = useRouter();
  const name = userName(user);
  const [value, setValue] = useState(Boolean(user.twoFactorRequired));
  const [asking, setAsking] = useState<boolean | null>(null);
  const locked =
    me.role !== "OWNER"
      ? "Only the Owner can change this"
      : user.id === me.id
        ? "Change yours on Settings › Security"
        : user.status === "DISABLED"
          ? "This user is disabled"
          : null;
  // Required but not set up yet: only "not set up" (owner), no prefix, no icon.
  const status = !value ? "Off" : user.twoFactorEnabled ? "On" : "not set up";
  const sw = (
    <span className="inline-flex">
      <Switch checked={value} disabled={Boolean(locked)} aria-label={`Two-factor for ${name}`} onCheckedChange={(next) => setAsking(next)} />
    </span>
  );
  return (
    <span className="inline-flex min-w-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {locked ? <Tip label={locked}>{sw}</Tip> : sw}
      <span className="flex min-w-0 items-center gap-1 text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">
        <span className="truncate">{status}</span>
      </span>
      {asking !== null && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(null)}
          title={asking ? `Turn on two-factor for ${name}?` : `Turn off two-factor for ${name}?`}
          description={
            asking
              ? "They are logged out now. At their next login, they must set it up before they can do anything else."
              : "From their next login, they will use only a password."
          }
          confirmLabel={asking ? "Turn on" : "Turn off"}
          pendingLabel={asking ? "Turning on…" : "Turning off…"}
          destructive={!asking}
          onConfirm={async () => {
            const on = asking;
            try {
              await api(`/users/${user.id}/two-factor`, { method: "PUT", body: { required: on } });
            } catch {
              throw new ApiError(0, "save_failed", "Could not save. Try again.");
            }
            setValue(on);
            say(on ? `Two-factor is on for ${name}. They set it up at their next login.` : `Two-factor is off for ${name}.`);
            router.refresh();
          }}
        />
      )}
    </span>
  );
}

/** "Forgot password" allowed (opened row, §3c). Owner only, never on their own account. */
export function ForgotPasswordSwitch({ user, me, say }: { user: UserSummary; me: { id: string; role: string }; say: (text: string) => void }) {
  const name = userName(user);
  const locked = me.role !== "OWNER" ? "Only the Owner can change this" : user.id === me.id ? "Not on your own account" : null;
  return (
    <SettingSwitch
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
