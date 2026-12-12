import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { GlobalCalendarView } from "@/components/app/calendar/calendar-page";

export const metadata: Metadata = { title: "Calendar" };

// Workspace › Calendar (Module 5, design/calendar/v1): Owner and Manager. Fleet users get the
// "No access" page, even by URL (they see their trips in My trips).
export default async function CalendarPage() {
  const user = await requireRole(["OWNER", "MANAGER"]);
  // Owner: the page never scrolls (only the calendar / list area): it fills the screen.
  return (
    <FillPage>
      <GlobalCalendarView userId={user.id} />
    </FillPage>
  );
}
