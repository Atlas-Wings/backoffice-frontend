import { FillPage } from "@/components/app/data-table/fill-page";
import { IntegrationsView } from "@/components/app/integrations/integrations-view";

// Loader rule: the page itself (title, tabs, head, toolbar, header row, pager) with bones for the values.
export default function IntegrationsLoading() {
  return (
    <FillPage>
      <IntegrationsView initialTab="stripe" skeleton />
    </FillPage>
  );
}
