import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { BookingPage } from "@/components/app/bookings/booking-page";

export const metadata: Metadata = { title: "Booking" };

// One booking (Owner, Manager). A Fleet user opening it by URL gets the 403 page.
export default async function BookingDetailsPage({ params }: PageProps<"/bookings/[id]">) {
  await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  return <BookingPage id={id} />;
}
