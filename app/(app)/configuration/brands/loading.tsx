import { FillPage } from "@/components/app/data-table/fill-page";
import { BrandsView } from "@/components/app/config/brands-view";

// Loader rule: the real frame with skeleton rows of the real height.
export default function BrandsLoading() {
  return (
    <FillPage>
      <BrandsView brands={null} year={0} loading />
    </FillPage>
  );
}
