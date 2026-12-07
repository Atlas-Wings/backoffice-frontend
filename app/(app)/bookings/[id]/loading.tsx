import { DetailsSkeleton } from "@/components/app/bookings/booking-details";

// Loader rule: the real frame with bones of the real size.
export default function BookingLoading() {
  return (
    <div className="mx-auto w-full max-w-[720px] pt-9">
      <DetailsSkeleton page />
    </div>
  );
}
