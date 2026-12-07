import { FillPage } from "@/components/app/data-table/fill-page";
import { ProductsView } from "@/components/app/products/products-view";

// Loader rule: the real frame with skeleton rows of the real height.
export default function ProductsLoading() {
  return (
    <FillPage>
      <ProductsView loading />
    </FillPage>
  );
}
