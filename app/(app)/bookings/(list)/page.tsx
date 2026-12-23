import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BookingsView } from "@/components/app/bookings/bookings-view";

export const metadata: Metadata = { title: "Bookings" };

// Workspace › Bookings (Owner, Manager). Fleet users have only My trips (the backend refuses them too).
// ?open=<id> opens that booking's side panel. ?view=archive: the archive (DONE bookings only).
// ?promoCode=<code> (Promo codes › See its bookings): only the bookings that used that code.
export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  const user = await requireRole(["OWNER", "MANAGER"]);
  const { open, view, promoCode } = await searchParams;
  return (
    <FillPage>
      <BookingsView openId={typeof open === "string" ? open : null} userId={user.id} archive={view === "archive"} promo={typeof promoCode === "string" ? promoCode : null} />
    </FillPage>
  );
}
