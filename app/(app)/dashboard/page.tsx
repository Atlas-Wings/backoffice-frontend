import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IconActionLog, IconUsers, type AppIcon } from "@/components/app/icons";
import { requireUser } from "@/lib/auth";
import { homePath, roleLabel } from "@/lib/auth-types";
import { userName } from "@/lib/users";
import { PageHeader } from "@/components/app/page-ui";

function HomeCard({ href, icon: Icon, title, text }: { href: string; icon: AppIcon; title: string; text: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-[calc(var(--aw-row-py)*2+1.75rem)] items-center gap-3 rounded-xl border bg-card px-4 py-[calc(var(--aw-row-py)-6px)] text-card-foreground outline-none transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary [&_svg]:size-5">
        <Icon />
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
    </Link>
  );
}

export const metadata: Metadata = { title: "Dashboard" };

// Office start page (Owner, Manager). Fleet has its own: My trips.
export default async function DashboardPage() {
  // Same request as the layout: cached, the backend is asked once.
  const user = await requireUser("/dashboard");
  if (homePath(user.role) !== "/dashboard") redirect(homePath(user.role));

  return (
    <>
      <PageHeader title="Dashboard" description={`Welcome, ${userName(user)} · ${roleLabel(user.role)}`} />
      <div className="grid gap-3 sm:grid-cols-2">
        <HomeCard
          href="/users"
          icon={IconUsers}
          title="Users"
          text={user.role === "OWNER" ? "Invite and manage your team." : "Invite and manage fleet users."}
        />
        <HomeCard href="/action-log" icon={IconActionLog} title="Action log" text="See who did what, and when." />
      </div>
    </>
  );
}
