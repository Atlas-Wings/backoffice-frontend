import { GlobalCalendarView } from "@/components/app/calendar/calendar-page";

// Loader rule: the real frame (header, rail, toolbar, cells) with bones of the real size.
export default function CalendarLoading() {
  return <GlobalCalendarView userId="" skeleton />;
}
