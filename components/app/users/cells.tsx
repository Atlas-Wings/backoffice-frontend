"use client";

import type { ReactNode } from "react";
import { Bone } from "@/components/app/data-table/parts";
import { Truncate } from "@/components/app/data-table/truncate";
import type { DataTableColumn } from "@/components/app/data-table/types";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { isInvite, uiStatus, type Sort, type UiStatus } from "./model";
import { IconActive, IconDisabled, IconExpired, IconInviteMail } from "./user-icons";
import { TwoFactorSwitch } from "./two-factor-switch";

const SMALL = "text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground";
const ZONE = "Africa/Casablanca";
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "numeric", month: "short", year: "numeric" });
const shortDayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });

/** "Today" / "Yesterday" / "28 Nov" + "09:12", Casablanca days. */
export function dayAndTime(value: string, now = new Date()): { day: string; time: string } {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { day: value, time: "" };
  const k = keyFmt.format(d);
  const today = keyFmt.format(now);
  const yesterday = keyFmt.format(new Date(now.getTime() - 86_400_000));
  return { day: k === today ? "Today" : k === yesterday ? "Yesterday" : shortDayFmt.format(d), time: timeFmt.format(d) };
}
export const fullDay = (value?: string | null) => (value ? dayFmt.format(new Date(value)) : "—");

export function initials(name: string): string {
  return name.replace(/[^\p{L} ]/gu, "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
}

export function Avatar({ user, invite, small }: { user: UserSummary; invite: boolean; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full border font-semibold",
        small ? "size-5 text-[calc(var(--aw-px)*8)]" : "size-[calc(var(--aw-px)*26)] text-[calc(var(--aw-px)*9.5)]",
        invite ? "border-dashed border-foreground/30 bg-transparent text-muted-foreground" : "bg-muted"
      )}
    >
      {invite ? <IconInviteMail className="size-3" /> : initials(userName(user))}
    </span>
  );
}

export function RoleChip({ user }: { user: UserSummary }) {
  return (
    <span data-aw-control className="inline-flex h-5 max-w-full min-w-0 items-center rounded-[min(var(--radius-control),calc(var(--aw-px)*6))] border bg-muted px-[calc(var(--aw-px)*7)] text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]">
      <Truncate text={user.fleetType ? `${roleLabel(user.role)} · ${fleetTypeLabel(user.fleetType)}` : roleLabel(user.role)}>
        {roleLabel(user.role)}
        {user.fleetType && <span className="text-muted-foreground">&nbsp;·&nbsp;{fleetTypeLabel(user.fleetType)}</span>}
      </Truncate>
    </span>
  );
}

const STATUS_LOOK: Record<UiStatus, { label: string; icon: ReactNode }> = {
  ACTIVE: { label: "Active", icon: <IconActive className="size-3 text-emerald-600 dark:text-emerald-400" /> },
  INVITED: { label: "Invited", icon: <IconInviteMail className="size-3 text-blue-600 dark:text-blue-400" /> },
  INVITE_EXPIRED: { label: "Invite expired", icon: <IconExpired className="size-3 text-amber-600 dark:text-amber-400" /> },
  DISABLED: { label: "Disabled", icon: <IconDisabled className="size-3 text-muted-foreground" /> },
};
export const statusText = (s: UiStatus) => STATUS_LOOK[s].label;

/** Standard status style (tables SPEC §2): no background, the word in text colour, only the icon coloured. */
export function StatusBadge({ status }: { status: UiStatus }) {
  const look = STATUS_LOOK[status];
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1 text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-medium whitespace-nowrap", status === "DISABLED" && "text-muted-foreground")}>
      {look.icon}
      <span className="truncate">{look.label}</span>
    </span>
  );
}

function Two({ top, topText, sub, compact }: { top: ReactNode; topText: string; sub?: string; compact: boolean }) {
  return compact ? (
    <Truncate text={topText}>{top}</Truncate>
  ) : (
    <span className="flex min-w-0 flex-col leading-tight">
      <Truncate text={topText}>{top}</Truncate>
      {sub && <Truncate text={sub} className={SMALL} />}
    </span>
  );
}

