import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/app/page-ui";
import { GeneralSettings, ResetPreferences } from "./general-settings";
import { PAGE_DESCRIPTION, PAGE_TITLE } from "./parts";

export const metadata: Metadata = { title: PAGE_TITLE };

/** Appearance preferences, saved to the account (design/general/SPEC.md). Full width. */
export default async function GeneralPage() {
  await requireUser("/settings/general");
  return (
    <>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} action={<ResetPreferences />} />
      <GeneralSettings />
    </>
  );
}
