import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { BookingEditor } from "@/components/app/bookings/booking-editor";

export const metadata: Metadata = { title: "New booking" };

// A booking by phone, email or in person (Owner, Manager). Marked as manual, with who added it.
export default async function NewBookingPage() {
  const me = await requireRole(["OWNER", "MANAGER"]);
  // A new screen starts empty and an edit screen loads its record again each time it is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <BookingEditor me={me.displayName || (me.role === "OWNER" ? "Owner" : me.email)} />
    </FreshOnShow>
  );
}
