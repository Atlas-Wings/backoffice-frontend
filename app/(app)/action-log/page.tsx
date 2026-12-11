import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { requirePermission, serverGet } from "@/lib/auth";
import type { AuditEntry } from "@/lib/audit";
import { toPage, userName, type UserSummary } from "@/lib/users";
import { PageHeader } from "@/components/app/page-ui";
import { ActionLogView } from "@/components/app/action-log/action-log-view";
import { auditQuery, type AuditFilters, type Person } from "@/components/app/action-log/model";
import { FillPage } from "@/components/app/data-table/fill-page";

export const metadata: Metadata = { title: "Action log" };

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

// Read-only on purpose: nothing here can change or delete an entry
// (the backend refuses it too: the table is append-only). Owner, and managers with Action log › View (they see OPERATIONS entries only).
export default async function ActionLogPage({ searchParams }: PageProps<"/action-log">) {
  await requirePermission("action-log.view");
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

  // Users: for names and the person filters.
  const [result, usersResult] = await Promise.all([
    serverGet<Parameters<typeof toPage<AuditEntry>>[0]>(`/audit?${auditQuery(filters, page)}`),
    serverGet<Parameters<typeof toPage<UserSummary>>[0]>("/users?size=100"),
  ]);
  const users = usersResult.ok ? toPage(usersResult.data).items : [];
  const people: Person[] = users.map((u) => ({ id: u.id, name: userName(u), email: u.email, role: u.role }));
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  if (!result.ok && result.status === 403) forbidden();
  const list = result.ok ? toPage(result.data) : null;

  return (
    <FillPage>
      <PageHeader title="Action log" description="Everything done in the back office, newest first." />
      <ActionLogView
        entries={list?.items ?? null}
        total={list?.totalItems ?? 0}
        page={page}
        filters={filters}
        people={people}
        names={names}
        failed={!list}
      />
    </FillPage>
  );
}
