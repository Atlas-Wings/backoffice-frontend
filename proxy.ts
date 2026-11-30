import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isPublicPath, SESSION_COOKIE_NAME } from "@/lib/auth-types";

const BACKEND_URL = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

// "pending": password OK but the 2FA step is not done (the backend answers 403).
type Session = "valid" | "expired" | "pending" | "unknown";

/** Ask the backend if the session cookie is still valid. */
async function session(request: NextRequest): Promise<Session> {
  if (!BACKEND_URL) return "unknown";
  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
      headers: { cookie: request.headers.get("cookie") ?? "", accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) return "valid";
    if (res.status === 401) return "expired";
    if (res.status === 403) return "pending";
  } catch {
    // Backend down: let the page decide.
  }
  return "unknown";
}

// Two kinds of pages:
// - public (/login, /forgot-password, /reset-password): only for people NOT
//   logged in. A valid session goes to "/".
// - private (everything else): no session cookie, or the backend says the
//   session is over (401) -> /login, keeping the wanted path. The server
//   layout in app/(app)/layout.tsx checks again, and the backend is the
//   final guard.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasCookie = request.cookies.has(SESSION_COOKIE_NAME);

  if (isPublicPath(pathname)) {
    if (!hasCookie) return NextResponse.next();
    // The cookie alone is not enough: an expired one would loop
    // /login -> / -> /login. So ask the backend.
    const status = await session(request);
    if (status === "valid") return NextResponse.redirect(new URL("/", request.url));
    const response = NextResponse.next();
    // Drop the dead cookie so later requests skip this check.
    if (status === "expired") response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  const wanted = pathname + search;
  const toLogin = () => {
    const url = new URL("/login", request.url);
    if (wanted !== "/") url.searchParams.set("next", wanted);
    return NextResponse.redirect(url);
  };

  if (!hasCookie) return toLogin();

  // Cookie there but the session may be over (idle 12 h, max 7 days): check
  // now, so the redirect happens before anything renders.
  const status = await session(request);
  if (status === "expired") {
    const response = toLogin();
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }
  // Half-done 2FA login: finish it on the login page (keep the cookie).
  if (status === "pending") return toLogin();

  // Pass the wanted path on, so the server layout can send the user back
  // here after login if the session turns out to be expired.
  const headers = new Headers(request.headers);
  headers.set("x-aw-path", wanted);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Skip the backend proxy, Next internals and files with an extension
  // (robots.txt, icons): they stay public without a login.
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
