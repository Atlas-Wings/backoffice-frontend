import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Bookings" };

// Workspace › Bookings (Owner, Manager): not ready yet (owner), the same page as the Dashboard.
export default async function BookingsPage() {
  await requireRole(["OWNER", "MANAGER"]);
  return <ComingSoon text="Your booking requests will show here." />;
}
