"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bone } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { actionLabel, changes, deviceName, ipText, type AuditEntry } from "@/lib/audit";
import { formatDateTime, toPage, type UserDetailsAnswer, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { fullDay } from "./cells";
import { isInvite, uiStatus } from "./model";
import { rowPermissions, type Me, type UserActions } from "./user-actions";
import { ForgotPasswordSwitch } from "./two-factor-switch";
import { IconActive, IconCancel, IconDisabled, IconPermissions, IconRole, IconSend, IconTwoFactor } from "./user-icons";

const HEAD = "mb-1.5 flex items-baseline justify-between text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] font-semibold tracking-[0.04em] text-muted-foreground uppercase";
const KV = "grid grid-cols-[calc(var(--aw-px)*104)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1";
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

type Loaded = { details: UserDetailsAnswer | null; recent: AuditEntry[] | "error"; at: number };

/**
 * GET /api/users/{id}/details (two-factor, last login, the invite, the last 3
 * actions). If it fails, the row's own data is shown and the recent actions
 * come from the action log.
 */
function useDetails(user: UserSummary): Loaded | null {
  const [state, setState] = useState<Loaded | null>(null);
  useEffect(() => {
    let alive = true;
    api<UserDetailsAnswer>(`/users/${encodeURIComponent(user.id)}/details`)
      .then((d) => alive && setState({ details: d, recent: d.recentActions ?? [], at: Date.now() }))
      .catch(() =>
        api<Parameters<typeof toPage<AuditEntry>>[0]>(`/audit?userId=${encodeURIComponent(user.id)}&size=3`).then(
          (a) => alive && setState({ details: null, recent: toPage(a).items.slice(0, 3), at: Date.now() }),
          () => alive && setState({ details: null, recent: "error", at: Date.now() })
        )
      );
    return () => {
      alive = false;
    };
  }, [user.id]);
  return state;
}

function Loading({ lines }: { lines: number }) {
  return (
    <ul className="flex flex-col gap-1.5" aria-busy aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <li key={i} className="flex h-[calc(var(--aw-px)*18)] items-center gap-2">
          <Bone w={60} />
          <Bone w={170 - i * 20} />
        </li>
      ))}
    </ul>
  );
}

