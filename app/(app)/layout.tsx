import { cookies, headers } from "next/headers";
import { requireUser, serverGet } from "@/lib/auth";
import { safeFaviconUrl, WORKSPACE_PATH, type Workspace } from "@/lib/favicon";
import { safeNextPath } from "@/lib/auth-types";
import { NAV_OPEN_COOKIE } from "@/lib/nav";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app/app-sidebar";
import { AppTopBar } from "@/components/app/app-topbar";
import { ErrorGate } from "@/components/app/error-gate";
import { PreferencesProvider } from "@/components/app/preferences-provider";
import { AccessGate, PermissionsProvider } from "@/components/app/permissions";
import { InlineScript } from "@/components/app/theme-sync";
import { WorkspaceIconProvider } from "@/components/app/workspace-icon";
import { knowsCustomAccents, knowsNavCountModules, knowsOptionsAccordion, knowsProductTabs, knowsSubMenuHover, normalizePrefs, prefsFixScript } from "@/lib/preferences";
import "./shell.css";

// Private pages must wait for the session check: nothing may show before we
// know who the user is. So this layout blocks on the server (no <Suspense>
// around the check) and redirect() happens before anything renders.
export const instant = false;

// Second guard (proxy.ts is the first): ask the backend (GET /api/auth/me).
export default async function AppLayout({ children }: LayoutProps<"/">) {
  // The workspace favicon (public, no cookies), read next to the session check:
  // tab icon + sidebar logo on the first paint.
  const workspaceRead = serverGet<Workspace>(WORKSPACE_PATH, { public: true });
  const user = await requireUser(
    safeNextPath((await headers()).get("x-aw-path")),
  );
  const jar = await cookies();
  // Desktop: open or folded to icons, as the user left it (cookie set by the sidebar).
  const sidebarOpen = jar.get("sidebar_state")?.value !== "false";
  // The sub-list the user left open (Users, Settings…), so the first paint matches.
  const savedOpen = jar.get(NAV_OPEN_COOKIE)?.value ?? null;
  // Pages fill the content panel (owner), left-aligned with the top bar's
  // padding so the title lines up with the breadcrumb. Fleet uses phones
  // only: a narrow page, still on the left. Forms keep their own max width.
  const width = user.role === "FLEET" ? "max-w-md" : "";
  // Appearance settings come with the session check (GET /api/auth/me): no extra call.
  // The WORKSPACE appearance (owner's Settings › General, the same for every user) is the
  // source of truth; an older backend without it: the user's own old preferences.
  const source = user.appearance ?? user.preferences;
  const prefs = normalizePrefs(source);
  const workspace = await workspaceRead;
  const faviconUrl = workspace.ok ? safeFaviconUrl(workspace.data.faviconUrl) : null;

  return (
    <PermissionsProvider
      user={{ role: user.role, permissions: user.permissions ?? null }}
    >
      <WorkspaceIconProvider initial={faviconUrl}>
      <PreferencesProvider initial={prefs} customAccentsKnown={knowsCustomAccents(source)} subMenuHoverKnown={knowsSubMenuHover(source)} navCountsKnown={knowsNavCountModules(source)} productTabsKnown={knowsProductTabs(source)} optionsAccordionKnown={knowsOptionsAccordion(source)}>
        {/* Server truth before the menu paints (new device, change made elsewhere). */}
        <InlineScript html={prefsFixScript(prefs)} />
        <TooltipProvider>
          <SidebarProvider
            defaultOpen={sidebarOpen}
            className={
              // Inset (desktop): the page never scrolls; the white panel keeps its
              // 8px frame top and bottom and scrolls inside (the top bar stays on top).
              "md:has-data-[aw-style=inset]:h-svh md:has-data-[aw-style=inset]:overflow-hidden"
            }
          >
            <AppSidebar user={user} savedOpen={savedOpen} />
            {/*
            Desktop, by sidebar style: Inset = a white rounded panel on the grey
            background; Flush = the page touches the menu; Floating = the menu is
            a card with the page's own colour.
          */}
            <SidebarInset className="min-w-0 md:peer-data-[aw-style=inset]:h-[calc(100svh-1rem)] md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:border-sidebar-border/60">
              {/* Inset: this child scrolls inside the rounded panel, which clips it (shell.css). Other styles: the window scrolls. */}
              <div className="aw-main-scroll flex min-h-0 flex-1 flex-col">
                <AppTopBar role={user.role} />
                {/* No space under the page (owner): it ends at the panel's bottom edge (phones: above the home bar). */}
                <div
                  className={`w-full ${width} flex-1 px-4 pt-6 pb-[env(safe-area-inset-bottom)] md:px-6 md:pt-2`}
                >
                  {/* A page without "View" (permissions): the full-window "No access" page instead. */}
                  <AccessGate>{children}</AccessGate>
                </div>
              </div>
            </SidebarInset>
          </SidebarProvider>
        </TooltipProvider>
        {/* Session ended, too many tries, maintenance, offline: a full-screen page (lib/fatal.ts). */}
        <ErrorGate />
      </PreferencesProvider>
      </WorkspaceIconProvider>
    </PermissionsProvider>
  );
}
