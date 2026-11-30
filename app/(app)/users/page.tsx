import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, UserPlus, Users } from "lucide-react";
import { requireRole, serverGet } from "@/lib/auth";
import { toPage, userName, type UserSummary } from "@/lib/users";
import { AccessDenied, EmptyState, LoadError, PageHeader } from "@/components/app/page-ui";
import { UserBadges } from "@/components/app/user-badges";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UsersFilters, type UserFilters } from "./users-filters";

export const metadata: Metadata = { title: "Users" };

const PAGE_SIZE = 20;

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  const me = await requireRole(["OWNER", "MANAGER"]);
  const params = await searchParams;
  const filters: UserFilters = { q: one(params.q), role: one(params.role), status: one(params.status) };
  const page = Math.max(1, Number.parseInt(one(params.page), 10) || 1);

  // The backend decides what each role may see (a Manager gets fleet users only).
  const query = new URLSearchParams({ page: String(page - 1), size: String(PAGE_SIZE) });
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  const result = await serverGet<Parameters<typeof toPage<UserSummary>>[0]>(`/users?${query}`);

  const invite = (
    <Link href="/users/invite" className={cn(buttonVariants(), "max-sm:w-full")}>
      <UserPlus aria-hidden data-icon="inline-start" />
      Invite
    </Link>
  );
  const description = me.role === "OWNER" ? "Your team: office and fleet." : "Fleet users: drivers and cars.";

  if (!result.ok) {
    return (
      <>
        <PageHeader title="Users" description={description} />
        {result.status === 403 ? <AccessDenied /> : <LoadError />}
      </>
    );
  }

  const list = toPage(result.data);
  const filtered = Boolean(filters.q || filters.role || filters.status);
  const pageLink = (to: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) next.set(key, value);
    if (to > 1) next.set("page", String(to));
    const qs = next.toString();
    return qs ? `/users?${qs}` : "/users";
  };

  return (
    <>
      <PageHeader title="Users" description={description} action={invite} />
      <UsersFilters filters={filters} showRole={me.role === "OWNER"} />

      {list.items.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden />}
          title={filtered ? "No user matches" : "No users yet"}
          text={filtered ? "Try another search or filter." : "Invite your first user."}
          action={
            filtered ? (
              <Link href="/users" className={buttonVariants({ variant: "outline" })}>
                Clear filters
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y rounded-xl border">
          {list.items.map((user) => (
            <li key={user.id}>
              <Link
                href={`/users/${user.id}`}
                className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block truncate font-medium">
                    {userName(user)}
                    {user.id === me.id && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </span>
                  {user.displayName && (
                    <span className="block truncate text-sm text-muted-foreground">{user.email}</span>
                  )}
                  <UserBadges user={user} />
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {list.totalPages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={pageLink(page - 1)} className={buttonVariants({ variant: "outline" })}>
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Page {page} of {list.totalPages}
          </span>
          {page < list.totalPages ? (
            <Link href={pageLink(page + 1)} className={buttonVariants({ variant: "outline" })}>
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
