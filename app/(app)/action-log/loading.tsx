import { ActionLogView } from "@/components/app/action-log/action-log-view";
import { NO_FILTERS } from "@/components/app/action-log/model";
import { FillPage } from "@/components/app/data-table/fill-page";
import { Bone } from "@/components/app/data-table/parts";

// Loader rule: the real frame (title, toolbar, table header, pager) with
// skeleton rows of the real row height, one per row of the page (50).
// Nothing moves when the data comes.
export default function ActionLogLoading() {
  return (
    <FillPage>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight break-words">Action log</h1>
          {/* Owner and Manager have different help lines: a bone of the same height. */}
          <p className="flex items-center text-sm">
            <span className="w-0 overflow-hidden">&nbsp;</span>
            <Bone w={300} h={10} />
          </p>
        </div>
      </div>
      <ActionLogView isOwner entries={null} total={0} page={1} filters={NO_FILTERS} people={[]} names={{}} loading />
    </FillPage>
  );
}
