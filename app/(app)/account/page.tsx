import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { PageHeader } from "@/components/app/page-ui";
import { LogoutButtons } from "@/components/auth/logout-buttons";
import { TwoFactorSettings } from "@/components/app/two-factor-settings";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  const rows: [string, string][] = [
    ["Name", user.displayName || "—"],
    ["Email", user.email],
    ["Role", roleLabel(user.role)],
  ];
  if (user.fleetType) rows.push(["Fleet type", fleetTypeLabel(user.fleetType)]);

  return (
    <>
      <PageHeader title="Account" />
      <dl className="mb-8 divide-y rounded-xl border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-8">
        <TwoFactorSettings enabled={Boolean(user.twoFactorEnabled)} required={Boolean(user.twoFactorRequired)} />
      </div>
      <LogoutButtons />
    </>
  );
}
