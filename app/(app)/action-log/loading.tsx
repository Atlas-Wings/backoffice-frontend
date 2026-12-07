import { ActionLogView } from "@/components/app/action-log/action-log-view";
import { NO_FILTERS } from "@/components/app/action-log/model";
import { FillPage } from "@/components/app/data-table/fill-page";
import { PageHeader } from "@/components/app/page-ui";

// Loader rule: the real frame (title, toolbar, table header, pager) with
// skeleton rows of the real row height, filling the table down to the pager.
// Nothing moves when the data comes.
export default function ActionLogLoading() {
  return (
    <FillPage>
      <PageHeader title="Action log" description="Everything done in the back office, newest first." />
      <ActionLogView entries={null} total={0} page={1} filters={NO_FILTERS} people={[]} names={{}} loading />
    </FillPage>
  );
}
