import { redirect, unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PublicFavicon } from "@/components/app/workspace-icon";
import { AuthCard } from "@/components/auth/auth-card";

// Public pages (login, forgot password, reset password): only for people
// NOT logged in. The check blocks on the server (no <Suspense>), so a
// logged-in user is sent to "/" before the page can render.
export const instant = false;

// Second guard (proxy.ts is the first). It asks the backend (GET
// /api/auth/me), so an expired cookie (401) still shows the page and never
// loops. If the backend is down, the page shows too.
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch((err: unknown) => {
    // Let Next.js internal signals through; a real error = show the page.
    unstable_rethrow(err);
    return null;
  });
  if (user) redirect("/");

  // The sign-in look (owner, 2026-12-17): grey page, one white card, the page on the left and the art
  // panel on the right (hidden on narrow screens, where the card fills the screen).
  return (
    <main>
      {/* The workspace favicon in the tab (public endpoint). */}
      <PublicFavicon />
      <AuthCard>{children}</AuthCard>
    </main>
  );
}
