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
import { api, errorMessage } from "@/lib/api";
import { canChangeRole, canManage, userName, type UserSummary } from "@/lib/users";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { isInvite, uiStatus } from "./model";
import { IconActive, IconCancel, IconDisabled, IconEdit, IconLog, IconMore, IconPermissions, IconSend, IconTwoFactor } from "./user-icons";
import { IconCopy } from "@/components/app/icons";
import { InviteSheet } from "./invite-sheet";

/** The logged-in user: role and permission keys (a manager with Users › View sees fleet users). */
export type Me = { id: string; role: string; permissions?: string[] | null };
type Confirm = null | { kind: "cancel" | "disable" | "enable" | "reset2fa"; user: UserSummary };

/** What I may do with this row (same rules as the user page; the backend checks again). */
export function rowPermissions(me: Me, u: UserSummary) {
  const manage = canManage(me, u);
  return {
    manage,
    // Permissions (LOGIC.md): resend / cancel an invite = Users › Invite; disable / enable = Users › Disable/Enable.
    invite: manage && can(me, "users.invite"),
    toggle: manage && can(me, "users.toggle"),
    // The owner only: a manager's permissions page.
    permissions: me.role === "OWNER" && u.role === "MANAGER" && !isInvite(uiStatus(u)),
    actionLog: can(me, "action-log.view"),
    // "Edit user" (owner): name, email, role, permissions and options in one sheet. Only the Owner
    // changes roles, never the Owner's own (their own name and email: Settings › Account).
    edit: canChangeRole(me, u) && !isInvite(uiStatus(u)),
    // Never on the Owner, only when two-factor is set up.
    reset2fa: u.role !== "OWNER" && !isInvite(uiStatus(u)) && Boolean(u.twoFactorEnabled),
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
  // "Edit user" (owner): the Invite sheet filled with the user; a fresh sheet on every open.
  const [editing, setEditing] = useState<{ user: UserSummary; key: number; open: boolean } | null>(null);
  const edit = (u: UserSummary) => setEditing({ user: u, key: ++seq.current, open: true });
  const actionLog = (u: UserSummary) => router.push(`/action-log?userId=${u.id}`);
  // A manager's permissions page (owner).
  const permissions = (u: UserSummary) => router.push(`/users/${encodeURIComponent(u.id)}/permissions`);

  const confirmText = confirm && {
    cancel: {
      title: "Cancel this invite?",
      description: `${confirm.user.email} can no longer use the invite link.`,
      confirmLabel: "Cancel invite",
      pendingLabel: "Cancelling…",
      run: () => api(`/users/${confirm.user.id}/invitation`, { method: "DELETE" }),
      done: `Invite to ${confirm.user.email} cancelled.`,
    },
    disable: {
      title: `Disable ${userName(confirm.user)}?`,
      description: "They are logged out everywhere. They cannot log in until you enable them.",
      confirmLabel: "Disable",
      pendingLabel: "Disabling…",
      run: () => api(`/users/${confirm.user.id}/disable`, { method: "POST" }),
      done: `${userName(confirm.user)} is disabled. They are in the Disabled tab now.`,
    },
    enable: {
      title: `Enable ${userName(confirm.user)}?`,
      description: "They can log in again with their password.",
      confirmLabel: "Enable",
      pendingLabel: "Enabling…",
      run: () => api(`/users/${confirm.user.id}/enable`, { method: "POST" }),
      done: `${userName(confirm.user)} is enabled. They are in the Enabled tab now.`,
    },
    reset2fa: {
      title: `Reset ${userName(confirm.user)}'s two-factor?`,
      description: "Their code app stops working. They set it up again at the next login, and are logged out everywhere.",
      confirmLabel: "Reset two-factor",
      pendingLabel: "Resetting…",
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
          // Red: cancel invite, disable, reset two-factor (they end something). Enable = dark.
          destructive={confirm.kind !== "enable"}
          onConfirm={async () => {
            await confirmText.run();
            say(confirmText.done);
            router.refresh();
          }}
        />
      )}
      {editing && (
        <InviteSheet
          key={editing.key}
          edit={editing.user}
          open={editing.open}
          onOpenChange={(open) => setEditing((e) => e && { ...e, open })}
          onSaved={(text) => {
            if (text) say(text);
            router.refresh();
          }}
        />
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
    permissions,
    edit,
    ask: (kind: NonNullable<Confirm>["kind"], user: UserSummary) => setConfirm({ kind, user }),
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
      <DropdownMenuContent align="end" className="min-w-[calc(var(--aw-px)*210)]">
        {invite ? (
          <>
            {can.invite && (
              <DropdownMenuItem onClick={() => void actions.resend(user)} disabled={actions.busy === user.id}>
                <IconSend />
                {status === "INVITE_EXPIRED" ? "Send a new invite" : "Resend invite"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => actions.copyEmail(user)}>
              <IconCopy />
              Copy email
            </DropdownMenuItem>
            {can.invite && (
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
            {can.edit && (
              <DropdownMenuItem onClick={() => actions.edit(user)}>
                <IconEdit />
                Edit user
              </DropdownMenuItem>
            )}
            {can.reset2fa && (
              <DropdownMenuItem onClick={() => actions.ask("reset2fa", user)}>
                <IconTwoFactor />
                Reset two-factor
              </DropdownMenuItem>
            )}
            {can.permissions && (
              <DropdownMenuItem onClick={() => actions.permissions(user)}>
                <IconPermissions />
                Permissions
              </DropdownMenuItem>
            )}
            {can.actionLog && (
              <DropdownMenuItem onClick={() => actions.actionLog(user)}>
                <IconLog />
                Show in action log
              </DropdownMenuItem>
            )}
            {can.toggle && (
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
