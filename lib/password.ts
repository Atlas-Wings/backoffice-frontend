import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./auth-types";

/** Text for each `reasons` code of a weak_password answer. */
const REASON_TEXTS: Record<string, string> = {
  too_short: `It is too short. Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  too_long: `It is too long. Use at most ${PASSWORD_MAX_LENGTH} characters.`,
  too_common: "It is too common and easy to guess.",
  same_as_email: "It must not be your email.",
};

export function reasonText(code: string): string {
  return REASON_TEXTS[code] ?? "It does not follow the password rules.";
}

/** The reasons of a weak_password error body, as readable sentences. */
export function weakPasswordReasons(data: Record<string, unknown> | undefined): string[] {
  return Array.isArray(data?.reasons) ? data.reasons.map(String).map(reasonText) : [];
}
