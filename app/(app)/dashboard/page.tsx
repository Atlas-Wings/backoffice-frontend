import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homePath } from "@/lib/auth-types";
import { can, startPage } from "@/lib/permissions";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Dashboard" };

// The role check asks the backend before the page renders, so this page is not
// an instant (prerendered) navigation. Same as the login pages.
export const instant = false;

// Office start page (Owner, Manager). Fleet has its own: My trips.
// Not ready yet (owner): the real dashboard comes later.
export default async function DashboardPage() {
  // Same request as the layout: cached, the backend is asked once.
  const user = await requireUser("/dashboard");
  if (homePath(user.role) !== "/dashboard") redirect(homePath(user.role));
  // A manager without "Dashboard › View" starts on their first page instead (permissions).
  if (!can(user, "dashboard.view")) redirect(startPage(user));
  return <ComingSoon text="Your day at a glance will show here." />;
}
