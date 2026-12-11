import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { startPage } from "@/lib/permissions";

// "/" (after login, old links, "Go to the dashboard"): each user's start page
// (office: Dashboard, or a manager's first page they can open).
export default async function RootPage() {
  const user = await requireUser();
  redirect(startPage(user));
}
