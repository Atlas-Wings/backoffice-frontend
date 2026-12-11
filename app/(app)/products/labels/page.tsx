import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { LabelsView } from "@/components/app/products/labels-view";

export const metadata: Metadata = { title: "Labels" };

// Workspace › Products › Labels (design/labels). Owner, and managers with labels.view;
// others get "No access", even by URL (the backend refuses them too).
export default async function LabelsPage() {
  await requirePermission("labels.view");
  return (
    <FillPage>
      <LabelsView />
    </FillPage>
  );
}
