import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { BookingEditor } from "@/components/app/bookings/booking-editor";

export const metadata: Metadata = { title: "Edit booking" };

// Edit a booking until it is locked (Owner, Manager). Same page as New booking.
export default async function EditBookingPage({ params }: PageProps<"/bookings/[id]/edit">) {
  const me = await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  // A new screen starts empty and an edit screen loads its record again each time it is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <BookingEditor bookingId={id} me={me.displayName || (me.role === "OWNER" ? "Owner" : me.email)} />
    </FreshOnShow>
  );
}
