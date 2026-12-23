import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { TemplateList } from "@/components/app/email-templates/template-list";

export const metadata: Metadata = { title: "Email templates" };

/** Configuration › Email templates (design/batch-22). Owner only: others get "No access", even by URL. */
export default async function EmailTemplatesPage() {
  await requireRole(["OWNER"]);
  return (
    <FillPage>
      <TemplateList />
    </FillPage>
  );
}
