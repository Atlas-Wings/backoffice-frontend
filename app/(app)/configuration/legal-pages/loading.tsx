import { FillPage } from "@/components/app/data-table/fill-page";
import { LegalList } from "@/components/app/legal/legal-list";

// Loader rule: the real frame (title, button, toolbar, header, pager) with skeleton rows of the real height.
export default function LegalPagesLoading() {
  return (
    <FillPage>
      <LegalList loading />
    </FillPage>
  );
}
