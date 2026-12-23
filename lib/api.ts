// Browser-side helper for calling the backend through the same-origin
// `/api/*` proxy (see next.config.ts). Cookies go along automatically.
//
// All error texts live here, so screens show `err.message` and only
// special-case the codes that change the flow (locked, weak_password, ...).

import { isPublicPath } from "./auth-types";
import { raiseFatal, retryAfterSeconds } from "./fatal";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    /** The whole error body, for errors that carry data (retryAfterSeconds, reasons). */
    public data?: Record<string, unknown>
  ) {
    super(message);
  }
}

/** Short, friendly text for every error code the backend can send. */
const ERROR_MESSAGES: Record<string, string> = {
  unauthorized: "Your session has ended. Please log in again.",
  forbidden: "You are not allowed to do this.",
  csrf_invalid: "Your session was out of date. Please reload the page and try again.",
  csrf_missing: "Could not start a secure session. Please reload the page.",
  invalid_credentials: "Email or password is wrong.",
  locked: "Too many failed attempts. Please wait and try again.",
  too_many_attempts: "Too many attempts. Please wait a few minutes and try again.",
  invalid_or_expired_token: "This link has expired or was already used.",
  weak_password: "This password is too weak.",
  validation_error: "Some information is not valid. Please check and try again.",
  // Users
  email_taken: "This email already has an account.",
  user_not_found: "This user no longer exists.",
  not_pending: "This invite was already accepted or cancelled.",
  invalid_fleet_type: "Choose if this fleet user is a driver or a car.",
  // Two-factor
  invalid_code: "That code is not right. Check your app and try again.",
  two_factor_pending: "Please finish the two-factor step first.",
  wrong_step: "This step is not needed now. Please log in again.",
  setup_missing: "Start the set-up again.",
  already_enabled: "Two-factor is already on.",
  not_enabled: "Two-factor is not on for this account.",
  two_factor_required: "The owner requires two-factor for your account, so you can't turn it off.",
  network_error: "Can't reach the server. Check your connection.",
  timeout: "The server did not answer in time. Please try again.",
};

const STATUS_MESSAGES: Record<number, string> = {
  401: ERROR_MESSAGES.unauthorized,
  403: ERROR_MESSAGES.forbidden,
  404: "We could not find this. It may have been removed.",
  409: "This was changed in the meantime. Reload the page and try again.",
  429: ERROR_MESSAGES.too_many_attempts,
};

const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/** The text to show the user for any error thrown by `api()`. */
export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : FALLBACK_MESSAGE;
}

/** Longest wait for one API answer before we show an error. */
const REQUEST_TIMEOUT_MS = 20_000;

// CSRF (confirmed by the backend, same as Spine): the backend sets a
// readable XSRF-TOKEN cookie, and every POST/PUT/PATCH/DELETE sends it back
// in the X-XSRF-TOKEN header. GET /api/auth/csrf gives a fresh cookie.
// Login and logout change the token, so it is read again before every call.
const CSRF_COOKIE = "XSRF-TOKEN";
const CSRF_HEADER = "X-XSRF-TOKEN";

function readCookie(name: string): string | null {
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/** Read the token fresh every time: it changes at login. */
async function csrfToken(forceRefresh = false): Promise<string> {
  let token = forceRefresh ? null : readCookie(CSRF_COOKIE);
  if (!token) {
    try {
      await fetch("/api/auth/csrf", { credentials: "same-origin" });
    } catch {
      // The next request fails with network_error anyway.
    }
    token = readCookie(CSRF_COOKIE);
  }
  if (!token) throw new ApiError(0, "csrf_missing", ERROR_MESSAGES.csrf_missing);
  return token;
}

/** Session is gone on a protected page: go to login and come back after. */
export function goToLogin() {
  const { pathname, search } = window.location;
  if (isPublicPath(pathname)) return;
  const wanted = pathname + search;
  const next = wanted === "/" ? "" : `?next=${encodeURIComponent(wanted)}`;
  // Full page load on purpose: it drops every cached page of the old session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login${next}`);
}

async function readError(res: Response): Promise<ApiError> {
  const body = await res.text().catch(() => "");
  let code = "unknown_error";
  let data: Record<string, unknown> | undefined;
  try {
    data = JSON.parse(body);
    const raw = data?.code ?? data?.error;
    if (typeof raw === "string") code = raw;
  } catch {
    // Not JSON: keep the generic message.
  }
  if (code === "unknown_error" && res.status === 401) code = "unauthorized";
  const message = ERROR_MESSAGES[code] ?? STATUS_MESSAGES[res.status] ?? FALLBACK_MESSAGE;
  return new ApiError(res.status, code, message, data);
}

type ApiOptions = { method?: string; body?: unknown };

/** Call the backend; returns the JSON body (undefined for 202/204). Throws ApiError. */
export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const needsCsrf = method !== "GET" && method !== "HEAD";

  async function send(freshCsrf: boolean): Promise<Response> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (needsCsrf) headers[CSRF_HEADER] = await csrfToken(freshCsrf);
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    try {
      return await fetch(`/api${path}`, {
        method,
        headers,
        credentials: "same-origin",
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "TimeoutError") {
        throw new ApiError(0, "timeout", ERROR_MESSAGES.timeout);
      }
      // No internet at all: the full-screen "No internet" page (it retries by itself).
      if (!navigator.onLine) raiseFatal({ kind: "offline" });
      throw new ApiError(0, "network_error", ERROR_MESSAGES.network_error);
    }
  }

  let res = await send(false);
  let error = res.ok ? null : await readError(res);

  // Old or missing CSRF token: get a new one and try ONE more time.
  if (error?.code === "csrf_invalid" && needsCsrf) {
    res = await send(true);
    error = res.ok ? null : await readError(res);
  }

  if (error) {
    // Login answers 401 for a wrong password (invalid_credentials): that is not "session ended".
    // Session ended inside the app: the full-screen "Your session ended" page
    // (its button goes to /login?next=…); where no app page shows it, straight to login.
    if (error.code === "unauthorized" && !raiseFatal({ kind: "401" })) goToLogin();
    // A half-done 2FA login: back to the login page to finish it.
    if (error.code === "two_factor_pending") goToLogin();
    // Whole-app pages (design/error-pages §5): too many calls, with the wait from
    // Retry-After; the server in maintenance (503 "maintenance", optional backAt).
    if (res.status === 429) {
      raiseFatal({ kind: "429", retryAfterSeconds: retryAfterSeconds(res.headers.get("Retry-After"), error.data) });
    }
    if (res.status === 503 && error.code === "maintenance") {
      const backAt = error.data?.backAt;
      raiseFatal({ kind: "maintenance", backAt: typeof backAt === "string" ? backAt : undefined });
    }
    throw error;
  }

  const text = res.status === 204 ? "" : await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
