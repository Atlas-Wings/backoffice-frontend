import { Suspense } from "react";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BookingsView } from "@/components/app/bookings/bookings-view";
import { BookingsLoadingView } from "@/components/app/bookings/bookings-loading";

// Loader rule: the real frame (title, button, tabs, toolbar, header, pager) with skeleton rows of the real height.
// ?view=archive: the archive's frame (back link, no tabs); the URL is read in the browser.
export default function BookingsLoading() {
  return (
    <FillPage>
      <Suspense fallback={<BookingsView loading />}>
        <BookingsLoadingView />
      </Suspense>
    </FillPage>
  );
}
