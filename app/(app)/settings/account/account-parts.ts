import { fleetTypeLabel, roleLabel, type CurrentUser } from "@/lib/auth-types";

// Shared by the page and its loader (design/account/SPEC.md), so they can not drift.

export const PAGE_TITLE = "Account";
export const PAGE_DESCRIPTION = "Your details in the back office.";

export type AccountRow = {
  label: string;
  help: string;
  /** The value as text (tooltip, loader bone). */
  value: string;
  /** Role: a chip ("Fleet · Car"). */
  chip?: { role: string; fleet?: string };
  /** Why it can not be changed here (none: no note). */
  lock?: string;
};

/** Your details, in page order. Name is read-only until the backend can save it. */
export function accountRows(user: CurrentUser): AccountRow[] {
  const owner = user.role === "OWNER";
  const askOwner = "Only the Owner can change this";
  const role = roleLabel(user.role);
  const fleet = user.fleetType ? fleetTypeLabel(user.fleetType) : undefined;
  const rows: AccountRow[] = [
    { label: "Name", help: "Shown in the app and in the action log.", value: user.displayName || "—" },
    {
      label: "Email",
      help: "You log in with it. We send links to it.",
      value: user.email,
      lock: owner ? "Can't be changed here" : askOwner,
    },
    {
      label: "Role",
      help: "What you can open and do.",
      value: fleet ? `${role} · ${fleet}` : role,
      chip: { role, fleet },
      lock: owner ? "The Owner role stays the same" : askOwner,
    },
  ];
  // Optional phone number (GET /api/me, backend 951bb6d): shown only when there is one.
  const phone = (user as CurrentUser & { phone?: string | null }).phone;
  if (phone) rows.splice(2, 0, { label: "Phone", help: "For the team to reach you.", value: phone, lock: owner ? "Can't be changed here" : askOwner });
  if (fleet) rows.push({ label: "Fleet type", help: "A driver or a car.", value: fleet, lock: askOwner });
  return rows;
}
