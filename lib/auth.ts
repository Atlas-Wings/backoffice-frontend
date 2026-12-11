// Server-only session check and backend reads. Cookie presence (checked in
// proxy.ts) is not trusted: every protected render asks the backend who the
// user is, and the backend is the real guard for every call.
import { cache } from "react";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, type CurrentUser } from "./auth-types";
import { can } from "./permissions";

const BACKEND_URL = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

/** GET a backend path from the server, sending the browser's cookies along. */
async function backendGet(path: string, withCookies = true): Promise<Response> {
  if (!BACKEND_URL) throw new Error("BACKEND_URL is not set");
  const headers: Record<string, string> = { accept: "application/json" };
  if (withCookies) headers.cookie = (await cookies()).toString();
  return fetch(`${BACKEND_URL}/api${path}`, {
    headers,
    cache: "no-store",
    // A hung backend must not keep the page loading forever.
    signal: AbortSignal.timeout(15_000),
  });
}

/** Returns the logged-in user, or null if there is no valid session. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // No session cookie: no need to ask the backend.
  if (!(await cookies()).has(SESSION_COOKIE_NAME)) return null;
  const res = await backendGet("/auth/me");
  // 401: no session. 403 two_factor_pending: password OK but the 2FA step is
  // not done; that is not a login yet (the login page finishes it).
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);
  const user = (await res.json()) as CurrentUser;
  return {
    id: String(user.id),
    email: user.email,
    role: user.role,
    displayName: user.displayName ?? null,
    fleetType: user.fleetType ?? null,
    twoFactorRequired: Boolean(user.twoFactorRequired),
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    // Appearance (Settings › General); normalizePrefs checks it before use.
    preferences: user.preferences,
    // The workspace look (owner's Settings › General), for everyone. An older backend has none.
    appearance: user.appearance,
    // Permission keys; an older backend sends none (lib/permissions.ts then uses the managers' day-one set).
    permissions: Array.isArray(user.permissions) ? user.permissions.map(String) : null,
  };
});

/** The logged-in user, or a redirect to /login. */
export async function requireUser(nextPath = "/"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(nextPath === "/" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

/** The logged-in user if their role may see this page; "No access" (403, app/forbidden.tsx) otherwise. */
export async function requireRole(roles: string[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) forbidden();
  return user;
}

/** The logged-in user if they have this permission ("brands.view", "users.invite"); "No access" otherwise. */
export async function requirePermission(key: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, key)) forbidden();
  return user;
}

/** Result of a server-side read: the data, or why there is none. */
export type ServerResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; data?: Record<string, unknown> };

/**
 * GET a backend path for a page (logged-in user's cookies). 401 = session
 * over -> /login. Other errors come back as a result, so the page can show
 * "not allowed" (403) or "not found" (404) instead of crashing.
 */
export async function serverGet<T>(path: string, { public: isPublic = false } = {}): Promise<ServerResult<T>> {
  let res: Response;
  try {
    res = await backendGet(path, !isPublic);
  } catch {
    return { ok: false, status: 0, code: "network_error" };
  }
  if (res.status === 401 && !isPublic) redirect("/login");
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const code = typeof body?.error === "string" ? body.error : "unknown_error";
    return { ok: false, status: res.status, code, data: body ?? undefined };
  }
  return { ok: true, data: (await res.json()) as T };
}
