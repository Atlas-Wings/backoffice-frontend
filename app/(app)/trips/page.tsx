import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/app/page-ui";
import { TripsView } from "@/components/app/bookings/trips-view";

export const metadata: Metadata = { title: "My trips" };

// Fleet home: only the trips assigned to me (read only). Other bookings by URL = 403.
export default async function TripsPage() {
  const me = await requireRole(["FLEET"]);
  return (
    <>
      <PageHeader title="My trips" description={me.displayName ?? undefined} />
      <TripsView />
    </>
  );
}
