"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { TableTip } from "@/components/app/data-table/table-tip";
import { TableToast, type ToastData } from "@/components/app/data-table/toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, errorMessage } from "@/lib/api";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { canChangeRole, canManage, userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { isInvite, uiStatus } from "./model";
import { IconActive, IconCancel, IconDisabled, IconLog, IconMore, IconRole, IconSend, IconTwoFactor } from "./user-icons";
import { IconCopy } from "@/components/app/icons";

export type Me = { id: string; role: string };
type Confirm = null | { kind: "cancel" | "disable" | "enable" | "reset2fa" | "role"; user: UserSummary };

/** What I may do with this row (same rules as the user page; the backend checks again). */
export function rowPermissions(me: Me, u: UserSummary) {
  const manage = canManage(me, u);
  return {
    manage,
    changeRole: canChangeRole(me, u) && !isInvite(uiStatus(u)),
    // As on the old user page: Owner only, never on the Owner, only when two-factor is set up.
    reset2fa: me.role === "OWNER" && u.role !== "OWNER" && !isInvite(uiStatus(u)) && Boolean(u.twoFactorEnabled),
  };
}

/**
 * The row actions of the Users page, shared by the ⋯ menu, the opened row and
 * the phone cards: resend / copy / open / cancel for invites; open / change
 * role / reset two-factor / action log / disable or enable for users.
 */
export function useUserActions(firstToast?: string) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, setToast] = useState<ToastData | null>(firstToast ? { id: 0, text: firstToast } : null);
  const [busy, setBusy] = useState<string | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: string) => setToast({ id: ++seq.current, text }), []);
  const closeToast = useCallback(() => setToast(null), []);

  const resend = async (u: UserSummary) => {
    if (busy) return;
    setBusy(u.id);
    try {
      await api(`/users/${u.id}/invitation/resend`, { method: "POST" });
      say(`Invite sent again to ${u.email}.`);
      router.refresh();
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  const copyEmail = (u: UserSummary) =>
    void navigator.clipboard.writeText(u.email).then(
      () => say(`Copied ${u.email}.`),
      () => say("Could not copy the email.")
    );
  // Change role (was on the user page): role + fleet type, then a confirmation.
  const [role, setRole] = useState("MANAGER");
  const [fleetType, setFleetType] = useState("DRIVER");
  const actionLog = (u: UserSummary) => router.push(`/action-log?userId=${u.id}`);

  const confirmText = confirm && {
    role: {
      title: `Change ${userName(confirm.user)}'s role?`,
      description: "What they can see and do changes at once.",
      confirmLabel: "Change role",
      pendingLabel: "Saving…",
      cancelLabel: "Cancel",
      run: () => api(`/users/${confirm.user.id}/role`, { method: "PUT", body: { role, fleetType: role === "FLEET" ? fleetType : null } }),
      done: `${userName(confirm.user)} is now ${roleLabel(role)}${role === "FLEET" ? ` · ${fleetTypeLabel(fleetType)}` : ""}.`,
    },
    cancel: {
      title: "Cancel this invite?",
      description: `${confirm.user.email} will not be able to use the invite link.`,
      confirmLabel: "Cancel invite",
      pendingLabel: "Cancelling…",
      cancelLabel: "Keep invite",
      run: () => api(`/users/${confirm.user.id}/invitation`, { method: "DELETE" }),
      done: `Invite to ${confirm.user.email} cancelled.`,
    },
    disable: {
      title: `Disable ${userName(confirm.user)}?`,
      description: "They are logged out everywhere and cannot log in until you enable them again.",
      confirmLabel: "Disable",
      pendingLabel: "Disabling…",
      cancelLabel: "Cancel",
      run: () => api(`/users/${confirm.user.id}/disable`, { method: "POST" }),
      done: `${userName(confirm.user)} is disabled.`,
    },
    enable: {
      title: `Enable ${userName(confirm.user)}?`,
      description: "They can log in again with their password.",
      confirmLabel: "Enable",
      pendingLabel: "Enabling…",
      cancelLabel: "Cancel",
      run: () => api(`/users/${confirm.user.id}/enable`, { method: "POST" }),
      done: `${userName(confirm.user)} is enabled.`,
    },
    reset2fa: {
      title: `Reset ${userName(confirm.user)}'s two-factor?`,
      description: "Their authenticator app stops working; they set it up again at the next login. They are logged out everywhere.",
      confirmLabel: "Reset two-factor",
      pendingLabel: "Resetting…",
      cancelLabel: "Cancel",
      run: () => api(`/users/${confirm.user.id}/two-factor/reset`, { method: "POST" }),
      done: `Two-factor reset for ${userName(confirm.user)}.`,
    },
  }[confirm.kind];

  const dialogs = (
    <>
      {confirm && confirmText && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title={confirmText.title}
          description={confirmText.description}
          confirmLabel={confirmText.confirmLabel}
          pendingLabel={confirmText.pendingLabel}
          cancelLabel={confirmText.cancelLabel}
          destructive={confirm.kind !== "enable" && confirm.kind !== "role"}
          onConfirm={async () => {
            await confirmText.run();
            say(confirmText.done);
            router.refresh();
          }}
        >
          {confirm.kind === "role" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ua-role">Role</Label>
                <NativeSelect id="ua-role" value={role} onChange={(e) => setRole(e.target.value)} className="w-full">
                  <NativeSelectOption value="MANAGER">Manager</NativeSelectOption>
                  <NativeSelectOption value="FLEET">Fleet</NativeSelectOption>
                </NativeSelect>
              </div>
              {role === "FLEET" && (
                <div className="space-y-1.5">
                  <Label htmlFor="ua-fleet">Fleet type</Label>
                  <NativeSelect id="ua-fleet" value={fleetType} onChange={(e) => setFleetType(e.target.value)} className="w-full">
                    <NativeSelectOption value="DRIVER">Driver</NativeSelectOption>
                    <NativeSelectOption value="CAR">Car</NativeSelectOption>
                  </NativeSelect>
                </div>
              )}
            </div>
          )}
        </ConfirmDialog>
      )}
      <TableToast toast={toast} onClose={closeToast} />
    </>
  );

  return {
    say,
    busy,
    dialogs,
    resend,
    copyEmail,
    actionLog,
    ask: (kind: NonNullable<Confirm>["kind"], user: UserSummary) => {
      if (kind === "role") {
        setRole(user.role === "FLEET" ? "FLEET" : "MANAGER");
        setFleetType(user.fleetType ?? "DRIVER");
      }
      setConfirm({ kind, user });
    },
  };
}

