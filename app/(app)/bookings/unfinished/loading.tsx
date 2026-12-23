import { FillPage } from "@/components/app/data-table/fill-page";
import { LeadsView } from "@/components/app/bookings/leads-view";

export default function UnfinishedBookingsLoading() {
  return (
    <FillPage>
      <LeadsView loading />
    </FillPage>
  );
}
