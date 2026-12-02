// Types and labels for the Users screens (shared by server and browser).
import type { FleetType, Role } from "./auth-types";

export type UserStatus = "ACTIVE" | "DISABLED" | "INVITED" | "INVITE_EXPIRED";

/** One user, as GET /api/users and GET /api/users/{id} send it. */
export type UserSummary = {
  id: string;
  email: string;
  displayName: string | null;
  role: Role | string;
  fleetType: FleetType | string | null;
  status: UserStatus | string;
  enabled?: boolean;
  invitedBy?: { id: string; displayName: string | null } | null;
  invitedAt?: string | null;
  activatedAt?: string | null;
  createdAt?: string | null;
  lastLoginAt?: string | null;
  twoFactorRequired?: boolean;
  twoFactorEnabled?: boolean;
  // Users table (GET /api/users): the pending invite's link expiry and how many times it was sent.
  inviteExpiresAt?: string | null;
  inviteSentCount?: number | null;
  /** false = "Forgot password" sends this user nothing (set by the Owner). */
  passwordResetAllowed?: boolean;
  /** Optional, stored normalised: an optional + then 8 to 15 digits. */
  phone?: string | null;
};

/** An opened row of the Users table: GET /api/users/{id}/details. IP, browser and backup codes: Owner only. */
export type UserDetailsAnswer = {
  user: UserSummary;
  twoFactor: { enabled: boolean; required: boolean; method: string | null; enabledAt: string | null; backupCodesLeft: number | null } | null;
  lastLogin: { at: string; ip: string | null; userAgent: string | null } | null;
  invite: {
    firstSentAt: string | null;
    lastSentAt: string | null;
    expiresAt: string | null;
    expired: boolean;
    sentBy: { id: string; displayName: string | null } | null;
    timesSent: number;
  } | null;
  recentActions: import("./audit").AuditEntry[];
};

/** One page of a list. The backend sends {items,page,size,totalItems,totalPages}; Spring's `content` is read too. */
export type Page<T> = { items: T[]; page: number; totalPages: number; totalItems: number };

type RawPage<T> = {
  content?: T[];
  items?: T[];
  number?: number;
  page?: number | { number?: number; totalPages?: number; totalElements?: number };
  totalPages?: number;
  totalItems?: number;
  totalElements?: number;
};

/** Read either page shape the backend may send. Pages start at 0. */
export function toPage<T>(raw: RawPage<T> | T[]): Page<T> {
  if (Array.isArray(raw)) return { items: raw, page: 0, totalPages: 1, totalItems: raw.length };
  const meta = typeof raw.page === "object" ? raw.page : undefined;
  const items = raw.content ?? raw.items ?? [];
  return {
    items,
    page: meta?.number ?? (typeof raw.page === "number" ? raw.page : raw.number) ?? 0,
    totalPages: meta?.totalPages ?? raw.totalPages ?? 1,
    totalItems: meta?.totalElements ?? raw.totalItems ?? raw.totalElements ?? items.length,
  };
}

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  DISABLED: "Disabled",
  INVITED: "Invited",
  INVITE_EXPIRED: "Invite expired",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

/** "Youssef Alami", or the email if there is no name yet. */
export function userName(user: { displayName?: string | null; email: string }): string {
  return user.displayName?.trim() || user.email;
}

/** The roles each role may give in an invite or a role change. */
export function invitableRoles(myRole: string): Role[] {
  if (myRole === "OWNER") return ["MANAGER", "FLEET"];
  if (myRole === "MANAGER") return ["FLEET"];
  return [];
}

/** Can I act on this user (resend, cancel, disable, enable)? The backend checks again. */
export function canManage(me: { id: string; role: string }, user: UserSummary): boolean {
  if (user.id === me.id || user.role === "OWNER") return false;
  if (me.role === "OWNER") return true;
  return me.role === "MANAGER" && user.role === "FLEET";
}

/** Only the Owner changes roles, never the Owner's own. */
export function canChangeRole(me: { id: string; role: string }, user: UserSummary): boolean {
  return me.role === "OWNER" && user.id !== me.id && user.role !== "OWNER";
}

/** "30 Nov 2026, 14:03" in Casablanca time (the API sends UTC). */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Casablanca",
  }).format(date);
}
