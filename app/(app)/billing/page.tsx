import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BillingView } from "@/components/app/billing/billing-view";

export const metadata: Metadata = { title: "Billing" };

// Workspace › Billing (batch 23): Owner and Manager with bookings.view (the menu entry's perm). Creating an
// invoice: the owner only. The list loads in the browser through lib/billing.
export default async function BillingPage() {
  await requireRole(["OWNER", "MANAGER"]);
  return (
    <FillPage>
      <BillingView />
    </FillPage>
  );
}
