"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/app/data-table/data-table";
import { IconNoMatch, IconOffline, IconRefresh } from "@/components/app/data-table/dt-icons";
import { Pager } from "@/components/app/data-table/pager";
import { TableMessage } from "@/components/app/data-table/parts";
import { IconUserAdd } from "@/components/app/icons";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import type { UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { userColumns } from "./cells";
import { activeFilterCount, NO_FILTERS, PAGE_SIZE, pageUrl, TABLE_ID, uiStatus, type SortKey, type StatusCounts, type UserFilters } from "./model";
import { RowMenu, useUserActions, type Me } from "./user-actions";
import { UserDetails } from "./user-details";
import { UserFilterBar } from "./user-filters";
import { IconPeopleBig } from "./user-icons";
import { UsersPhone } from "./users-phone";
import { InviteSheet } from "./invite-sheet";
import { PageHeader } from "@/components/app/page-ui";
import { Tip } from "@/components/app/tip";
import type { Role } from "@/lib/auth-types";

/** The incoming link's row, kept for the one remount after the URL is cleaned. */
type LinkCarry = { openId: string; invitedEmail: string | null } | null;
let linkCarry: LinkCarry = null;
// Read only (React may run a state initializer twice in development); the effect clears it.
const readLinkCarry = (): LinkCarry => linkCarry;

export type UsersViewProps = {
  me: Me;
  /** null with `failed` = the backend did not answer. */
  users: UserSummary[] | null;
  total: number;
  page: number;
  counts?: StatusCounts;
  filters: UserFilters;
  failed?: boolean;
  /** loading.tsx: the real frame with skeleton rows. */
  loading?: boolean;
  /** ?open=<id>: this row starts open. */
  openId?: string | null;
  /** After an invite: "Invite sent to …". */
  invitedEmail?: string | null;
  /** Page header text (Owner and Manager differ). */
  description?: string;
  /** The roles I may invite (invitableRoles). */
  roles?: Role[];
  /** ?invite=1 (the old /users/invite link): the invite sheet opens once. */
  inviteOnOpen?: boolean;
};

/** Users + invites in the standard table (desktop) and cards (phone). */
export function UsersView({ me, users, total, page, counts, filters, failed, loading, openId, invitedEmail, description, roles = [], inviteOnOpen }: UsersViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState(() => (openId ? { openId, invitedEmail: invitedEmail ?? null } : readLinkCarry()));
  const actions = useUserActions(link?.invitedEmail ? `Invite sent to ${link.invitedEmail}.` : undefined, me);
  const busy = Boolean(loading || pending);
  // ?open=<id> (and ?invited=1) are used once: they come off the URL (replace),
  // so Back and coming back show every row closed. Changing the URL remounts
  // this page once; `linkCarry` keeps the link's row (and toast) for that one mount.
  useEffect(() => {
    if (!link) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("open") || url.searchParams.has("invited")) {
      linkCarry = link;
      url.searchParams.delete("open");
      url.searchParams.delete("invited");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
    // Next settles the new URL (it may hide and show this page once); then the
    // link is spent, so leaving and coming back shows every row closed.
    const t = setTimeout(() => {
      linkCarry = null;
      setLink(null);
    }, 1500);
    return () => clearTimeout(t);
  }, [link]);
  // Invite sheet (owner: a sheet, not a dialog). ?invite=1 opens it once, then leaves the URL.
  const [inviteOpen, setInviteOpen] = useState(Boolean(inviteOnOpen));
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("invite")) return;
    url.searchParams.delete("invite");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, []);
  // After sending: the new Invited row shows on top (tinted 2 s) and a toast says so.
  const [justInvited, setJustInvited] = useState<{ user: UserSummary; tint: boolean } | null>(null);
  useEffect(() => {
    if (!justInvited?.tint) return;
    const t = setTimeout(() => setJustInvited((j) => (j ? { ...j, tint: false } : j)), 2000);
    return () => clearTimeout(t);
  }, [justInvited]);
  const onInvited = (user: Partial<UserSummary>, email: string) => {
    actions.say(`Invite sent to ${email}.`);
    if (user.id) setJustInvited({ user: user as UserSummary, tint: true });
    router.refresh();
  };
  const isOwner = me.role === "OWNER";
  const go = useCallback((url: string) => startTransition(() => router.push(url, { scroll: false })), [router]);
  const onFilters = (next: UserFilters) => go(pageUrl(next));
  const say = actions.say;
  const columns = useMemo(() => userColumns(me, filters.sort, say), [me, filters.sort, say]);
  const filtered = activeFilterCount(filters);
  const onlyInvites = filters.status.length > 0 && filters.status.every((s) => s === "INVITED" || s === "INVITE_EXPIRED");

  const onSort = (id: string) => {
    const key = id as SortKey;
    const dir = filters.sort.key === key && filters.sort.dir === "asc" ? "desc" : "asc";
    go(pageUrl({ ...filters, sort: { key, dir } }));
  };

  const inviteButton = (
    <Button onClick={() => setInviteOpen(true)}>
      <IconUserAdd />
      Invite
    </Button>
  );

  const message = busy ? undefined : failed ? (
    <TableMessage
      tone="danger"
      icon={<IconOffline />}
      title="Could not load users"
      text="The server did not answer. Your filters are kept."
      action={
        <Button variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())}>
          <IconRefresh />
          Try again
        </Button>
      }
    />
  ) : users && users.length === 0 ? (
    filtered > 0 ? (
      <TableMessage
        icon={<IconNoMatch />}
        title="No user matches"
        text="Try another search or filter."
        action={
          <Button variant="outline" size="sm" onClick={() => onFilters({ ...NO_FILTERS, sort: filters.sort })}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <TableMessage icon={<IconPeopleBig />} title="No users yet" text="Invite your first user." action={inviteButton} />
    )
  ) : undefined;

  // The new invite stays on top of this page (tinted at first), wherever the sort puts it.
  const rows = busy ? null : users && justInvited ? [justInvited.user, ...users.filter((u) => u.id !== justInvited.user.id)] : users;
  const details = (stacked: boolean) =>
    function renderUserDetails(u: UserSummary) {
      return <UserDetails user={u} me={me} actions={actions} stacked={stacked} />;
    };

  return (
    <>
      {description !== undefined && (
        <PageHeader title="Users" description={description} action={<InviteButton onClick={() => setInviteOpen(true)} />} />
      )}
      <DataTable
        tableId={TABLE_ID}
        label="Users and invites"
        columns={columns}
        rows={message ? [] : rows}
        rowKey={(u) => u.id}
        skeletonRows={PAGE_SIZE}
        message={message}
        renderDetails={details(false)}
        defaultOpen={link?.openId ?? null}
        rowClickOpens
        renderRowActions={(u) => <RowMenu user={u} me={me} actions={actions} />}
        rowFaded={(u) => uiStatus(u) === "DISABLED"}
        rowTint={(u) => Boolean(justInvited?.tint && u.id === justInvited.user.id)}
        onSort={onSort}
        rowHeight={{ comfortable: 58, compact: 36 }}
        filters={<UserFilterBar filters={filters} showRole={isOwner} counts={counts} onChange={onFilters} />}
        footer={
          <Pager
            page={page}
            pageSize={PAGE_SIZE}
            total={failed ? 0 : total}
            noun={onlyInvites ? ["invite", "invites"] : ["user", "users"]}
            href={(p) => pageUrl(filters, p)}
            onPage={(p) => go(pageUrl(filters, p))}
            loading={busy}
          />
        }
      />
      <UsersPhone
        key={pageUrl(filters, page)}
        users={rows}
        total={total}
        page={page}
        counts={counts}
        filters={filters}
        showRole={isOwner}
        me={me}
        actions={actions}
        loading={busy}
        message={message}
        details={details(true)}
        openId={link?.openId ?? null}
        onFilters={onFilters}
      />
      <InviteSheet open={inviteOpen} onOpenChange={setInviteOpen} roles={roles} onInvited={onInvited} />
      {actions.dialogs}
    </>
  );
}

/** The page header's Invite button: opens the sheet (loading.tsx: a link that does). Icon only on phones. */
export function InviteButton({ onClick }: { onClick?: () => void }) {
  const look = cn(buttonVariants(), "max-md:size-11 max-md:px-0");
  const inner = (
    <>
      <IconUserAdd />
      <span className="max-md:sr-only">Invite</span>
    </>
  );
  return (
    <Tip label="Invite a user">
      {onClick ? (
        <button type="button" data-aw-control aria-label="Invite a user" className={look} onClick={onClick}>
          {inner}
        </button>
      ) : (
        <Link data-aw-control href="/users?invite=1" aria-label="Invite a user" className={look}>
          {inner}
        </Link>
      )}
    </Tip>
  );
}
