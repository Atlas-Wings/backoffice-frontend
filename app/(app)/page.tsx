import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homePath } from "@/lib/auth-types";

// "/" (after login, old links): each role's start page (office: Dashboard).
export default async function RootPage() {
  const user = await requireUser();
  redirect(homePath(user.role));
}
