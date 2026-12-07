import { permanentRedirect } from "next/navigation";
import { requireRole } from "@/lib/auth";

// No separate user page any more (owner): everything is in the Users table.
// Old links open that row there.
// A redirect only: no prerendered (instant) navigation here.
export const instant = false;

export default async function UserPage({ params }: PageProps<"/users/[id]">) {
  await requireRole(["OWNER"]);
  const { id } = await params;
  permanentRedirect(`/users?open=${encodeURIComponent(id)}`);
}
