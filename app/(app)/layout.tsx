import Link from "next/link";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth-types";
import { userName } from "@/lib/users";
import { BottomNav, TopNav } from "@/components/app/app-nav";

// Private pages must wait for the session check: nothing may show before we
// know who the user is. So this layout blocks on the server (no <Suspense>
// around the check) and redirect() happens before anything renders.
export const instant = false;

// Second guard (proxy.ts is the first): ask the backend (GET /api/auth/me).
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(safeNextPath((await headers()).get("x-aw-path")));
  // Fleet uses phones only: a narrow, minimal app.
  const width = user.role === "FLEET" ? "max-w-md" : "max-w-5xl";

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className={`mx-auto flex h-14 w-full ${width} items-center justify-between gap-4 px-4`}>
          <Link href="/" className="text-base font-semibold tracking-tight">
            Atlas Wings
          </Link>
          <TopNav role={user.role} />
          <Link
            href="/account"
            className="hidden max-w-48 truncate text-sm text-muted-foreground hover:text-foreground md:block"
          >
            {userName(user)}
          </Link>
        </div>
      </header>
      {/* pb-24 on phones: room for the bottom tab bar. */}
      <main className={`mx-auto w-full ${width} flex-1 px-4 pt-6 pb-24 md:pb-10`}>{children}</main>
      <BottomNav role={user.role} />
    </div>
  );
}
