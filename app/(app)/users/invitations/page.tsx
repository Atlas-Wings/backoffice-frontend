import { permanentRedirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";

// Invitations are rows of the Users table now (owner): old links and
// bookmarks land on the same table, filtered to invites (308).
// A redirect only: no prerendered (instant) navigation here.
export const instant = false;

export default async function InvitationsPage() {
  await requirePermission("users.view");
  permanentRedirect("/users?status=INVITED");
}
