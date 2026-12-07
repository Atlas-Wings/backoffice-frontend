import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { BookingEditor } from "@/components/app/bookings/booking-editor";

export const metadata: Metadata = { title: "Edit booking" };

// Edit a booking until it is locked (Owner, Manager). Same page as New booking.
export default async function EditBookingPage({ params }: PageProps<"/bookings/[id]/edit">) {
  const me = await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  return <BookingEditor bookingId={id} me={me.displayName || (me.role === "OWNER" ? "Owner" : me.email)} />;
}
