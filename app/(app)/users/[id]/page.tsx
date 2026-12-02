import { permanentRedirect } from "next/navigation";

// No separate user page any more (owner): everything is in the Users table.
// Old links open that row there.
// A redirect only: no prerendered (instant) navigation here.
export const instant = false;

export default async function UserPage({ params }: PageProps<"/users/[id]">) {
  const { id } = await params;
  permanentRedirect(`/users?open=${encodeURIComponent(id)}`);
}
