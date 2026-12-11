import { permanentRedirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";

// Invite is a sheet on the Users page now (owner): the old link opens it there, once.
export const instant = false;

export default async function InvitePage() {
  await requirePermission("users.invite");
  permanentRedirect("/users?invite=1");
}
