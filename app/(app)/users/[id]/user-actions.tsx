"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Notice } from "@/components/auth/auth-ui";
import { api, errorMessage } from "@/lib/api";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { userName, type UserSummary } from "@/lib/users";

type Dialog = null | "cancel" | "disable" | "enable" | "role" | "reset2fa";

/** Buttons on a user's page. Only the ones my role may use are shown; the backend checks again. */
export function UserActions({
  user,
  canManage,
  canChangeRole,
  canManageTwoFactor,
}: {
  user: UserSummary;
  canManage: boolean;
  canChangeRole: boolean;
  /** Owner only: "2FA required" for anyone (self too), "Reset 2FA" for anyone but the Owner. */
  canManageTwoFactor: boolean;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [note, setNote] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [resending, setResending] = useState(false);
  const [role, setRole] = useState(user.role === "FLEET" ? "FLEET" : "MANAGER");
  const [fleetType, setFleetType] = useState(user.fleetType ?? "DRIVER");
  const [savingRequired, setSavingRequired] = useState(false);
  const name = userName(user);

  if (!canManage && !canChangeRole && !canManageTwoFactor) return null;

  async function setRequired(required: boolean) {
    if (savingRequired) return;
    setSavingRequired(true);
    setNote(null);
    try {
      await api(`/users/${user.id}/two-factor`, { method: "PUT", body: { required } });
      setNote({
        tone: "success",
        text: required
          ? `${name} must use two-factor from the next login.`
          : `Two-factor is now optional for ${name}.`,
      });
      router.refresh();
    } catch (err) {
      setNote({ tone: "danger", text: errorMessage(err) });
    } finally {
      setSavingRequired(false);
    }
  }

  const open = (next: Dialog) => () => {
    setNote(null);
    setDialog(next);
  };
  const close = (isOpen: boolean) => !isOpen && setDialog(null);

  async function resend() {
    if (resending) return;
    setResending(true);
    setNote(null);
    try {
      await api(`/users/${user.id}/invitation/resend`, { method: "POST" });
      setNote({ tone: "success", text: `Invite sent again to ${user.email}.` });
    } catch (err) {
      setNote({ tone: "danger", text: errorMessage(err) });
    } finally {
      setResending(false);
    }
  }

  const roleChanged = role !== user.role || (role === "FLEET" && fleetType !== user.fleetType);

  return (
    <section aria-labelledby="actions-title" className="space-y-4">
      <h2 id="actions-title" className="text-lg font-semibold">
        Actions
      </h2>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}

      {canManage && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {user.status === "INVITED" && (
            <>
              <Button variant="outline" size="lg" onClick={resend} disabled={resending}>
                {resending ? "Sending…" : "Resend invite"}
              </Button>
              <Button variant="destructive" size="lg" onClick={open("cancel")}>
                Cancel invite
              </Button>
            </>
          )}
          {user.status === "ACTIVE" && (
            <Button variant="destructive" size="lg" onClick={open("disable")}>
              Disable user
            </Button>
          )}
          {user.status === "DISABLED" && (
            <Button variant="outline" size="lg" onClick={open("enable")}>
              Enable user
            </Button>
          )}
        </div>
      )}

      {canChangeRole && user.status !== "INVITED" && (
        <div className="space-y-3 rounded-xl border p-[calc(var(--aw-row-py)-2px)]">
          <h3 className="font-medium">Change role</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="new-role">Role</Label>
              <NativeSelect id="new-role" value={role} onChange={(e) => setRole(e.target.value)} className="w-full">
                <NativeSelectOption value="MANAGER">Manager</NativeSelectOption>
                <NativeSelectOption value="FLEET">Fleet</NativeSelectOption>
              </NativeSelect>
            </div>
            {role === "FLEET" && (
              <div className="space-y-2">
                <Label htmlFor="new-fleet-type">Fleet type</Label>
                <NativeSelect
                  id="new-fleet-type"
                  value={fleetType}
                  onChange={(e) => setFleetType(e.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="DRIVER">Driver</NativeSelectOption>
                  <NativeSelectOption value="CAR">Car</NativeSelectOption>
                </NativeSelect>
              </div>
            )}
          </div>
          <Button size="lg" onClick={open("role")} disabled={!roleChanged} className="max-sm:w-full">
            Save role
          </Button>
        </div>
      )}

      {canManageTwoFactor && (
        <div className="space-y-3 rounded-xl border p-[calc(var(--aw-row-py)-2px)]">
          <h3 className="font-medium">Two-factor login</h3>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
            <span className="text-sm">
              Required
              <span className="block text-muted-foreground">They must use an authenticator app to log in.</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={Boolean(user.twoFactorRequired)}
              onChange={(e) => setRequired(e.target.checked)}
              disabled={savingRequired}
              aria-label="Two-factor required"
              className="size-5 shrink-0 accent-primary"
            />
          </label>
          {user.role !== "OWNER" && user.twoFactorEnabled && (
            <Button variant="outline" size="lg" onClick={open("reset2fa")} className="max-sm:w-full">
              Reset two-factor
            </Button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={dialog === "reset2fa"}
        onOpenChange={close}
        title={`Reset ${name}'s two-factor?`}
        description="Use this when they lost their phone. They are logged out, and set up the app again at the next login (if two-factor is required)."
        confirmLabel="Reset two-factor"
        pendingLabel="Resetting…"
        destructive
        onConfirm={async () => {
          await api(`/users/${user.id}/two-factor/reset`, { method: "POST" });
          setNote({ tone: "success", text: `Two-factor is reset for ${name}.` });
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "cancel"}
        onOpenChange={close}
        title="Cancel this invite?"
        description={`The link sent to ${user.email} stops working, and the user is removed.`}
        confirmLabel="Cancel invite"
        pendingLabel="Cancelling…"
        cancelLabel="Keep invite"
        destructive
        onConfirm={async () => {
          await api(`/users/${user.id}/invitation`, { method: "DELETE" });
          router.push("/users");
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "disable"}
        onOpenChange={close}
        title={`Disable ${name}?`}
        description="They are logged out at once and can't log in until you enable them again."
        confirmLabel="Disable"
        pendingLabel="Disabling…"
        destructive
        onConfirm={async () => {
          await api(`/users/${user.id}/disable`, { method: "POST" });
          setNote({ tone: "success", text: `${name} is disabled.` });
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "enable"}
        onOpenChange={close}
        title={`Enable ${name}?`}
        description="They can log in again with their password."
        confirmLabel="Enable"
        pendingLabel="Enabling…"
        onConfirm={async () => {
          await api(`/users/${user.id}/enable`, { method: "POST" });
          setNote({ tone: "success", text: `${name} is enabled.` });
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "role"}
        onOpenChange={close}
        title={`Change ${name}'s role?`}
        description={`New role: ${roleLabel(role)}${role === "FLEET" ? ` · ${fleetTypeLabel(fleetType)}` : ""}. What they can see and do changes at once.`}
        confirmLabel="Change role"
        pendingLabel="Saving…"
        onConfirm={async () => {
          await api(`/users/${user.id}/role`, {
            method: "PUT",
            body: { role, fleetType: role === "FLEET" ? fleetType : null },
          });
          setNote({ tone: "success", text: `${name} is now ${roleLabel(role)}.` });
          router.refresh();
        }}
      />
    </section>
  );
}
