import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BillingView } from "@/components/app/billing/billing-view";

export const metadata: Metadata = { title: "Billing" };

// Workspace › Billing (batch 23): Owner and Manager with bookings.view (the menu entry's perm). Creating an
// invoice: the owner only. The list loads in the browser through lib/billing.
// ?tab=invoices opens the Invoices tab; ?date=receipt|invoice|trip = the date the range looks at (both remembered).
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[]; date?: string | string[] }> }) {
  await requireRole(["OWNER", "MANAGER"]);
  const { tab, date } = await searchParams;
  return (
    <FillPage>
      <BillingView tab={tab === "invoices" ? "invoices" : "all"} date={typeof date === "string" ? date : undefined} />
    </FillPage>
  );
}
