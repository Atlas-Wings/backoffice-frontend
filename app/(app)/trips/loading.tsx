import { PageHeader } from "@/components/app/page-ui";
import { TripsView } from "@/components/app/bookings/trips-view";

// Loader rule: the real frame (title, Next / Past) with card bones.
export default function TripsLoading() {
  return (
    <>
      <PageHeader title="My trips" />
      <TripsView loading />
    </>
  );
}
