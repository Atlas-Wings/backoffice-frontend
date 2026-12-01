import type { Metadata } from "next";
import Link from "next/link";
import { IconActionLog } from "@/components/app/icons";
import { requireRole, serverGet } from "@/lib/auth";
import { casablancaDayStart, type AuditEntry } from "@/lib/audit";
import { toPage, userName, type UserSummary } from "@/lib/users";
import { AccessDenied, EmptyState, LoadError, PageHeader } from "@/components/app/page-ui";
import { AuditList, type NameMap } from "@/components/app/audit-list";
import { buttonVariants } from "@/components/ui/button";
import { AuditFiltersForm, type AuditFilters } from "./audit-filters";

export const metadata: Metadata = { title: "Action log" };

const PAGE_SIZE = 50;

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

// Read-only on purpose: nothing here can change or delete an entry
// (the backend refuses it too: the table is append-only).
export default async function ActionLogPage({ searchParams }: PageProps<"/action-log">) {
  const me = await requireRole(["OWNER", "MANAGER"]);
  const params = await searchParams;
  const filters: AuditFilters = {
    userId: one(params.userId),
    action: one(params.action),
    category: one(params.category),
    from: one(params.from),
    to: one(params.to),
    target: one(params.target),
  };
  const page = Math.max(1, Number.parseInt(one(params.page), 10) || 1);

  const query = new URLSearchParams({ page: String(page - 1), size: String(PAGE_SIZE) });
  if (filters.userId) query.set("userId", filters.userId);
  if (filters.action) query.set("action", filters.action);
  if (filters.category) query.set("category", filters.category);
  if (filters.target) {
    query.set("targetType", "USER");
    query.set("targetId", filters.target);
  }
  // Days are Casablanca days; "to" is included, so the API gets the next day's start (exclusive).
  const from = filters.from ? casablancaDayStart(filters.from) : null;
  const to = filters.to ? casablancaDayStart(filters.to, 1) : null;
  if (from) query.set("from", from);
  if (to) query.set("to", to);

  // Users: for names and the person filters (a Manager gets fleet users only).
  const [result, usersResult] = await Promise.all([
    serverGet<Parameters<typeof toPage<AuditEntry>>[0]>(`/audit?${query}`),
    serverGet<Parameters<typeof toPage<UserSummary>>[0]>("/users?size=100"),
  ]);
  const users = usersResult.ok ? toPage(usersResult.data).items : [];
  const names: NameMap = Object.fromEntries(users.map((u) => [u.id, userName(u)]));
  const description =
    me.role === "OWNER" ? "Everything done in the back office, newest first." : "Operations done in the back office, newest first.";

  if (!result.ok) {
    return (
      <>
        <PageHeader title="Action log" description={description} />
        {result.status === 403 ? <AccessDenied /> : <LoadError />}
      </>
    );
  }

  const list = toPage(result.data);
  const filtered = Object.values(filters).some(Boolean);
  const pageLink = (to: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) next.set(key, value);
    if (to > 1) next.set("page", String(to));
    const qs = next.toString();
    return qs ? `/action-log?${qs}` : "/action-log";
  };

  return (
    <>
      <PageHeader title="Action log" description={description} />
      <AuditFiltersForm
        filters={filters}
        users={users.map((u) => ({ id: u.id, name: userName(u) }))}
        showCategory={me.role === "OWNER"}
      />
      {list.items.length === 0 ? (
        <EmptyState
          icon={<IconActionLog />}
          title={filtered ? "No action matches" : "No actions yet"}
          text={
            filtered
              ? "Try other filters or dates."
              : me.role === "OWNER"
                ? "Actions show here as people use the back office."
                : "Operations (bookings, payments…) will show here when those modules arrive."
          }
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {list.totalItems} {list.totalItems === 1 ? "action" : "actions"}
          </p>
          <AuditList entries={list.items} names={names} />
        </>
      )}
      {list.totalPages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link data-aw-control href={pageLink(page - 1)} className={buttonVariants({ variant: "outline" })}>
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Page {page} of {list.totalPages}
          </span>
          {page < list.totalPages ? (
            <Link data-aw-control href={pageLink(page + 1)} className={buttonVariants({ variant: "outline" })}>
              Older
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
