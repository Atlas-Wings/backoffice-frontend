import { FillPage } from "@/components/app/data-table/fill-page";
import { GlobalCalendarView } from "@/components/app/calendar/calendar-page";

// Loader rule: the real frame (header, rail, toolbar, cells) with bones of the real size.
export default function CalendarLoading() {
  return (
    <FillPage>
      <GlobalCalendarView userId="" skeleton />
    </FillPage>
  );
}
