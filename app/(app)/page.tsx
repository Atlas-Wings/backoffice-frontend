import Link from "next/link";
import { redirect } from "next/navigation";
import { ScrollText, Users, type LucideIcon } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { homePath, roleLabel } from "@/lib/auth-types";
import { userName } from "@/lib/users";
import { PageHeader } from "@/components/app/page-ui";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function HomeCard({ href, icon: Icon, title, text }: { href: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <Link
      href={href}
      className={cn(
        buttonVariants({ variant: "outline" }),
        "h-auto min-h-16 justify-start gap-3 px-4 py-3 text-left whitespace-normal"
      )}
    >
      <Icon aria-hidden className="size-5!" />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-sm font-normal text-muted-foreground">{text}</span>
      </span>
    </Link>
  );
}

// Office home (Owner, Manager). Fleet has its own home: My trips.
export default async function Home() {
  // Same request as the layout: cached, the backend is asked once.
  const user = await requireUser();
  if (homePath(user.role) !== "/") redirect(homePath(user.role));

  return (
    <>
      <PageHeader title={`Welcome, ${userName(user)}`} description={`Role: ${roleLabel(user.role)}`} />
      <div className="grid gap-3 sm:grid-cols-2">
        <HomeCard
          href="/users"
          icon={Users}
          title="Users"
          text={user.role === "OWNER" ? "Invite and manage your team." : "Invite and manage fleet users."}
        />
        <HomeCard href="/action-log" icon={ScrollText} title="Action log" text="See who did what, and when." />
      </div>
    </>
  );
}
