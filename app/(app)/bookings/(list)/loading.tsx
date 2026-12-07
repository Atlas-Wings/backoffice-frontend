import { FillPage } from "@/components/app/data-table/fill-page";
import { BookingsView } from "@/components/app/bookings/bookings-view";

// Loader rule: the real frame (title, button, tabs, toolbar, header, pager) with skeleton rows of the real height.
export default function BookingsLoading() {
  return (
    <FillPage>
      <BookingsView loading />
    </FillPage>
  );
}
