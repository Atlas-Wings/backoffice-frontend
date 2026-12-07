import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { BookingEditor } from "@/components/app/bookings/booking-editor";

export const metadata: Metadata = { title: "New booking" };

// A booking by phone, email or in person (Owner, Manager). Marked as manual, with who added it.
export default async function NewBookingPage() {
  const me = await requireRole(["OWNER", "MANAGER"]);
  return <BookingEditor me={me.displayName || (me.role === "OWNER" ? "Owner" : me.email)} />;
}
