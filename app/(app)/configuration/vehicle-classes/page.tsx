import { permanentRedirect } from "next/navigation";

// Vehicle classes moved under Products (owner): old links still work.
export default function OldVehicleClassesPage() {
  permanentRedirect("/products/vehicle-classes");
}
