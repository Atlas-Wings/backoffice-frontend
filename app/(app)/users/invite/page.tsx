import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { invitableRoles } from "@/lib/users";
import { PageHeader } from "@/components/app/page-ui";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Invite a user" };

export default async function InvitePage() {
  const me = await requireRole(["OWNER", "MANAGER"]);
  return (
    <div className="max-w-lg">
      <PageHeader title="Invite a user" description="They get an email with a link to choose a password." />
      <InviteForm roles={invitableRoles(me.role)} />
    </div>
  );
}
