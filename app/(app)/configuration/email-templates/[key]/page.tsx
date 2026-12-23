import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { TemplateEditor } from "@/components/app/email-templates/template-editor";

export const metadata: Metadata = { title: "Email template" };

/** One email: subject + HTML with a live preview (design/batch-22). Owner only. */
export default async function EmailTemplatePage({ params }: { params: Promise<{ key: string }> }) {
  await requireRole(["OWNER"]);
  const { key } = await params;
  // Loads the template again each time the screen is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <TemplateEditor templateKey={key} />
    </FreshOnShow>
  );
}
