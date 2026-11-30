import { Badge } from "@/components/ui/badge";
import { fleetTypeLabel, roleLabel } from "@/lib/auth-types";
import { statusLabel, type UserSummary } from "@/lib/users";

/** "Fleet · Driver" and "Invited" chips. Status uses words, not only color. */
export function UserBadges({ user }: { user: Pick<UserSummary, "role" | "fleetType" | "status"> }) {
  const role = user.fleetType ? `${roleLabel(user.role)} · ${fleetTypeLabel(user.fleetType)}` : roleLabel(user.role);
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge variant="secondary">{role}</Badge>
      {user.status !== "ACTIVE" && (
        <Badge variant={user.status === "DISABLED" ? "destructive" : "outline"}>{statusLabel(user.status)}</Badge>
      )}
    </span>
  );
}