function RecentActions({ items }: { items: AuditEntry[] | "error" }) {
  if (items === "error") return <p className="text-muted-foreground">Could not load the recent actions.</p>;
  if (items.length === 0) return <p className="text-muted-foreground">No actions yet.</p>;
  return (
    <ul className="flex flex-col gap-1.5 text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]">
      {items.map((e) => {
        const c = changes(e)[0];
        const extra = c ? `${c.label}: ${c.from ?? "(empty)"} → ${c.to ?? "(empty)"}` : `${deviceName(e.userAgent)} · ${ipText(e)}`;
        return (
          <li key={e.id} className="flex min-w-0 gap-2 whitespace-nowrap">
            <span className="w-[calc(var(--aw-px)*38)] shrink-0 text-muted-foreground tabular-nums">{timeFmt.format(new Date(e.at))}</span>
            <span className="shrink-0">{actionLabel(e.action)}</span>
            <span className="truncate text-muted-foreground">· {extra}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The opened row: only what the columns do not show. User: the account
 * details + recent actions. Invite: the invite details + Resend / Cancel.
 */
export function UserDetails({ user, me, actions, stacked }: { user: UserSummary; me: Me; actions: UserActions; stacked?: boolean }) {
  const loaded = useDetails(user);
  const d = loaded?.details ?? null;
  const status = uiStatus(user);
  const can = rowPermissions(me, user);
  const grid = cn("grid gap-3 text-xs", stacked ? "grid-cols-1 p-3" : "grid-cols-1 pt-1.5 pr-4 pb-3 pl-[calc(var(--aw-px)*52)] lg:grid-cols-2 lg:gap-x-6");

  if (isInvite(status)) {
    const inv = d?.invite;
    const expiresAt = inv?.expiresAt ?? user.inviteExpiresAt ?? null;
    const days = expiresAt && loaded ? Math.ceil((Date.parse(expiresAt) - loaded.at) / 86_400_000) : null;
    const sentBy = inv?.sentBy?.displayName ?? user.invitedBy?.displayName;
    const times = inv?.timesSent ?? user.inviteSentCount ?? 1;
    return (
      <div className={grid}>
        <section aria-label="Invite" className="min-w-0">
          <h3 className={HEAD}>Invite</h3>
          {!loaded ? (
            <Loading lines={4} />
          ) : (
            <dl className={KV}>
              <dt className="text-muted-foreground">Sent</dt>
              <dd className="tabular-nums">
                {formatDateTime(inv?.firstSentAt ?? user.invitedAt ?? user.createdAt)}
                {sentBy && <span className="text-muted-foreground"> by {sentBy}</span>}
              </dd>
              <dt className="text-muted-foreground">{status === "INVITE_EXPIRED" ? "Expired" : "Expires"}</dt>
              <dd className="tabular-nums">
                {expiresAt ? (
                  <>
                    {fullDay(expiresAt)}{" "}
                    <span className="text-muted-foreground">
                      · {status === "INVITE_EXPIRED" ? "the link no longer works" : days !== null && days <= 1 ? "in 1 day" : `in ${days} days`}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Not known</span>
                )}
              </dd>
              <dt className="text-muted-foreground">Sent to</dt>
              <dd className="break-all">{user.email}</dd>
              {user.phone && (
                <>
                  <dt className="text-muted-foreground">Phone</dt>
                  <dd className="tabular-nums break-all">{user.phone}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Times sent</dt>
              <dd>
                {times}
                {times > 1 && inv?.lastSentAt && <span className="text-muted-foreground"> · last {formatDateTime(inv.lastSentAt)}</span>}
              </dd>
            </dl>
          )}
        </section>
        <section aria-label="Invite actions" className="min-w-0">
          <h3 className={HEAD}>Actions</h3>
          <p className="text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))] leading-normal text-muted-foreground">
            Resend sends the invite email again, with a new link. Cancel removes the invite, and its email link stops working.
          </p>
          {can.invite && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => void actions.resend(user)} disabled={actions.busy === user.id}>
                <IconSend />
                {actions.busy === user.id ? "Sending…" : status === "INVITE_EXPIRED" ? "Send a new invite" : "Resend invite"}
              </Button>
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => actions.ask("cancel", user)}>
                <IconCancel />
                Cancel invite
              </Button>
            </div>
          )}
        </section>
      </div>
    );
  }

  const tfa = d?.twoFactor;
  const last = d?.lastLogin;
  return (
    <div className={grid}>
      <section aria-label="Account" className="min-w-0">
        <h3 className={HEAD}>Account</h3>
        {!loaded ? (
          <Loading lines={5} />
        ) : (
          <dl className={KV}>
            <dt className="text-muted-foreground">Invited</dt>
            <dd className="tabular-nums">
              {formatDateTime(user.invitedAt ?? user.createdAt)}
              {user.invitedBy?.displayName && <span className="text-muted-foreground"> by {user.invitedBy.displayName}</span>}
            </dd>
            <dt className="text-muted-foreground">Activated</dt>
            <dd className="tabular-nums">{formatDateTime(user.activatedAt)}</dd>
            <dt className="text-muted-foreground">Phone</dt>
            <dd className="tabular-nums break-all">{user.phone || <span className="text-muted-foreground">—</span>}</dd>
            <dt className="text-muted-foreground">Two-factor</dt>
            <dd>
              {(tfa?.enabled ?? user.twoFactorEnabled) ? "Authenticator app" : "Off"}
              {typeof tfa?.backupCodesLeft === "number" && <span className="text-muted-foreground"> · {tfa.backupCodesLeft} backup codes left</span>}
              {(tfa?.required ?? user.twoFactorRequired) && <span className="text-muted-foreground"> · required</span>}
            </dd>
            <dt className="text-muted-foreground">Last device</dt>
            <dd>
              {last?.userAgent ? deviceName(last.userAgent) : "—"}
              {last?.ip && <span className="text-muted-foreground tabular-nums"> · {last.ip}</span>}
            </dd>
            <dt className="text-muted-foreground">Forgot password</dt>
            <dd className="min-w-0">
              <ForgotPasswordSwitch key={`${user.id}:${user.passwordResetAllowed}`} user={user} me={me} say={actions.say} />
            </dd>
            <dt className="text-muted-foreground">User ID</dt>
            <dd className="font-mono text-[length:calc(calc(var(--aw-px)*11)*var(--aw-text-scale))] break-all">{user.id}</dd>
          </dl>
        )}
      </section>
      <section aria-label="Recent actions" className="min-w-0">
        <h3 className={HEAD}>
          Recent actions
          {can.actionLog && (
          <Link
            href={`/action-log?userId=${user.id}`}
            className="rounded-sm text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] font-medium tracking-normal text-foreground normal-case outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            See all in the action log
          </Link>
          )}
        </h3>
        {!loaded ? <Loading lines={3} /> : <RecentActions items={loaded.recent} />}
        {/* The old user page's actions live here now (owner): nothing is lost. */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {can.permissions && (
            <Button variant="outline" size="sm" onClick={() => actions.permissions(user)}>
              <IconPermissions />
              Permissions
            </Button>
          )}
          {can.changeRole && (
            <Button variant="outline" size="sm" onClick={() => actions.ask("role", user)}>
              <IconRole />
              Change role
            </Button>
          )}
          {can.reset2fa && (
            <Button variant="outline" size="sm" onClick={() => actions.ask("reset2fa", user)}>
              <IconTwoFactor />
              Reset two-factor
            </Button>
          )}
          {can.toggle &&
            (status === "DISABLED" ? (
              <Button variant="outline" size="sm" onClick={() => actions.ask("enable", user)}>
                <IconActive />
                Enable
              </Button>
            ) : (
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => actions.ask("disable", user)}>
                <IconDisabled />
                Disable
              </Button>
            ))}
        </div>
      </section>
    </div>
  );
}
