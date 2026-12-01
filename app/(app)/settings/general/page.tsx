import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/app/page-ui";
import { GeneralSettings, ResetPreferences } from "./general-settings";

export const metadata: Metadata = { title: "General" };

/** Appearance preferences, saved to the account (design/general/SPEC.md). Full width. */
export default async function GeneralPage() {
  await requireUser("/settings/general");
  return (
    <>
      <PageHeader
        title="General"
        description="How the back office looks for you. Saved to your account, on every device."
        action={<ResetPreferences />}
      />
      <GeneralSettings />
    </>
  );
}
