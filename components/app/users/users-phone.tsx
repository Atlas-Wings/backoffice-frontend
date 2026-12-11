"use client";

import { useEffect, useState, type ReactNode } from "react";
import { IconFilter } from "@/components/app/icons";
import { Bone, PHONE_SKELETON_CARDS, PHONE_SKELETON_HALF } from "@/components/app/data-table/parts";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { toPage, userName, type UserSummary } from "@/lib/users";
import { cn } from "@/lib/utils";
import { Truncate } from "@/components/app/data-table/truncate";
import { Avatar, dayAndTime, fullDay, RoleChip, StatusBadge } from "./cells";
import { activeFilterCount, isInvite, PAGE_SIZE, uiStatus, usersQuery, type StatusCounts, type UserFilters } from "./model";
import { RowMenu, type Me, type UserActions } from "./user-actions";
import { SearchBox, UserFiltersForm } from "./user-filters";
import { ReloadButton } from "@/components/app/reload-button";

function UserCard({ user, me, actions, details, open, onToggle }: { user: UserSummary; me: Me; actions: UserActions; details: (u: UserSummary) => ReactNode; open: boolean; onToggle: () => void }) {
  const status = uiStatus(user);
  const invite = isInvite(status);
  const meta = invite
    ? `Invited ${fullDay(user.invitedAt ?? user.createdAt).replace(/ \d{4}$/, "")}`
    : user.lastLoginAt
      ? `Last login ${dayAndTime(user.lastLoginAt).day}`
      : "Never logged in";
  return (
    <li className={cn("rounded-[calc(var(--radius)*1.2)] border bg-card text-[length:calc(calc(var(--aw-px)*12.5)*var(--aw-text-scale))]", open && "bg-muted/40")}>
      <div className={cn("flex flex-col gap-1.5 px-3 pt-[calc(var(--aw-px)*11)] pb-1", status === "DISABLED" && "*:opacity-60")}>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-w-0 items-center justify-between gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex min-w-0 items-center gap-[calc(var(--aw-px)*9)]">
            <Avatar user={user} invite={invite} />
            <Truncate text={user.id === me.id ? `${userName(user)} (you)` : userName(user)} className="font-semibold">
              {userName(user)}
              {user.id === me.id && <span className="font-normal text-muted-foreground"> (you)</span>}
            </Truncate>
          </span>
          <StatusBadge status={status} />
        </button>
        {user.displayName && <Truncate text={user.email} className="pl-[calc(var(--aw-px)*35)] text-xs text-muted-foreground" />}
      </div>
      <div className="flex items-center gap-2 pr-1 pl-[calc(var(--aw-px)*47)] text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))]">
        <RoleChip user={user} />
        <Truncate text={meta} className="text-muted-foreground" />
        <span className="ml-auto">
          <RowMenu user={user} me={me} actions={actions} />
        </span>
      </div>
      {open && <div className="border-t">{details(user)}</div>}
    </li>
  );
}

export function UsersPhoneSkeleton() {
  return (
    <ul className={cn("flex flex-col gap-2", PHONE_SKELETON_HALF)} aria-busy aria-label="Loading users">
      {Array.from({ length: PHONE_SKELETON_CARDS }, (_, i) => (
        <li key={i} className="flex flex-col gap-2 rounded-[calc(var(--radius)*1.2)] border bg-card px-3 py-3">
          <span className="flex items-center justify-between">
            <Bone w={140 - (i % 5) * 6} h={11} />
            <Bone w={58} h={18} r={6} />
          </span>
          <Bone w="65%" />
          <Bone w="45%" h={8} />
        </li>
      ))}
    </ul>
  );
}

/** Phone (< 768px): search + Filters (sheet), cards, "Load 20 more". */
export function UsersPhone({
  users,
  total,
  page,
  counts,
  filters,
  me,
  actions,
  loading,
  message,
  details,
  openId,
  onFilters,
}: {
  users: UserSummary[] | null;
  total: number;
  page: number;
  counts?: StatusCounts;
  filters: UserFilters;
  me: Me;
  actions: UserActions;
  loading: boolean;
  message?: ReactNode;
  details: (u: UserSummary) => ReactNode;
  openId: string | null;
  onFilters: (f: UserFilters) => void;
}) {
  // One opened card at a time, like the table.
  const [opened, setOpened] = useState<string | null>(openId);
  // Leaving the page closes it (Next keeps left pages alive, hidden).
  useEffect(() => () => setOpened(null), []);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState<{ items: UserSummary[]; page: number; error: boolean; busy: boolean }>({ items: [], page, error: false, busy: false });
  const all = users ? [...users, ...more.items] : null;
  const count = activeFilterCount({ ...filters, q: "" });
  const invites = counts ? (counts.INVITED ?? 0) + (counts.INVITE_EXPIRED ?? 0) : undefined;
  const left = total - (page - 1) * PAGE_SIZE - (all?.length ?? 0);

  const loadMore = async () => {
    setMore((m) => ({ ...m, busy: true, error: false }));
    try {
      const next = more.page + 1;
      const data = toPage(await api<Parameters<typeof toPage<UserSummary>>[0]>(`/users?${usersQuery(filters, next)}`));
      setMore((m) => ({ items: [...m.items, ...data.items], page: next, error: false, busy: false }));
    } catch {
      setMore((m) => ({ ...m, busy: false, error: true }));
    }
  };

  return (
    <div data-phone-list className="flex min-h-0 flex-1 flex-col md:hidden">
      <div className="flex shrink-0 gap-1.5">
        <SearchBox key={filters.q} value={filters.q} onSearch={(q) => q !== filters.q && onFilters({ ...filters, q })} className="h-11 min-w-0 flex-1" />
        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetTrigger render={<Button variant="outline" className="h-11 shrink-0" />}>
            <IconFilter />
            Filters
            {count > 0 && <span className="ml-0.5 grid size-5 place-items-center rounded-full bg-foreground text-[calc(var(--aw-px)*11)] font-semibold text-background">{count}</span>}
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto rounded-t-[calc(var(--radius)*1.6)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetHeader className="px-0">
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <UserFiltersForm
              filters={filters}
              onChange={(f) => {
                setSheet(false);
                onFilters(f);
              }}
            />
          </SheetContent>
        </Sheet>
        <ReloadButton phone disabled={loading} />
      </div>
      <p className="mx-0.5 mt-2.5 mb-2 h-4 shrink-0 text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground tabular-nums">
        {!loading && !message && (
          <>
            {total} {filters.tab === "disabled" ? (total === 1 ? "disabled user" : "disabled users") : total === 1 ? "enabled user" : "enabled users"}
            {filters.tab === "users" && invites !== undefined && invites > 0 && ` · ${invites} ${invites === 1 ? "invite" : "invites"}`}
          </>
        )}
      </p>
      {message && !loading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-[calc(var(--radius)*1.2)] border bg-card">{message}</div>
      ) : loading || !all ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <UsersPhoneSkeleton />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="flex flex-col gap-2">
            {all.map((u) => (
              <UserCard key={u.id} user={u} me={me} actions={actions} details={details} open={opened === u.id} onToggle={() => setOpened(opened === u.id ? null : u.id)} />
            ))}
          </ul>
          {left > 0 && (
            <div className="mt-3 flex flex-col items-center gap-2">
              <Button variant="outline" size="lg" className="w-full" onClick={loadMore} disabled={more.busy}>
                {more.busy ? "Loading…" : `Load ${Math.min(PAGE_SIZE, left)} more`}
              </Button>
              {more.error && (
                <p role="alert" className="text-xs text-destructive">
                  Could not load more. Try again.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
