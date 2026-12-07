import { FillPage } from "@/components/app/data-table/fill-page";
import { CategoriesView } from "@/components/app/config/categories-view";

// Loader rule: the real frame (title, button, toolbar, header, pager) with skeleton rows of the real height.
export default function CategoriesLoading() {
  return (
    <FillPage>
      <CategoriesView categories={null} loading />
    </FillPage>
  );
}
