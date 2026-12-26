import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BillingView } from "@/components/app/billing/billing-view";

export const metadata: Metadata = { title: "Billing" };

// Workspace › Billing (batch 23): Owner and Manager with bookings.view (the menu entry's perm). Creating an
// invoice: the owner only. The list loads in the browser through lib/billing.
// ?tab=invoices opens the Invoices tab (the page remembers the last tab in the URL).
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  await requireRole(["OWNER", "MANAGER"]);
  const { tab } = await searchParams;
  return (
    <FillPage>
      <BillingView tab={tab === "invoices" ? "invoices" : "all"} />
    </FillPage>
  );
}
