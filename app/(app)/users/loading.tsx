import { FillPage } from "@/components/app/data-table/fill-page";
import { Bone } from "@/components/app/data-table/parts";
import { NO_FILTERS } from "@/components/app/users/model";
import { InviteButton, UsersView } from "@/components/app/users/users-view";

// Loader rule: the real frame (title, Invite, toolbar, table header, pager)
// with skeleton rows of the real row height, one per row of the page (20).
export default function UsersLoading() {
  return (
    <FillPage>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight break-words">Users</h1>
          {/* Owner and Manager have different help lines: a bone of the same height. */}
          <p className="flex items-center text-sm">
            <span className="w-0 overflow-hidden">&nbsp;</span>
            <Bone w={320} h={10} />
          </p>
        </div>
        <InviteButton />
      </div>
      <UsersView me={{ id: "", role: "OWNER" }} users={null} total={0} page={1} filters={NO_FILTERS} loading />
    </FillPage>
  );
}
