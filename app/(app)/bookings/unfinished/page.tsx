import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { LeadsView } from "@/components/app/bookings/leads-view";

export const metadata: Metadata = { title: "Unfinished bookings" };

// Workspace › Bookings › Unfinished bookings (batch 21): Owner and Manager (bookings.view; changes need
// bookings.edit). The list loads in the browser through lib/leads.
export default async function UnfinishedBookingsPage() {
  await requireRole(["OWNER", "MANAGER"]);
  return (
    <FillPage>
      <LeadsView />
    </FillPage>
  );
}
