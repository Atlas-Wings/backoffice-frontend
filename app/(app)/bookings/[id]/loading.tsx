import { DetailsSkeleton } from "@/components/app/bookings/booking-details";

// Loader rule: the real frame with bones of the real size.
export default function BookingLoading() {
  return (
    <div className="mx-auto w-full max-w-[calc(var(--aw-px)*720)] pt-9">
      <DetailsSkeleton page />
    </div>
  );
}
