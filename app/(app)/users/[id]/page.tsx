import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconChevronLeft } from "@/components/app/icons";
import { requireRole, serverGet } from "@/lib/auth";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { canChangeRole, canManage, formatDateTime, statusLabel, toPage, userName, type UserSummary } from "@/lib/users";
import { AccessDenied, LoadError, PageHeader } from "@/components/app/page-ui";
import { UserBadges } from "@/components/app/user-badges";
import { Notice } from "@/components/auth/auth-ui";
import { AuditList } from "@/components/app/audit-list";
import { buttonVariants } from "@/components/ui/button";
import type { AuditEntry } from "@/lib/audit";
import { UserActions } from "./user-actions";

export const metadata: Metadata = { title: "User" };

const back = (
  <Link
    href="/users"
    className="-ml-1 mb-2 inline-flex h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground md:hidden"
  >
    <IconChevronLeft className="size-4" />
    Users
  </Link>
);

export default async function UserPage({ params, searchParams }: PageProps<"/users/[id]">) {
  const me = await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  const { invited } = await searchParams;
  const [result, events] = await Promise.all([
    serverGet<UserSummary>(`/users/${encodeURIComponent(id)}`),
    // Their recent actions (done by them or to them). A Manager only gets operations.
    serverGet<Parameters<typeof toPage<AuditEntry>>[0]>(`/audit?userId=${encodeURIComponent(id)}&size=5`),
  ]);

  if (!result.ok) {
    if (result.status === 404) notFound();
    return (
      <>
        {back}
        {result.status === 403 ? <AccessDenied /> : <LoadError />}
      </>
    );
  }

  const user = result.data;
  const rows: [string, string][] = [
    ["Email", user.email],
    ["Role", roleLabel(user.role)],
    ...(user.fleetType ? [["Fleet type", fleetTypeLabel(user.fleetType)] as [string, string]] : []),
    ["Status", statusLabel(user.status)],
    ...(user.invitedBy ? [["Invited by", user.invitedBy.displayName || "—"] as [string, string]] : []),
    [user.status === "INVITED" ? "Invited" : "Joined", formatDateTime(user.activatedAt ?? user.invitedAt ?? user.createdAt)],
    ["Last login", formatDateTime(user.lastLoginAt)],
    ["Two-factor", `${user.twoFactorEnabled ? "On" : "Off"}${user.twoFactorRequired ? " · required" : ""}`],
  ];

  return (
    <div className="max-w-2xl">
      {back}
      <PageHeader title={userName(user)} />
      <div className="-mt-4 mb-6">
        <UserBadges user={user} />
      </div>
      {invited === "1" && user.status === "INVITED" && (
        <div className="mb-6">
          <Notice tone="success">Invite sent to {user.email}.</Notice>
        </div>
      )}
      <dl className="mb-[calc(var(--aw-section-gap)-4px)] divide-y rounded-xl border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-(--aw-cell-py)">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <UserActions
        user={user}
        canManage={canManage(me, user)}
        canChangeRole={canChangeRole(me, user)}
        canManageTwoFactor={me.role === "OWNER"}
      />
      {events.ok && (
        <section aria-labelledby="recent-title" className="mt-[calc(var(--aw-section-gap)+4px)] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-title" className="text-lg font-semibold">
              Recent actions
            </h2>
            <Link data-aw-control href={`/action-log?userId=${user.id}`} className={buttonVariants({ variant: "ghost" })}>
              See all
            </Link>
          </div>
          {toPage(events.data).items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No actions to show.</p>
          ) : (
            <AuditList entries={toPage(events.data).items} names={{ [user.id]: userName(user) }} compact />
          )}
        </section>
      )}
    </div>
  );
}
