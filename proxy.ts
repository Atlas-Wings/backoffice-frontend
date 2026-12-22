import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isPublicPath, SESSION_COOKIE_NAME } from "@/lib/auth-types";
import { isPhone } from "@/lib/phone";

const BACKEND_URL = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

// "pending": password OK but the 2FA code is not typed yet (the backend answers 403).
// "setup": password OK but 2FA must be set up first (403 with status
// "2fa_setup_required"): only /setup-two-factor and log out are allowed.
type Session = "valid" | "expired" | "pending" | "setup" | "unknown";

/** The forced 2FA set-up page (F3): the only page a "setup" session may open. */
const SETUP_PATH = "/setup-two-factor";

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
    if (res.status === 403) {
      // The backend says which step is missing; without it (older backend), "pending".
      const body = (await res.json().catch(() => null)) as { status?: unknown } | null;
      return body?.status === "2fa_setup_required" ? "setup" : "pending";
    }
  } catch {
    // Backend down: let the page decide.
  }
  return "unknown";
}

// Two kinds of pages (plus the half-done 2FA set-up, see Session above):
// - public (/login, /forgot-password, /reset-password): only for people NOT
//   logged in. A valid session goes to "/".
// - private (everything else): no session cookie, or the backend says the
//   session is over (401) -> /login, keeping the wanted path. The server
//   layout in app/(app)/layout.tsx checks again, and the backend is the
//   final guard.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Owner: closed on phones (tablets and computers keep working). Every route a phone opens shows
  // only the /phone page (a rewrite: the address stays), before any session check or backend call.
  if (isPhone(request.headers.get("user-agent"), request.headers.get("sec-ch-ua-mobile"))) {
    const response = NextResponse.rewrite(new URL("/phone", request.url));
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  // Not a phone: the block page itself leads back to the app.
  if (pathname === "/phone") return NextResponse.redirect(new URL("/", request.url));
  const hasCookie = request.cookies.has(SESSION_COOKIE_NAME);
  const onSetup = pathname === SETUP_PATH || pathname.startsWith(`${SETUP_PATH}/`);

  // 2FA set-up still to do: every page goes to /setup-two-factor, keeping the wanted path.
  const toSetup = (next: string | null) => {
    const url = new URL(SETUP_PATH, request.url);
    if (next && next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };

  if (isPublicPath(pathname)) {
    // /setup-two-factor needs a half-done login: no session -> log in first.
    if (!hasCookie) return onSetup ? NextResponse.redirect(new URL("/login", request.url)) : NextResponse.next();
    // The cookie alone is not enough: an expired one would loop
    // /login -> / -> /login. So ask the backend.
    const status = await session(request);
    if (status === "valid") return NextResponse.redirect(new URL("/", request.url));
    // Set-up session on another public page (/login…): back to the set-up.
    if (status === "setup" && !onSetup) return toSetup(request.nextUrl.searchParams.get("next"));
    if (status === "expired" && onSetup) {
      const response = NextResponse.redirect(new URL("/login", request.url));
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }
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
  // Half-done 2FA login (keep the cookie): set-up still to do -> the set-up
  // page; code still to type -> the login page.
  if (status === "setup") return toSetup(wanted);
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
