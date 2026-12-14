"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { NoAccessScreen } from "@/components/app/error-screens";
import { activePlace } from "@/lib/nav";
import { can, canAny, startPage, type PermissionHolder } from "@/lib/permissions";

const PermissionsContext = createContext<PermissionHolder | null>(null);

/** In the app layout: the logged-in user's role and permission keys (from GET /api/auth/me). */
export function PermissionsProvider({ user, children }: { user: PermissionHolder; children: ReactNode }) {
  return <PermissionsContext.Provider value={user}>{children}</PermissionsContext.Provider>;
}

/**
 * May the logged-in user do it? Hide the buttons they can't use (LOGIC.md: hidden,
 * never greyed out). The server checks every call anyway.
 *
 *   const canInvite = useCan("users.invite");
 *   {canInvite && <Button>Invite</Button>}
 *
 * `key` = "page.action", or a page id for its view ("brands" = "brands.view").
 */
export function useCan(key: string): boolean {
  return can(useContext(PermissionsContext), key);
}

/** The logged-in user's role ("OWNER", "MANAGER", "FLEET"). */
export function useMyRole(): string | null {
  return useContext(PermissionsContext)?.role ?? null;
}

/** Several at once: const { create, edit } = useCanMany({ create: "brands.create", edit: "brands.edit" }). */
export function useCanMany<K extends string>(keys: Record<K, string>): Record<K, boolean> {
  const user = useContext(PermissionsContext);
  return Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, can(user, key as string)])) as Record<K, boolean>;
}

/**
 * Pages without "View" (LOGIC.md): the URL shows the full-window "No access" page
 * (no sidebar, owner). The menu entry the page belongs to says which view key it
 * needs (lib/nav.ts `perm`). The dashboard is the start page: without it, go to the
 * first page the user can open instead.
 */
export function AccessGate({ children }: { children: ReactNode }) {
  const user = useContext(PermissionsContext);
  const pathname = usePathname();
  const router = useRouter();
  const place = user ? activePlace(pathname, user.role) : null;
  const perm = place?.leaf?.perm ?? place?.item.perm;
  const blocked = Boolean(user && perm && !canAny(user, perm));
  const toStart = blocked && pathname === "/dashboard";
  useEffect(() => {
    if (toStart && user) router.replace(startPage(user));
  }, [toStart, user, router]);
  if (!blocked) return children;
  return toStart ? null : <NoAccessScreen />;
}
