import type { Metadata } from "next";
import { forbidden, notFound } from "next/navigation";
import { requireRole, serverGet } from "@/lib/auth";
import type { PermissionCatalogue } from "@/lib/permissions";
import type { UserSummary } from "@/lib/users";
import { PermissionsView } from "@/components/app/users/permissions-view";

export const metadata: Metadata = { title: "Permissions" };

// Asks the backend (owner check, the user) before it renders: not an instant navigation.
export const instant = false;

// A manager's permissions (design/permissions, LOGIC.md): Management › Users › name ›
// Permissions, opened from the user's row. The owner only (the API refuses others too).
export default async function UserPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["OWNER"]);
  const { id } = await params;
  const enc = encodeURIComponent(id);
  const [catalogue, user, keys] = await Promise.all([
    serverGet<PermissionCatalogue>("/permissions/catalogue"),
    serverGet<UserSummary>(`/users/${enc}`),
    serverGet<{ permissions: string[] }>(`/users/${enc}/permissions`),
  ]);
  if (!user.ok && user.status === 404) notFound();
  if ([catalogue, user, keys].some((r) => !r.ok && r.status === 403)) forbidden();
  return (
    <PermissionsView
      user={user.ok ? user.data : null}
      catalogue={catalogue.ok ? catalogue.data : null}
      permissions={keys.ok ? keys.data.permissions : null}
      // 409 not_a_manager: the owner and fleet users have no list.
      notManager={!keys.ok && keys.code === "not_a_manager"}
    />
  );
}
