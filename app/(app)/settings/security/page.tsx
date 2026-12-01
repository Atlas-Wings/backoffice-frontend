import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/app/page-ui";
import { IconDevices, IconKey } from "@/components/app/icons";
import { LogoutButtons } from "@/components/auth/logout-buttons";
import { TwoFactorSettings } from "@/components/app/two-factor-settings";
import { PasswordResetButton } from "./password-reset-button";

export const metadata: Metadata = { title: "Security" };

/** Password, two-factor (with backup codes) and sessions, in that order. */
export default async function SecurityPage() {
  const user = await requireUser("/settings/security");
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Security" description="How you log in, and where you are logged in." />

      <section aria-labelledby="password-title" className="space-y-3 rounded-xl border p-4">
        <div className="flex items-start gap-3">
          <IconKey className="mt-0.5 size-5 text-muted-foreground" />
          <div className="space-y-1">
            <h2 id="password-title" className="font-semibold">
              Password
            </h2>
            <p className="text-sm text-muted-foreground">
              To change it, we email you a link to choose a new one. The link works for one hour.
            </p>
          </div>
        </div>
        <PasswordResetButton email={user.email} />
      </section>

      <TwoFactorSettings enabled={Boolean(user.twoFactorEnabled)} required={Boolean(user.twoFactorRequired)} />

      <section aria-labelledby="sessions-title" className="space-y-3 rounded-xl border p-4">
        <div className="flex items-start gap-3">
          <IconDevices className="mt-0.5 size-5 text-muted-foreground" />
          <div className="space-y-1">
            <h2 id="sessions-title" className="font-semibold">
              Sessions
            </h2>
            <p className="text-sm text-muted-foreground">
              Lost a phone, or logged in on a shared computer? Log out from all devices.
            </p>
          </div>
        </div>
        <LogoutButtons kinds={["all"]} />
      </section>
    </div>
  );
}
