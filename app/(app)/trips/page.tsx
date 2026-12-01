import type { Metadata } from "next";
import { IconTrips } from "@/components/app/icons";
import { requireRole } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/app/page-ui";

export const metadata: Metadata = { title: "My trips" };

// Fleet home. Trips come with the Bookings module; for now an empty state.
export default async function TripsPage() {
  await requireRole(["FLEET"]);
  return (
    <>
      <PageHeader title="My trips" />
      <EmptyState
        icon={<IconTrips />}
        title="No trips yet"
        text="Your trips will show here when the office gives you one."
      />
    </>
  );
}