export type UserActions = ReturnType<typeof useUserActions>;

/** The ⋯ menu of a row (pinned right column, and on phone cards). */
export function RowMenu({ user, me, actions, className }: { user: UserSummary; me: Me; actions: UserActions; className?: string }) {
  const status = uiStatus(user);
  const can = rowPermissions(me, user);
  const invite = isInvite(status);
  return (
    <DropdownMenu>
      <TableTip label="Row actions" side="left">
        <DropdownMenuTrigger
          aria-label={`Actions for ${userName(user)}`}
          className={cn(
            "inline-grid size-7 place-items-center rounded-(--radius-control) text-muted-foreground opacity-55 outline-none group-hover/row:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted data-popup-open:opacity-100 pointer-coarse:opacity-100 max-md:size-11 [&_svg]:size-4",
            className
          )}
        >
          <IconMore />
        </DropdownMenuTrigger>
      </TableTip>
      <DropdownMenuContent align="end" className="w-[210px]">
        {invite ? (
          <>
            {can.manage && (
              <DropdownMenuItem onClick={() => void actions.resend(user)} disabled={actions.busy === user.id}>
                <IconSend />
                {status === "INVITE_EXPIRED" ? "Send a new invite" : "Resend invite"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => actions.copyEmail(user)}>
              <IconCopy />
              Copy email
            </DropdownMenuItem>
            {can.manage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => actions.ask("cancel", user)}>
                  <IconCancel />
                  Cancel invite
                </DropdownMenuItem>
              </>
            )}
          </>
        ) : (
          <>
            {can.changeRole && (
              <DropdownMenuItem onClick={() => actions.ask("role", user)}>
                <IconRole />
                Change role
              </DropdownMenuItem>
            )}
            {can.reset2fa && (
              <DropdownMenuItem onClick={() => actions.ask("reset2fa", user)}>
                <IconTwoFactor />
                Reset two-factor
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => actions.actionLog(user)}>
              <IconLog />
              Show in action log
            </DropdownMenuItem>
            {can.manage && (
              <>
                <DropdownMenuSeparator />
                {status === "DISABLED" ? (
                  <DropdownMenuItem onClick={() => actions.ask("enable", user)}>
                    <IconActive />
                    Enable
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem variant="destructive" onClick={() => actions.ask("disable", user)}>
                    <IconDisabled />
                    Disable
                  </DropdownMenuItem>
                )}
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
