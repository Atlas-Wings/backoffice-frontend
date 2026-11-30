// Shared by the server (proxy.ts, lib/auth.ts) and the browser (lib/api.ts).

/** The three kinds of users. Unknown values from the backend are shown as they are. */
export type Role = "OWNER" | "MANAGER" | "FLEET";

/** GET /api/auth/me and POST /api/auth/login answer this. */
export type CurrentUser = {
  id: string;
  email: string;
  role: Role | string;
};

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  FLEET: "Fleet",
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

// Name of the HttpOnly session cookie the backend sets on login. proxy.ts only
// checks that it exists; the real check is GET /api/auth/me on the server.
// "SESSION" (Spring Session, HttpOnly, SameSite=Lax, path /), confirmed by the backend.
export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? "SESSION";

// Public pages: only for people NOT logged in (proxy.ts and the (auth) layout
// send a logged-in user to "/"). Everything else needs a session.
export const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Only allow same-site paths like "/bookings", never "//evil.com". */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}

/** Password length the backend accepts. The backend is the judge; these are only hints. */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
