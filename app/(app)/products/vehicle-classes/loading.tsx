import { FillPage } from "@/components/app/data-table/fill-page";
import { VehicleClassesView } from "@/components/app/products/vehicle-classes-view";

export default function VehicleClassesLoading() {
  return (
    <FillPage>
      <VehicleClassesView loading />
    </FillPage>
  );
}
