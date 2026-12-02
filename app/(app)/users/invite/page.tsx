import { permanentRedirect } from "next/navigation";

// Invite is a sheet on the Users page now (owner): the old link opens it there, once.
export const instant = false;

export default function InvitePage() {
  permanentRedirect("/users?invite=1");
}
