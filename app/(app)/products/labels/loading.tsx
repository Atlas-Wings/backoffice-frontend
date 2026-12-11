import { FillPage } from "@/components/app/data-table/fill-page";
import { LabelsView } from "@/components/app/products/labels-view";

// Loader rule: the real frame (title, button, toolbar, header, pager) with skeleton rows of the real height.
export default function LabelsLoading() {
  return (
    <FillPage>
      <LabelsView loading />
    </FillPage>
  );
}
