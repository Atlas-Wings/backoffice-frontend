import type { Metadata } from "next";
import { requireRole, serverGet } from "@/lib/auth";
import { invitableRoles, toPage, type UserSummary } from "@/lib/users";
import { AccessDenied, PageHeader } from "@/components/app/page-ui";
import { FillPage } from "@/components/app/data-table/fill-page";
import { readFilters, usersQuery, type StatusCounts } from "@/components/app/users/model";
import { UsersView } from "@/components/app/users/users-view";

export const metadata: Metadata = { title: "Users" };

type UsersAnswer = Parameters<typeof toPage<UserSummary>>[0] & { counts?: StatusCounts };

// Users and pending invites in one table (owner): invites are rows with the
// status "Invited" or "Invite expired". The backend decides what each role
// may see (a Manager gets fleet users only).
export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  const me = await requireRole(["OWNER", "MANAGER"]);
  const isOwner = me.role === "OWNER";
  const params = await searchParams;
  const filters = readFilters(params, isOwner);
  const one = typeof params.page === "string" ? params.page : "";
  const page = Math.max(1, Number.parseInt(one, 10) || 1);

  const [result] = await Promise.all([
    serverGet<UsersAnswer>(`/users?${usersQuery(filters, page)}`),
  ]);
  const description = isOwner
    ? "Your team: office and fleet. Invites are here too."
    : "Fleet users: drivers and cars. Invites are here too.";

  if (!result.ok && result.status === 403) {
    return (
      <>
        <PageHeader title="Users" description={description} />
        <AccessDenied />
      </>
    );
  }
  const list = result.ok ? toPage(result.data) : null;
  // ?open=<id>: that row opens (old /users/<id> links land here). Not on this page? It goes on top.
  const openId = typeof params.open === "string" ? params.open : null;
  if (list && openId && !list.items.some((u) => u.id === openId)) {
    const one = await serverGet<UserSummary>(`/users/${encodeURIComponent(openId)}`);
    if (one.ok) list.items = [one.data, ...list.items];
  }
  const opened = openId && list?.items.find((u) => u.id === openId);
  const invited = params.invited === "1" && opened ? opened.email : null;

  return (
    <FillPage>
      <UsersView
        me={{ id: me.id, role: me.role }}
        users={list?.items ?? null}
        total={list?.totalItems ?? 0}
        page={page}
        counts={result.ok ? result.data.counts : undefined}
        filters={filters}
        failed={!list}
        openId={opened ? opened.id : null}
        invitedEmail={invited}
        description={description}
        roles={invitableRoles(me.role)}
        inviteOnOpen={params.invite === "1"}
      />
    </FillPage>
  );
}
