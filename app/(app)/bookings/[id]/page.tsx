import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { BookingPage } from "@/components/app/bookings/booking-page";

export const metadata: Metadata = { title: "Booking" };

// One booking (Owner, Manager). A Fleet user opening it by URL gets the 403 page.
export default async function BookingDetailsPage({ params }: PageProps<"/bookings/[id]">) {
  await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  // A new screen starts empty and an edit screen loads its record again each time it is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <BookingPage id={id} />
    </FreshOnShow>
  );
}
