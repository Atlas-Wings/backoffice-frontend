import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { VehicleClassesView } from "@/components/app/products/vehicle-classes-view";

export const metadata: Metadata = { title: "Vehicle classes" };

// Workspace › Products › Vehicle classes. Owner only: Managers and Fleet get the 403 page.
export default async function VehicleClassesPage() {
  await requireRole(["OWNER"]);
  return (
    <FillPage>
      <VehicleClassesView />
    </FillPage>
  );
}
