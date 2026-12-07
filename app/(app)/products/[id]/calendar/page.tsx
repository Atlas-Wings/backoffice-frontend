import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ProductCalendarView } from "@/components/app/products/calendar/calendar-view";

export const metadata: Metadata = { title: "Product calendar" };

/** Products › {name} › Calendar (v3): Agenda · Week · Month · Year, price and seats per day. */
export default async function ProductCalendarPage({ params }: PageProps<"/products/[id]/calendar">) {
  const user = await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  return <ProductCalendarView id={id} userId={user.id} />;
}
