import { FillPage } from "@/components/app/data-table/fill-page";
import { PageHeader } from "@/components/app/page-ui";
import { NO_FILTERS } from "@/components/app/users/model";
import { InviteButton, UsersView } from "@/components/app/users/users-view";

// Loader rule: the real frame (title, Invite, toolbar, table header, pager)
// with skeleton rows of the real row height, filling the table down to the pager.
export default function UsersLoading() {
  return (
    <FillPage>
      <PageHeader title="Users" description="Your team: office and fleet. Invites are here too." action={<InviteButton />} />
      <UsersView me={{ id: "", role: "OWNER" }} users={null} total={0} page={1} filters={NO_FILTERS} loading />
    </FillPage>
  );
}
