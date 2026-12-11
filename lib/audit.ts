// Types, labels and formatting for the Action log (read-only).
import { fleetTypeLabel, roleLabel } from "./auth-types";

export type AuditEntry = {
  id: string;
  at: string;
  actor: { type: "USER" | "SYSTEM" | string; id: string | null; email: string | null; displayName: string | null } | null;
  action: string;
  category: string;
  targetType: string | null;
  targetId: string | null;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  clientIp: string | null;
  peerIp: string | null;
  userAgent: string | null;
};

export const CATEGORIES: { value: string; label: string }[] = [
  { value: "ACCESS", label: "Access" },
  { value: "USERS", label: "Users" },
  { value: "OPERATIONS", label: "Operations" },
  { value: "CONFIG", label: "Settings" },
];

export function categoryLabel(category: string): string {
  return CATEGORIES.find((c) => c.value === category)?.label ?? category;
}

/** Every action the backend records, with plain words. Unknown ones show as "Some action". */
export const ACTIONS: Record<string, string> = {
  LOGIN_SUCCESS: "Logged in",
  LOGIN_FAILED: "Login failed",
  ACCOUNT_LOCKED: "Account locked",
  LOGIN_BLOCKED: "Login blocked (locked)",
  LOGOUT: "Logged out",
  LOGOUT_ALL: "Logged out everywhere",
  PASSWORD_RESET_REQUESTED: "Asked for a password reset",
  PASSWORD_RESET: "Reset the password",
  TWO_FACTOR_ENABLED: "Turned on two-factor",
  TWO_FACTOR_DISABLED: "Turned off two-factor",
  BACKUP_CODES_REGENERATED: "Made new backup codes",
  USER_INVITED: "Invited a user",
  INVITE_RESENT: "Resent an invite",
  INVITE_CANCELLED: "Cancelled an invite",
  USER_ACTIVATED: "Accepted the invite",
  USER_DISABLED: "Disabled a user",
  USER_ENABLED: "Enabled a user",
  ROLE_CHANGED: "Changed a role",
  TWO_FACTOR_REQUIRED_CHANGED: "Changed “two-factor required”",
  PASSWORD_RESET_ALLOWED_CHANGED: "Changed “forgot password allowed”",
  TWO_FACTOR_RESET: "Reset two-factor",
  OWNER_CREATED: "Created the owner account",
  // Product calendar (one product's days).
  PRODUCT_DAYS_CHANGED: "Changed some days (product calendar)",
  PRODUCT_DAYS_RESET: "Reset some days (product calendar)",
  // Calendar quick functions (global calendar). A removed rule is a reopened stop or a removed raise / lower.
  CALENDAR_STOP_ADDED: "Stopped sales (calendar)",
  CALENDAR_RAISE_ADDED: "Raised the price (calendar)",
  CALENDAR_LOWER_ADDED: "Lowered the price (calendar)",
  CALENDAR_RULE_REMOVED: "Removed a calendar rule",
  // Workspace favicon (Settings › General).
  FAVICON_CHANGED: "Changed the favicon",
  FAVICON_REMOVED: "Removed the favicon",
};

export function actionLabel(action: string): string {
  return ACTIONS[action] ?? action.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** "Owner", or "System" for automatic actions. */
export function actorName(entry: AuditEntry): string {
  if (!entry.actor || entry.actor.type === "SYSTEM") return "System";
  return entry.actor.displayName || entry.actor.email || "Unknown user";
}

const FIELD_LABELS: Record<string, string> = {
  role: "Role",
  fleetType: "Fleet type",
  enabled: "Active",
  required: "Two-factor required",
  email: "Email",
  displayName: "Name",
  reason: "Reason",
  allowed: "Forgot password",
};

const REASONS: Record<string, string> = {
  wrong_password: "wrong password",
  wrong_code: "wrong code",
  unknown_email: "unknown email",
  disabled: "account disabled",
};

function valueText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "role") return roleLabel(String(value));
  if (key === "fleetType") return fleetTypeLabel(String(value));
  if (key === "reason") return REASONS[String(value)] ?? String(value).replace(/_/g, " ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export type Change = { key: string; label: string; from: string | null; to: string | null };

/** Old → new as readable lines. Only fields that changed (or appeared / went away). */
export function changes(entry: AuditEntry): Change[] {
  const before = entry.oldValue ?? {};
  const after = entry.newValue ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const out: Change[] = [];
  for (const key of keys) {
    const hasOld = key in before;
    const hasNew = key in after;
    if (hasOld && hasNew && JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    out.push({
      key,
      label: FIELD_LABELS[key] ?? key,
      from: hasOld && entry.oldValue ? valueText(key, before[key]) : null,
      to: hasNew && entry.newValue ? valueText(key, after[key]) : null,
    });
  }
  return out;
}

/** Every field of the entry (row details): changed or not, before and after as text. */
export function allFields(entry: AuditEntry): Change[] {
  const before = entry.oldValue ?? {};
  const after = entry.newValue ?? {};
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].map((key) => ({
    key,
    label: FIELD_LABELS[key] ?? key,
    from: key in before ? valueText(key, before[key]) : null,
    to: key in after ? valueText(key, after[key]) : null,
  }));
}

/** "Chrome on Android", "Safari on iPhone", "Script" — short and good enough to spot a strange device. */
export function deviceName(userAgent: string | null): string {
  const ua = userAgent ?? "";
  if (!ua) return "—";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? "Script or app";
}

/** The browser's IP; the direct peer too when it differs (a proxy in between). */
export function ipText(entry: AuditEntry): string {
  if (!entry.clientIp && !entry.peerIp) return "—";
  if (entry.peerIp && entry.clientIp && entry.peerIp !== entry.clientIp) return `${entry.clientIp} (via ${entry.peerIp})`;
  return entry.clientIp ?? entry.peerIp ?? "—";
}

const ZONE = "Africa/Casablanca";

/** Minutes the zone is ahead of UTC at this moment. */
function zoneOffsetMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** "2026-11-30" (a Casablanca day) -> the UTC instant that day starts. `plusDays` for an exclusive end. */
export function casablancaDayStart(day: string, plusDays = 0): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const utcMidnight = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + plusDays);
  const offset = zoneOffsetMinutes(new Date(utcMidnight));
  return new Date(utcMidnight - offset * 60000).toISOString();
}

/** "30 Nov 2026, 14:03:41" in Casablanca time. */
export function formatAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: ZONE }).format(date);
}
