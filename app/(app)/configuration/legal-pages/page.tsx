import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { LegalList } from "@/components/app/legal/legal-list";

export const metadata: Metadata = { title: "Legal pages" };

// Management › Configuration › Legal pages (design/legal-pages). Owner, and managers with
// legal.view; others get "No access", even by URL (the backend refuses them too).
export default async function LegalPagesPage() {
  await requirePermission("legal.view");
  return (
    <FillPage>
      <LegalList />
    </FillPage>
  );
}
