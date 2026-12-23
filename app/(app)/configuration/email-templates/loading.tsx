import { FillPage } from "@/components/app/data-table/fill-page";
import { TemplateList } from "@/components/app/email-templates/template-list";

// Loader rule: the real frame (title, toolbar, header, pager) with skeleton rows of the real height.
export default function EmailTemplatesLoading() {
  return (
    <FillPage>
      <TemplateList loading />
    </FillPage>
  );
}
