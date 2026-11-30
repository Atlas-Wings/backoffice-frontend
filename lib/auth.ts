// Server-only session check. Cookie presence (checked in proxy.ts) is not
// trusted: every protected render asks the backend who the user is.
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, type CurrentUser } from "./auth-types";

const BACKEND_URL = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

/** Returns the logged-in user, or null if there is no valid session. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  // No session cookie: no need to ask the backend.
  if (!jar.has(SESSION_COOKIE_NAME)) return null;
  if (!BACKEND_URL) throw new Error("BACKEND_URL is not set");

  const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
    headers: { cookie: jar.toString(), accept: "application/json" },
    cache: "no-store",
    // A hung backend must not keep the page loading forever.
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);
  const user = (await res.json()) as CurrentUser;
  return { id: String(user.id), email: user.email, role: user.role };
});

/** The logged-in user, or a redirect to /login. */
export async function requireUser(nextPath = "/"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(nextPath === "/" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}
