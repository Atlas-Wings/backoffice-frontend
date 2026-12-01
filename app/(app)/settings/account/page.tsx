import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { PageHeader } from "@/components/app/page-ui";

export const metadata: Metadata = { title: "Account" };

export default async function AccountSettingsPage() {
  const user = await requireUser("/settings/account");
  const rows: [string, string][] = [
    ["Name", user.displayName || "—"],
    ["Email", user.email],
    ["Role", roleLabel(user.role)],
  ];
  if (user.fleetType) rows.push(["Fleet type", fleetTypeLabel(user.fleetType)]);

  return (
    <div className="max-w-2xl">
      <PageHeader title="Account" description="Your details in the back office. Ask the owner to change them." />
      <dl className="divide-y rounded-xl border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
