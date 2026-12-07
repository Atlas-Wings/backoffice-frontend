import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Calendar" };

// Workspace › Calendar (Owner, Manager): not ready yet (owner), the same page as the Dashboard.
export default async function CalendarPage() {
  await requireRole(["OWNER", "MANAGER"]);
  return <ComingSoon text="Every booking, day by day, will show here." />;
}
