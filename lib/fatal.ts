// Whole-screen errors found by the API layer (lib/api.ts) while the app is
// open: the session ended (401), too many calls (429), the server is in
// maintenance (503 "maintenance"), or no internet. The app layout's
// <ErrorGate> listens and shows the full-screen page (design/error-pages).

export type FatalKind = "401" | "429" | "maintenance" | "offline";

export type Fatal = {
  kind: FatalKind;
  /** 429: seconds to wait, from the server's Retry-After. */
  retryAfterSeconds?: number;
  /** Maintenance: when the server says it is back (optional). */
  backAt?: string;
};

export const FATAL_EVENT = "aw:fatal";

/**
 * Ask the app to show a full-screen error. Returns false when nothing shows it
 * (no <ErrorGate> on this page, e.g. the login pages): the caller then keeps
 * its old behaviour.
 */
export function raiseFatal(fatal: Fatal): boolean {
  if (typeof window === "undefined") return false;
  const event = new CustomEvent<Fatal>(FATAL_EVENT, { detail: fatal, cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

/** Retry-After is seconds ("42") or a date; the error body may also say retryAfterSeconds. */
export function retryAfterSeconds(header: string | null, body?: Record<string, unknown>): number | undefined {
  const fromBody = body?.retryAfterSeconds;
  if (typeof fromBody === "number" && fromBody >= 0) return Math.ceil(fromBody);
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}
