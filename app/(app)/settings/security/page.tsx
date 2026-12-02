import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/app/page-ui";
import { Section } from "../general/parts";
import { PasswordRow } from "./password-reset-button";
import { PAGE_DESCRIPTION, PAGE_TITLE } from "./security-parts";
import { SessionsSection } from "./sessions-section";
import { TwoFactorSection } from "./two-factor-section";

export const metadata: Metadata = { title: "Security" };

/** Password, two-factor (with backup codes) and sessions (design/security/SPEC.md). Same look as Settings › General. */
export default async function SecurityPage() {
  const user = await requireUser("/settings/security");
  return (
    <div className="pb-4">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <Section id="password" title="Password">
        <PasswordRow email={user.email} />
      </Section>
      <TwoFactorSection enabled={Boolean(user.twoFactorEnabled)} required={Boolean(user.twoFactorRequired)} />
      <SessionsSection />
    </div>
  );
}
