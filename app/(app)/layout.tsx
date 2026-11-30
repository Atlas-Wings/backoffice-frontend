import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth-types";

// Private pages must wait for the session check: nothing may show before we
// know who the user is. So this layout blocks on the server (no <Suspense>
// around the check) and redirect() happens before anything renders.
export const instant = false;

// Second guard (proxy.ts is the first): ask the backend (GET /api/auth/me).
export default async function AppLayout({ children }: LayoutProps<"/">) {
  await requireUser(safeNextPath((await headers()).get("x-aw-path")));
  return <div className="mx-auto flex min-h-svh w-full max-w-2xl flex-col px-4 py-6">{children}</div>;
}
