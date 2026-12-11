// Shared by the server (proxy.ts, lib/auth.ts) and the browser (lib/api.ts).

/** The three kinds of users. Unknown values from the backend are shown as they are. */
export type Role = "OWNER" | "MANAGER" | "FLEET";

/** Fleet users are drivers or cars. */
export type FleetType = "DRIVER" | "CAR";

/** GET /api/auth/me and POST /api/auth/login answer this. */
export type CurrentUser = {
  id: string;
  email: string;
  role: Role | string;
  displayName?: string | null;
  fleetType?: FleetType | string | null;
  twoFactorRequired?: boolean;
  twoFactorEnabled?: boolean;
  /** Appearance settings (Settings › General); checked with normalizePrefs before use. */
  /** DEPRECATED: the user's own old settings (use appearance). */
  preferences?: unknown;
  /** The workspace appearance (Settings › General, owner): the same for every user. */
  appearance?: unknown;
  /** Permission keys ("bookings.cancel"): OWNER all, MANAGER theirs, FLEET none (lib/permissions.ts). */
  permissions?: string[] | null;
};

/** What login and accept-invite answer: the user (done), or the 2FA step still to do. */
export type LoginAnswer = CurrentUser | { status: "2fa_required" | "2fa_setup_required" };

export function twoFactorStep(answer: LoginAnswer | undefined): "2fa_required" | "2fa_setup_required" | null {
  return answer && "status" in answer ? answer.status : null;
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  FLEET: "Fleet",
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

const FLEET_TYPE_LABELS: Record<string, string> = { DRIVER: "Driver", CAR: "Car" };

export function fleetTypeLabel(type: string): string {
  return FLEET_TYPE_LABELS[type] ?? type;
}

/** Owner and Manager use the office screens (users, action log). */
export function isOffice(role: string): boolean {
  return role === "OWNER" || role === "MANAGER";
}

/** Where each role lands after login: Fleet has its own small app. */
export function homePath(role: string): string {
  return role === "FLEET" ? "/trips" : "/dashboard";
}

// Name of the HttpOnly session cookie the backend sets on login. proxy.ts only
// checks that it exists; the real check is GET /api/auth/me on the server.
// "SESSION" (Spring Session, HttpOnly, SameSite=Lax, path /), confirmed by the backend.
export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? "SESSION";

// Public pages: only for people NOT logged in (proxy.ts and the (auth) layout
// send a logged-in user to "/"). Everything else needs a session.
// /setup-two-factor: the half-done login (password OK, 2FA set-up still to do) must reach it.
export const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/accept-invite", "/setup-two-factor"];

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