const bone2 = (a: number, b: number) =>
  function TwoBones(i: number, { compact }: { compact: boolean }) {
    return (
      <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
        <Bone w={a - ((i * 5) % 18)} />
        {!compact && <Bone w={b - ((i * 11) % 30)} h={8} />}
      </span>
    );
  };

/** The 6 movable columns (default order). The ▸ and ⋯ columns are pinned by the table. */
export function userColumns(me: { id: string; role: string }, sort: Sort, say: (text: string) => void): DataTableColumn<UserSummary>[] {
  const meId = me.id;
  const sorted = (key: string) => (sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined);
  return [
    {
      id: "name",
      label: "Name",
      // Never squeezed (owner): below this the table scrolls sideways. 200 keeps 1440 wide without a scroll.
      minWidth: 200,
      sortable: true,
      sort: sorted("name"),
      cell: (u, { compact }) => {
        const invite = isInvite(uiStatus(u));
        return (
          <span className="flex min-w-0 items-center gap-[calc(var(--aw-px)*9)]">
            <Avatar user={u} invite={invite} small={compact} />
            <Two
              compact={compact}
              topText={u.id === meId ? `${userName(u)} (you)` : userName(u)}
              top={
                <b className="font-medium">
                  {userName(u)}
                  {u.id === meId && <span className="font-normal text-muted-foreground"> (you)</span>}
                </b>
              }
              sub={u.displayName ? u.email : undefined}
            />
          </span>
        );
      },
      skeleton: (i, { compact }) => (
        <span className="flex items-center gap-[calc(var(--aw-px)*9)]">
          <Bone w={compact ? 20 : 24} h={compact ? 20 : 24} r={12} />
          <span className="flex flex-col gap-[calc(var(--aw-px)*5)]">
            <Bone w={110 - ((i * 13) % 40)} />
            {!compact && <Bone w={150 - ((i * 7) % 40)} h={8} />}
          </span>
        </span>
      ),
    },
    { id: "role", label: "Role", width: "128px", sortable: true, sort: sorted("role"), cell: (u) => <RoleChip user={u} />, skeleton: (i) => <Bone w={90 - ((i * 9) % 30)} h={18} r={6} /> },
    { id: "status", label: "Status", width: "150px", sortable: true, sort: sorted("status"), cell: (u) => <StatusBadge status={uiStatus(u)} />, skeleton: () => <Bone w={64} h={18} r={6} /> },
    {
      id: "last",
      label: "Last login",
      width: "168px",
      sortable: true,
      sort: sorted("last"),
      cell: (u, { compact }) => {
        if (!u.lastLoginAt) return <span className="text-muted-foreground">Never</span>;
        const { day, time } = dayAndTime(u.lastLoginAt);
        return <Two compact={compact} topText={`${day} ${time}`} top={compact ? <>{day} <span className={SMALL}>{time}</span></> : day} sub={time} />;
      },
      skeleton: bone2(70, 90),
    },
    {
      id: "tfa",
      label: "Two-factor",
      width: "208px",
      cell: (u) =>
        isInvite(uiStatus(u)) ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <TwoFactorSwitch key={`${u.id}:${u.twoFactorRequired}:${u.twoFactorEnabled}`} user={u} me={me} say={say} />
        ),
      skeleton: () => <Bone w={36} h={18} r={6} />,
    },
    {
      id: "joined",
      label: "Joined",
      width: "168px",
      sortable: true,
      sort: sorted("joined"),
      cell: (u, { compact }) => {
        const invite = isInvite(uiStatus(u));
        const by = u.invitedBy?.displayName;
        return (
          <Two
            compact={compact}
            topText={fullDay(u.invitedAt ?? u.createdAt)}
            top={<span className="tabular-nums">{fullDay(u.invitedAt ?? u.createdAt)}</span>}
            sub={`${invite ? "Invited" : "Joined"}${by ? ` · by ${by}` : ""}`}
          />
        );
      },
      skeleton: bone2(76, 100),
    },
  ];
}
